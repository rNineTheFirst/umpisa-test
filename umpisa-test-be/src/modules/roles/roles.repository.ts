import { Inject, Injectable } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { DB_POOL, type DbPool } from '../database/database.module.js';
import type { Role } from '../auth/auth-user.js';

interface RoleRow extends RowDataPacket {
  role: Role;
  level: number;
}

export type RoleLevels = Record<Role, number>;

/** The roles table: each role's level decides who outranks whom. Levels can change, so they're read each time. */
@Injectable()
export class RolesRepository {
  constructor(@Inject(DB_POOL) private readonly db: DbPool) {}

  async levels(): Promise<RoleLevels> {
    const [rows] = await this.db.execute<RoleRow[]>('SELECT role, level FROM roles');
    return Object.fromEntries(rows.map((row) => [row.role, row.level])) as RoleLevels;
  }
}
