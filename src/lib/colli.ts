// Sanitizzazione quantità colli.
// Protegge contro letture OCR errate dove un barcode, numero DDT, tracking number
// o id documento finisce nel campo colli (es. 53655167).
// Regola: colli valido solo se intero nell'intervallo 1..999. Qualsiasi altro
// valore (mancante, non numerico, fuori range) → null = "Da verificare".

const MAX_COLLI = 999;

/** Ritorna il numero reale di colli, oppure null se non valido / da verificare. */
export function safeColli(raw: unknown): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const i = Math.trunc(n);
  if (i < 1 || i > MAX_COLLI) return null;
  return i;
}

/** Valore numerico per le somme nei KPI: i colli non validi contano 0 (mai milioni). */
export function colliForSum(raw: unknown): number {
  return safeColli(raw) ?? 0;
}

/** Stringa di visualizzazione: numero reale oppure "Da verificare". */
export function colliLabel(raw: unknown): string {
  const n = safeColli(raw);
  return n === null ? "Da verificare" : String(n);
}

/** Stringa con unità: "3 colli" oppure "Da verificare". */
export function colliWithUnit(raw: unknown): string {
  const n = safeColli(raw);
  return n === null ? "Da verificare" : `${n} colli`;
}
