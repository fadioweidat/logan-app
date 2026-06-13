-- Fix: chiudi tutti i giri orfani con ora_fine NULL e stato='aperto' che hanno km_finali impostato
-- (chiusura parzialmente riuscita: km_finali salvato, ma stato/ora_fine non aggiornati per bug PGRST116)
UPDATE public.giri_operativi
SET
  stato      = 'chiuso',
  ora_fine   = now(),
  updated_at = now()
WHERE
  stato    = 'aperto'
  AND km_finali IS NOT NULL
  AND ora_fine IS NULL;

-- Cleanup aggiuntivo: chiudi qualsiasi giro aperto da più di 24 ore (orfano abbandonato)
UPDATE public.giri_operativi
SET
  stato      = 'chiuso',
  ora_fine   = ora_inizio + INTERVAL '8 hours',
  updated_at = now(),
  note       = COALESCE(note || ' | ', '') || 'Chiuso automaticamente: giro orfano > 24h'
WHERE
  stato    = 'aperto'
  AND ora_fine IS NULL
  AND ora_inizio < now() - INTERVAL '24 hours';
