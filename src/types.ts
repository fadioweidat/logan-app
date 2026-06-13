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

// Conteggio colli plausibile per una consegna: intero 1..999.
// Qualsiasi valore fuori da questo range indica che l'OCR ha letto un barcode,
// un numero DDT o un seriale invece del numero di colli (es. 53655167).
const COLLI_MAX = 999;
export function normalizeColliValue(raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const i = Math.trunc(n);
  return i >= 1 && i <= COLLI_MAX ? i : null;
}

export const BollaExtractionSchema = z
  .object({
    mittente: z.string().nullable().describe("The original sender (mittente) company name"),
    destinazione: DestinazioneSchema,
    colli: z.number().nullable().describe("Total number of packages/items (colli) to be delivered as integer. Look for Nr. Colli, N. Colli, Colli, Tot. Colli, or Quantità depending on template. Set null if unknown, missing, scribbled, handwritten or highly ambiguous."),
    colli_confidence: z.enum(["alta", "media", "bassa"]).describe("Confidence level for the extracted colli count. Use 'bassa' if the number is handwritten, ambiguous, crossed out, or not clearly found near the Colli tag. Otherwise 'alta'."),
    documento: DocumentoSchema,
    vettore: z.string().nullable().describe("Name of the courier / carrier (vettore) if printed on the slip"),
    due_indirizzi_rilevati: z.boolean().describe("true if the document has mismatching primary client/invoice address and destination (luogo destinazione) address, indicating the model had to isolate the proper shipping target.")
  })
  // Normalizzazione al confine di ingresso: il campo `colli` dell'AI è la sorgente
  // del dato. Qui — e solo qui — lo riportiamo a un valore plausibile, così che il
  // resto del sistema riceva sempre un colli corretto (root fix, non solo UI).
  .transform((data) => {
    const colli = normalizeColliValue(data.colli);
    return {
      ...data,
      colli,
      // se l'AI aveva dato un valore implausibile, la confidence non può restare "alta"
      colli_confidence: colli === null ? ("bassa" as const) : data.colli_confidence,
    };
  });

export type BollaExtraction = z.infer<typeof BollaExtractionSchema>;

export type DeliveryStatus =
  | "pending"
  | "assigned"
  | "in_progress"
  | "delivered"
  | "partial"
  | "failed"
  | "rejected"
  | "returned"
  | "suspended"
  // Legacy statuses kept while the current driver UI is migrated.
  | "da_fare"
  | "in_corso"
  | "consegnata"
  | "anomalia"
  | "da_confermare"
  | "confermata";

export type ValidationStatus = "da_validare" | "validata" | "corretta" | "scartata";

export type RejectReason =
  | "fuori_peso"
  | "troppo_voluminoso"
  | "indirizzo_errato"
  | "cliente_assente"
  | "impossibile_parcheggiare"
  | "zona_non_fattibile"
  | "problema_sicurezza"
  | "merce_non_pronta"
  | "rifiutato"
  | "telefono_irraggiungibile"
  | "altro";

export interface AiField<T = string | number | boolean | string[] | null> {
  value: T;
  confidence: number;
  source?: "ai" | "manual" | "generated";
}

export interface ArticoloSpedizione {
  codice?: string | null;
  descrizione?: string | null;
  quantita?: number | null;
  uds?: string | null;
}

// UI/Database Consegna Record model definition
export interface ConsegnaRecord {
  id: string;
  giro_id: string | null;
  giornata_id?: string | null;
  documento_id?: string | null;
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
  geocoding_status?: string | null;
  geocoding_provider?: string | null;
  geocoding_updated_at?: string | null;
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
  optimized_order?: number | null;
  estimated_km?: number | null;
  estimated_minutes?: number | null;
  geo_destinazione: string | null;
  stato: DeliveryStatus;
  validation_status?: ValidationStatus | null;
  ai_fields?: Record<string, AiField> | null;
  manual_fields?: Record<string, unknown> | null;
  generated_fields?: Record<string, unknown> | null;
  codici_uds?: string[] | null;
  articoli?: ArticoloSpedizione[] | null;
  peso_kg?: number | null;
  priorita?: number | null;
  note_operative?: string | null;
  reject_reason?: RejectReason | null;
  reject_solution?: any;
  rejected_at?: string | null;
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
  tipo_stop?: "delivery" | "pickup" | null;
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
  km_attuali?: number;
  km_ultimo_tagliando?: number;
  intervallo_tagliando_km?: number;
  stato_operativo?: "operativo" | "fermo" | "manutenzione";
  prossimo_tagliando_km?: number;
  km_mancanti?: number;
  avviso_tagliando?: string | null;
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
  fascia_giro?: string | null;
  ora_partenza?: string | null;
  data?: string;
  km_iniziali: number;
  km_finali: number | null;
  foto_km_iniz_url?: string | null;
  foto_km_fin_url?: string | null;
  ora_inizio: string | null;
  ora_fine: string | null;
  stato: "aperto" | "chiuso" | "sospeso";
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
  ordine_originale?: number | null;
  ordine_ottimizzato?: number | null;
  indirizzo: string;
  lat: number | null;
  lng: number | null;
  stato: "DA_FARE" | "IN_CORSO" | "CONSEGNATO" | "MANCATO" | "PARZIALE";
  autista_id?: string | null;
  autista_nome?: string | null;
  targa?: string | null;
  cliente?: string | null;
  colli?: number | null;
  time_window_type?: "nessuno" | "mattina" | "pomeriggio" | "prima_possibile" | "dopo_orario" | "entro_orario" | "fascia_oraria" | "tassativo";
  time_window_start?: string | null;
  time_window_end?: string | null;
  is_time_sensitive?: boolean;
  priority_level?: number;
  note_orario?: string | null;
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

export interface GiornataLavoroRecord {
  id: string;
  data: string;
  magazzino: string | null;
  mittente: string | null;
  stato: "draft" | "documenti" | "validazione" | "pianificazione" | "approvata" | "chiusa";
  autisti_disponibili: any[];
  veicoli_disponibili: any[];
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentoScansionatoRecord {
  id: string;
  giornata_id: string | null;
  tipo: "ddt" | "bolla" | "collo" | "etichetta_collo" | "packing_list" | "altro";
  file_url: string;
  mime_type: string | null;
  nome_file: string | null;
  stato: "uploaded" | "processing" | "extracted" | "failed" | "validated" | "archived";
  uploaded_by: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface EstrazioneAiRecord {
  id: string;
  documento_id: string;
  consegna_id: string | null;
  provider: string;
  extracted_json: any;
  field_confidence: Record<string, number>;
  generated_json: any;
  stato: "draft" | "needs_review" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface GiroAiPropostaRecord {
  id: string;
  giornata_id: string | null;
  stato: "proposta" | "approvata" | "rigenerata" | "scartata";
  input_json: any;
  output_json: any;
  alert_json: any[];
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}
