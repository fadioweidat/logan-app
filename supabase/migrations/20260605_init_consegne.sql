-- Migration: Init Consegne Table
-- Target database client: Supabase (PostgreSQL)

-- Enable PostGIS extension (pre-enabled or ready for future maps geolocation calculations)
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Create Table consegne
CREATE TABLE IF NOT EXISTS public.consegne (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at               TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  
  -- Extracted data fields
  mittente                 TEXT,
  dest_ragione_sociale     TEXT,
  dest_via                 TEXT,
  dest_cap                 TEXT,
  dest_comune              TEXT,
  dest_provincia           TEXT,
  colli                    INTEGER,
  colli_confidence         TEXT, -- 'alta' | 'media' | 'bassa'
  doc_tipo                 TEXT,
  doc_numero               TEXT,
  doc_data                 DATE,
  vettore                  TEXT,
  due_indirizzi_rilevati   BOOLEAN DEFAULT false NOT NULL,
  
  -- Raw data and audit logging
  raw_extraction           JSONB,
  foto_bolla_url           TEXT,
  
  -- Workflow states
  stato                    TEXT DEFAULT 'da_confermare' NOT NULL -- 'da_confermare' | 'confermata'
);

-- Row Level Security (RLS) Enablement
ALTER TABLE public.consegne ENABLE ROW LEVEL SECURITY;

-- Creating development / permissive policy
-- (In production, restrict to authenticated delivery riders)
CREATE POLICY "Permissive development access" 
  ON public.consegne 
  FOR ALL 
  USING (true)
  WITH CHECK (true);
