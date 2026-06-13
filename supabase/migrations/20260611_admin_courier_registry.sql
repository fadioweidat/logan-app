-- Real courier registry managed by Area Admin.
-- Removes the need for frontend/server hardcoded drivers, plates, and daily routes.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.autisti (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  telefono TEXT,
  pin TEXT,
  pin_hash TEXT,
  username TEXT UNIQUE,
  attivo BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.autisti ADD COLUMN IF NOT EXISTS telefono TEXT;
ALTER TABLE public.autisti ADD COLUMN IF NOT EXISTS pin TEXT;
ALTER TABLE public.autisti ADD COLUMN IF NOT EXISTS pin_hash TEXT;
ALTER TABLE public.autisti ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.autisti ADD COLUMN IF NOT EXISTS attivo BOOLEAN DEFAULT true NOT NULL;
ALTER TABLE public.autisti ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS public.veicoli (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  targa TEXT NOT NULL UNIQUE,
  modello TEXT NOT NULL,
  note TEXT,
  attivo BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.veicoli ADD COLUMN IF NOT EXISTS note TEXT;
ALTER TABLE public.veicoli ADD COLUMN IF NOT EXISTS attivo BOOLEAN DEFAULT true NOT NULL;
ALTER TABLE public.veicoli ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL;

CREATE TABLE IF NOT EXISTS public.giri_programmati (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  autista_id UUID NOT NULL REFERENCES public.autisti(id) ON DELETE CASCADE,
  veicolo_id TEXT NOT NULL REFERENCES public.veicoli(id) ON DELETE RESTRICT,
  giro_mattina TEXT NOT NULL,
  giro_pomeriggio TEXT,
  ora_partenza TIME,
  stato TEXT DEFAULT 'programmato' NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.giri_programmati DROP CONSTRAINT IF EXISTS giri_programmati_stato_check;
ALTER TABLE public.giri_programmati
  ADD CONSTRAINT giri_programmati_stato_check
  CHECK (stato IN ('programmato', 'aperto', 'chiuso', 'annullato'));

CREATE INDEX IF NOT EXISTS idx_giri_programmati_data_autista
  ON public.giri_programmati (data, autista_id);

ALTER TABLE public.autisti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veicoli ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giri_programmati ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'autisti' AND policyname = 'Permissive access autisti') THEN
    CREATE POLICY "Permissive access autisti" ON public.autisti FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'veicoli' AND policyname = 'Permissive access veicoli') THEN
    CREATE POLICY "Permissive access veicoli" ON public.veicoli FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'giri_programmati' AND policyname = 'Permissive access giri_programmati') THEN
    CREATE POLICY "Permissive access giri_programmati" ON public.giri_programmati FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
