import { Inject, Injectable } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { DB_POOL, type DbPool } from '../database/database.module.js';
import { ROOT_USERNAME, type NameFormat, type Role, type UserStatus } from '../auth/auth-user.js';
import type { Reaction } from './content-permissions.js';

/** The author columns every post and comment query selects (prefixed `author_`). */
const AUTHOR_COLUMNS = `u.id AS author_id, u.username AS author_username, u.f_name AS author_f_name,
  u.m_name AS author_m_name, u.l_name AS author_l_name, u.name_format AS author_name_format,
  u.role AS author_role, u.user_status AS author_status, u.is_private AS author_is_private,
  u.profile_media IS NOT NULL AS author_has_avatar`;

export interface AuthorFields {
  author_id: number;
  author_username: string;
  author_f_name: string;
  author_m_name: string | null;
  author_l_name: string;
  author_name_format: NameFormat;
  author_role: Role;
  author_status: UserStatus;
  author_is_private: number;
  author_has_avatar: number;
}

export interface FeedRow extends RowDataPacket, AuthorFields {
  id: number;
  title: string;
  excerpt: string;
  created_at: Date;
  updated_at: Date | null;
  reactions: number;
  comments: number;
  copies: number;
  visits: number;
}

export interface PostRow extends RowDataPacket, AuthorFields {
  id: number;
  title: string;
  body: string;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
}

export interface CommentRow extends RowDataPacket, AuthorFields {
  id: number;
  post_id: number;
  body: string;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
}

export interface UserCommentRow extends RowDataPacket {
  id: number;
  body: string;
  created_at: Date;
  updated_at: Date | null;
  post_id: number;
  post_title: string;
}

export interface UserReactionRow extends RowDataPacket {
  kind: 'post' | 'comment';
  reaction: Reaction;
  created_at: Date;
  post_id: number;
  post_title: string;
  comment_id: number | null;
}

export interface ReactorRow extends RowDataPacket {
  user_id: number;
  username: string;
  f_name: string;
  m_name: string | null;
  l_name: string;
  name_format: NameFormat;
  role: Role;
  reaction: Reaction;
}

/** Reactions live in two tables with the same shape. Never built from request input. */
const REACTION_TABLES = {
  post: { table: 'post_reactions', key: 'post_id' },
  comment: { table: 'comment_reactions', key: 'comment_id' },
} as const;
export type ReactionTarget = keyof typeof REACTION_TABLES;

export interface TrendWeights {
  likes: number;
  comments: number;
  shares: number;
  gravity: number;
}

interface CountRow extends RowDataPacket {
  total: number;
}

@Injectable()
export class PostsRepository {
  constructor(@Inject(DB_POOL) private readonly db: DbPool) {}

  /**
   * A page of the feed: posts not deleted, by authors not DELETED, created at or
   * before `asOf` so the pages stay stable while scrolling. Private authors'
   * posts (and the root account's) only when `includePrivate` (a logged-in viewer). Trending:
   * (reactions * likes + comments * comments + (copies + visits) * shares) / (age_hours + 2) ^ gravity,
   * with the age measured at `asOf`.
   */
  async feed(
    sort: 'newest' | 'trending',
    includePrivate: boolean,
    asOf: Date,
    offset: number,
    limit: number,
    w: TrendWeights,
    /** Only this author's posts (a profile's Posts tab). */
    authorId?: number,
  ) {
    const base = `SELECT p.id, p.title, LEFT(p.body, 500) AS excerpt, p.created_at, p.updated_at, ${AUTHOR_COLUMNS},
        (SELECT COUNT(*) FROM post_reactions r WHERE r.post_id = p.id) AS reactions,
        (SELECT COUNT(*) FROM comments c JOIN users cu ON cu.id = c.author_id
          WHERE c.post_id = p.id AND c.deleted_at IS NULL AND cu.user_status <> 'DELETED') AS comments,
        (SELECT COUNT(*) FROM shares s WHERE s.post_id = p.id) AS copies,
        (SELECT COUNT(*) FROM share_visits v JOIN shares sv ON sv.token = v.token WHERE sv.post_id = p.id) AS visits
      FROM posts p JOIN users u ON u.id = p.author_id
      WHERE p.deleted_at IS NULL AND u.user_status <> 'DELETED'
        AND (? OR (u.is_private = FALSE AND u.username <> ?)) AND p.created_at <= ?
        ${authorId === undefined ? '' : 'AND p.author_id = ?'}`;
    const order = sort === 'trending' ? 'score DESC, t.id DESC' : 't.created_at DESC, t.id DESC';
    // query(), not execute(): mysql2's prepared statements refuse numbers for LIMIT/OFFSET.
    const [rows] = await this.db.query<FeedRow[]>(
      `SELECT t.*, (t.reactions * ? + t.comments * ? + (t.copies + t.visits) * ?)
          / POW(TIMESTAMPDIFF(MICROSECOND, t.created_at, ?) / 3600000000 + 2, ?) AS score
       FROM (${base}) t ORDER BY ${order} LIMIT ? OFFSET ?`,
      [
        w.likes, w.comments, w.shares, asOf, w.gravity,
        includePrivate, ROOT_USERNAME, asOf, ...(authorId === undefined ? [] : [authorId]),
        limit, offset,
      ],
    );
    return rows;
  }

