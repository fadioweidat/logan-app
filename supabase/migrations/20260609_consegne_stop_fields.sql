-- Add stop/geocoding tracking columns to consegne
-- dest_lat / dest_lng already exist from the full_schema migration
ALTER TABLE public.consegne
  ADD COLUMN IF NOT EXISTS geocoding_status     TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS geocoding_provider   TEXT,
  ADD COLUMN IF NOT EXISTS geocoding_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS optimized_order      INTEGER,
  ADD COLUMN IF NOT EXISTS estimated_km         NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS estimated_minutes    INTEGER;

-- Back-fill geocoding_status for rows that already have coordinates
UPDATE public.consegne
SET geocoding_status = 'ok'
WHERE dest_lat IS NOT NULL AND dest_lng IS NOT NULL
  AND geocoding_status = 'pending';

NOTIFY pgrst, 'reload schema';
