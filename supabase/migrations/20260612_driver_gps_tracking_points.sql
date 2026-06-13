-- Historical GPS tracking points for real driver browser coordinates.
-- Existing public.driver_positions remains the live "last known position" table.

CREATE TABLE IF NOT EXISTS public.driver_gps_tracking_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  autista_id TEXT NOT NULL,
  giro_id TEXT,
  work_day_id TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  speed DOUBLE PRECISION,
  heading DOUBLE PRECISION,
  accuracy DOUBLE PRECISION,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_driver_gps_tracking_points_autista_time
  ON public.driver_gps_tracking_points (autista_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_driver_gps_tracking_points_giro_time
  ON public.driver_gps_tracking_points (giro_id, recorded_at DESC);

ALTER TABLE public.driver_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_gps_tracking_points ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'driver_positions'
      AND policyname = 'Permissive access driver_positions'
  ) THEN
    CREATE POLICY "Permissive access driver_positions"
      ON public.driver_positions FOR ALL USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'driver_gps_tracking_points'
      AND policyname = 'Permissive access driver_gps_tracking_points'
  ) THEN
    CREATE POLICY "Permissive access driver_gps_tracking_points"
      ON public.driver_gps_tracking_points FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
