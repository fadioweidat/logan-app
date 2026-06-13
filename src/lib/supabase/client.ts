import { createClient, SupabaseClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";
import { ConsegnaRecord, DeliveryStatus, GiroRecord, GiroStopRecord, AnomaliaRecord, RifornimentoRecord } from "../../types";

let supabaseInstance: SupabaseClient | null = null;
let isInitialized = false;

// Determine if the database should run in strict production mode (no local fallback allowed)
export function isProductionMode(): boolean {
  const dbEnv = (process.env.DATABASE_ENVIRONMENT || "").trim().toLowerCase();
  const nodeEnv = (process.env.NODE_ENV || "").trim().toLowerCase();
  
  if (dbEnv === "production" || dbEnv === "prod") return true;
  if (dbEnv === "development" || dbEnv === "dev") return false;
  if (process.env.SUPABASE_STRICT_PRODUCTION === "true") return true;
  
  return nodeEnv === "production";
}

// Exception wrapper that triggers in production instead of logging and falling back
function handleDatabaseError(methodName: string, tableName: string, error: any) {
  console.error("Supabase query error", {
    function: methodName,
    table: tableName,
    code: error?.code,
    message: error?.message,
    details: error?.details,
    hint: error?.hint,
    raw: error,
  });

  if (isProductionMode()) {
    const code = error?.code ? `[${error.code}] ` : "";
    const details = error?.details ? ` Details: ${error.details}` : "";
    const hint = error?.hint ? ` Hint: ${error.hint}` : "";
    throw new Error(`${methodName} su ${tableName}: ${code}${error?.message || String(error)}${details}${hint}`);
  }
}

// Retrieve client or crash appropriately in production mode
function getOrThrowSupabase(methodName: string): SupabaseClient | null {
  const sb = getSupabase();
  if (!sb && isProductionMode()) {
    console.error(`Supabase Client not initialized inside ${methodName} (Production Mode)`);
    throw new Error("Database non raggiungibile. Controllare connessione o configurazione Supabase.");
  }
  return sb;
}

function isValidUrl(str: string | undefined): boolean {
  if (!str) return false;
  const val = str.trim();
  if (val === "" || val.toLowerCase().includes("placeholder") || val.toLowerCase().includes("your_supabase")) {
    return false;
  }
  return val.startsWith("http://") || val.startsWith("https://");
}

export function getSupabase(): SupabaseClient | null {
  if (!isInitialized) {
    let url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
    let key = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();

    // Clean up potential prefixes and quotes
    if (url.startsWith("SUPABASE_URL=")) {
      url = url.substring("SUPABASE_URL=".length).trim();
    }
    if (key.startsWith("SUPABASE_ANON_KEY=")) {
      key = key.substring("SUPABASE_ANON_KEY=".length).trim();
    }
    if (url.startsWith('"') && url.endsWith('"')) {
      url = url.substring(1, url.length - 1).trim();
    }
    if (url.startsWith("'") && url.endsWith("'")) {
      url = url.substring(1, url.length - 1).trim();
    }
    if (key.startsWith('"') && key.endsWith('"')) {
      key = key.substring(1, key.length - 1).trim();
    }
    if (key.startsWith("'") && key.endsWith("'")) {
      key = key.substring(1, key.length - 1).trim();
    }

    if (isValidUrl(url) && key && !key.toLowerCase().includes("placeholder")) {
      try {
        supabaseInstance = createClient(url, key, {
          auth: {
            persistSession: false,
          },
        });
        console.log("Supabase Client successfully initialized connected to:", url);
      } catch (err) {
        console.error("Failed to construct Supabase client:", err);
      }
    } else {
      if (isProductionMode()) {
        console.error("Database non raggiungibile. Controllare connessione o configurazione Supabase.");
      } else {
        console.info(
          "Supabase variables are empty or invalid. Operating in Local Fallback Mode (only allowed in DEV due to isProductionMode restrictions)."
        );
      }
    }
    isInitialized = true;
  }
  return supabaseInstance;
}

// Ensure local directories exist for mock local storage fallback (Dev mode only)
const DATA_DIR = path.join(process.cwd(), "data");
const FOTO_DIR = path.join(DATA_DIR, "foto");
const DB_FILE = path.join(DATA_DIR, "consegne.json");
const GIRI_FILE = path.join(DATA_DIR, "giri.json");
const GIRI_OPERATIVI_TABLE = "giri_operativi";
const GIRO_STOP_TABLE = "giro_stop";
const ANOMALIE_FILE = path.join(DATA_DIR, "anomalie.json");
const RIFORNIMENTI_FILE = path.join(DATA_DIR, "rifornimenti.json");

function ensureDirsExist() {
  if (isProductionMode()) {
    return; // Block local file fallback checks in production
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(FOTO_DIR)) {
    fs.mkdirSync(FOTO_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2), "utf-8");
  }
  if (!fs.existsSync(GIRI_FILE)) {
    fs.writeFileSync(GIRI_FILE, JSON.stringify([], null, 2), "utf-8");
  }
  if (!fs.existsSync(ANOMALIE_FILE)) {
    fs.writeFileSync(ANOMALIE_FILE, JSON.stringify([], null, 2), "utf-8");
  }
  if (!fs.existsSync(RIFORNIMENTI_FILE)) {
    fs.writeFileSync(RIFORNIMENTI_FILE, JSON.stringify([], null, 2), "utf-8");
  }
}

