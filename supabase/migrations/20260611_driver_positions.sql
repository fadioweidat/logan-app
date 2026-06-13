-- Realtime driver GPS positions (one row per driver, upserted on each ping)
CREATE TABLE IF NOT EXISTS public.driver_positions (
  autista_id  TEXT             PRIMARY KEY,
  giro_id     TEXT,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  speed       DOUBLE PRECISION,   -- km/h (null = no speed data)
  heading     DOUBLE PRECISION,   -- degrees 0-360 (null = no heading)
  accuracy    DOUBLE PRECISION,   -- meters (null = unknown)
  updated_at  TIMESTAMPTZ      NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_driver_positions_updated
  ON public.driver_positions (updated_at DESC);
