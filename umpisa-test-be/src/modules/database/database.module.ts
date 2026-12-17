import { AsyncLocalStorage } from 'node:async_hooks';
import { Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import mysql from 'mysql2/promise';

/** Injection token for the database: a mysql2 pool that also runs transactions (DbPool). */
export const DB_POOL = Symbol('DB_POOL');

/**
 * The mysql2 pool, with `transaction()`. Inside a transaction, `execute` and
 * `query` (from any repository, the session store included) run on the
 * transaction's connection, found through AsyncLocalStorage, so a change and
 * its audit entry are saved together or not at all.
 */
export class DbPool {
  private readonly current = new AsyncLocalStorage<mysql.PoolConnection>();

  constructor(private readonly pool: mysql.Pool) {}

  private get target(): mysql.Pool | mysql.PoolConnection {
    return this.current.getStore() ?? this.pool;
  }

  readonly execute = ((...args: Parameters<mysql.Pool['execute']>) =>
    (this.target.execute as (...a: unknown[]) => unknown)(...args)) as mysql.Pool['execute'];

  readonly query = ((...args: Parameters<mysql.Pool['query']>) =>
    (this.target.query as (...a: unknown[]) => unknown)(...args)) as mysql.Pool['query'];

  /** Runs `work` in one transaction: committed if it resolves, rolled back if it throws. Nested calls join the outer one. */
  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.current.getStore()) return work();
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await this.current.run(connection, work);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  end() {
    return this.pool.end();
  }
}

@Module({
  providers: [
    {
      provide: DB_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new DbPool(
          mysql.createPool({
            host: config.getOrThrow<string>('DB_HOST'),
            port: Number(config.getOrThrow<string>('DB_PORT')),
            user: config.getOrThrow<string>('DB_USER'),
            password: config.getOrThrow<string>('DB_PASSWORD'),
            database: config.getOrThrow<string>('DB_NAME'),
            // DATETIME columns hold UTC, whatever time zone the API runs in
            // (a developer's machine and a Docker container differ).
            timezone: 'Z',
          }),
        ),
    },
  ],
  exports: [DB_POOL],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB_POOL) private readonly db: DbPool) {}

  async onApplicationShutdown() {
    await this.db.end();
  }
}
