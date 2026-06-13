-- Operational AI workflow for admin-controlled delivery planning.
-- Additive/idempotent: keeps public.consegne as the operational delivery table.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.giornate_lavoro (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL,
  magazzino TEXT,
  mittente TEXT,
  stato TEXT DEFAULT 'draft' NOT NULL CHECK (stato IN ('draft', 'documenti', 'validazione', 'pianificazione', 'approvata', 'chiusa')),
  autisti_disponibili JSONB DEFAULT '[]'::jsonb NOT NULL,
  veicoli_disponibili JSONB DEFAULT '[]'::jsonb NOT NULL,
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.documenti_scansionati (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giornata_id UUID REFERENCES public.giornate_lavoro(id) ON DELETE SET NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('ddt', 'bolla', 'collo', 'etichetta_collo', 'packing_list', 'altro')),
  file_url TEXT NOT NULL,
  mime_type TEXT,
  nome_file TEXT,
  stato TEXT DEFAULT 'uploaded' NOT NULL CHECK (stato IN ('uploaded', 'processing', 'extracted', 'failed', 'validated', 'archived')),
  uploaded_by TEXT,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.estrazioni_ai (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id UUID NOT NULL REFERENCES public.documenti_scansionati(id) ON DELETE CASCADE,
  consegna_id UUID REFERENCES public.consegne(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'gemini',
  extracted_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  field_confidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  stato TEXT DEFAULT 'draft' NOT NULL CHECK (stato IN ('draft', 'needs_review', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.giri_ai_proposte (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giornata_id UUID REFERENCES public.giornate_lavoro(id) ON DELETE CASCADE,
  stato TEXT DEFAULT 'proposta' NOT NULL CHECK (stato IN ('proposta', 'approvata', 'rigenerata', 'scartata')),
  input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  alert_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  approved_by TEXT,
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS giornata_id UUID REFERENCES public.giornate_lavoro(id) ON DELETE SET NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS documento_id UUID REFERENCES public.documenti_scansionati(id) ON DELETE SET NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS validation_status TEXT DEFAULT 'da_validare'
  CHECK (validation_status IN ('da_validare', 'validata', 'corretta', 'scartata'));
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS ai_fields JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS manual_fields JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS generated_fields JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS codici_uds TEXT[] DEFAULT '{}'::text[] NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS articoli JSONB DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS peso_kg NUMERIC(10,2);
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS priorita INTEGER DEFAULT 0 NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS note_operative TEXT;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS reject_reason TEXT
  CHECK (reject_reason IS NULL OR reject_reason IN ('fuori_peso', 'troppo_voluminoso', 'indirizzo_errato', 'cliente_assente', 'impossibile_parcheggiare', 'zona_non_fattibile', 'problema_sicurezza', 'altro'));
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS reject_solution JSONB DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE public.consegne ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.consegne DROP CONSTRAINT IF EXISTS consegne_stato_check;
ALTER TABLE public.consegne
  ADD CONSTRAINT consegne_stato_check
  CHECK (stato IN ('pending', 'assigned', 'in_progress', 'delivered', 'partial', 'failed', 'rejected', 'returned', 'suspended', 'da_fare', 'in_corso', 'consegnata', 'anomalia', 'da_confermare', 'confermata'));

CREATE INDEX IF NOT EXISTS idx_giornate_lavoro_data ON public.giornate_lavoro (data DESC);
CREATE INDEX IF NOT EXISTS idx_documenti_scansionati_giornata ON public.documenti_scansionati (giornata_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_estrazioni_ai_documento ON public.estrazioni_ai (documento_id);
CREATE INDEX IF NOT EXISTS idx_consegne_validation ON public.consegne (validation_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_giri_ai_proposte_giornata ON public.giri_ai_proposte (giornata_id, created_at DESC);

ALTER TABLE public.giornate_lavoro ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documenti_scansionati ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estrazioni_ai ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giri_ai_proposte ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'giornate_lavoro' AND policyname = 'Permissive access giornate_lavoro') THEN
    CREATE POLICY "Permissive access giornate_lavoro" ON public.giornate_lavoro FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'documenti_scansionati' AND policyname = 'Permissive access documenti_scansionati') THEN
    CREATE POLICY "Permissive access documenti_scansionati" ON public.documenti_scansionati FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'estrazioni_ai' AND policyname = 'Permissive access estrazioni_ai') THEN
    CREATE POLICY "Permissive access estrazioni_ai" ON public.estrazioni_ai FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'giri_ai_proposte' AND policyname = 'Permissive access giri_ai_proposte') THEN
    CREATE POLICY "Permissive access giri_ai_proposte" ON public.giri_ai_proposte FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
