-- POD Module — schema audit
-- All POD fields already exist in public.consegne.
-- This migration ensures the Supabase Storage bucket for POD photos
-- uses public read access (same bucket as bolle, no structural change needed).
--
-- Fields used by the POD module:
--   foto_consegna_url           TEXT   — watermarked proof-of-delivery photo URL
--   foto_consegna_originale_url TEXT   — original (unwatermarked) photo URL
--   esito                       TEXT   — 'consegnato' | 'parziale' | 'non_consegnato'
--   colli_consegnati            INT    — actual colli delivered (parziale)
--   colli_mancanti              INT    — missing colli (parziale)
--   esito_motivo                TEXT   — reason for non/partial delivery
--   esito_note                  TEXT   — driver free-text notes
--   ora_consegna                TEXT   — ISO timestamp of delivery confirmation
--   geo_consegna                TEXT   — GPS coord at time of confirmation
--   nome_autista                TEXT   — driver name at confirmation time
--
-- No ALTER TABLE required — all columns are already present.

-- Verify columns exist (safe no-op):
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'consegne' AND column_name = 'foto_consegna_url'
  ) THEN
    ALTER TABLE public.consegne ADD COLUMN foto_consegna_url TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'consegne' AND column_name = 'foto_consegna_originale_url'
  ) THEN
    ALTER TABLE public.consegne ADD COLUMN foto_consegna_originale_url TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'consegne' AND column_name = 'esito'
  ) THEN
    ALTER TABLE public.consegne ADD COLUMN esito TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'consegne' AND column_name = 'colli_consegnati'
  ) THEN
    ALTER TABLE public.consegne ADD COLUMN colli_consegnati INT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'consegne' AND column_name = 'colli_mancanti'
  ) THEN
    ALTER TABLE public.consegne ADD COLUMN colli_mancanti INT;
  END IF;
END $$;

-- Index for fast POD archive queries (foto_consegna_url IS NOT NULL + date filter)
CREATE INDEX IF NOT EXISTS idx_consegne_pod_foto
  ON public.consegne (ora_consegna DESC)
  WHERE foto_consegna_url IS NOT NULL;
