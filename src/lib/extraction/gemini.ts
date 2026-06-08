import { GoogleGenAI, Type } from "@google/genai";
import { ExtractionProvider } from "./provider";
import { BollaExtraction, BollaExtractionSchema } from "../../types";

export class GeminiExtractionProvider implements ExtractionProvider {
  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY environment variable is not defined. Please add it to your secrets via Settings > Secrets."
      );
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }

  async extract(imageBase64: string, mimeType: string): Promise<BollaExtraction> {
    const ai = this.getClient();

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

      const text = response.text;
      if (!text) {
        throw new Error("Empty extraction response from Gemini API.");
      }

      const parsed = JSON.parse(text);
      // Validate schema compliance using Zod
      return BollaExtractionSchema.parse(parsed);
    } catch (error: any) {
      console.error("Gemini Extraction Error:", error);
      throw new Error(`Estrazione fallita: ${error.message || error}`);
    }
  }
}
