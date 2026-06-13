import "dotenv/config";
import { getSupabase } from "../src/lib/supabase/client";
import { normalizeColliValue } from "../src/types";

(async () => {
  const sb = getSupabase();
  if (!sb) {
    console.error("Supabase non disponibile.");
    process.exit(1);
  }

  const { data, error } = await sb.from("consegne").select("id, doc_numero, dest_ragione_sociale, colli, colli_confidence");
  if (error) throw error;

  const corrotti = (data || []).filter((c: any) => normalizeColliValue(c.colli) !== (c.colli ?? null));
  console.log(`Record con colli da riparare: ${corrotti.length}`);

  for (const c of corrotti as any[]) {
    const nuovo = normalizeColliValue(c.colli);
    const { error: upErr } = await sb
      .from("consegne")
      .update({ colli: nuovo, colli_confidence: "bassa" })
      .eq("id", c.id);
    if (upErr) {
      console.error(`  ✗ ${c.doc_numero} (${c.id}):`, upErr.message);
    } else {
      console.log(`  ✓ ${c.doc_numero} "${c.dest_ragione_sociale}": colli ${c.colli} → ${nuovo} (confidence: bassa)`);
    }
  }
  console.log("Fatto.");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
