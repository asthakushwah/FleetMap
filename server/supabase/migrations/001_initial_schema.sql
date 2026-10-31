-- FleetMap PostgreSQL schema for Supabase
-- Run this in the Supabase SQL editor to set up the database.

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Vehicles ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vehicles (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id      TEXT NOT NULL UNIQUE,        -- fleet ID e.g. "FM-001"
  name            TEXT NOT NULL,
  registration_number TEXT NOT NULL UNIQUE,
  vehicle_type    TEXT NOT NULL DEFAULT 'truck'
                  CHECK (vehicle_type IN ('truck','van','car','motorcycle','bus')),
  status          TEXT NOT NULL DEFAULT 'offline'
                  CHECK (status IN ('active','idle','offline')),
  latitude        DOUBLE PRECISION,
  longitude       DOUBLE PRECISION,
  speed           DOUBLE PRECISION DEFAULT 0,
  heading         DOUBLE PRECISION DEFAULT 0,
  assigned_route_id TEXT,
  last_update     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_status ON vehicles(status);
CREATE INDEX IF NOT EXISTS idx_vehicles_vehicle_id ON vehicles(vehicle_id);

-- ─── Geofences ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS geofences (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  description TEXT DEFAULT '',
  latitude    DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude   DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  radius      DOUBLE PRECISION NOT NULL CHECK (radius > 0 AND radius <= 100000),
  enabled     BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_geofences_enabled ON geofences(enabled);

-- ─── Geofence Events ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS geofence_events (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id          UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  vehicle_name        TEXT NOT NULL,
  geofence_id         UUID NOT NULL REFERENCES geofences(id) ON DELETE CASCADE,
  geofence_name       TEXT NOT NULL,
  event_type          TEXT NOT NULL CHECK (event_type IN ('ENTER','EXIT')),
  latitude            DOUBLE PRECISION,
  longitude           DOUBLE PRECISION,
  distance_from_center DOUBLE PRECISION,
  timestamp           TIMESTAMPTZ DEFAULT NOW(),
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_vehicle_id   ON geofence_events(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_events_geofence_id  ON geofence_events(geofence_id);
CREATE INDEX IF NOT EXISTS idx_events_event_type   ON geofence_events(event_type);
CREATE INDEX IF NOT EXISTS idx_events_timestamp    ON geofence_events(timestamp DESC);

-- ─── Vehicle Geofence State ───────────────────────────────────────────────────
-- Tracks inside/outside state per vehicle+geofence pair.
-- Persists across server restarts to prevent duplicate events.
CREATE TABLE IF NOT EXISTS vehicle_geofence_states (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  geofence_id UUID NOT NULL REFERENCES geofences(id) ON DELETE CASCADE,
  is_inside   BOOLEAN NOT NULL,
  last_checked TIMESTAMPTZ DEFAULT NOW(),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(vehicle_id, geofence_id)
);

-- ─── Route Deviations ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS route_deviations (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id           UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  vehicle_name         TEXT NOT NULL,
  route_id             TEXT,
  distance_from_route  DOUBLE PRECISION,
  vehicle_lat          DOUBLE PRECISION,
  vehicle_lng          DOUBLE PRECISION,
  resolved             BOOLEAN DEFAULT false,
  timestamp            TIMESTAMPTZ DEFAULT NOW(),
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deviations_vehicle_id ON route_deviations(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_deviations_timestamp  ON route_deviations(timestamp DESC);

-- ─── Updated_at triggers ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER set_vehicles_updated_at
  BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE TRIGGER set_geofences_updated_at
  BEFORE UPDATE ON geofences
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE TRIGGER set_vgs_updated_at
  BEFORE UPDATE ON vehicle_geofence_states
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
