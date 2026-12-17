import { UnauthorizedException } from '@nestjs/common';
import type { PasswordHasher, SignInService } from '@nestjs/authentication';
import type { AuditRepository } from '../audit/audit.repository.js';
import type { DbPool } from '../database/database.module.js';
import { as, makeAudit, makeDb, makeUser } from '../../../test/unit-helpers.js';
import { AuthController } from './auth.controller.js';
import type { UsersRepository } from './users.repository.js';

function setup() {
  const users = { findCredentialsByUsername: vi.fn() };
  const hasher = { verify: vi.fn(async () => true) };
  const signIn = { signIn: vi.fn(), signOut: vi.fn() };
  const audit = makeAudit();
  const db = makeDb();
  const controller = new AuthController(
    as<UsersRepository>(users),
    as<PasswordHasher>(hasher),
    as<SignInService>(signIn),
    as<AuditRepository>(audit),
    as<DbPool>(db),
  );
  return { controller, users, hasher, signIn, audit, db };
}

const found = { id: 3, username: 'ann', password: 'hash', role: 'MODERATOR', user_status: 'NORMAL' };

describe('AuthController.login', () => {
  it('signs in and logs the login in one transaction, returning no password hash', async () => {
    const { controller, users, signIn, audit, db } = setup();
    users.findCredentialsByUsername.mockResolvedValue(found);
    const result = await controller.login({ username: 'ann', password: 'pw' });
    expect(result).toEqual({ id: 3, username: 'ann', role: 'MODERATOR', user_status: 'NORMAL' });
    expect(signIn.signIn).toHaveBeenCalledWith('3', { method: 'password' });
    expect(audit.log).toHaveBeenCalledWith({ actor: { id: 3, role: 'MODERATOR' }, action: 'auth.login', targetId: 3 });
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('gives the same 401 for an unknown user, a wrong password and a DELETED account, and logs each as failed', async () => {
    const { controller, users, hasher, signIn, audit } = setup();
    users.findCredentialsByUsername.mockResolvedValueOnce(undefined);
    await expect(controller.login({ username: 'ghost', password: 'pw' })).rejects.toThrow('Invalid username or password');
    users.findCredentialsByUsername.mockResolvedValueOnce(found);
    hasher.verify.mockResolvedValueOnce(false);
    await expect(controller.login({ username: 'ann', password: 'bad' })).rejects.toBeInstanceOf(UnauthorizedException);
    users.findCredentialsByUsername.mockResolvedValueOnce({ ...found, user_status: 'DELETED' });
    await expect(controller.login({ username: 'ann', password: 'pw' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signIn.signIn).not.toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledTimes(3);
    expect(audit.log).toHaveBeenLastCalledWith({ actor: null, action: 'auth.login_failed', details: { username: 'ann' } });
  });

  it('still verifies a password for an unknown username, so timing does not reveal which exist', async () => {
    const { controller, users, hasher } = setup();
    users.findCredentialsByUsername.mockResolvedValue(undefined);
    await expect(controller.login({ username: 'ghost', password: 'pw' })).rejects.toThrow();
    expect(hasher.verify).toHaveBeenCalledWith('pw', undefined);
  });
});

describe('AuthController.logout and me', () => {
  it('logout ends the session and logs it', async () => {
    const { controller, signIn, audit } = setup();
    await controller.logout(makeUser({ id: 8, role: 'ADMIN' }));
    expect(signIn.signOut).toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith({ actor: { id: 8, role: 'ADMIN' }, action: 'auth.logout', targetId: 8 });
  });

  it('me returns the user without anything extra', () => {
    const { controller } = setup();
    const user = makeUser({ bio: 'hi' });
    expect(controller.me(user)).toEqual(user);
  });
});
