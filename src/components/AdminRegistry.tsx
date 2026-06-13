import React, { useEffect, useMemo, useState } from "react";
import { Edit2, Plus, Power, Save, Trash2, X } from "lucide-react";

type Section = "autisti" | "veicoli" | "giri";

interface AdminRegistryProps {
  section: Section;
}

const today = new Date().toISOString().split("T")[0];

async function jsonFetch(url: string, options?: RequestInit) {
  const res = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Operazione non riuscita.");
  return data;
}

export function AdminRegistry({ section }: AdminRegistryProps) {
  const [autisti, setAutisti] = useState<any[]>([]);
  const [veicoli, setVeicoli] = useState<any[]>([]);
  const [giri, setGiri] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const emptyForm = useMemo(() => {
    if (section === "autisti") return { nome: "", telefono: "", pin: "", attivo: true };
    if (section === "veicoli") return { targa: "", modello: "", note: "", attivo: true, km_attuali: 0, km_ultimo_tagliando: 0, intervallo_tagliando_km: 10000, stato_operativo: "operativo" };
    return { data: today, autista_id: "", veicolo_id: "", giro_mattina: "", giro_pomeriggio: "", ora_partenza: "05:00", stato: "programmato" };
  }, [section]);

  const [form, setForm] = useState<any>(emptyForm);

  const load = async () => {
    setError(null);
    try {
      const [drivers, vehicles] = await Promise.all([
        jsonFetch("/api/autisti?all=1"),
        jsonFetch("/api/veicoli?all=1"),
      ]);
      setAutisti(Array.isArray(drivers) ? drivers : []);
      setVeicoli(Array.isArray(vehicles) ? vehicles : []);
      if (section === "giri") {
        const rows = await jsonFetch(`/api/giri-programmati?date=${form.data || today}`);
        setGiri(Array.isArray(rows) ? rows : []);
      }
    } catch (err: any) {
      setError(err.message || "Errore caricamento dati.");
    }
  };

  useEffect(() => {
    setEditing(null);
    setForm(emptyForm);
  }, [emptyForm]);

  useEffect(() => {
    load();
  }, [section]);

  useEffect(() => {
    if (section === "giri") load();
  }, [form.data]);

  const rows = section === "autisti" ? autisti : section === "veicoli" ? veicoli : giri;
  const title = section === "autisti" ? "Autisti" : section === "veicoli" ? "Veicoli" : "Giri Giornalieri";

  const startCreate = () => {
    setEditing(null);
    setForm(emptyForm);
  };

  const startEdit = (row: any) => {
    setEditing(row);
    if (section === "autisti") setForm({ nome: row.nome || "", telefono: row.telefono || "", pin: row.pin || row.pin_hash || "", attivo: row.attivo !== false });
    if (section === "veicoli") setForm({
      targa: row.targa || "",
      modello: row.modello || "",
      note: row.note || "",
      attivo: row.attivo !== false,
      km_attuali: row.km_attuali ?? 0,
      km_ultimo_tagliando: row.km_ultimo_tagliando ?? 0,
      intervallo_tagliando_km: row.intervallo_tagliando_km ?? 10000,
      stato_operativo: row.stato_operativo || "operativo",
    });
    if (section === "giri") {
      setForm({
        data: row.data || today,
        autista_id: row.autista_id || "",
        veicolo_id: row.veicolo_id || "",
        giro_mattina: row.giro_mattina || "",
        giro_pomeriggio: row.giro_pomeriggio || "",
        ora_partenza: row.ora_partenza || "05:00",
        stato: row.stato || "programmato",
      });
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const base = section === "giri" ? "giri-programmati" : section;
      const method = editing ? "PUT" : "POST";
      const payload = JSON.stringify(form);
      
      if (section === "autisti") {
        console.log("[AUTISTI_UPDATE_PAYLOAD]", { method, url: `/api/${base}${editing ? `/${editing.id}` : ""}`, payload: form });
      }

      const result = await jsonFetch(`/api/${base}${editing ? `/${editing.id}` : ""}`, {
        method,
        body: payload,
      });

      if (section === "autisti") {
        console.log("[AUTISTI_UPDATE_RESULT]", result);
      }

      setEditing(null);
      setForm(emptyForm);
      await load();
      
      if (section === "autisti") {
        console.log("[AUTISTI_RELOAD_AFTER_UPDATE]");
      }
    } catch (err: any) {
      setError(err.message || "Salvataggio non riuscito.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: any) => {
    if (!confirm("Eliminare definitivamente questo record?")) return;
    const base = section === "giri" ? "giri-programmati" : section;
    await jsonFetch(`/api/${base}/${row.id}`, { method: "DELETE" });
    await load();
  };

  const toggleActive = async (row: any) => {
    await jsonFetch(`/api/${section}/${row.id}`, {
      method: "PUT",
      body: JSON.stringify({ attivo: !row.attivo }),
    });
    await load();
  };

  const driverName = (id: string) => autisti.find((a) => a.id === id)?.nome || "N.D.";
  const vehicleLabel = (id: string) => {
    const v = veicoli.find((item) => item.id === id);
    return v ? `${v.targa} - ${v.modello}` : "N.D.";
  };

  return (
    <div className="p-4 md:p-6 space-y-5 text-left">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white uppercase tracking-wider">{title}</h2>
          <p className="text-xs text-slate-400 mt-1">Gestione salvata nel database, senza modifiche al codice.</p>
        </div>
        <button type="button" onClick={startCreate} className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-black rounded-xl flex items-center gap-2">
          <Plus className="w-4 h-4" />
          {section === "autisti" ? "Nuovo Autista" : section === "veicoli" ? "Nuovo Veicolo" : "Nuovo Giro"}
        </button>
      </div>

      {error && <div className="bg-rose-500/10 border border-rose-500/30 text-rose-200 rounded-xl px-4 py-3 text-xs font-bold">{error}</div>}

      <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          {section === "autisti" && (
            <>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Nome" className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} placeholder="Telefono" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} placeholder="PIN" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
            </>
          )}
          {section === "veicoli" && (
            <>
              <input value={form.targa} onChange={(e) => setForm({ ...form, targa: e.target.value.toUpperCase() })} placeholder="Targa" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input value={form.modello} onChange={(e) => setForm({ ...form, modello: e.target.value })} placeholder="Modello" className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input type="number" value={form.km_attuali} onChange={(e) => setForm({ ...form, km_attuali: Number(e.target.value) })} placeholder="Km attuali" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input type="number" value={form.km_ultimo_tagliando} onChange={(e) => setForm({ ...form, km_ultimo_tagliando: Number(e.target.value) })} placeholder="Km ultimo tagliando" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input type="number" value={form.intervallo_tagliando_km} onChange={(e) => setForm({ ...form, intervallo_tagliando_km: Number(e.target.value) })} placeholder="Intervallo tagliando" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <select value={form.stato_operativo} onChange={(e) => setForm({ ...form, stato_operativo: e.target.value })} className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white">
                <option value="operativo">Operativo</option>
                <option value="fermo">Fermo</option>
                <option value="manutenzione">Manutenzione</option>
              </select>
              <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Note" className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
            </>
          )}
          {section === "giri" && (
            <>
              <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <select value={form.autista_id} onChange={(e) => setForm({ ...form, autista_id: e.target.value })} className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white">
                <option value="">Autista</option>
                {autisti.filter((a) => a.attivo !== false).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </select>
              <select value={form.veicolo_id} onChange={(e) => setForm({ ...form, veicolo_id: e.target.value })} className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white">
                <option value="">Veicolo</option>
                {veicoli.filter((v) => v.attivo !== false).map((v) => <option key={v.id} value={v.id}>{v.targa} - {v.modello}</option>)}
              </select>
              <input value={form.giro_mattina} onChange={(e) => setForm({ ...form, giro_mattina: e.target.value })} placeholder="Giro mattina" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input value={form.giro_pomeriggio} onChange={(e) => setForm({ ...form, giro_pomeriggio: e.target.value })} placeholder="Giro pomeriggio" className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
              <input type="time" value={form.ora_partenza || ""} onChange={(e) => setForm({ ...form, ora_partenza: e.target.value })} className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white" />
            </>
          )}

          {section !== "giri" && (
            <label className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-black text-slate-300">
              <input type="checkbox" checked={form.attivo} onChange={(e) => setForm({ ...form, attivo: e.target.checked })} />
              Attivo
            </label>
          )}
          <button type="button" onClick={save} disabled={saving} className="bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl px-4 py-2.5 text-xs font-black flex items-center justify-center gap-2">
            <Save className="w-4 h-4" />
            {saving ? "Salvo..." : editing ? "Modifica" : "Salva"}
          </button>
          {editing && (
            <button type="button" onClick={startCreate} className="bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl px-4 py-2.5 text-xs font-black flex items-center justify-center gap-2">
              <X className="w-4 h-4" />
              Annulla
            </button>
          )}
        </div>
      </section>

      <section className="bg-slate-950 border border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
            <tr>
              {(section === "autisti"
                ? ["Nome", "Telefono", "PIN", "Stato", "Azioni"]
                : section === "veicoli"
                ? ["Targa", "Modello", "Km", "Tagliando", "Operativo", "Note", "Stato", "Azioni"]
                : ["Data", "Autista", "Veicolo", "Mattina", "Pomeriggio", "Partenza", "Stato", "Azioni"]
              ).map((h) => <th key={h} className="px-3 py-3 text-left font-black">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-300">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-slate-900/70">
                {section === "autisti" && (
                  <>
                    <td className="px-3 py-3 font-black text-white">{row.nome}</td>
                    <td className="px-3 py-3">{row.telefono || "N.D."}</td>
                    <td className="px-3 py-3 font-mono">{row.pin || row.pin_hash || "N.D."}</td>
                    <td className="px-3 py-3">{row.attivo ? "Attivo" : "Disattivo"}</td>
                  </>
                )}
                {section === "veicoli" && (
                  <>
                    <td className="px-3 py-3 font-black text-white">{row.targa}</td>
                    <td className="px-3 py-3">{row.modello}</td>
                    <td className="px-3 py-3">{row.km_attuali ?? 0}</td>
                    <td className="px-3 py-3">
                      <div className={row.km_mancanti < 0 ? "text-rose-300 font-black" : row.km_mancanti <= 1000 ? "text-amber-300 font-black" : ""}>
                        {row.avviso_tagliando || `${row.km_mancanti ?? "N.D."} km`}
                      </div>
                      <div className="text-[10px] text-slate-500">Prox {row.prossimo_tagliando_km ?? "N.D."}</div>
                    </td>
                    <td className="px-3 py-3">{row.stato_operativo || "operativo"}</td>
                    <td className="px-3 py-3">{row.note || "N.D."}</td>
                    <td className="px-3 py-3">{row.attivo ? "Attivo" : "Disattivo"}</td>
                  </>
                )}
                {section === "giri" && (
                  <>
                    <td className="px-3 py-3">{row.data}</td>
                    <td className="px-3 py-3 font-black text-white">{row.autisti?.nome || driverName(row.autista_id)}</td>
                    <td className="px-3 py-3">{row.veicoli?.targa ? `${row.veicoli.targa} - ${row.veicoli.modello}` : vehicleLabel(row.veicolo_id)}</td>
                    <td className="px-3 py-3">{row.giro_mattina}</td>
                    <td className="px-3 py-3">{row.giro_pomeriggio || "N.D."}</td>
                    <td className="px-3 py-3">{row.ora_partenza || "N.D."}</td>
                    <td className="px-3 py-3">{row.stato}</td>
                  </>
                )}
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => startEdit(row)} className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg" title="Modifica">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {section !== "giri" && (
                      <button type="button" onClick={() => toggleActive(row)} className="p-2 bg-amber-500/10 hover:bg-amber-500 text-amber-300 hover:text-white rounded-lg" title="Disattiva">
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button type="button" onClick={() => remove(row)} className="p-2 bg-rose-500/10 hover:bg-rose-500 text-rose-300 hover:text-white rounded-lg" title="Elimina">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={section === "giri" ? 8 : section === "veicoli" ? 8 : 5} className="px-3 py-8 text-center text-slate-500">Nessun record presente.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