// Unified repository for Consegne data
export class ConsegneRepository {
  static async getAll(): Promise<ConsegnaRecord[]> {
    const sb = getOrThrowSupabase("ConsegneRepository.getAll");
    if (sb) {
      try {
        const { data, error } = await sb
          .from("consegne")
          .select("*")
          .order("created_at", { ascending: false });
        
        if (error) throw error;
        return (data || []) as ConsegnaRecord[];
      } catch (error) {
        handleDatabaseError("ConsegneRepository.getAll", "consegne", error);
      }
    }

    throw new Error("Supabase public.consegne non disponibile: lettura locale disabilitata.");
  }

  static async getById(id: string): Promise<ConsegnaRecord | null> {
    const sb = getOrThrowSupabase("ConsegneRepository.getById");
    if (sb) {
      try {
        const { data, error } = await sb
          .from("consegne")
          .select("*")
          .eq("id", id)
          .single();
        if (error) throw error;
        return data as ConsegnaRecord;
      } catch (error) {
        handleDatabaseError("ConsegneRepository.getById", "consegne", error);
      }
    }

    throw new Error("Supabase public.consegne non disponibile: lettura locale disabilitata.");
  }

  static async insert(record: Omit<ConsegnaRecord, "id" | "created_at">): Promise<ConsegnaRecord> {
    const newId = crypto.randomUUID();
    const nowStr = new Date().toISOString();
    const fullRecord: ConsegnaRecord = {
      id: newId,
      created_at: nowStr,
      ...record,
    };

    const sb = getOrThrowSupabase("ConsegneRepository.insert");
    if (sb) {
      try {
        const { data, error } = await sb
          .from("consegne")
          .insert([fullRecord])
          .select()
          .single();
        if (error) throw error;
        return data as ConsegnaRecord;
      } catch (error) {
        handleDatabaseError("ConsegneRepository.insert", "consegne", error);
      }
    }

    throw new Error("Supabase public.consegne non disponibile: inserimento locale disabilitato.");
  }

  static async updateStatus(id: string, stato: DeliveryStatus, updatedFields?: Partial<ConsegnaRecord>): Promise<ConsegnaRecord> {
    const sb = getOrThrowSupabase("ConsegneRepository.updateStatus");
    if (sb) {
      try {
        const { data, error } = await sb
          .from("consegne")
          .update({ stato, ...updatedFields })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return data as ConsegnaRecord;
      } catch (error) {
        handleDatabaseError("ConsegneRepository.updateStatus", "consegne", error);
      }
    }

    throw new Error("Supabase public.consegne non disponibile: aggiornamento locale disabilitato.");
  }

  static async delete(id: string): Promise<boolean> {
    const sb = getOrThrowSupabase("ConsegneRepository.delete");
    if (sb) {
      try {
        const { error } = await sb
          .from("consegne")
          .delete()
          .eq("id", id);
        if (error) throw error;
        return true;
      } catch (error) {
        handleDatabaseError("ConsegneRepository.delete", "consegne", error);
      }
    }

    throw new Error("Supabase public.consegne non disponibile: eliminazione locale disabilitata.");
  }

