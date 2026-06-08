# Scanner Bolla - Core Skill Document

This document records the conventions, guidelines, architecture, and extraction logic for the "Scanner Bolla & Logistica" web application. All subsequent edits and implementation tasks must strictly conform to these rules.

---

## 1. Stack & Technical Constraints
- **Framework:** React 18+ (SPA) with Vite + custom Express full-stack server setup.
- **Styling:** Tailwind CSS (utility classes, mobile-first design, high contrast for outdoor usage).
- **Backend/DB:** Supabase (PostgreSQL) for tables and Supabase Storage for storing delivery slip photos.
- **AI Vision:** Gemini SDK (`@google/genai`) using the `gemini-3.5-flash` model via a provider-agnostic `ExtractionProvider` interface.
- **Validation:** Zod schemas for all API inputs, outputs, and JSON payloads.
- **Encoding:** UTF-8 throughout. Proper management of Italian accented characters (à, è, é, ì, ò, ù) to prevent mojibake.

## 2. Roles & Authentication
- **Driver (Autista):** Logs in via Username + four-digit PIN. Views personal active delivery rounds (giri), logs odometer statistics, parses delivery documents, and performs drops with photo proof and GPS geocoding.
- **Backoffice / Admin (Ufficio):** Access via Email + Password. Monitors active drivers on leaflet maps, reviews historic delivery ledgers, manages vehicle registers, and prepares analytical mileage summaries.

## 3. Directory Structure
```
/
├── .agents/skills/scanner-bolla-core/SKILL.md  # Core rules (This document)
├── server.ts                                   # Custom Express full-stack server
├── vite.config.ts                              # Vite packaging & build configs
├── package.json                                # Project packages & script targets
├── src/
│   ├── App.tsx                                 # Main SPA router & role-switcher container
│   ├── index.css                               # Global Tailwind CSS entry
│   ├── types.ts                                # Standard TypeScript declarations and Zod models
│   ├── components/                             # Functional UI components
│   │   ├── ActiveScanner.tsx                   # Camera acquisition / file drag UI
│   │   ├── DeliveryCard.tsx                    # "Due campi" result visual board
│   │   ├── DeliveryList.tsx                    # Expanded history list configuration
│   │   └── LoadingOverlay.tsx                  # AI process reading state visualizer
│   └── lib/
│       ├── extraction/
│       │   ├── provider.ts                     # ExtractionProvider interface definition
│       │   └── gemini.ts                       # Google Gemini vision parser implementation
│       └── supabase/
│           └── client.ts                       # Supabase client connections and file management fallback repository
```

## 4. Full Database Schema (Supabase PostgreSQL / PostGIS)
```sql
autisti        (id, nome, username, pin_hash, attivo, created_at)
veicoli        (id, targa, modello, proprietario, note, attivo)
giri           (id, autista_id→autisti, veicolo_id→veicoli, data,
                km_iniziali, km_finali, foto_km_iniz_url, foto_km_fin_url,
                ora_inizio, ora_fine, stato['aperto'|'chiuso'], created_at)
consegne       (id, giro_id→giri,
                mittente, dest_ragione_sociale, dest_via, dest_cap,
                dest_comune, dest_provincia, dest_telefono,
                colli, colli_confidence['alta'|'media'|'bassa'],
                doc_tipo, doc_numero, doc_data, vettore,
                due_indirizzi_rilevati, raw_extraction jsonb,
                foto_bolla_url, ordine_percorso int,
                geo_destinazione geography(point),     -- geocoding address
                stato['da_fare'|'in_corso'|'consegnata'|'anomalia'|'da_confermare'],
                foto_consegna_url, geo_consegna geography(point),
                ora_consegna, created_at)
anomalie       (id, consegna_id→consegne,
                tipo['assente'|'danneggiato'|'mancante'|'rifiutata'|'indirizzo_errato'|'altro'],
                note, foto_url, geo geography(point), created_at)
rifornimenti   (id, giro_id→giri, importo, litri, distributore,
                foto_scontrino_url, created_at)
```

## 5. Extraction Semantics ("Le Regole")
All vision modules (KM readings, Receipt scanning, DDT processing) are bound to provider-agnostic interfaces. No hardcoded API clients directly inside server routes.

### A. Bolla Extraction Rules:
- **Destinazione, non intestazione**: DDTs contain both a billing address ("Spett.le", "Cedente", "Sede Legale") and a **Destinazione Merce** address ("Luogo Destinazione", "Destinatario Merce", "Consignee"). The model **MUST always** extract physical shipping destination details. If physical and billing addresses differ, set `due_indirizzi_rilevati = true`.
- **Colli (Critical Field)**: Mistakes in packages mean lost inventory. Search tags like "N. Colli", "Nr. Colli", "Colli", "Quantità". If the value is missing, written by hand, scribbled, ambiguous, or unconfirmed, set `colli = null` and `colli_confidence = 'bassa'`.
- **Exclude noise**: Omit totals, articles arrays, tax codes, bank details, and prices from primary fields.

### B. Km Reading Rules:
- **Accuracy is paramount**: Isolate numeric figures on vehicle dashboards. If blurry or glare obscures digits, set `confidence = 'bassa'` and prompt manually.

### C. Receipt Reading Rules:
- Extract `importo`, `litri`, and `distributore` from fuel receipts. Warn drivers if text matches are unclear.

## 6. UI layout principles
1. **Contrast and Scale outdoors**: High-contrast, spacious touchscreen tap-targets designed for driving operators with one hand.
2. **Two Fields Hierarchy**: Delivery company/recipient and the package count must dominate the page visual weight.
