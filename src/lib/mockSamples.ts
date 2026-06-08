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

// Mock database drivers match list
export const MOCK_AUTISTI = [
  { id: "driver-fadi", nome: "Fadi", username: "fadi", pin_hash: "12345" },
  { id: "driver-luigi", nome: "Luigi Verdi", username: "luigi", pin_hash: "5678" }
];

// Mock database vehicles match list
export const MOCK_VEICOLI = [
  { id: "veh-001", targa: "FX881YY", modello: "Fiat Ducato Cargo", proprietario: "Logistica SRL", note: "Fascia media", attivo: true },
  { id: "veh-002", targa: "GA441ZZ", modello: "Iveco Daily 35C15", proprietario: "Logistica SRL", note: "Sponda idraulica", attivo: true },
  { id: "veh-003", targa: "EC991AB", modello: "Renault Master", proprietario: "Esterno Express", note: "Nessuna", attivo: true },
  { id: "veh-fk371gk", targa: "FK371GK", modello: "Iveco Daily Sponda", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-fv072vj", targa: "FV072VJ", modello: "Fiat Ducato", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-gs809pn", targa: "GS809PN", modello: "Ford Transit", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-ga961em", targa: "GA961EM", modello: "Peugeot Boxer", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-fm701kp", targa: "FM701KP", modello: "Mercedes Sprinter", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-zb531bf", targa: "ZB531BF", modello: "Citroen Jumper", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-fb773cb", targa: "FB773CB", modello: "Renault Master Maxi", proprietario: "Logistica SRL", note: "Pianale rialzato", attivo: true },
  { id: "veh-ft950dx", targa: "FT950DX", modello: "Iveco Daily", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-fy856lg", targa: "FY856LG", modello: "Fiat Scudo", proprietario: "Esterno Express", note: "Piccolo", attivo: true },
  { id: "veh-fy849lg", targa: "FY849LG", modello: "Opel Movano", proprietario: "Esterno Express", note: "Nessuna", attivo: true },
  { id: "veh-ex804xr", targa: "EX804XR", modello: "Nissan Interstar", proprietario: "Esterno Express", note: "Nessuna", attivo: true },
  { id: "veh-gn945ef", targa: "GN945EF", modello: "Volkswagen Crafter", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-fe940skh", targa: "FE940SKH", modello: "Fiat Ducato Maxi", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-c861nf", targa: "C861NF", modello: "Ford Transit Custom", proprietario: "Esterno Express", note: "Nessuna", attivo: true },
  { id: "veh-gt586fx", targa: "GT586FX", modello: "Iveco Daily Cargo", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-gv829kw", targa: "GV829KW", modello: "Fiat Ducato Sponda", proprietario: "Logistica SRL", note: "Sponda idraulica", attivo: true },
  { id: "veh-gz691ch", targa: "GZ691CH", modello: "Renault Master", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-gv656vj", targa: "GV656VJ", modello: "Peugeot Boxer", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-gs487dh", targa: "GS487DH", modello: "Mercedes Sprinter", proprietario: "Logistica SRL", note: "Nessuna", attivo: true },
  { id: "veh-gz694ch", targa: "GZ694CH", modello: "Citroen Jumper Sponda", proprietario: "Logistica SRL", note: "Sponda idraulica", attivo: true },
  { id: "veh-hb537cs", targa: "HB537CS", modello: "Fiat Ducato", proprietario: "Logistica SRL", note: "Nessuna", attivo: true }
];

// Mock database admin backoffice accounts list
export const MOCK_UFFICIO = [
  { email: "admin@logistica.it", password: "admin123", nome: "Amministratore" },
  { email: "fenice@logistica.it", password: "fenice123", nome: "Fenice Admin" }
];

