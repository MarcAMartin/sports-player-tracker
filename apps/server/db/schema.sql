-- Player Radar MySQL schema (used when DATABASE_URL is set).
-- Apply with: mysql -u root -h 127.0.0.1 < apps/server/db/schema.sql
-- Safe to re-run: it only creates what is missing.

CREATE DATABASE IF NOT EXISTS `sports-tracker`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_0900_ai_ci;

USE `sports-tracker`;

CREATE TABLE IF NOT EXISTS users (
  id             CHAR(32)      NOT NULL,
  email          VARCHAR(254)  NOT NULL,
  name           VARCHAR(80)   NOT NULL,
  password_hash  VARCHAR(255)  NOT NULL,
  created_at     DATETIME(3)   NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

-- Only a SHA-256 hash of each session token is stored, never the token itself.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  CHAR(64)     NOT NULL,
  user_id     CHAR(32)     NOT NULL,
  created_at  DATETIME(3)  NOT NULL,
  expires_at  DATETIME(3)  NOT NULL,
  PRIMARY KEY (token_hash),
  KEY idx_sessions_user (user_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- One row per player a user tracks (mirrors WatchlistEntry in packages/shared).
CREATE TABLE IF NOT EXISTS watchlist (
  user_id     CHAR(32)       NOT NULL,
  league      VARCHAR(64)    NOT NULL,
  player_id   VARCHAR(32)    NOT NULL,
  sport       VARCHAR(32)    NOT NULL,
  name        VARCHAR(255)   NOT NULL,
  short_name  VARCHAR(255)   NULL,
  headshot    VARCHAR(1024)  NULL,
  position    VARCHAR(64)    NULL,
  jersey      VARCHAR(16)    NULL,
  team_id     VARCHAR(32)    NULL,
  team_name   VARCHAR(255)   NULL,
  team_abbr   VARCHAR(16)    NULL,
  team_logo   VARCHAR(1024)  NULL,
  team_color  VARCHAR(16)    NULL,
  added_at    DATETIME(3)    NOT NULL,
  updated_at  DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, league, player_id),
  KEY idx_watchlist_user_added (user_id, added_at),
  CONSTRAINT fk_watchlist_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Phones registered for push alerts. Guests' tracked players are stored with the device;
-- signed-in devices follow their account's watchlist (user_id).
CREATE TABLE IF NOT EXISTS push_devices (
  token       VARCHAR(200)  NOT NULL,
  platform    VARCHAR(16)   NOT NULL,
  env         VARCHAR(16)   NOT NULL,
  user_id     CHAR(32)      NULL,
  prefs       JSON          NOT NULL,
  players     JSON          NOT NULL,
  -- Teams followed with the bell on the team page (added Dec 2026; for an older database:
  -- ALTER TABLE push_devices ADD COLUMN teams JSON NULL AFTER players;)
  teams       JSON          NULL,
  -- Single games followed with the bell on the match preview (added Dec 2026; for an older database:
  -- ALTER TABLE push_devices ADD COLUMN games JSON NULL AFTER teams;)
  games       JSON          NULL,
  -- A browser's Web Push subscription when platform = 'web' (added Dec 2026; for an older database:
  -- ALTER TABLE push_devices ADD COLUMN sub JSON NULL AFTER teams;)
  sub         JSON          NULL,
  created_at  DATETIME(3)   NOT NULL,
  updated_at  DATETIME(3)   NOT NULL,
  PRIMARY KEY (token),
  KEY idx_push_user (user_id),
  CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Alerts already sent to a device (sha256 of token|game|alert), so two server processes on this
-- database never both send one. The server creates it on first use too.
CREATE TABLE IF NOT EXISTS push_sent (
  id       CHAR(64)     NOT NULL,
  sent_at  DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY idx_push_sent_at (sent_at)
) ENGINE=InnoDB;