  static async uploadPhoto(imageBase64: string, mimeType: string): Promise<string> {
    const filename = `bolla_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${
      mimeType.split("/")[1] || "jpg"
    }`;

    // Convert raw base64 data to binary buffer
    const buffer = Buffer.from(imageBase64, "base64");

    const sb = getOrThrowSupabase("ConsegneRepository.uploadPhoto");
    if (sb) {
      try {
        // Attempt upload to 'bolle' storage bucket
        const { error } = await sb.storage
          .from("bolle")
          .upload(filename, buffer, {
            contentType: mimeType,
            cacheControl: "3600",
            upsert: false,
          });

        if (error) throw error;

        const { data } = sb.storage.from("bolle").getPublicUrl(filename);
        return data.publicUrl;
      } catch (error) {
        handleDatabaseError("ConsegneRepository.uploadPhoto", "storage.bolle", error);
      }
    }

    throw new Error("Supabase storage.bolle non disponibile: salvataggio locale disabilitato.");
  }
}

export class GiriRepository {
  static async getAll(): Promise<GiroRecord[]> {
    const sb = getOrThrowSupabase("GiriRepository.getAll");
    if (sb) {
      try {
        const { data, error } = await sb
          .from(GIRI_OPERATIVI_TABLE)
          .select("*")
          .order("data_giro", { ascending: false })
          .order("created_at", { ascending: false });
        if (error) throw error;
        return (data || []) as GiroRecord[];
      } catch (err) {
        handleDatabaseError("GiriRepository.getAll", GIRI_OPERATIVI_TABLE, err);
      }
    }
    ensureDirsExist();
    try {
      const content = fs.readFileSync(GIRI_FILE, "utf-8");
      const records = JSON.parse(content) as GiroRecord[];
      return records.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch {
      return [];
    }
  }

  static async getById(id: string): Promise<GiroRecord | null> {
    const sb = getOrThrowSupabase("GiriRepository.getById");
    if (sb) {
      try {
        const { data, error } = await sb.from(GIRI_OPERATIVI_TABLE).select("*").eq("id", id).single();
        if (error) throw error;
        return data as GiroRecord;
      } catch (err) {
        handleDatabaseError("GiriRepository.getById", GIRI_OPERATIVI_TABLE, err);
      }
    }
    ensureDirsExist();
    try {
      const content = fs.readFileSync(GIRI_FILE, "utf-8");
      const records = JSON.parse(content) as GiroRecord[];
      return records.find((r) => r.id === id) || null;
    } catch {
      return null;
    }
  }

  static async getActiveByAutista(autistaId: string): Promise<GiroRecord | null> {
    const sb = getOrThrowSupabase("GiriRepository.getActiveByAutista");
    const today = new Date().toISOString().split("T")[0];
    const aliases = new Set<string>([autistaId]);
    if (sb) {
      try {
        try {
          const { data: autista } = await sb
            .from("autisti")
            .select("id,nome,username")
            .eq("id", autistaId)
            .maybeSingle();
          if (autista?.username) aliases.add(String(autista.username));
          if (autista?.nome) {
            const legacy = String(autista.nome)
              .trim()
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "");
            if (legacy) aliases.add(`driver-${legacy}`);
          }
        } catch { /* alias lookup is best effort */ }

        // PREVENZIONE: auto-chiudi i giri orfani di giorni passati (data_giro < oggi, ora_fine NULL).
        // Un giro aperto di un giorno precedente è abbandonato: non deve mai riapparire.
        const { data: stale } = await sb
          .from(GIRI_OPERATIVI_TABLE)
          .select("id,data_giro,km_iniziali")
          .in("autista_id", Array.from(aliases))
          .eq("stato", "aperto")
          .is("ora_fine", null)
          .lt("data_giro", today);
        if (stale && stale.length > 0) {
          for (const g of stale) {
            await sb.from(GIRI_OPERATIVI_TABLE).update({
              stato: "chiuso",
              ora_fine: new Date().toISOString(),
              km_finali: (g.km_iniziali ?? 0),
              note: "Chiuso automaticamente: giro orfano di giorno precedente.",
              updated_at: new Date().toISOString(),
            }).eq("id", g.id);
          }
        }

        // Only 'aperto' is valid — 'in_corso' cannot exist (CHECK constraint allows only aperto/chiuso)
        console.log("[ACTIVE_GIRO_SOURCE] Supabase query: autista_id aliases=", Array.from(aliases).join(","), "stato=aperto data_giro=", today);
        const { data, error } = await sb
          .from(GIRI_OPERATIVI_TABLE)
          .select("*")
          .in("autista_id", Array.from(aliases))
          .eq("stato", "aperto")
          .eq("data_giro", today)
          .is("ora_fine", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        console.log("[ACTIVE_GIRO_SOURCE] Supabase risposta raw:", data ? JSON.stringify({ id: (data as any).id, stato: (data as any).stato, targa: (data as any).targa, data_giro: (data as any).data_giro, ora_fine: (data as any).ora_fine }) : "null");

        // Defensive: if giro has km_finali set but ora_fine still NULL, the close partially
        // succeeded (UPDATE split failed mid-way). Auto-close it and return null.
        if (data && (data as any).km_finali != null) {
          await sb.from(GIRI_OPERATIVI_TABLE).update({
            stato: "chiuso",
            ora_fine: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }).eq("id", (data as any).id);
          console.warn(`[getActiveByAutista] Auto-closed partially-closed giro ${(data as any).id}`);
          return null;
        }

        return data as GiroRecord | null;
      } catch (err) {
        console.error("[ACTIVE_GIRO_SOURCE] Supabase ERRORE (fallback al file):", (err as any)?.message || err);
        handleDatabaseError("GiriRepository.getActiveByAutista", GIRI_OPERATIVI_TABLE, err);
      }
    }
    console.log("[ACTIVE_GIRO_SOURCE] FILE FALLBACK — lettura", GIRI_FILE);
    ensureDirsExist();
    try {
      const content = fs.readFileSync(GIRI_FILE, "utf-8");
      const records = JSON.parse(content) as GiroRecord[];
      const found = records.find((r) => r.autista_id && aliases.has(r.autista_id) && ["aperto", "in_corso"].includes(r.stato) && (r.data_giro || r.data) === today && !r.ora_fine) || null;
      console.log("[ACTIVE_GIRO_SOURCE] FILE FALLBACK risultato:", found ? JSON.stringify({ id: found.id, stato: (found as any).stato, targa: (found as any).targa }) : "null");
      return found;
    } catch {
      console.log("[ACTIVE_GIRO_SOURCE] FILE FALLBACK: file non trovato, ritorno null");
      return null;
    }
  }

  static async insert(record: Omit<GiroRecord, "id" | "created_at" | "updated_at">): Promise<GiroRecord> {
    const newId = crypto.randomUUID();
    const nowStr = new Date().toISOString();
    const fullRecord: GiroRecord = {
      id: newId,
      created_at: nowStr,
      updated_at: nowStr,
      ...record,
    };

    const sb = getOrThrowSupabase("GiriRepository.insert");
    if (sb) {
      try {
        const { data, error } = await sb.from(GIRI_OPERATIVI_TABLE).insert([fullRecord]).select().single();
        if (error) throw error;
        return data as GiroRecord;
      } catch (err) {
        handleDatabaseError("GiriRepository.insert", GIRI_OPERATIVI_TABLE, err);
      }
    }

    ensureDirsExist();
    try {
      const content = fs.readFileSync(GIRI_FILE, "utf-8");
      const records = JSON.parse(content) as GiroRecord[];
      records.push(fullRecord);
      fs.writeFileSync(GIRI_FILE, JSON.stringify(records, null, 2), "utf-8");
      return fullRecord;
    } catch (err: any) {
      throw new Error(`Failed to insert giro: ${err.message}`);
    }
  }

  static async update(id: string, updates: Partial<GiroRecord>): Promise<GiroRecord> {
    const sb = getOrThrowSupabase("GiriRepository.update");
    const updatesWithTimestamp = { ...updates, updated_at: new Date().toISOString() };
    if (sb) {
      try {
        // Separate UPDATE from SELECT: .update().select().single() throws PGRST116 when
        // RLS filters the returned row even though the UPDATE committed successfully.
        // This caused silent fallback to local file while Supabase stayed stale ("aperto").
        const { error: updateError } = await sb
          .from(GIRI_OPERATIVI_TABLE)
          .update(updatesWithTimestamp)
          .eq("id", id);
        if (updateError) throw updateError;

        // Fetch the updated record separately (best effort)
        const { data, error: fetchError } = await sb
          .from(GIRI_OPERATIVI_TABLE)
          .select("*")
          .eq("id", id)
          .single();
        if (!fetchError && data) return data as GiroRecord;
        // SELECT failed but UPDATE committed — synthesize from local file + applied changes
        try {
          const local = JSON.parse(fs.readFileSync(GIRI_FILE, "utf-8")) as GiroRecord[];
          const localRec = local.find((r) => r.id === id);
          if (localRec) return { ...localRec, ...updatesWithTimestamp };
        } catch { /* ignore local file errors */ }
        return { id, km_iniziali: 0, km_finali: null, autista_id: null, ora_inizio: null, ora_fine: null, stato: "chiuso", created_at: new Date().toISOString(), ...updatesWithTimestamp } as GiroRecord;
      } catch (err) {
        handleDatabaseError("GiriRepository.update", GIRI_OPERATIVI_TABLE, err);
        // Re-throw when Supabase IS configured: prevent false-success fallback that leaves
        // Supabase stale (stato='aperto') while local file says 'chiuso'.
        throw err;
      }
    }

    // File fallback — only reached when Supabase is NOT configured (sb === null)
    ensureDirsExist();
    try {
      const content = fs.readFileSync(GIRI_FILE, "utf-8");
      const records = JSON.parse(content) as GiroRecord[];
      const idx = records.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error("Giro non trovato");
      records[idx] = { ...records[idx], ...updatesWithTimestamp };
      fs.writeFileSync(GIRI_FILE, JSON.stringify(records, null, 2), "utf-8");
      return records[idx];
    } catch (err: any) {
      throw new Error(`Failed to update giro: ${err.message}`);
    }
  }
}

export class GiroStopRepository {
  static async getByGiro(giroOperativoId: string): Promise<GiroStopRecord[]> {
    const sb = getOrThrowSupabase("GiroStopRepository.getByGiro");
    if (sb) {
      try {
        const { data, error } = await sb
          .from(GIRO_STOP_TABLE)
          .select("*")
          .eq("giro_operativo_id", giroOperativoId)
          .order("ordine", { ascending: true })
          .order("created_at", { ascending: true });
        if (error) throw error;
        return (data || []) as GiroStopRecord[];
      } catch (err) {
        handleDatabaseError("GiroStopRepository.getByGiro", GIRO_STOP_TABLE, err);
      }
    }
    throw new Error("Supabase public.giro_stop non disponibile.");
  }

