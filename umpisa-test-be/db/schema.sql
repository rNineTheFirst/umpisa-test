-- Creates the app's tables in the umpisa database, and the starting roles.
-- Run by hand. Safe to run again: existing tables, data and role levels are kept.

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
  bio           TEXT NULL,
  profile_media MEDIUMBLOB NULL,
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