  /**
   * A user's comments, newest first: not deleted, on posts that aren't deleted,
   * by authors not DELETED, and (unless `includePrivate`) not by private authors.
   */
  async userComments(userId: number, includePrivate: boolean, offset: number, limit: number) {
    const [rows] = await this.db.query<UserCommentRow[]>(
      `SELECT c.id, c.body, c.created_at, c.updated_at, p.id AS post_id, p.title AS post_title
       FROM comments c JOIN posts p ON p.id = c.post_id JOIN users pu ON pu.id = p.author_id
       WHERE c.author_id = ? AND c.deleted_at IS NULL AND p.deleted_at IS NULL
         AND pu.user_status <> 'DELETED' AND (? OR (pu.is_private = FALSE AND pu.username <> ?))
       ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`,
      [userId, includePrivate, ROOT_USERNAME, limit, offset],
    );
    return rows;
  }

  /**
   * A user's reactions on posts and on comments, newest first, under the same
   * rules as `userComments` (the comment, its post and the post's author).
   */
  async userReactions(userId: number, includePrivate: boolean, offset: number, limit: number) {
    const visible = `p.deleted_at IS NULL AND pu.user_status <> 'DELETED'
      AND (? OR (pu.is_private = FALSE AND pu.username <> ?))`;
    const [rows] = await this.db.query<UserReactionRow[]>(
      `SELECT * FROM (
         SELECT 'post' AS kind, r.reaction, r.created_at, p.id AS post_id, p.title AS post_title, NULL AS comment_id
         FROM post_reactions r JOIN posts p ON p.id = r.post_id JOIN users pu ON pu.id = p.author_id
         WHERE r.user_id = ? AND ${visible}
         UNION ALL
         SELECT 'comment' AS kind, r.reaction, r.created_at, p.id AS post_id, p.title AS post_title, c.id AS comment_id
         FROM comment_reactions r JOIN comments c ON c.id = r.comment_id
           JOIN posts p ON p.id = c.post_id JOIN users pu ON pu.id = p.author_id
         WHERE r.user_id = ? AND c.deleted_at IS NULL AND ${visible}
       ) t ORDER BY t.created_at DESC LIMIT ? OFFSET ?`,
      [userId, includePrivate, ROOT_USERNAME, userId, includePrivate, ROOT_USERNAME, limit, offset],
    );
    return rows;
  }

  /** A post with its author, deleted or not (the caller decides). */
  async findPost(id: number) {
    const [rows] = await this.db.execute<PostRow[]>(
      `SELECT p.id, p.title, p.body, p.created_at, p.updated_at, p.deleted_at, ${AUTHOR_COLUMNS}
       FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?`,
      [id],
    );
    return rows[0];
  }

  async createPost(authorId: number, title: string, body: string) {
    const [result] = await this.db.execute<ResultSetHeader>(
      'INSERT INTO posts (author_id, title, body, created_at) VALUES (?, ?, ?, ?)',
      [authorId, title, body, new Date()],
    );
    return result.insertId;
  }

  async updatePost(id: number, fields: { title?: string; body?: string }) {
    const sets = Object.entries(fields).filter(([, value]) => value !== undefined);
    await this.db.execute(
      `UPDATE posts SET ${sets.map(([key]) => `${key === 'title' ? 'title' : 'body'} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
      [...sets.map(([, value]) => value), new Date(), id],
    );
  }

  async softDeletePost(id: number) {
    await this.db.execute('UPDATE posts SET deleted_at = ? WHERE id = ?', [new Date(), id]);
  }

  /** Comments (not deleted, author not DELETED) and shares of a post. */
  async postCounts(postId: number) {
    const [[row]] = await this.db.execute<(RowDataPacket & { comments: number; copies: number; visits: number })[]>(
      `SELECT
         (SELECT COUNT(*) FROM comments c JOIN users u ON u.id = c.author_id
           WHERE c.post_id = ? AND c.deleted_at IS NULL AND u.user_status <> 'DELETED') AS comments,
         (SELECT COUNT(*) FROM shares s WHERE s.post_id = ?) AS copies,
         (SELECT COUNT(*) FROM share_visits v JOIN shares s ON s.token = v.token WHERE s.post_id = ?) AS visits`,
      [postId, postId, postId],
    );
    return { comments: Number(row.comments), shares: Number(row.copies) + Number(row.visits) };
  }

  /** A page of a post's comments, oldest first (not deleted, author not DELETED), and how many there are. */
  async listComments(postId: number, offset: number, limit: number) {
    const where = `FROM comments c JOIN users u ON u.id = c.author_id
      WHERE c.post_id = ? AND c.deleted_at IS NULL AND u.user_status <> 'DELETED'`;
    const [rows] = await this.db.query<CommentRow[]>(
      `SELECT c.id, c.post_id, c.body, c.created_at, c.updated_at, c.deleted_at, ${AUTHOR_COLUMNS}
       ${where} ORDER BY c.created_at, c.id LIMIT ? OFFSET ?`,
      [postId, limit, offset],
    );
    const [[count]] = await this.db.query<CountRow[]>(`SELECT COUNT(*) AS total ${where}`, [postId]);
    return { rows, total: Number(count.total) };
  }

