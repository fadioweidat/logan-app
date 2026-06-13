-- Add fascia_giro to giri_operativi
ALTER TABLE public.giri_operativi
  ADD COLUMN IF NOT EXISTS fascia_giro TEXT;

NOTIFY pgrst, 'reload schema';
