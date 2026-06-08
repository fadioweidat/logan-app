-- Giri operativi giornalieri basati sui dati reali assegnati agli autisti.
CREATE TABLE IF NOT EXISTS public.giri_operativi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data_giro DATE DEFAULT CURRENT_DATE NOT NULL,
  autista_nome TEXT,
  autista_id TEXT,
  targa TEXT NOT NULL,
  giro_principale TEXT NOT NULL,
  giro_secondario TEXT,
  ora_partenza TIMESTAMP WITH TIME ZONE,
  km_iniziali INTEGER NOT NULL,
  km_finali INTEGER,
  stato TEXT DEFAULT 'aperto' NOT NULL CHECK (stato IN ('aperto', 'chiuso')),
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,

  -- Compatibility columns used by the current app workflow.
  veicolo_id TEXT,
  foto_km_iniz_url TEXT,
  foto_km_fin_url TEXT,
  ora_inizio TIMESTAMP WITH TIME ZONE,
  ora_fine TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_giri_operativi_data_autista
  ON public.giri_operativi (data_giro, autista_id, stato);

ALTER TABLE public.giri_operativi ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'giri_operativi'
      AND policyname = 'Permissive access giri_operativi'
  ) THEN
    CREATE POLICY "Permissive access giri_operativi"
      ON public.giri_operativi FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS autista_id TEXT;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS autista_nome TEXT;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS targa TEXT;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS giro_principale TEXT;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS giro_secondario TEXT;
