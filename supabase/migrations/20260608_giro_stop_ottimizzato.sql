-- Arricchisce giro_stop con i campi richiesti da Giro Intelligente Ottimizzato.
-- Usa ADD COLUMN IF NOT EXISTS per essere idempotente su DB già aggiornati.

ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS autista_id   UUID;
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS autista_nome TEXT;
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS targa        TEXT;
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS cliente      TEXT;
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS colli        INTEGER;

-- Ordine assegnato al momento della scansione (prima dell'ottimizzazione)
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS ordine_originale   INTEGER;

-- Ordine ricalcolato dall'algoritmo nearest-neighbor (NULL finché non ottimizzato)
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS ordine_ottimizzato INTEGER;
