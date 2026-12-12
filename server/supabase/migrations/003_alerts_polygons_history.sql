-- 003_alerts_polygons_history.sql
-- Optional schema enhancements for polygon geofences, persistent alert status,
-- and vehicle location history. The FleetMap backend also supports existing schemas
-- gracefully if this migration has not yet been applied.

-- 1. Polygon vertices storage on geofences
ALTER TABLE geofences
  ADD COLUMN IF NOT EXISTS geometry_type TEXT NOT NULL DEFAULT 'polygon'
  CHECK (geometry_type IN ('polygon', 'circle'));

ALTER TABLE geofences
  ADD COLUMN IF NOT EXISTS polygon_coordinates JSONB;

-- 2. Alert workflow status on notifications
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'New'
  CHECK (status IN ('New', 'Acknowledged', 'Resolved'));

CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(status);

-- 3. Persistent vehicle location history
CREATE TABLE IF NOT EXISTS vehicle_location_history (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  speed       DOUBLE PRECISION DEFAULT 0,
  heading     DOUBLE PRECISION DEFAULT 0,
  status      TEXT NOT NULL DEFAULT 'active',
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vlh_vehicle_recorded
  ON vehicle_location_history(vehicle_id, recorded_at DESC);
