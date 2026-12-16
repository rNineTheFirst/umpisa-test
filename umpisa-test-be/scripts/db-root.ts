// Creates the Root account (role_level 15) with the temporary password in
// ROOT_TEMP_PASSWORD. If Root already exists, asks before resetting it
// (password and status) and ending all of its sessions.
// Needs the tunnel open (npm run db:tunnel) and the tables created (db/schema.sql).
import { createInterface } from 'node:readline/promises';
import { PasswordHasher } from '@nestjs/authentication';
import mysql from 'mysql2/promise';

const ROOT = { username: 'root', f_name: 'Admin', l_name: 'Root', role_level: 15 };

try {
  process.loadEnvFile(); // reads .env from the folder you run npm in
} catch {
  // no .env: fall back to variables already set in the shell
}

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, ROOT_TEMP_PASSWORD } = process.env;
if (!ROOT_TEMP_PASSWORD) {
  console.error('db-root: set ROOT_TEMP_PASSWORD in .env');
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
  const hash = await new PasswordHasher().hash(ROOT_TEMP_PASSWORD);
  const [rows] = await db.execute<mysql.RowDataPacket[]>(
    'SELECT id FROM users WHERE username = ?',
    [ROOT.username],
  );

  if (rows.length === 0) {
    await db.execute(
      `INSERT INTO users (username, password, role_level, user_status, f_name, l_name)
       VALUES (?, ?, ?, 'temp', ?, ?)`,
      [ROOT.username, hash, ROOT.role_level, ROOT.f_name, ROOT.l_name],
    );
    console.log(`db-root: created "${ROOT.username}" with the temporary password from .env`);
  } else {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(
      `db-root: "${ROOT.username}" already exists. Reset its password to ROOT_TEMP_PASSWORD and its status to temp? (y/N) `,
    );
    rl.close();

    if (answer.trim().toLowerCase() === 'y') {
      const rootId = rows[0].id as number;
      await db.beginTransaction();
      try {
        await db.execute("UPDATE users SET password = ?, user_status = 'temp' WHERE id = ?", [
          hash,
          rootId,
        ]);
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
