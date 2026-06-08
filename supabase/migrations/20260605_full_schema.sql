-- Migration: Full Schema Definition
-- Target: Supabase (PostgreSQL)

-- Enable PostGIS extension for geolocation coordinates (Point map markers)
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 1. Table: autisti (Drivers)
CREATE TABLE IF NOT EXISTS public.autisti (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome                     TEXT NOT NULL,
  username                 TEXT NOT NULL UNIQUE,
  pin_hash                 TEXT NOT NULL, -- Hashed or plain-salted secret PIN for logins
  attivo                   BOOLEAN DEFAULT true NOT NULL,
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- 2. Table: veicoli (Vehicles register)
CREATE TABLE IF NOT EXISTS public.veicoli (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  targa                    TEXT NOT NULL UNIQUE,
  modello                  TEXT NOT NULL,
  proprietario             TEXT,
  note                     TEXT,
  attivo                   BOOLEAN DEFAULT true NOT NULL,
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- 3. Table: giri (Active route sheets)
CREATE TABLE IF NOT EXISTS public.giri (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  autista_id               UUID REFERENCES public.autisti(id) ON DELETE SET NULL,
  veicolo_id               UUID REFERENCES public.veicoli(id) ON DELETE SET NULL,
  data                     DATE DEFAULT CURRENT_DATE NOT NULL,
  km_iniziali              INTEGER NOT NULL,
  km_finali                INTEGER,
  foto_km_iniz_url         TEXT,
  foto_km_fin_url          TEXT,
  ora_inizio               TIMESTAMP WITH TIME ZONE DEFAULT now(),
  ora_fine                 TIMESTAMP WITH TIME ZONE,
  stato                    TEXT DEFAULT 'aperto' NOT NULL CHECK (stato IN ('aperto', 'chiuso')),
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- 4. Table: consegne (Delivery drop documents)
-- Modify/Create to match complete logistics status flow and geometry fields
CREATE TABLE IF NOT EXISTS public.consegne (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giro_id                  UUID REFERENCES public.giri(id) ON DELETE SET NULL,
  
  -- Extracted inputs from DDT
  mittente                 TEXT,
  dest_ragione_sociale     TEXT,
  dest_via                 TEXT,
  dest_cap                 TEXT,
  dest_comune              TEXT,
  dest_provincia           TEXT,
  dest_telefono            TEXT,
  
  -- Quantities
  colli                    INTEGER,
  colli_confidence         TEXT CHECK (colli_confidence IN ('alta', 'media', 'bassa')),
  
  -- Secondary meta details
  doc_tipo                 TEXT,
  doc_numero               TEXT,
  doc_data                 DATE,
  vettore                  TEXT,
  due_indirizzi_rilevati   BOOLEAN DEFAULT false NOT NULL,
  
  -- Raw payload & camera files
  raw_extraction           JSONB,
  foto_bolla_url           TEXT,
  
  -- Logistics tracking variables
  ordine_percorso          INTEGER,
  geo_destinazione         GEOGRAPHY(POINT, 4326), -- Geocoded delivery GPS position
  stato                    TEXT DEFAULT 'da_fare' NOT NULL CHECK (stato IN ('da_fare', 'in_corso', 'consegnata', 'anomalia', 'da_confermare')),
  
  -- Proof of delivery variables
  foto_consegna_url        TEXT,
  geo_consegna             GEOGRAPHY(POINT, 4326), -- Driver actual timestamped GPS fix
  ora_consegna             TIMESTAMP WITH TIME ZONE,
  
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- 5. Table: anomalie (Incident delivery logs)
CREATE TABLE IF NOT EXISTS public.anomalie (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consegna_id              UUID REFERENCES public.consegne(id) ON DELETE CASCADE NOT NULL,
  tipo                     TEXT NOT NULL CHECK (tipo IN ('assente', 'danneggiato', 'mancante', 'rifiutata', 'indirizzo_errato', 'altro')),
  note                     TEXT,
  foto_url                 TEXT,
  geo                      GEOGRAPHY(POINT, 4326), -- Geolocation of reported issue
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- 6. Table: rifornimenti (Fuel logs)
CREATE TABLE IF NOT EXISTS public.rifornimenti (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  giro_id                  UUID REFERENCES public.giri(id) ON DELETE CASCADE NOT NULL,
  importo                  NUMERIC(10,2) NOT NULL,
  litri                    NUMERIC(10,2) NOT NULL,
  distributore             TEXT,
  foto_scontrino_url       TEXT,
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS across all configured tables
ALTER TABLE public.autisti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veicoli ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giri ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consegne ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anomalie ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rifornimenti ENABLE ROW LEVEL SECURITY;

-- Creating development access policies (can be tightened with roles)
CREATE POLICY "Permissive access autisti" ON public.autisti FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access veicoli" ON public.veicoli FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access giri" ON public.giri FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access consegne_v2" ON public.consegne FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access anomalie" ON public.anomalie FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Permissive access rifornimenti" ON public.rifornimenti FOR ALL USING (true) WITH CHECK (true);
