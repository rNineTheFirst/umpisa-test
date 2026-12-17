-- Creates the app's tables in the umpisa database, and the starting roles.
-- Run by hand. Safe to run again: existing tables, data and role levels are kept.
-- Columns added after a table exists are not added by CREATE TABLE IF NOT EXISTS:
-- see the ALTER TABLE statements at the end of this file.

-- Each role's level decides who outranks whom. Levels can be changed; two roles can't share one.
CREATE TABLE IF NOT EXISTS roles (
  role  ENUM('USER', 'MODERATOR', 'ADMIN', 'ROOT') PRIMARY KEY,
  level TINYINT UNSIGNED NOT NULL UNIQUE
);

-- Starting levels. Rows that already exist are skipped, so changed levels are kept.
INSERT IGNORE INTO roles (role, level) VALUES
  ('USER', 0),
  ('MODERATOR', 5),
  ('ADMIN', 10),
  ('ROOT', 15);

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password      VARCHAR(255) NOT NULL,          -- scrypt hash string from PasswordHasher
  role          ENUM('USER', 'MODERATOR', 'ADMIN', 'ROOT') NOT NULL DEFAULT 'USER',
  user_status   ENUM('TEMP', 'NORMAL', 'DELETED') NOT NULL DEFAULT 'TEMP',
  f_name        VARCHAR(100) NOT NULL,
  m_name        VARCHAR(100) NULL,
  l_name        VARCHAR(100) NOT NULL,
  name_format   ENUM('FULL', 'DEFAULT', 'COMPACT') NOT NULL DEFAULT 'DEFAULT',  -- how the profile shows the name
  bio           TEXT NULL,
  profile_media MEDIUMBLOB NULL,
  profile_media_type VARCHAR(100) NULL,       -- MIME type of profile_media, e.g. image/png
  cover_media   MEDIUMBLOB NULL,              -- profile banner image
  cover_media_type VARCHAR(100) NULL,         -- MIME type of cover_media
  is_private    BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_users_role FOREIGN KEY (role) REFERENCES roles (role) ON DELETE RESTRICT
);

-- Shape from @nestjs/authentication's SessionRecord.
CREATE TABLE IF NOT EXISTS sessions (
  id             VARCHAR(43)  PRIMARY KEY,      -- base64url SHA-256 of the cookie token
  user_id        INT UNSIGNED NOT NULL,
  created_at     DATETIME(3)  NOT NULL,
  expires_at     DATETIME(3)  NOT NULL,
  last_active_at DATETIME(3)  NOT NULL,
  mfa            ENUM('pending', 'verified') NULL,
  metadata       JSON NULL,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
);

-- Every create, update and delete, plus logins (also failed ones) and logouts.
-- Each role sees the entries of its own role and the roles below it (by actor_role,
-- the actor's role at the time); entries with no actor (failed logins) are for Admin and Root.
CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  created_at  DATETIME(3)  NOT NULL,
  actor_id    INT UNSIGNED NULL,                -- NULL for a failed login
  actor_role  ENUM('USER', 'MODERATOR', 'ADMIN', 'ROOT') NULL,  -- role at the time
  action      VARCHAR(50)  NOT NULL,            -- e.g. auth.login, users.role.update
  target_id   INT UNSIGNED NULL,                -- the user acted on
  details     JSON NULL,                        -- { before, after } of changed fields; { username } for a failed login
  CONSTRAINT fk_audit_logs_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_audit_logs_target FOREIGN KEY (target_id) REFERENCES users (id) ON DELETE RESTRICT
);

-- Added 2026-12-17 (profile step), for a users table created before then.
-- Already run on the app's database; running it again fails with "Duplicate column name".
-- ALTER TABLE users
--   ADD COLUMN name_format ENUM('FULL', 'DEFAULT', 'COMPACT') NOT NULL DEFAULT 'DEFAULT' AFTER l_name,
--   ADD COLUMN profile_media_type VARCHAR(100) NULL AFTER profile_media,
--   ADD COLUMN cover_media MEDIUMBLOB NULL AFTER profile_media_type,
--   ADD COLUMN cover_media_type VARCHAR(100) NULL AFTER cover_media;
