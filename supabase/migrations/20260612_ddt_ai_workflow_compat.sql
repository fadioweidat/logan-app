-- DDT -> AI -> validation -> deliveries -> planned routes.
-- Idempotent compatibility migration for databases that already have the base
-- delivery tables but not the operational AI workflow tables.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.giornate_lavoro (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL,
  magazzino TEXT,
  mittente TEXT,
  stato TEXT DEFAULT 'draft' NOT NULL,
  autisti_disponibili JSONB DEFAULT '[]'::jsonb NOT NULL,
  veicoli_disponibili JSONB DEFAULT '[]'::jsonb NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.documenti_scansionati (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giornata_id UUID REFERENCES public.giornate_lavoro(id) ON DELETE SET NULL,
  tipo TEXT NOT NULL,
  file_url TEXT NOT NULL,
  mime_type TEXT,
  nome_file TEXT,
  stato TEXT DEFAULT 'uploaded' NOT NULL,
  uploaded_by TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.estrazioni_ai (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id UUID NOT NULL REFERENCES public.documenti_scansionati(id) ON DELETE CASCADE,
  consegna_id UUID REFERENCES public.consegne(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'gemini',
  extracted_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  field_confidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  stato TEXT DEFAULT 'draft' NOT NULL,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.giri_ai_proposte (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giornata_id UUID REFERENCES public.giornate_lavoro(id) ON DELETE CASCADE,
  stato TEXT DEFAULT 'proposta' NOT NULL,
  input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  alert_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

ALTER TABLE public.giornate_lavoro DROP CONSTRAINT IF EXISTS giornate_lavoro_stato_check;
ALTER TABLE public.giornate_lavoro
  ADD CONSTRAINT giornate_lavoro_stato_check
  CHECK (stato IN ('draft', 'documenti', 'validazione', 'pianificazione', 'approvata', 'chiusa'));

ALTER TABLE public.documenti_scansionati DROP CONSTRAINT IF EXISTS documenti_scansionati_tipo_check;
ALTER TABLE public.documenti_scansionati
  ADD CONSTRAINT documenti_scansionati_tipo_check
  CHECK (tipo IN ('ddt', 'bolla', 'collo', 'etichetta_collo', 'packing_list', 'altro'));

ALTER TABLE public.documenti_scansionati DROP CONSTRAINT IF EXISTS documenti_scansionati_stato_check;
ALTER TABLE public.documenti_scansionati
  ADD CONSTRAINT documenti_scansionati_stato_check
  CHECK (stato IN ('uploaded', 'processing', 'extracted', 'failed', 'validated', 'archived'));

ALTER TABLE public.estrazioni_ai DROP CONSTRAINT IF EXISTS estrazioni_ai_stato_check;
ALTER TABLE public.estrazioni_ai
  ADD CONSTRAINT estrazioni_ai_stato_check
  CHECK (stato IN ('draft', 'needs_review', 'approved', 'rejected'));

ALTER TABLE public.giri_ai_proposte DROP CONSTRAINT IF EXISTS giri_ai_proposte_stato_check;
ALTER TABLE public.giri_ai_proposte
  ADD CONSTRAINT giri_ai_proposte_stato_check
  CHECK (stato IN ('proposta', 'approvata', 'rigenerata', 'scartata'));

ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS giornata_id UUID REFERENCES public.giornate_lavoro(id) ON DELETE SET NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS documento_id UUID REFERENCES public.documenti_scansionati(id) ON DELETE SET NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS validation_status TEXT DEFAULT 'da_validare';
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS ai_fields JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS manual_fields JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS generated_fields JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS codici_uds TEXT[] DEFAULT '{}'::text[] NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS articoli JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS peso_kg NUMERIC(10,2);
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS priorita INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS note_operative TEXT;

ALTER TABLE public.consegne DROP CONSTRAINT IF EXISTS consegne_validation_status_check;
ALTER TABLE public.consegne
  ADD CONSTRAINT consegne_validation_status_check
  CHECK (validation_status IN ('da_validare', 'validata', 'corretta', 'scartata'));

CREATE INDEX IF NOT EXISTS idx_giornate_lavoro_data ON public.giornate_lavoro (data DESC);
CREATE INDEX IF NOT EXISTS idx_documenti_scansionati_giornata ON public.documenti_scansionati (giornata_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_estrazioni_ai_documento ON public.estrazioni_ai (documento_id);
CREATE INDEX IF NOT EXISTS idx_consegne_validation ON public.consegne (validation_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_giri_ai_proposte_giornata ON public.giri_ai_proposte (giornata_id, created_at DESC);

ALTER TABLE public.giornate_lavoro ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documenti_scansionati ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estrazioni_ai ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giri_ai_proposte ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.giornate_lavoro TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documenti_scansionati TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estrazioni_ai TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.giri_ai_proposte TO anon, authenticated;

DROP POLICY IF EXISTS "Permissive access giornate_lavoro" ON public.giornate_lavoro;
DROP POLICY IF EXISTS "Permissive access documenti_scansionati" ON public.documenti_scansionati;
DROP POLICY IF EXISTS "Permissive access estrazioni_ai" ON public.estrazioni_ai;
DROP POLICY IF EXISTS "Permissive access giri_ai_proposte" ON public.giri_ai_proposte;

CREATE POLICY "Permissive access giornate_lavoro" ON public.giornate_lavoro FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access documenti_scansionati" ON public.documenti_scansionati FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access estrazioni_ai" ON public.estrazioni_ai FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access giri_ai_proposte" ON public.giri_ai_proposte FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