  async findComment(id: number) {
    const [rows] = await this.db.execute<CommentRow[]>(
      `SELECT c.id, c.post_id, c.body, c.created_at, c.updated_at, c.deleted_at, ${AUTHOR_COLUMNS}
       FROM comments c JOIN users u ON u.id = c.author_id WHERE c.id = ?`,
      [id],
    );
    return rows[0];
  }

  async createComment(postId: number, authorId: number, body: string) {
    const [result] = await this.db.execute<ResultSetHeader>(
      'INSERT INTO comments (post_id, author_id, body, created_at) VALUES (?, ?, ?, ?)',
      [postId, authorId, body, new Date()],
    );
    return result.insertId;
  }

  async updateComment(id: number, body: string) {
    await this.db.execute('UPDATE comments SET body = ?, updated_at = ? WHERE id = ?', [body, new Date(), id]);
  }

  async softDeleteComment(id: number) {
    await this.db.execute('UPDATE comments SET deleted_at = ? WHERE id = ?', [new Date(), id]);
  }

  /** Reaction counts by kind, per target id (reactors who are DELETED included, like the feed's totals). */
  async reactionCounts(target: ReactionTarget, ids: number[]) {
    const counts = new Map<number, Partial<Record<Reaction, number>>>();
    if (ids.length === 0) return counts;
    const { table, key } = REACTION_TABLES[target];
    const [rows] = await this.db.query<(RowDataPacket & { id: number; reaction: Reaction; total: number })[]>(
      `SELECT ${key} AS id, reaction, COUNT(*) AS total FROM ${table} WHERE ${key} IN (?) GROUP BY ${key}, reaction`,
      [ids],
    );
    for (const row of rows) {
      counts.set(row.id, { ...counts.get(row.id), [row.reaction]: Number(row.total) });
    }
    return counts;
  }

  /** The viewer's own reaction per target id. */
  async myReactions(target: ReactionTarget, ids: number[], userId: number) {
    const mine = new Map<number, Reaction>();
    if (ids.length === 0) return mine;
    const { table, key } = REACTION_TABLES[target];
    const [rows] = await this.db.query<(RowDataPacket & { id: number; reaction: Reaction })[]>(
      `SELECT ${key} AS id, reaction FROM ${table} WHERE ${key} IN (?) AND user_id = ?`,
      [ids, userId],
    );
    for (const row of rows) mine.set(row.id, row.reaction);
    return mine;
  }

  async findReaction(target: ReactionTarget, id: number, userId: number) {
    const { table, key } = REACTION_TABLES[target];
    const [rows] = await this.db.execute<(RowDataPacket & { reaction: Reaction })[]>(
      `SELECT reaction FROM ${table} WHERE ${key} = ? AND user_id = ?`,
      [id, userId],
    );
    return rows[0]?.reaction ?? null;
  }

  /** Sets (or changes) a user's reaction. */
  async setReaction(target: ReactionTarget, id: number, userId: number, reaction: Reaction) {
    const { table, key } = REACTION_TABLES[target];
    await this.db.execute(
      `INSERT INTO ${table} (${key}, user_id, reaction, created_at) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE reaction = VALUES(reaction), created_at = VALUES(created_at)`,
      [id, userId, reaction, new Date()],
    );
  }

  async removeReaction(target: ReactionTarget, id: number, userId: number) {
    const { table, key } = REACTION_TABLES[target];
    await this.db.execute(`DELETE FROM ${table} WHERE ${key} = ? AND user_id = ?`, [id, userId]);
  }

  /** Who reacted, oldest first. */
  async listReactors(target: ReactionTarget, id: number) {
    const { table, key } = REACTION_TABLES[target];
    const [rows] = await this.db.execute<ReactorRow[]>(
      `SELECT r.user_id, u.username, u.f_name, u.m_name, u.l_name, u.name_format, u.role, r.reaction
       FROM ${table} r JOIN users u ON u.id = r.user_id WHERE r.${key} = ? ORDER BY r.created_at`,
      [id],
    );
    return rows;
  }

  async createShare(token: string, postId: number, sharerId: number | null) {
    await this.db.execute('INSERT INTO shares (token, post_id, sharer_id, created_at) VALUES (?, ?, ?, ?)', [
      token,
      postId,
      sharerId,
      new Date(),
    ]);
  }

  /** The post a share token belongs to. */
  async findShare(token: string) {
    const [rows] = await this.db.execute<(RowDataPacket & { post_id: number })[]>(
      'SELECT post_id FROM shares WHERE token = ?',
      [token],
    );
    return rows[0];
  }

  async addShareVisit(token: string) {
    await this.db.execute('INSERT INTO share_visits (token, visited_at) VALUES (?, ?)', [token, new Date()]);
  }
}