  static async getByConsegna(consegnaId: string): Promise<GiroStopRecord | null> {
    const sb = getOrThrowSupabase("GiroStopRepository.getByConsegna");
    if (sb) {
      try {
        const { data, error } = await sb
          .from(GIRO_STOP_TABLE)
          .select("*")
          .eq("consegna_id", consegnaId)
          .maybeSingle();
        if (error) throw error;
        return data as GiroStopRecord | null;
      } catch (err) {
        handleDatabaseError("GiroStopRepository.getByConsegna", GIRO_STOP_TABLE, err);
      }
    }
    throw new Error("Supabase public.giro_stop non disponibile.");
  }

  static async upsert(record: Omit<GiroStopRecord, "id" | "created_at" | "updated_at">): Promise<GiroStopRecord> {
    const sb = getOrThrowSupabase("GiroStopRepository.upsert");
    if (sb) {
      try {
        const { data, error } = await sb
          .from(GIRO_STOP_TABLE)
          .upsert([{ ...record, updated_at: new Date().toISOString() }], { onConflict: "consegna_id" })
          .select()
          .single();
        if (error) throw error;
        return data as GiroStopRecord;
      } catch (err) {
        handleDatabaseError("GiroStopRepository.upsert", GIRO_STOP_TABLE, err);
      }
    }
    throw new Error("Supabase public.giro_stop non disponibile.");
  }

