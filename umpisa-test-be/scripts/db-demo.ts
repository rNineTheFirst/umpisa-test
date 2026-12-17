// Creates the demo accounts for graders, one per role below Root, NORMAL (no
// forced password change), plus a TEMP one for the temporary-password flow,
// each with its own password from .env:
//   demo_user  (USER, NORMAL)      DB_DEMO_USER_PASSWORD
//   demo_mod   (MODERATOR, NORMAL) DB_DEMO_MOD_PASSWORD
//   demo_admin (ADMIN, NORMAL)     DB_DEMO_ADMIN_PASSWORD
//   demo_temp  (USER, TEMP)        DB_DEMO_TEMP_PASSWORD
// Safe to run again: an existing demo account gets its password, role and
// status reset to these, and its sessions end.
// Needs the tunnel open (npm run db:tunnel) and the tables created (db/schema.sql).
import { PasswordHasher } from '@nestjs/authentication';
import mysql from 'mysql2/promise';

const ACCOUNTS = [
  { username: 'demo_user', role: 'USER', status: 'NORMAL', f_name: 'Demo', l_name: 'User', env: 'DB_DEMO_USER_PASSWORD' },
  { username: 'demo_mod', role: 'MODERATOR', status: 'NORMAL', f_name: 'Demo', l_name: 'Moderator', env: 'DB_DEMO_MOD_PASSWORD' },
  { username: 'demo_admin', role: 'ADMIN', status: 'NORMAL', f_name: 'Demo', l_name: 'Admin', env: 'DB_DEMO_ADMIN_PASSWORD' },
  { username: 'demo_temp', role: 'USER', status: 'TEMP', f_name: 'Demo', l_name: 'Temp', env: 'DB_DEMO_TEMP_PASSWORD' },
] as const;

try {
  process.loadEnvFile(); // reads .env from the folder you run npm in
} catch {
  // no .env: fall back to variables already set in the shell
}

const missing = ACCOUNTS.filter((account) => !process.env[account.env]).map((account) => account.env);
if (missing.length > 0) {
  console.error(`db-demo: set ${missing.join(', ')} in .env`);
  process.exit(1);
}

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
const db = await mysql.createConnection({
  host: DB_HOST,
  port: Number(DB_PORT),
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
});

try {
  const hasher = new PasswordHasher();
  for (const account of ACCOUNTS) {
    const hash = await hasher.hash(process.env[account.env]!);
    const [rows] = await db.execute<mysql.RowDataPacket[]>('SELECT id FROM users WHERE username = ?', [
      account.username,
    ]);
    if (rows.length === 0) {
      await db.execute(
        `INSERT INTO users (username, password, role, user_status, f_name, l_name)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [account.username, hash, account.role, account.status, account.f_name, account.l_name],
      );
      console.log(`db-demo: created "${account.username}" (${account.role}, ${account.status})`);
    } else {
      const id = rows[0].id as number;
      await db.beginTransaction();
      try {
        await db.execute('UPDATE users SET password = ?, role = ?, user_status = ? WHERE id = ?', [
          hash,
          account.role,
          account.status,
          id,
        ]);
        await db.execute('DELETE FROM sessions WHERE user_id = ?', [id]);
        await db.commit();
      } catch (error) {
        await db.rollback();
        throw error;
      }
      console.log(`db-demo: reset "${account.username}" (${account.role}, ${account.status})`);
    }
  }
} finally {
  await db.end();
}
