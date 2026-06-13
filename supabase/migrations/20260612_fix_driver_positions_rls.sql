-- Allow the current backend client (Supabase anon key) to write real driver GPS
-- positions while keeping RLS enabled on public.driver_positions.

ALTER TABLE public.driver_positions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.driver_positions TO anon, authenticated;

DROP POLICY IF EXISTS "Permissive access driver_positions" ON public.driver_positions;
DROP POLICY IF EXISTS "driver_positions_select" ON public.driver_positions;
DROP POLICY IF EXISTS "driver_positions_insert" ON public.driver_positions;
DROP POLICY IF EXISTS "driver_positions_update" ON public.driver_positions;

CREATE POLICY "driver_positions_select"
  ON public.driver_positions
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "driver_positions_insert"
  ON public.driver_positions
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

CREATE POLICY "driver_positions_update"
  ON public.driver_positions
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (
    autista_id IS NOT NULL
    AND lat BETWEEN -90 AND 90
    AND lng BETWEEN -180 AND 180
    AND (accuracy IS NULL OR accuracy >= 0)
    AND (speed IS NULL OR speed >= 0)
    AND (heading IS NULL OR (heading >= 0 AND heading <= 360))
  );
