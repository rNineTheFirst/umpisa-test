import type mysql from 'mysql2/promise';
import { DbPool } from './database.module.js';

/** A fake pool and connection that record which one ran each statement. */
function fakes() {
  const log: string[] = [];
  const connection = {
    beginTransaction: vi.fn(async () => log.push('begin')),
    commit: vi.fn(async () => log.push('commit')),
    rollback: vi.fn(async () => log.push('rollback')),
    release: vi.fn(() => log.push('release')),
    execute: vi.fn(async (sql: string) => (log.push(`connection: ${sql}`), [[]])),
    query: vi.fn(async (sql: string) => (log.push(`connection: ${sql}`), [[]])),
  };
  const pool = {
    getConnection: vi.fn(async () => connection),
    execute: vi.fn(async (sql: string) => (log.push(`pool: ${sql}`), [[]])),
    query: vi.fn(async (sql: string) => (log.push(`pool: ${sql}`), [[]])),
    end: vi.fn(),
  };
  return { log, db: new DbPool(pool as unknown as mysql.Pool) };
}

describe('DbPool', () => {
  it('runs statements on the pool outside a transaction', async () => {
    const { log, db } = fakes();
    await db.execute('SELECT 1');
    await db.query('SELECT 2');
    expect(log).toEqual(['pool: SELECT 1', 'pool: SELECT 2']);
  });

  it("runs a transaction's statements on one connection and commits", async () => {
    const { log, db } = fakes();
    const result = await db.transaction(async () => {
      await db.execute('UPDATE a');
      await db.query('INSERT audit');
      return 'done';
    });
    expect(result).toBe('done');
    expect(log).toEqual(['begin', 'connection: UPDATE a', 'connection: INSERT audit', 'commit', 'release']);
  });

  it('rolls back and rethrows when the work fails', async () => {
    const { log, db } = fakes();
    await expect(
      db.transaction(async () => {
        await db.execute('UPDATE a');
        throw new Error('audit failed');
      }),
    ).rejects.toThrow('audit failed');
    expect(log).toEqual(['begin', 'connection: UPDATE a', 'rollback', 'release']);
  });

  it('joins an outer transaction instead of starting another', async () => {
    const { log, db } = fakes();
    await db.transaction(() => db.transaction(() => db.execute('UPDATE a')));
    expect(log).toEqual(['begin', 'connection: UPDATE a', 'commit', 'release']);
  });
});
