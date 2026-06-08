-- =============================================================================
-- Migration: Fix FK consegne.giro_id e rifornimenti.giro_id
-- Problema: il progetto è stato migrato da public.giri a public.giri_operativi,
-- ma i constraint rimasti puntano ancora alla vecchia tabella.
-- Causa: CREATE TABLE IF NOT EXISTS in 20260607_align_app_schema.sql non rimuove
-- il vincolo consegne_giro_id_fkey creato in 20260605_full_schema.sql.
-- =============================================================================

-- 1. Rimuovi il vecchio vincolo FK su consegne → public.giri (causa del crash)
ALTER TABLE public.consegne DROP CONSTRAINT IF EXISTS consegne_giro_id_fkey;

-- 2. Rimuovi il vecchio vincolo FK su rifornimenti → public.giri (stessa situazione)
ALTER TABLE public.rifornimenti DROP CONSTRAINT IF EXISTS rifornimenti_giro_id_fkey;

-- 3. NULL-ifica eventuali giro_id su consegne che puntano a record non presenti
--    in giri_operativi (righe orfane della vecchia tabella giri). 
--    Questo previene errori di validazione al passo successivo.
UPDATE public.consegne
SET giro_id = NULL
WHERE giro_id IS NOT NULL
  AND giro_id NOT IN (SELECT id FROM public.giri_operativi);

-- 4. Stessa pulizia su rifornimenti
UPDATE public.rifornimenti
SET giro_id = NULL
WHERE giro_id IS NOT NULL
  AND giro_id NOT IN (SELECT id FROM public.giri_operativi);

-- 5. Aggiungi nuovo vincolo FK su consegne → public.giri_operativi.
--    Si usa NOT VALID per aggiungere il constraint senza bloccare la tabella,
--    poi VALIDATE per verificare solo le righe esistenti (già pulite al passo 3).
ALTER TABLE public.consegne
  ADD CONSTRAINT consegne_giro_operativo_id_fkey
  FOREIGN KEY (giro_id)
  REFERENCES public.giri_operativi(id)
  ON DELETE SET NULL
  NOT VALID;

ALTER TABLE public.consegne VALIDATE CONSTRAINT consegne_giro_operativo_id_fkey;

-- 6. Aggiungi nuovo vincolo FK su rifornimenti → public.giri_operativi.
ALTER TABLE public.rifornimenti
  ADD CONSTRAINT rifornimenti_giro_operativo_id_fkey
  FOREIGN KEY (giro_id)
  REFERENCES public.giri_operativi(id)
  ON DELETE SET NULL
  NOT VALID;

ALTER TABLE public.rifornimenti VALIDATE CONSTRAINT rifornimenti_giro_operativo_id_fkey;
