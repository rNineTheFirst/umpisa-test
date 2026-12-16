import { Inject, Injectable } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { DB_POOL, type DbPool } from '../database/database.module.js';
import type { AuthUser, Role, UserStatus } from './auth-user.js';

interface CredentialsRow extends RowDataPacket {
  id: number;
  username: string;
  password: string;
  role: Role;
  user_status: UserStatus;
}

interface UserRow extends RowDataPacket {
  id: number;
  username: string;
  role: Role;
  user_status: UserStatus;
  f_name: string;
  m_name: string | null;
  l_name: string;
  bio: string | null;
  is_private: number; // MySQL BOOLEAN comes back as 0 or 1
}

/** Queries on the users table, shared by the auth and account modules. */
@Injectable()
export class UsersRepository {
  constructor(@Inject(DB_POOL) private readonly db: DbPool) {}

  /** What login needs: the password hash and status, by username. */
  async findCredentialsByUsername(username: string) {
    const [rows] = await this.db.execute<CredentialsRow[]>(
      'SELECT id, username, password, role, user_status FROM users WHERE username = ?',
      [username],
    );
    return rows[0];
  }

  /** The stored password hash, by id. */
  async findPasswordHash(id: number) {
    const [rows] = await this.db.execute<CredentialsRow[]>(
      'SELECT password FROM users WHERE id = ?',
      [id],
    );
    return rows[0]?.password;
  }

  /** The user without the password hash, by id. */
  async findById(id: number): Promise<AuthUser | undefined> {
    const [rows] = await this.db.execute<UserRow[]>(
      `SELECT id, username, role, user_status, f_name, m_name, l_name, bio, is_private
       FROM users WHERE id = ?`,
      [id],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      id: row.id,
      username: row.username,
      role: row.role,
      user_status: row.user_status,
      f_name: row.f_name,
      m_name: row.m_name,
      l_name: row.l_name,
      bio: row.bio,
      is_private: Boolean(row.is_private),
    };
  }

  /** Saves a new password hash and marks the account NORMAL (no longer TEMP). */
  async updatePassword(id: number, hash: string) {
    await this.db.execute("UPDATE users SET password = ?, user_status = 'NORMAL' WHERE id = ?", [
      hash,
      id,
    ]);
  }
}