  static async update(id: string, updates: Partial<GiroStopRecord>): Promise<GiroStopRecord> {
    const sb = getOrThrowSupabase("GiroStopRepository.update");
    if (sb) {
      try {
        const { data, error } = await sb
          .from(GIRO_STOP_TABLE)
          .update({ ...updates, updated_at: new Date().toISOString() })
          .eq("id", id)
          .select()
          .single();
        if (error) throw error;
        return data as GiroStopRecord;
      } catch (err) {
        handleDatabaseError("GiroStopRepository.update", GIRO_STOP_TABLE, err);
      }
    }
    throw new Error("Supabase public.giro_stop non disponibile.");
  }

  static async updateByConsegna(consegnaId: string, updates: Partial<GiroStopRecord>): Promise<GiroStopRecord | null> {
    const existing = await this.getByConsegna(consegnaId);
    if (!existing) return null;
    return this.update(existing.id, updates);
  }
}

export class AnomalieRepository {
  static async getAll(): Promise<AnomaliaRecord[]> {
    const sb = getOrThrowSupabase("AnomalieRepository.getAll");
    if (sb) {
      try {
        const { data, error } = await sb.from("anomalie").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return (data || []) as AnomaliaRecord[];
      } catch (err) {
        handleDatabaseError("AnomalieRepository.getAll", "anomalie", err);
      }
    }
    ensureDirsExist();
    try {
      const content = fs.readFileSync(ANOMALIE_FILE, "utf-8");
      return JSON.parse(content) as AnomaliaRecord[];
    } catch {
      return [];
    }
  }

