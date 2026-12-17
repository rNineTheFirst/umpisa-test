// Creates the Root account (role ROOT, status TEMP, private) with the temporary password in
// DB_ROOT_TEMP_PASSWORD. If Root already exists, asks before resetting it
// (password, status and private) and ending all of its sessions.
// The root account is always private; the API also enforces that.
// Needs the tunnel open (npm run db:tunnel) and the tables created (db/schema.sql).
import { createInterface } from 'node:readline/promises';
import { PasswordHasher } from '@nestjs/authentication';
import mysql from 'mysql2/promise';

const ROOT = { username: 'root', f_name: 'Admin', l_name: 'Root', role: 'ROOT' };

try {
  process.loadEnvFile(); // reads .env from the folder you run npm in
} catch {
  // no .env: fall back to variables already set in the shell
}

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_ROOT_TEMP_PASSWORD } = process.env;
if (!DB_ROOT_TEMP_PASSWORD) {
  console.error('db-root: set DB_ROOT_TEMP_PASSWORD in .env');
  process.exit(1);
}

const db = await mysql.createConnection({
  host: DB_HOST,
  port: Number(DB_PORT),
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
});

try {
  const hash = await new PasswordHasher().hash(DB_ROOT_TEMP_PASSWORD);
  const [rows] = await db.execute<mysql.RowDataPacket[]>(
    'SELECT id FROM users WHERE username = ?',
    [ROOT.username],
  );

  if (rows.length === 0) {
    await db.execute(
      `INSERT INTO users (username, password, role, user_status, f_name, l_name, is_private)
       VALUES (?, ?, ?, 'TEMP', ?, ?, TRUE)`,
      [ROOT.username, hash, ROOT.role, ROOT.f_name, ROOT.l_name],
    );
    console.log(`db-root: created "${ROOT.username}" with the temporary password from .env`);
  } else {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(
      `db-root: "${ROOT.username}" already exists. Reset its password to DB_ROOT_TEMP_PASSWORD, its status to TEMP and make it private? (y/N) `,
    );
    rl.close();

    if (answer.trim().toLowerCase() === 'y') {
      const rootId = rows[0].id as number;
      await db.beginTransaction();
      try {
        await db.execute(
          "UPDATE users SET password = ?, user_status = 'TEMP', is_private = TRUE WHERE id = ?",
          [hash, rootId],
        );
        await db.execute('DELETE FROM sessions WHERE user_id = ?', [rootId]);
        await db.commit();
      } catch (error) {
        await db.rollback();
        throw error;
      }
      console.log(`db-root: reset "${ROOT.username}" and ended all of its sessions`);
    } else {
      console.log('db-root: stopped, nothing changed');
    }
  }
} finally {
  await db.end();
}
