-- 004_auth_drivers_geofences_history.sql
-- Safe additive migration for RBAC users, driver assignments, and geofence monitoring flags.
-- Existing records and tables are preserved without deletion.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Operator & RBAC Users
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'Viewer'
                CHECK (role IN ('Admin', 'Operations Manager', 'Viewer')),
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role  ON users(role);

-- 2. Driver assignments on vehicles
ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS driver_name TEXT,
  ADD COLUMN IF NOT EXISTS driver_phone TEXT;

-- 3. Entry / Exit monitoring configuration on geofences
ALTER TABLE geofences
  ADD COLUMN IF NOT EXISTS monitor_entry BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS monitor_exit  BOOLEAN NOT NULL DEFAULT true;

-- 4. Additional index for alert/event time-range queries
CREATE INDEX IF NOT EXISTS idx_events_type_timestamp
  ON geofence_events(event_type, timestamp DESC);
