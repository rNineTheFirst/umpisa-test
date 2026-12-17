import { Inject, Injectable } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { DB_POOL, type DbPool } from '../database/database.module.js';
import type { Role } from '../auth/auth-user.js';

export const AUDIT_ACTIONS = [
  'auth.login',
  'auth.login_failed',
  'auth.logout',
  'account.profile.update',
  'account.privacy.update',
  'account.password.update',
  'account.avatar.update',
  'account.avatar.delete',
  'account.cover.update',
  'account.cover.delete',
  'users.role.update',
  'post.create',
  'post.update',
  'post.delete',
  'comment.create',
  'comment.update',
  'comment.delete',
  'post_reaction.set',
  'post_reaction.delete',
  'comment_reaction.set',
  'comment_reaction.delete',
  'share.create',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** One entry to write. `actor` is null for a failed login. */
export interface AuditEntry {
  actor: { id: number; role: Role } | null;
  action: AuditAction;
  targetId?: number | null;
  /** `{ before, after }` of the changed fields (never passwords or image bytes); `{ username }` for a failed login. */
  details?: unknown;
}

interface AuditRow extends RowDataPacket {
  id: number;
  created_at: Date;
  actor_username: string | null;
  actor_role: Role | null;
  action: AuditAction;
  target_username: string | null;
  details: unknown;
}

interface CountRow extends RowDataPacket {
  total: number;
}

export interface AuditQuery {
  /** The viewer's role level: they see entries whose actor's role (at the time) is at or below it. */
  viewerLevel: number;
  /** Whether the viewer sees entries with no actor (failed logins): Admin and Root. */
  seesAnonymous: boolean;
  action?: AuditAction;
  /** Part of the actor's username. */
  actor?: string;
  page: number;
  pageSize: number;
}

@Injectable()
export class AuditRepository {
  constructor(@Inject(DB_POOL) private readonly db: DbPool) {}

  async log({ actor, action, targetId = null, details = null }: AuditEntry) {
    await this.db.execute(
      `INSERT INTO audit_logs (created_at, actor_id, actor_role, action, target_id, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        new Date(),
        actor?.id ?? null,
        actor?.role ?? null,
        action,
        targetId,
        details === null ? null : JSON.stringify(details),
      ],
    );
  }

  /** A page of the entries the viewer may see, newest first, and how many there are in all. */
  async list(query: AuditQuery) {
    const where: string[] = [
      '((a.actor_role IS NOT NULL AND r.level <= ?) OR (a.actor_role IS NULL AND ?))',
    ];
    const params: unknown[] = [query.viewerLevel, query.seesAnonymous];
    if (query.action) {
      where.push('a.action = ?');
      params.push(query.action);
    }
    if (query.actor) {
      where.push("actor.username LIKE CONCAT('%', ?, '%')");
      params.push(query.actor);
    }
    const from = `FROM audit_logs a
      LEFT JOIN roles r ON r.role = a.actor_role
      LEFT JOIN users actor ON actor.id = a.actor_id
      LEFT JOIN users target ON target.id = a.target_id
      WHERE ${where.join(' AND ')}`;

    // query(), not execute(): mysql2's prepared statements refuse numbers for LIMIT/OFFSET.
    const [rows] = await this.db.query<AuditRow[]>(
      `SELECT a.id, a.created_at, actor.username AS actor_username, a.actor_role, a.action,
              target.username AS target_username, a.details
       ${from} ORDER BY a.id DESC LIMIT ? OFFSET ?`,
      [...params, query.pageSize, (query.page - 1) * query.pageSize],
    );
    const [[count]] = await this.db.query<CountRow[]>(`SELECT COUNT(*) AS total ${from}`, params);
    return {
      items: rows.map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        actor: row.actor_username,
        actorRole: row.actor_role,
        action: row.action,
        target: row.target_username,
        details: row.details,
      })),
      total: Number(count.total),
    };
  }
}
