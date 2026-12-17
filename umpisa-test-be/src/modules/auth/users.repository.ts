import { Inject, Injectable } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { DB_POOL, type DbPool } from '../database/database.module.js';
import type { AuthUser, NameFormat, Role, UserStatus } from './auth-user.js';

export type { NameFormat };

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
  name_format: NameFormat;
  bio: string | null;
  is_private: number; // MySQL BOOLEAN comes back as 0 or 1
  has_avatar: number; // 0 or 1
  has_cover: number; // 0 or 1
}

/** A user as their profile page needs them: no password hash, no image bytes. */
export interface ProfileRow extends RowDataPacket {
  id: number;
  username: string;
  role: Role;
  user_status: UserStatus;
  f_name: string;
  m_name: string | null;
  l_name: string;
  name_format: NameFormat;
  bio: string | null;
  is_private: number; // MySQL BOOLEAN comes back as 0 or 1
  has_avatar: number; // 0 or 1
  has_cover: number; // 0 or 1
}

/** One of a user's images, with what's needed to decide who may see it. */
export interface MediaRow extends RowDataPacket {
  username: string;
  user_status: UserStatus;
  is_private: number;
  data: Buffer | null;
  type: string | null;
}

/** The image columns, by kind. Never built from request input. */
const MEDIA_COLUMNS = {
  avatar: { data: 'profile_media', type: 'profile_media_type' },
  cover: { data: 'cover_media', type: 'cover_media_type' },
} as const;

export type MediaKind = keyof typeof MEDIA_COLUMNS;

/** The profile fields Settings edits, by column. */
export interface ProfileFields {
  f_name?: string;
  m_name?: string | null;
  l_name?: string;
  bio?: string | null;
  name_format?: NameFormat;
  is_private?: boolean;
}

/** The columns `updateProfile` may set. Never built from request input. */
const PROFILE_COLUMNS = ['f_name', 'm_name', 'l_name', 'bio', 'name_format', 'is_private'] as const;

/** A row of the dashboard's Users list. */
export interface UserListRow extends RowDataPacket {
  id: number;
  username: string;
  f_name: string;
  m_name: string | null;
  l_name: string;
  name_format: NameFormat;
  role: Role;
  user_status: UserStatus;
}

interface CountRow extends RowDataPacket {
  total: number;
}

/** Queries on the users table, shared by the auth, account and users modules. */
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
      `SELECT id, username, role, user_status, f_name, m_name, l_name, name_format, bio, is_private,
              profile_media IS NOT NULL AS has_avatar, cover_media IS NOT NULL AS has_cover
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
      name_format: row.name_format,
      bio: row.bio,
      is_private: Boolean(row.is_private),
      has_avatar: Boolean(row.has_avatar),
      has_cover: Boolean(row.has_cover),
    };
  }

  /** A profile by username, with whether each image is set. */
  async findProfileByUsername(username: string) {
    const [rows] = await this.db.execute<ProfileRow[]>(
      `SELECT id, username, role, user_status, f_name, m_name, l_name, name_format, bio, is_private,
              profile_media IS NOT NULL AS has_avatar, cover_media IS NOT NULL AS has_cover
       FROM users WHERE username = ?`,
      [username],
    );
    return rows[0];
  }

  /** One image (avatar or cover) and its MIME type, by username. */
  async findMedia(username: string, kind: MediaKind) {
    const { data, type } = MEDIA_COLUMNS[kind];
    const [rows] = await this.db.execute<MediaRow[]>(
      `SELECT username, user_status, is_private, ${data} AS data, ${type} AS type FROM users WHERE username = ?`,
      [username],
    );
    return rows[0];
  }

  /** Saves the given profile fields; the others are left as they are. */
  async updateProfile(id: number, fields: ProfileFields) {
    const columns = PROFILE_COLUMNS.filter((column) => fields[column] !== undefined);
    if (columns.length === 0) return;
    await this.db.execute(
      `UPDATE users SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`,
      [...columns.map((column) => fields[column] ?? null), id],
    );
  }

  /** The MIME type of a user's image, or null when it isn't set. */
  async findMediaType(id: number, kind: MediaKind) {
    const { type } = MEDIA_COLUMNS[kind];
    const [rows] = await this.db.execute<(RowDataPacket & { type: string | null })[]>(
      `SELECT ${type} AS type FROM users WHERE id = ?`,
      [id],
    );
    return rows[0]?.type ?? null;
  }

  /** Saves an image (avatar or cover) and its MIME type; `null` removes it. */
  async setMedia(id: number, kind: MediaKind, image: { data: Buffer; type: string } | null) {
    const { data, type } = MEDIA_COLUMNS[kind];
    await this.db.execute(`UPDATE users SET ${data} = ?, ${type} = ? WHERE id = ?`, [
      image?.data ?? null,
      image?.type ?? null,
      id,
    ]);
  }

  /**
   * A page of all users (DELETED included), by username, and how many match.
   * `search` matches part of the username or any name, case-insensitively.
   */
  async list(search: string | undefined, page: number, pageSize: number) {
    const where = search
      ? `WHERE username LIKE CONCAT('%', ?, '%') OR f_name LIKE CONCAT('%', ?, '%')
           OR m_name LIKE CONCAT('%', ?, '%') OR l_name LIKE CONCAT('%', ?, '%')`
      : '';
    const params = search ? [search, search, search, search] : [];
    // query(), not execute(): mysql2's prepared statements refuse numbers for LIMIT/OFFSET.
    const [rows] = await this.db.query<UserListRow[]>(
      `SELECT id, username, f_name, m_name, l_name, name_format, role, user_status
       FROM users ${where} ORDER BY username LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const [[count]] = await this.db.query<CountRow[]>(
      `SELECT COUNT(*) AS total FROM users ${where}`,
      params,
    );
    return { rows, total: Number(count.total) };
  }

  /** The user's role and username, by id (any status). */
  async findRole(id: number) {
    const [rows] = await this.db.execute<
      (RowDataPacket & { id: number; username: string; role: Role })[]
    >('SELECT id, username, role FROM users WHERE id = ?', [id]);
    return rows[0];
  }

  async updateRole(id: number, role: Role) {
    await this.db.execute('UPDATE users SET role = ? WHERE id = ?', [role, id]);
  }

  /** Saves a new password hash and marks the account NORMAL (no longer TEMP). */
  async updatePassword(id: number, hash: string) {
    await this.db.execute("UPDATE users SET password = ?, user_status = 'NORMAL' WHERE id = ?", [
      hash,
      id,
    ]);
  }
}