  static async insert(record: Omit<AnomaliaRecord, "id" | "created_at">): Promise<AnomaliaRecord> {
    const newId = crypto.randomUUID();
    const nowStr = new Date().toISOString();
    const fullRecord: AnomaliaRecord = {
      id: newId,
      created_at: nowStr,
      ...record
    };

    const sb = getOrThrowSupabase("AnomalieRepository.insert");
    if (sb) {
      try {
        const { data, error } = await sb.from("anomalie").insert([fullRecord]).select().single();
        if (error) throw error;
        return data as AnomaliaRecord;
      } catch (err) {
        handleDatabaseError("AnomalieRepository.insert", "anomalie", err);
      }
    }

    ensureDirsExist();
    try {
      const content = fs.readFileSync(ANOMALIE_FILE, "utf-8");
      const records = JSON.parse(content) as AnomaliaRecord[];
      records.push(fullRecord);
      fs.writeFileSync(ANOMALIE_FILE, JSON.stringify(records, null, 2), "utf-8");
      return fullRecord;
    } catch (err: any) {
      throw new Error(`Failed to log anomalia: ${err.message}`);
    }
  }
}

export class RifornimentiRepository {
  static async getAll(): Promise<RifornimentoRecord[]> {
    const sb = getOrThrowSupabase("RifornimentiRepository.getAll");
    if (sb) {
      try {
        const { data, error } = await sb.from("rifornimenti").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return (data || []) as RifornimentoRecord[];
      } catch (err) {
        handleDatabaseError("RifornimentiRepository.getAll", "rifornimenti", err);
      }
    }
    ensureDirsExist();
    try {
      const content = fs.readFileSync(RIFORNIMENTI_FILE, "utf-8");
      return JSON.parse(content) as RifornimentoRecord[];
    } catch {
      return [];
    }
  }

  static async insert(record: Omit<RifornimentoRecord, "id" | "created_at">): Promise<RifornimentoRecord> {
    const newId = crypto.randomUUID();
    const nowStr = new Date().toISOString();
    const fullRecord: RifornimentoRecord = {
      id: newId,
      created_at: nowStr,
      ...record
    };

    const sb = getOrThrowSupabase("RifornimentiRepository.insert");
    if (sb) {
      try {
        const { data, error } = await sb.from("rifornimenti").insert([fullRecord]).select().single();
        if (error) throw error;
        return data as RifornimentoRecord;
      } catch (err) {
        handleDatabaseError("RifornimentiRepository.insert", "rifornimenti", err);
      }
    }

    ensureDirsExist();
    try {
      const content = fs.readFileSync(RIFORNIMENTI_FILE, "utf-8");
      const records = JSON.parse(content) as RifornimentoRecord[];
      records.push(fullRecord);
      fs.writeFileSync(RIFORNIMENTI_FILE, JSON.stringify(records, null, 2), "utf-8");
      return fullRecord;
    } catch (err: any) {
      throw new Error(`Failed to log rifornimento: ${err.message}`);
    }
  }
}
