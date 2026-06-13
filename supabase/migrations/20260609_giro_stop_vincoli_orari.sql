-- Aggiunge i vincoli orari e la priorità a giro_stop.
-- Usato da "Analizza percorso" per rispettare le finestre orarie dei clienti.
-- Tutti i campi sono opzionali: se assenti il sistema tratta lo stop come libero.

ALTER TABLE public.giro_stop
  ADD COLUMN IF NOT EXISTS time_window_type TEXT DEFAULT 'nessuno'
    CHECK (time_window_type IN (
      'nessuno', 'mattina', 'pomeriggio', 'prima_possibile',
      'dopo_orario', 'entro_orario', 'fascia_oraria', 'tassativo'
    ));

-- Orario in formato "HH:MM" (es. "08:30")
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS time_window_start TEXT;
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS time_window_end   TEXT;

ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS is_time_sensitive BOOLEAN DEFAULT false;
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS priority_level    INTEGER DEFAULT 0;
ALTER TABLE public.giro_stop ADD COLUMN IF NOT EXISTS note_orario       TEXT;
