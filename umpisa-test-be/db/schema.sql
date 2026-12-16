-- Creates the app's tables in the umpisa database.
-- Run by hand. Safe to run again: existing tables and their data are kept.

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password      VARCHAR(255) NOT NULL,          -- scrypt hash string from PasswordHasher
  role_level    TINYINT UNSIGNED NOT NULL,      -- 0 User, 5 Moderator, 10 Admin, 15 Root
  user_status   ENUM('temp', 'normal', 'deleted') NOT NULL DEFAULT 'temp',
  f_name        VARCHAR(100) NOT NULL,
  m_name        VARCHAR(100) NULL,
  l_name        VARCHAR(100) NOT NULL,
  bio           TEXT NULL,
  profile_media MEDIUMBLOB NULL,
  is_private    BOOLEAN NOT NULL DEFAULT FALSE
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
