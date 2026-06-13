import "dotenv/config";
import { getSupabase } from "../src/lib/supabase/client";
import { buildGeocodeUrls } from "../src/lib/geocode";

async function geocode(c: any): Promise<{ lat: number; lng: number } | null> {
  const urls = buildGeocodeUrls(c);
  for (let i = 0; i < urls.length; i++) {
    try {
      const res = await fetch(urls[i], { headers: { Accept: "application/json", "User-Agent": "geotarget-repair/1.0" } });
      if (res.ok) {
        const data: any[] = await res.json();
        if (data[0]) return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
      }
    } catch { /* next attempt */ }
    await new Promise((r) => setTimeout(r, 1100));
  }
  return null;
}

(async () => {
  const sb = getSupabase();
  if (!sb) { console.error("Supabase non disponibile."); process.exit(1); }

  // Stop senza coordinate (o geocoding fallito) ma con un indirizzo da risolvere
  const { data, error } = await sb
    .from("consegne")
    .select("id, dest_ragione_sociale, dest_via, dest_cap, dest_comune, dest_provincia, dest_lat, dest_lng, geocoding_status");
  if (error) throw error;

  const target = (data || []).filter(
    (c: any) => (c.dest_lat == null || c.dest_lng == null) && (c.dest_via || c.dest_comune)
  );
  console.log(`Stop da ri-geocodificare: ${target.length}\n`);

  for (const c of target as any[]) {
    const coords = await geocode(c);
    if (coords) {
      const { error: upErr } = await sb
        .from("consegne")
        .update({ dest_lat: coords.lat, dest_lng: coords.lng, geocoding_status: "ok", geocoding_updated_at: new Date().toISOString() })
        .eq("id", c.id);
      console.log(`  ${upErr ? "✗" : "✓"} ${c.dest_ragione_sociale}: ${coords.lat},${coords.lng}${upErr ? " — " + upErr.message : ""}`);
    } else {
      console.log(`  · ${c.dest_ragione_sociale}: nessun risultato (resta da geocodificare lato client)`);
    }
  }
  console.log("Fatto.");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
