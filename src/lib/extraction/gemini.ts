import { GoogleGenAI, Type } from "@google/genai";
import { ExtractionProvider } from "./provider";
import { BollaExtraction, BollaExtractionSchema } from "../../types";

// ── Circuit breaker ────────────────────────────────────────────────────────
// Prevents repeated Gemini calls when the 429 quota is exhausted.
// Module-level: shared across all callers in this process.
let geminiBlockedUntil = 0;

export function isGeminiBlocked(): boolean {
  if (Date.now() >= geminiBlockedUntil) {
    if (geminiBlockedUntil > 0) {
      console.log("[GEMINI_CIRCUIT_BREAKER] riattivato");
      geminiBlockedUntil = 0;
    }
    return false;
  }
  return true;
}

export function activateCircuitBreaker(durationMs = 60_000): void {
  geminiBlockedUntil = Date.now() + durationMs;
  console.warn(`[GEMINI_CIRCUIT_BREAKER] quota esaurita - bloccato per ${durationMs / 1000}s`);
  console.log("[CB_DEBUG] activate", {
    geminiBlockedUntil,
    now: Date.now()
  });
}

export class GeminiCircuitOpenError extends Error {
  constructor() {
    super("Quota AI temporaneamente esaurita. Riprovare tra 60 secondi.");
    this.name = "GeminiCircuitOpenError";
  }
}
function getErrorStatus(error: any): number | string | null {
  return error?.status ?? error?.statusCode ?? error?.httpStatus ?? error?.error?.status ?? null;
}

function getErrorCode(error: any): number | string | null {
  return error?.code ?? error?.error?.code ?? null;
}

function getErrorMessage(error: any): string {
  return String(error?.message ?? error?.error?.message ?? error ?? "");
}

function isQuotaError(error: any): boolean {
  const status = getErrorStatus(error);
  const code = getErrorCode(error);
  const message = getErrorMessage(error).toUpperCase();
  const raw = String(error).toUpperCase();
  return (
    Number(status) === 429 ||
    Number(code) === 429 ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("QUOTA EXCEEDED") ||
    message.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("QUOTA EXCEEDED") ||
    raw.includes("429")
  );
}
// ──────────────────────────────────────────────────────────────────────────

// Singleton: one HTTP client per process, reused across all scan requests.
// Avoids TCP connection overhead on every scan.
let _client: GoogleGenAI | null = null;

function getOrCreateClient(): GoogleGenAI {
  if (!_client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY environment variable is not defined. Please add it to your secrets via Settings > Secrets."
      );
    }
    _client = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    console.log("[gemini] client singleton created");
  }
  return _client;
}

