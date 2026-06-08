-- Fermate operative generate dai DDT collegati al giro attivo.
CREATE TABLE IF NOT EXISTS public.giro_stop (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giro_operativo_id UUID NOT NULL,
  consegna_id UUID NOT NULL UNIQUE,
  ordine INTEGER NOT NULL DEFAULT 0,
  indirizzo TEXT NOT NULL,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  stato TEXT DEFAULT 'DA_FARE' NOT NULL CHECK (stato IN ('DA_FARE', 'IN_CORSO', 'CONSEGNATO', 'MANCATO', 'PARZIALE')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_giro_stop_giro_ordine
  ON public.giro_stop (giro_operativo_id, ordine);

ALTER TABLE public.giro_stop ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'giro_stop'
      AND policyname = 'Permissive access giro_stop'
  ) THEN
    CREATE POLICY "Permissive access giro_stop"
      ON public.giro_stop FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS dest_citta TEXT;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS dest_lat DOUBLE PRECISION;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS dest_lng DOUBLE PRECISION;

ALTER TABLE public.giri_operativi ADD COLUMN IF NOT EXISTS report_json JSONB;
ALTER TABLE public.giri_operativi ADD COLUMN IF NOT EXISTS report_inviato_at TIMESTAMP WITH TIME ZONE;
