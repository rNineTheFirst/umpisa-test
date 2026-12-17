// Express.Multer.File comes from @types/multer, which tsconfig's "types" list keeps from loading globally.
/// <reference types="multer" />
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  HttpCode,
  Inject,
  Patch,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser, PasswordHasher, SignInService } from '@nestjs/authentication';
import { AuditRepository } from '../audit/audit.repository.js';
import { DB_POOL, DbPool } from '../database/database.module.js';
import { isRootAccount, type AuthUser } from '../auth/auth-user.js';
import { assertNotTemp } from '../auth/permissions.js';
import {
  UsersRepository,
  type MediaKind,
  type ProfileFields,
} from '../auth/users.repository.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { detectImageType } from './image-type.js';

/** The plan's limit for profile images. */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Multer keeps the upload in memory (`buffer`); limited to one file of 10 MB. */
const imageUpload = FileInterceptor('file', {
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

/** The text fields of the profile, as `ProfileFields` keys. */
const TEXT_FIELDS = ['f_name', 'm_name', 'l_name', 'bio', 'name_format'] as const;

@Controller('account')
export class AccountController {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly signInService: SignInService,
    private readonly audit: AuditRepository,
    @Inject(DB_POOL) private readonly db: DbPool,
  ) {}

  /**
   * PATCH /api/account/profile: names, name format, bio and privacy. Not for
   * TEMP users. The root account can't be made public. Logs the changed text
   * fields and the privacy change separately, with their values before and after.
   */
  @Patch('profile')
  @HttpCode(204)
  async updateProfile(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileDto) {
    assertNotTemp(user);
    const fields: ProfileFields = {};
    if (body.fName !== undefined) fields.f_name = required(body.fName, 'First name');
    if (body.mName !== undefined) fields.m_name = body.mName.trim() || null;
    if (body.lName !== undefined) fields.l_name = required(body.lName, 'Last name');
    if (body.bio !== undefined) fields.bio = body.bio.trim() || null;
    if (body.nameFormat !== undefined) fields.name_format = body.nameFormat;
    if (body.isPrivate !== undefined) {
      if (isRootAccount(user.username) && !body.isPrivate) {
        throw new ForbiddenException('The root account is always private');
      }
      fields.is_private = body.isPrivate;
    }
    if (Object.keys(fields).length === 0) throw new BadRequestException('Nothing to update');

    // Only what actually changes is saved and logged.
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const key of TEXT_FIELDS) {
      if (fields[key] !== undefined && fields[key] !== user[key]) {
        before[key] = user[key];
        after[key] = fields[key];
      }
    }
    const privacyChanged = fields.is_private !== undefined && fields.is_private !== user.is_private;
    if (Object.keys(after).length === 0 && !privacyChanged) return;

    const actor = { id: user.id, role: user.role };
    await this.db.transaction(async () => {
      await this.users.updateProfile(user.id, fields);
      if (Object.keys(after).length > 0) {
        await this.audit.log({
          actor,
          action: 'account.profile.update',
          targetId: user.id,
          details: { before, after },
        });
      }
      if (privacyChanged) {
        await this.audit.log({
          actor,
          action: 'account.privacy.update',
          targetId: user.id,
          details: { before: { is_private: user.is_private }, after: { is_private: fields.is_private } },
        });
      }
    });
  }

  /** PUT /api/account/avatar: multipart, field `file`. PNG, JPEG, WebP or GIF (by its bytes), up to 10 MB. */
  @Put('avatar')
  @HttpCode(204)
  @UseInterceptors(imageUpload)
  uploadAvatar(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.saveImage(user, 'avatar', file);
  }

  /** PUT /api/account/cover: as the avatar. */
  @Put('cover')
  @HttpCode(204)
  @UseInterceptors(imageUpload)
  uploadCover(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.saveImage(user, 'cover', file);
  }

  /** DELETE /api/account/avatar: back to initials. */
  @Delete('avatar')
  @HttpCode(204)
  removeAvatar(@CurrentUser() user: AuthUser) {
    return this.removeImage(user, 'avatar');
  }

  /** DELETE /api/account/cover: back to the plain card. */
  @Delete('cover')
  @HttpCode(204)
  removeCover(@CurrentUser() user: AuthUser) {
    return this.removeImage(user, 'cover');
  }

  /** PATCH /api/account/password. Open to TEMP users too. */
  @Patch('password')
  @HttpCode(204)
  async changePassword(@CurrentUser() user: AuthUser, @Body() body: ChangePasswordDto) {
    const storedHash = await this.users.findPasswordHash(user.id);
    if (!(await this.passwordHasher.verify(body.currentPassword, storedHash))) {
      throw new ForbiddenException('Current password is incorrect');
    }
    if (body.newPassword === body.currentPassword) {
      throw new BadRequestException('New password must be different from the current password');
    }

    let newHash: string;
    try {
      newHash = await this.passwordHasher.hash(body.newPassword);
    } catch (error) {
      // Over 4096 UTF-8 bytes once normalised.
      if (error instanceof RangeError) throw new BadRequestException('New password is too long');
      throw error;
    }

    await this.db.transaction(async () => {
      await this.users.updatePassword(user.id, newHash);
      await this.signInService.signOutEverywhere(String(user.id));
      await this.audit.log({
        actor: { id: user.id, role: user.role },
        action: 'account.password.update',
        targetId: user.id,
      });
    });
  }

  private async saveImage(user: AuthUser, kind: MediaKind, file: Express.Multer.File | undefined) {
    assertNotTemp(user);
    if (!file) throw new BadRequestException('No file uploaded');
    const type = detectImageType(file.buffer);
    if (!type) throw new BadRequestException('The image must be PNG, JPEG, WebP or GIF');

    await this.db.transaction(async () => {
      const previousType = await this.users.findMediaType(user.id, kind);
      await this.users.setMedia(user.id, kind, { data: file.buffer, type });
      await this.audit.log({
        actor: { id: user.id, role: user.role },
        action: kind === 'avatar' ? 'account.avatar.update' : 'account.cover.update',
        targetId: user.id,
        details: { before: { type: previousType }, after: { type } },
      });
    });
  }

  private async removeImage(user: AuthUser, kind: MediaKind) {
    assertNotTemp(user);
    await this.db.transaction(async () => {
      const previousType = await this.users.findMediaType(user.id, kind);
      if (previousType === null) return; // nothing to remove, nothing logged
      await this.users.setMedia(user.id, kind, null);
      await this.audit.log({
        actor: { id: user.id, role: user.role },
        action: kind === 'avatar' ? 'account.avatar.delete' : 'account.cover.delete',
        targetId: user.id,
        details: { before: { type: previousType }, after: { type: null } },
      });
    });
  }
}

/** The trimmed value, or 400 when it's blank. */
function required(value: string, name: string) {
  const trimmed = value.trim();
  if (!trimmed) throw new BadRequestException(`${name} is required`);
  return trimmed;
}
