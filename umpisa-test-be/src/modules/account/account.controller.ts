import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  Patch,
} from '@nestjs/common';
import { CurrentUser, PasswordHasher, SignInService } from '@nestjs/authentication';
import { isRootAccount, type AuthUser } from '../auth/auth-user.js';
import { UsersRepository } from '../auth/users.repository.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

@Controller('account')
export class AccountController {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly signInService: SignInService,
  ) {}

  /** PATCH /api/account/profile: the profile settings. For now only `isPrivate`. The root account can't be made public. */
  @Patch('profile')
  @HttpCode(204)
  async updateProfile(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileDto) {
    if (isRootAccount(user.username) && !body.isPrivate) {
      throw new ForbiddenException('The root account is always private');
    }
    await this.users.updatePrivacy(user.id, body.isPrivate);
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

    await this.users.updatePassword(user.id, newHash);
    await this.signInService.signOutEverywhere(String(user.id));
  }
}
