// Strategia di geocoding robusta condivisa tra client (MapView) e script di riparazione.
// Molti indirizzi reali di DDT falliscono la singola query rigida:
//  - "Via Valtellina" in OSM è "Viale Valtellina" → serve droppare il prefisso
//  - "Via A. Martini 12" (iniziale puntata + civico) → matcha solo come "Via Martini"
// Si prova, in ordine: structured (street+city) → structured senza civico →
// free completa → solo nome via (senza prefisso né civico) + comune.

export interface GeoAddressParts {
  dest_via?: string | null;
  dest_cap?: string | null;
  dest_comune?: string | null;
  dest_provincia?: string | null;
}

export function buildGeocodeUrls(c: GeoAddressParts): string[] {
  const via = (c.dest_via || "").replace(/\s*,\s*/g, " ").replace(/\s+/g, " ").trim(); // "VIA VALTELLINA 11"
  const comune = (c.dest_comune || "").trim();
  const cap = (c.dest_cap || "").trim();
  const prov = (c.dest_provincia || "").trim();
  const viaNoCivic = via.replace(/\s+\d+[a-zA-Z]?$/, "").trim(); // toglie il civico finale
  const viaCore = viaNoCivic
    .replace(/^(via|viale|v\.le|piazza|p\.zza|p\.za|corso|c\.so|largo|vicolo|strada|localit[aà])\s+/i, "")
    .trim(); // nome via senza prefisso
  const base = "https://nominatim.openstreetmap.org/search?format=json&limit=1";
  const urls: string[] = [];
  if (via && comune) {
    urls.push(`${base}&street=${encodeURIComponent(via)}&city=${encodeURIComponent(comune)}&country=Italia${cap ? `&postalcode=${encodeURIComponent(cap)}` : ""}`);
    if (viaNoCivic && viaNoCivic !== via) {
      urls.push(`${base}&street=${encodeURIComponent(viaNoCivic)}&city=${encodeURIComponent(comune)}&country=Italia`);
    }
  }
  const full = [via, [cap, comune].filter(Boolean).join(" "), prov, "Italia"].filter(Boolean).join(", ");
  if (full) urls.push(`${base}&q=${encodeURIComponent(full)}`);
  if (viaCore && comune) urls.push(`${base}&q=${encodeURIComponent(`${viaCore}, ${comune}, Italia`)}`);
  return urls;
}
