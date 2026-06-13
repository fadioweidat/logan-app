ALTER TABLE public.veicoli ADD COLUMN IF NOT EXISTS km_attuali INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE public.veicoli ADD COLUMN IF NOT EXISTS km_ultimo_tagliando INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE public.veicoli ADD COLUMN IF NOT EXISTS intervallo_tagliando_km INTEGER DEFAULT 10000 NOT NULL;
ALTER TABLE public.veicoli ADD COLUMN IF NOT EXISTS stato_operativo TEXT DEFAULT 'operativo' NOT NULL;

ALTER TABLE public.veicoli DROP CONSTRAINT IF EXISTS veicoli_stato_operativo_check;
ALTER TABLE public.veicoli
  ADD CONSTRAINT veicoli_stato_operativo_check
  CHECK (stato_operativo IN ('operativo', 'fermo', 'manutenzione'));

ALTER TABLE public.giri_operativi DROP CONSTRAINT IF EXISTS giri_operativi_stato_check;
ALTER TABLE public.giri_operativi
  ADD CONSTRAINT giri_operativi_stato_check
  CHECK (stato IN ('aperto', 'in_corso', 'chiuso', 'sospeso'));

CREATE TABLE IF NOT EXISTS public.guasti_veicoli (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  autista_id TEXT,
  veicolo_id TEXT,
  giro_id TEXT,
  tipo TEXT NOT NULL,
  descrizione TEXT,
  urgenza TEXT DEFAULT 'media' NOT NULL,
  foto_url TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  stato TEXT DEFAULT 'aperto' NOT NULL
);

ALTER TABLE public.guasti_veicoli DROP CONSTRAINT IF EXISTS guasti_veicoli_urgenza_check;
ALTER TABLE public.guasti_veicoli
  ADD CONSTRAINT guasti_veicoli_urgenza_check
  CHECK (urgenza IN ('bassa', 'media', 'alta', 'grave'));

ALTER TABLE public.guasti_veicoli DROP CONSTRAINT IF EXISTS guasti_veicoli_stato_check;
ALTER TABLE public.guasti_veicoli
  ADD CONSTRAINT guasti_veicoli_stato_check
  CHECK (stato IN ('aperto', 'in_gestione', 'risolto'));

DO $$
BEGIN
  IF to_regclass('public.veicoli') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'guasti_veicoli_veicolo_id_fkey') THEN
    ALTER TABLE public.guasti_veicoli
      ADD CONSTRAINT guasti_veicoli_veicolo_id_fkey
      FOREIGN KEY (veicolo_id) REFERENCES public.veicoli(id) ON DELETE SET NULL;
  END IF;

  IF to_regclass('public.giri_operativi') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'guasti_veicoli_giro_id_fkey') THEN
    ALTER TABLE public.guasti_veicoli
      ADD CONSTRAINT guasti_veicoli_giro_id_fkey
      FOREIGN KEY (giro_id) REFERENCES public.giri_operativi(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_guasti_veicoli_stato_created
  ON public.guasti_veicoli (stato, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_guasti_veicoli_autista
  ON public.guasti_veicoli (autista_id);

CREATE INDEX IF NOT EXISTS idx_guasti_veicoli_veicolo
  ON public.guasti_veicoli (veicolo_id);

CREATE INDEX IF NOT EXISTS idx_guasti_veicoli_giro
  ON public.guasti_veicoli (giro_id);

ALTER TABLE public.guasti_veicoli ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.guasti_veicoli TO anon, authenticated;

DROP POLICY IF EXISTS "guasti_veicoli_authenticated_all" ON public.guasti_veicoli;
DROP POLICY IF EXISTS "guasti_veicoli_anon_insert" ON public.guasti_veicoli;
DROP POLICY IF EXISTS "guasti_veicoli_anon_select" ON public.guasti_veicoli;
DROP POLICY IF EXISTS "guasti_veicoli_anon_update" ON public.guasti_veicoli;
DROP POLICY IF EXISTS "guasti_veicoli_authenticated_all" ON public.guasti_veicoli;

CREATE POLICY "guasti_veicoli_anon_insert"
  ON public.guasti_veicoli
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    stato = 'aperto'
    AND tipo IS NOT NULL
    AND tipo IN ('gomma', 'batteria', 'motore', 'incidente', 'guasto_meccanico', 'altro')
    AND urgenza IN ('bassa', 'media', 'alta', 'grave')
  );

CREATE POLICY "guasti_veicoli_anon_select"
  ON public.guasti_veicoli
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "guasti_veicoli_anon_update"
  ON public.guasti_veicoli
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (stato IN ('aperto', 'in_gestione', 'risolto'));
