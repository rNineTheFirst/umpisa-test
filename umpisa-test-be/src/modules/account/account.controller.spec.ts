import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { PasswordHasher, SignInService } from '@nestjs/authentication';
import type { AuditRepository } from '../audit/audit.repository.js';
import type { UsersRepository } from '../auth/users.repository.js';
import type { DbPool } from '../database/database.module.js';
import { as, makeAudit, makeDb, makeUser } from '../../../test/unit-helpers.js';
import { AccountController } from './account.controller.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

function setup() {
  const users = {
    updateProfile: vi.fn(),
    findMediaType: vi.fn(async (): Promise<string | null> => null),
    setMedia: vi.fn(),
    findPasswordHash: vi.fn(async () => 'stored-hash'),
    updatePassword: vi.fn(),
  };
  const hasher = { verify: vi.fn(async () => true), hash: vi.fn(async () => 'new-hash') };
  const signIn = { signOutEverywhere: vi.fn() };
  const audit = makeAudit();
  const db = makeDb();
  const controller = new AccountController(
    as<UsersRepository>(users),
    as<PasswordHasher>(hasher),
    as<SignInService>(signIn),
    as<AuditRepository>(audit),
    as<DbPool>(db),
  );
  return { controller, users, hasher, signIn, audit, db };
}

const file = (buffer: Buffer) => as<Express.Multer.File>({ buffer });

describe('AccountController.updateProfile', () => {
  it('trims names, saves an empty middle name and bio as NULL, and logs only what changed', async () => {
    const { controller, users, audit, db } = setup();
    const user = makeUser({ f_name: 'Ann', l_name: 'Lee', bio: 'old' });
    await controller.updateProfile(user, { fName: '  Ann ', mName: '  ', lName: 'Smith', bio: '' });
    expect(users.updateProfile).toHaveBeenCalledWith(user.id, {
      f_name: 'Ann',
      m_name: null,
      l_name: 'Smith',
      bio: null,
    });
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'account.profile.update',
        details: { before: { l_name: 'Lee', bio: 'old' }, after: { l_name: 'Smith', bio: null } },
      }),
    );
  });

  it('logs a privacy change as its own entry', async () => {
    const { controller, audit } = setup();
    await controller.updateProfile(makeUser(), { isPrivate: true });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'account.privacy.update',
        details: { before: { is_private: false }, after: { is_private: true } },
      }),
    );
  });

  it('saves and logs nothing when nothing actually changes', async () => {
    const { controller, users, audit } = setup();
    await controller.updateProfile(makeUser({ f_name: 'Ann' }), { fName: 'Ann', isPrivate: false });
    expect(users.updateProfile).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('refuses an empty body, a blank first or last name, TEMP accounts, and making root public', async () => {
    const { controller } = setup();
    await expect(controller.updateProfile(makeUser(), {})).rejects.toThrow('Nothing to update');
    await expect(controller.updateProfile(makeUser(), { fName: '   ' })).rejects.toThrow('First name is required');
    await expect(controller.updateProfile(makeUser(), { lName: '' })).rejects.toThrow('Last name is required');
    await expect(controller.updateProfile(makeUser({ user_status: 'TEMP' }), { bio: 'x' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      controller.updateProfile(makeUser({ username: 'root', role: 'ROOT' }), { isPrivate: false }),
    ).rejects.toThrow('The root account is always private');
  });
});

describe('AccountController images', () => {
  it('stores the type read from the bytes, not the file name, and logs before/after', async () => {
    const { controller, users, audit } = setup();
    users.findMediaType.mockResolvedValue('image/jpeg');
    await controller.uploadAvatar(makeUser(), file(PNG));
    expect(users.setMedia).toHaveBeenCalledWith(1, 'avatar', { data: PNG, type: 'image/png' });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'account.avatar.update',
        details: { before: { type: 'image/jpeg' }, after: { type: 'image/png' } },
      }),
    );
  });

  it('refuses no file and files that are not PNG, JPEG, WebP or GIF', async () => {
    const { controller, users } = setup();
    await expect(controller.uploadCover(makeUser(), undefined)).rejects.toThrow('No file uploaded');
    await expect(controller.uploadCover(makeUser(), file(Buffer.from('<svg/>')))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(users.setMedia).not.toHaveBeenCalled();
  });

  it('removing an image that is not set does nothing and logs nothing', async () => {
    const { controller, users, audit } = setup();
    await controller.removeCover(makeUser());
    expect(users.setMedia).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });
});

describe('AccountController.changePassword', () => {
  const body = { currentPassword: 'old-password', newPassword: 'new-password' };

  it('saves the new hash, ends every session and logs it, in one transaction', async () => {
    const { controller, users, signIn, audit, db } = setup();
    await controller.changePassword(makeUser({ id: 4 }), body);
    expect(users.updatePassword).toHaveBeenCalledWith(4, 'new-hash');
    expect(signIn.signOutEverywhere).toHaveBeenCalledWith('4');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'account.password.update' }));
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('is open to TEMP accounts (that is how they leave TEMP)', async () => {
    const { controller, users } = setup();
    await controller.changePassword(makeUser({ user_status: 'TEMP' }), body);
    expect(users.updatePassword).toHaveBeenCalled();
  });

  it('refuses a wrong current password (403) and the same password again (400)', async () => {
    const { controller, hasher, users } = setup();
    hasher.verify.mockResolvedValueOnce(false);
    await expect(controller.changePassword(makeUser(), body)).rejects.toThrow('Current password is incorrect');
    await expect(
      controller.changePassword(makeUser(), { currentPassword: 'same-pass', newPassword: 'same-pass' }),
    ).rejects.toThrow('must be different');
    expect(users.updatePassword).not.toHaveBeenCalled();
  });

  it('turns the hasher refusing a too-long password into a 400', async () => {
    const { controller, hasher } = setup();
    hasher.hash.mockRejectedValueOnce(new RangeError('too long'));
    await expect(controller.changePassword(makeUser(), body)).rejects.toThrow('New password is too long');
  });
});