export class GeminiExtractionProvider implements ExtractionProvider {
  async extract(imageBase64: string, mimeType: string): Promise<BollaExtraction> {
    console.log("[CB_DEBUG] extract start", {
      blocked: isGeminiBlocked(),
      geminiBlockedUntil,
      now: Date.now()
    });

    if (isGeminiBlocked()) {
      console.log("[GEMINI_CIRCUIT_BREAKER] richiesta bloccata (quota esaurita)");
      throw new GeminiCircuitOpenError();
    }

    const ai = getOrCreateClient();

    const systemInstruction = `
Sei un estrattore AI ad alta precisione specializzato nel leggere bolle di consegna (DDT/Bollati di trasporto) per autisti di corriere.
Il tuo compito principale è isolare e catturare con accuratezza ASSOLUTA i DUE CAMPI CHE CONTANO: la "Destinazione Merce in cui scaricare" ed il "Numero di colli".

Segui queste regole tassative di estrazione semantica:

1. DESTINAZIONE MERCE, NON INTESTAZIONE:
Su una bolla di trasporto ci sono spesso due indirizzi d'intestazione:
  - L'intestatario di fatturazione (es. "Spett.le Cliente", "Cessionario/Sede", "Destinatario di fatturazione")
  - La DESTINAZIONE MERCE vera e propria (contrassegnata da "Destinazione", "Destinazione Merce", "Luogo di destinazione", "Destinatario Merce", "Indirizzo Consegna").
  - Estrai SEMPRE e SOLO la "Destinazione Merce" (dove l'autista deve scaricare fisicamente).
  - Se l'intestatario principale e la destinazione merce differiscono per nome o indirizzo, imposta "due_indirizzi_rilevati" su true. Altrimenti false.

2. NUMERO COLLI (CAMPO CRITICO):
  - Isola il numero totale di colli (pacchi) da scaricare. Cerca etichette come "N. Colli", "Nr. Colli", "Volumi", "Colli", "Quantità Totale".
  - Se il numero è scritto a mano, scarabocchiato, cancellato, ambiguo, doppio, o se è difficile capire con certezza il numero di pezzi da consegnare, imposta "colli" su null e imposta "colli_confidence" su "bassa".
  - Se il numero è chiaro e digitato nitidamente nel documento, imposta "colli_confidence" su "alta".
  - Non inventare mai cifre speculative. È meglio dare "bassa" confidence ed esigere la conferma a mano del corriere.

3. EVITA IL RUMORE:
  - Ignora totali monetari, prezzi, regimi di IVA, tabelle dettagliate dei codici degli articoli spediti, ecc. Ci focalizziamo solo sulla logistica sul campo.

Restituisci esclusivamente un oggetto JSON che rispetti rigorosamente lo schema fornito.
`;

    const promptText = "Analizza questa foto di bolla di trasporto/DDT ed estrai i campi di consegna logistica richiesti nel formato JSON strutturato.";

    const imagePart = {
      inlineData: {
        mimeType,
        data: imageBase64,
      },
    };

    const textPart = {
      text: promptText,
    };

    try {
      const tGemini0 = Date.now();
      console.log("[CB_DEBUG] before generateContent", {
        blocked: isGeminiBlocked()
      });
      if (isGeminiBlocked()) {
        console.log("[GEMINI_CIRCUIT_BREAKER] richiesta bloccata prima di generateContent");
        throw new GeminiCircuitOpenError();
      }
      console.log(`[gemini] call START — model=gemini-3.5-flash mimeType=${mimeType} imageKB=${(imageBase64.length / 1024).toFixed(1)}`);
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts: [imagePart, textPart] },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mittente: {
                type: Type.STRING,
                description: "Name of the shipping company / sender (mittente). Null if not found.",
              },
              destinazione: {
                type: Type.OBJECT,
                description: "The actual core SHIPPING DESTINATION where physical delivery occurs.",
                properties: {
                  ragione_sociale: {
                    type: Type.STRING,
                    description: "Company or recipient name at physical delivery site. Null if not found.",
                  },
                  via: {
                    type: Type.STRING,
                    description: "Street and civic number of actual delivery location. Null if not found.",
                  },
                  cap: {
                    type: Type.STRING,
                    description: "5-digit Postal Code (CAP) of delivery. Null if not found.",
                  },
                  comune: {
                    type: Type.STRING,
                    description: "City of physical delivery. Null if not found.",
                  },
                  provincia: {
                    type: Type.STRING,
                    description: "2-char province code of delivery (e.g., MI, MB, BG, CO). Null if not found.",
                  },
                },
                required: ["ragione_sociale", "via", "cap", "comune", "provincia"],
              },
              colli: {
                type: Type.INTEGER,
                description: "Sum/total of packages (colli). Set null if illegible, scribbled, or missing.",
              },
              colli_confidence: {
                type: Type.STRING,
                description: "Is the package count completely clear? E.g., 'alta' if perfectly clean typed, 'media' if somewhat ambiguous, 'bassa' if handwritten or missing.",
              },
              documento: {
                type: Type.OBJECT,
                description: "Meta details of the document.",
                properties: {
                  tipo: {
                    type: Type.STRING,
                    description: "Document type like DDT, Fattura, etc.",
                  },
                  numero: {
                    type: Type.STRING,
                    description: "Serial document number.",
                  },
                  data: {
                    type: Type.STRING,
                    description: "Date string printed on document.",
                  },
                },
                required: ["tipo", "numero", "data"],
              },
              vettore: {
                type: Type.STRING,
                description: "Courier/Vettore company name. Null if not found.",
              },
              due_indirizzi_rilevati: {
                type: Type.BOOLEAN,
                description: "true if invoice and shipping location names/addresses are different.",
              },
            },
            required: [
              "mittente",
              "destinazione",
              "colli",
              "colli_confidence",
              "documento",
              "vettore",
              "due_indirizzi_rilevati",
            ],
          },
        },
      });

      console.log(`[gemini] call OK — ${Date.now() - tGemini0}ms`);
      const text = response.text;
      if (!text) {
        throw new Error("Empty extraction response from Gemini API.");
      }

      const parsed = JSON.parse(text);
      // Validate + normalize at the data-ingress boundary (schema transform).
      const validated = BollaExtractionSchema.parse(parsed);
      if (parsed?.colli !== validated.colli) {
        console.warn(
          `[gemini] colli normalizzato al confine: raw=${parsed?.colli} → ${validated.colli} ` +
          `(fuori range 1–999: probabile barcode/numero DDT/seriale letto come colli)`
        );
      }
      return validated;
    } catch (error: any) {
      // Re-throw immediately if already a circuit-open error (from pre-call check, shouldn't happen here)
      if (error instanceof GeminiCircuitOpenError) throw error;

      const httpStatus = getErrorStatus(error);
      const grpcCode = getErrorCode(error);
      const message = getErrorMessage(error);
      const isQuota = isQuotaError(error);

      console.log("[CB_DEBUG] catch error", {
        status: httpStatus,
        code: grpcCode,
        message: String(message).slice(0, 300),
        is429: Number(httpStatus) === 429 || Number(grpcCode) === 429,
        resourceExhausted: String(message).includes("RESOURCE_EXHAUSTED")
      });

      if (isQuota) {
        activateCircuitBreaker(60_000);
        console.warn(`[GEMINI_CIRCUIT_BREAKER] 429/quota rilevato - httpStatus=${httpStatus} grpcCode=${grpcCode} message="${message}"`);
        throw new GeminiCircuitOpenError();
      }

      console.error(`[gemini] ERROR - httpStatus=${httpStatus} grpcCode=${grpcCode} message="${message}"`, {
        stack: error?.stack,
        details: error?.errorDetails ?? error?.details ?? null,
        raw: String(error),
      });
      const wrapped = new Error(`Estrazione fallita: ${message || error}`);
      (wrapped as any).geminiHttpStatus = httpStatus;
      (wrapped as any).geminiCode = grpcCode;
      throw wrapped;
    }
  }
}




