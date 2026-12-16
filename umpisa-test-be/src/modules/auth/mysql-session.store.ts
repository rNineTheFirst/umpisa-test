import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type MfaState,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { DB_POOL, type DbPool } from '../database/database.module.js';

interface SessionRow extends RowDataPacket {
  id: string;
  user_id: number;
  created_at: Date;
  expires_at: Date;
  last_active_at: Date;
  mfa: MfaState | null;
  metadata: Record<string, unknown> | null;
}

/**
 * Sessions in the MySQL `sessions` table, following each rule of
 * `@nestjs/authentication`'s `SessionStore`. The package types user ids as
 * strings, so they are converted to and from the numeric `users.id`.
 */
@Injectable()
export class MysqlSessionStore implements SessionStore {
  constructor(
    @Inject(DB_POOL) private readonly db: DbPool,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  async getSession(id: string) {
    const [rows] = await this.db.execute<SessionRow[]>('SELECT * FROM sessions WHERE id = ?', [id]);
    return rows[0] ? toRecord(rows[0]) : undefined;
  }

  async createSession(record: SessionRecord) {
    // Keeps the table bounded: each new session also clears the expired ones.
    await this.db.execute('DELETE FROM sessions WHERE expires_at < ?', [record.createdAt]);
    await this.db.execute(
      `INSERT INTO sessions (id, user_id, created_at, expires_at, last_active_at, mfa, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        Number(record.userId),
        record.createdAt,
        record.expiresAt,
        record.lastActiveAt,
        record.mfa ?? null,
        record.metadata === undefined ? null : JSON.stringify(record.metadata),
      ],
    );
  }

  async touchSession(id: string, lastActiveAt: Date) {
    // One conditional write: only if the session still exists, and only forward.
    await this.db.execute(
      'UPDATE sessions SET last_active_at = ? WHERE id = ? AND last_active_at < ?',
      [lastActiveAt, id, lastActiveAt],
    );
  }

  async deleteSession(id: string) {
    const [result] = await this.db.execute<ResultSetHeader>('DELETE FROM sessions WHERE id = ?', [
      id,
    ]);
    return result.affectedRows > 0;
  }

  async listUserSessions(userId: string) {
    const [rows] = await this.db.execute<SessionRow[]>('SELECT * FROM sessions WHERE user_id = ?', [
      Number(userId),
    ]);
    return rows.map(toRecord);
  }

  async deleteUserSessions(userId: string) {
    await this.db.execute('DELETE FROM sessions WHERE user_id = ?', [Number(userId)]);
  }
}

/** Optional fields come back absent (`undefined`), never `null`, as the contract asks. */
function toRecord(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    userId: String(row.user_id),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    lastActiveAt: row.last_active_at,
    ...(row.mfa ? { mfa: row.mfa } : {}),
    ...(row.metadata ? { metadata: row.metadata } : {}),
  };
}
