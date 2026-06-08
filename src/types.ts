import { z } from "zod";

// Zod schema matching §4 specification for AI extraction schema validation
export const DestinazioneSchema = z.object({
  ragione_sociale: z.string().nullable().describe("The delivery shop or client company name. ALWAYS prefer the actual 'Destinazione Merce' if there is one."),
  via: z.string().nullable().describe("Street address of target delivery (e.g., Via Roma 12)"),
  cap: z.string().nullable().describe("Postal Code associated with target delivery address"),
  comune: z.string().nullable().describe("City name associated with target delivery address"),
  provincia: z.string().nullable().describe("Two-letter abbreviation of the provincia (e.g., MI, MB, BG)")
});

export const DocumentoSchema = z.object({
  tipo: z.string().nullable().describe("Type of delivery document (e.g., DDT, D.D.T., Bolla, Bolla di Accompagnamento, Documento di Trasporto)"),
  numero: z.string().nullable().describe("Serial or document number"),
  data: z.string().nullable().describe("Document creation date, in formal format (e.g., YYYY-MM-DD) or fallback string")
});

export const BollaExtractionSchema = z.object({
  mittente: z.string().nullable().describe("The original sender (mittente) company name"),
  destinazione: DestinazioneSchema,
  colli: z.number().nullable().describe("Total number of packages/items (colli) to be delivered as integer. Look for Nr. Colli, N. Colli, Colli, Tot. Colli, or Quantità depending on template. Set null if unknown, missing, scribbled, handwritten or highly ambiguous."),
  colli_confidence: z.enum(["alta", "media", "bassa"]).describe("Confidence level for the extracted colli count. Use 'bassa' if the number is handwritten, ambiguous, crossed out, or not clearly found near the Colli tag. Otherwise 'alta'."),
  documento: DocumentoSchema,
  vettore: z.string().nullable().describe("Name of the courier / carrier (vettore) if printed on the slip"),
  due_indirizzi_rilevati: z.boolean().describe("true if the document has mismatching primary client/invoice address and destination (luogo destinazione) address, indicating the model had to isolate the proper shipping target.")
});

export type BollaExtraction = z.infer<typeof BollaExtractionSchema>;

// UI/Database Consegna Record model definition
export interface ConsegnaRecord {
  id: string;
  giro_id: string | null;
  autista_id?: string | null;
  autista_nome?: string | null;
  targa?: string | null;
  giro_principale?: string | null;
  giro_secondario?: string | null;
  created_at: string;
  mittente: string | null;
  dest_ragione_sociale: string | null;
  dest_via: string | null;
  dest_cap: string | null;
  dest_comune: string | null;
  dest_citta?: string | null;
  dest_provincia: string | null;
  dest_telefono: string | null;
  dest_lat?: number | null;
  dest_lng?: number | null;
  colli: number | null;
  colli_confidence: "alta" | "media" | "bassa";
  doc_tipo: string | null;
  doc_numero: string | null;
  doc_data: string | null;
  vettore: string | null;
  due_indirizzi_rilevati: boolean;
  raw_extraction: any;
  foto_bolla_url: string | null;
  ordine_percorso: number | null;
  geo_destinazione: string | null; // Point coordinates description
  stato: "da_fare" | "in_corso" | "consegnata" | "anomalia" | "da_confermare" | "confermata";
  foto_consegna_url: string | null;
  foto_consegna_originale_url?: string | null;
  nome_autista?: string | null;
  data_ora_consegna?: string | null;
  geo_consegna: string | null;
  ora_consegna: string | null;
  esito?: "consegnato" | "non_consegnato" | "parziale" | null;
  esito_motivo?: string | null;
  esito_note?: string | null;
  colli_consegnati?: number | null;
  colli_mancanti?: number | null;
}

// Driver Interface
export interface AutistaRecord {
  id: string;
  nome: string;
  username: string;
  pin_hash: string;
  attivo: boolean;
  created_at: string;
}

// Vehicle register Interface
export interface VeicoloRecord {
  id: string;
  targa: string;
  modello: string;
  proprietario: string | null;
  note: string | null;
  attivo: boolean;
  created_at: string;
}

// Active Route sheets
export interface GiroRecord {
  id: string;
  data_giro?: string;
  autista_nome?: string | null;
  autista_id: string | null;
  veicolo_id?: string | null;
  targa?: string | null;
  giro_principale?: string | null;
  giro_secondario?: string | null;
  ora_partenza?: string | null;
  data?: string;
  km_iniziali: number;
  km_finali: number | null;
  foto_km_iniz_url?: string | null;
  foto_km_fin_url?: string | null;
  ora_inizio: string | null;
  ora_fine: string | null;
  stato: "aperto" | "chiuso";
  note?: string | null;
  report_json?: any;
  report_inviato_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface GiroStopRecord {
  id: string;
  giro_operativo_id: string;
  consegna_id: string;
  ordine: number;
  indirizzo: string;
  lat: number | null;
  lng: number | null;
  stato: "DA_FARE" | "IN_CORSO" | "CONSEGNATO" | "MANCATO" | "PARZIALE";
  created_at: string;
  updated_at?: string;
}

// Incidents / Anomalies
export interface AnomaliaRecord {
  id: string;
  consegna_id: string;
  tipo: "assente" | "danneggiato" | "mancante" | "rifiutata" | "indirizzo_errato" | "altro";
  note: string | null;
  foto_url: string | null;
  geo: string | null;
  created_at: string;
}

// Fuel reports
export interface RifornimentoRecord {
  id: string;
  giro_id: string;
  importo: number;
  litri: number;
  distributore: string | null;
  foto_scontrino_url: string | null;
  created_at: string;
}

// Role Authorization Session representation
export interface UserSession {
  role: "autista" | "ufficio";
  username: string;
  nome: string;
  token?: string;
  autistaId?: string; // If role is autista
}
