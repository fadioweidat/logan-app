-- Idempotent operational tables needed by real GPS tracking and planned routes.
-- No fake data is inserted here.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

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

CREATE TABLE IF NOT EXISTS public.giri_programmati (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  autista_id UUID NOT NULL REFERENCES public.autisti(id) ON DELETE CASCADE,
  veicolo_id TEXT NOT NULL REFERENCES public.veicoli(id) ON DELETE RESTRICT,
  giro_mattina TEXT NOT NULL,
  giro_pomeriggio TEXT,
  ora_partenza TIME,
  stato TEXT DEFAULT 'programmato' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

ALTER TABLE public.giri_programmati DROP CONSTRAINT IF EXISTS giri_programmati_stato_check;
ALTER TABLE public.giri_programmati
  ADD CONSTRAINT giri_programmati_stato_check
  CHECK (stato IN ('programmato', 'aperto', 'chiuso', 'annullato'));

CREATE INDEX IF NOT EXISTS idx_giri_programmati_data_autista
  ON public.giri_programmati (data, autista_id);

ALTER TABLE public.driver_gps_tracking_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giri_programmati ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.driver_gps_tracking_points TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.giri_programmati TO anon, authenticated;

DROP POLICY IF EXISTS "Permissive access driver_gps_tracking_points" ON public.driver_gps_tracking_points;
DROP POLICY IF EXISTS "driver_gps_tracking_points_select" ON public.driver_gps_tracking_points;
DROP POLICY IF EXISTS "driver_gps_tracking_points_insert" ON public.driver_gps_tracking_points;
DROP POLICY IF EXISTS "Permissive access giri_programmati" ON public.giri_programmati;
DROP POLICY IF EXISTS "giri_programmati_all" ON public.giri_programmati;

CREATE POLICY "driver_gps_tracking_points_select"
  ON public.driver_gps_tracking_points
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "driver_gps_tracking_points_insert"
  ON public.driver_gps_tracking_points
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    autista_id IS NOT NULL
    AND lat BETWEEN -90 AND 90
    AND lng BETWEEN -180 AND 180
    AND (accuracy IS NULL OR accuracy >= 0)
    AND (speed IS NULL OR speed >= 0)
    AND (heading IS NULL OR (heading >= 0 AND heading <= 360))
  );

CREATE POLICY "giri_programmati_all"
  ON public.giri_programmati
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);
