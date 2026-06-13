import { ConsegnaRecord } from "../types";

// A 1x1 pixel grey transparent PNG in base64 to avoid broken image tokens
export const MINIMAL_PHOTO_BASE64 = 
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export interface TestSample {
  id: string;
  name: string;
  filename: string;
  description: string;
  // Expected parsed structure
  expected: {
    mittente: string;
    dest_ragione_sociale: string;
    dest_via: string;
    dest_cap: string;
    dest_comune: string;
    dest_provincia: string;
    colli: number;
    colli_confidence: "alta" | "media" | "bassa";
    doc_tipo: string;
    doc_numero: string;
    doc_data: string;
    vettore: string;
    due_indirizzi_rilevati: boolean;
  };
}

export const TEST_SAMPLES: TestSample[] = [
  {
    id: "mef",
    name: "MEF",
    filename: "bolla_mef_sample.png",
    description: "Cinisello Balsamo • 3 Colli • Indirizzi Corrispondenti",
    expected: {
      mittente: "MEF SRL Elettroforniture",
      dest_ragione_sociale: "Elettroimpianti Cinisello",
      dest_via: "Via della Costituzione 45",
      dest_cap: "20092",
      dest_comune: "Cinisello Balsamo",
      dest_provincia: "MI",
      colli: 3,
      colli_confidence: "alta",
      doc_tipo: "D.D.T.",
      doc_numero: "DDT-2026-9912",
      doc_data: "2026-06-01",
      vettore: "Fercam S.p.A.",
      due_indirizzi_rilevati: false
    }
  },
  {
    id: "fgl",
    name: "FGL",
    filename: "bolla_fgl_sample.png",
    description: "Cinisello Balsamo • 3 Colli • Indirizzo Destinazione Diverso",
    expected: {
      mittente: "FGL Forniture Civili",
      dest_ragione_sociale: "Condominio Stella Cadente",
      dest_via: "Viale Friuli 12",
      dest_cap: "20092",
      dest_comune: "Cinisello Balsamo",
      dest_provincia: "MI",
      colli: 3,
      colli_confidence: "alta",
      doc_tipo: "DDT",
      doc_numero: "FGL/502/2026",
      doc_data: "2026-06-03",
      vettore: "Vettore Espresso S.r.l.",
      due_indirizzi_rilevati: true // recipient in Milano city, but delivered to Cinisello Balsamo
    }
  },
  {
    id: "pro_parts",
    name: "pro.parts",
    filename: "bolla_proparts_sample.png",
    description: "Cinisello Balsamo • 1 Collo • Sede vs Destinazione Merce",
    expected: {
      mittente: "Centro Ricambi pro.parts",
      dest_ragione_sociale: "Autofficina Cinisello",
      dest_via: "Via Copernico 88",
      dest_cap: "20092",
      dest_comune: "Cinisello Balsamo",
      dest_provincia: "MI",
      colli: 1,
      colli_confidence: "alta",
      doc_tipo: "Bolla di Accompagnamento",
      doc_numero: "REC-26/0458",
      doc_data: "2026-06-04",
      vettore: "GLS Courier",
      due_indirizzi_rilevati: true // Sede legale can be different, target is Cinisello Balsamo
    }
  },
  {
    id: "rexel",
    name: "Rexel",
    filename: "bolla_rexel_sample.png",
    description: "Cinisello Balsamo • 1 Collo • Bassa Confidence Esemplificativa",
    expected: {
      mittente: "REXEL Italia S.p.A.",
      dest_ragione_sociale: "Cantiere Residenze Del Sole",
      dest_via: "Via Gorki 140",
      dest_cap: "20092",
      dest_comune: "Cinisello Balsamo",
      dest_provincia: "MI",
      colli: 1,
      colli_confidence: "bassa", // Manual correction showcase
      doc_tipo: "DDT (Documento di Trasporto)",
      doc_numero: "REX-88219/00",
      doc_data: "2026-06-05",
      vettore: "Vettore Interno Rexel",
      due_indirizzi_rilevati: false
    }
  }
];

// Demo samples above are DDT/OCR fixtures only. Drivers, vehicles and daily routes
// are intentionally not mocked: they are managed in Supabase through Area Admin.
