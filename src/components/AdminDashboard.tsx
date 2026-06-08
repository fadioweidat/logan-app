import React, { useEffect, useMemo, useState } from "react";
import { Activity, AlertOctagon, CheckCircle, Clock, FileText, MapPin, Package, Search, Truck, User, X } from "lucide-react";
import { ConsegnaRecord } from "../types";

interface AdminDashboardProps {
  deliveries: ConsegnaRecord[];
  adminSearch: string;
  onAdminSearchChange: (value: string) => void;
}

type ReportPayload = {
  consegne: ConsegnaRecord[];
  giri: any[];
  rifornimenti: any[];
  anomalie: any[];
  autisti?: any[];
  veicoli?: any[];
};

function isClosed(c: ConsegnaRecord) {
  return c.stato === "consegnata" || c.stato === "confermata";
}

function isToday(value?: string | null) {
  if (!value) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toDateString() === new Date().toDateString();
}

function deliveredColli(c: ConsegnaRecord) {
  if (!isClosed(c) || c.esito === "non_consegnato") return 0;
  if (c.esito === "parziale") return c.colli_consegnati || 0;
  return c.colli || 0;
}

function statusBadge(c: ConsegnaRecord) {
  if (isClosed(c) && c.esito === "non_consegnato") return { label: "🔴 Non consegnato", className: "bg-rose-500/10 text-rose-300 border-rose-500/20" };
  if (isClosed(c) && c.esito === "parziale") return { label: "🟠 Parziale", className: "bg-amber-500/10 text-amber-300 border-amber-500/20" };
  if (isClosed(c)) return { label: "🟢 Consegnato", className: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20" };
  if (c.stato === "in_corso") return { label: "🔵 In lavorazione", className: "bg-blue-500/10 text-blue-300 border-blue-500/20" };
  return { label: "🟡 Da fare", className: "bg-yellow-500/10 text-yellow-300 border-yellow-500/20" };
}

export function AdminDashboard({ deliveries, adminSearch, onAdminSearchChange }: AdminDashboardProps) {
  const [payload, setPayload] = useState<ReportPayload | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ufficio/reports")
      .then((res) => res.ok ? res.json() : null)
      .then((data) => data && setPayload(data))
      .catch((err) => console.error("Admin dashboard report error:", err));
  }, [deliveries.length]);

  const report = payload || { consegne: deliveries, giri: [], rifornimenti: [], anomalie: [], autisti: [], veicoli: [] };
  const allDeliveries = report.consegne?.length ? report.consegne : deliveries;
  const query = adminSearch.trim().toLowerCase();

  const filteredDeliveries = allDeliveries.filter((d) => {
    if (!query) return true;
    return [d.dest_ragione_sociale, d.dest_via, d.dest_comune, d.mittente, d.doc_numero, d.nome_autista, d.vettore]
      .some((value) => value?.toLowerCase().includes(query));
  });

  const driverRows = useMemo(() => {
    const autisti = report.autisti || [];
    return autisti.map((autista) => {
      const activeGiro = report.giri.find((g) => g.autista_id === autista.id && g.stato === "aperto");
      const vehicle = report.veicoli?.find((v) => v.id === activeGiro?.veicolo_id);
      const assigned = allDeliveries.filter((d) => d.giro_id && d.giro_id === activeGiro?.id);
      const completed = assigned.filter(isClosed);
      const lastDelivery = completed
        .slice()
        .sort((a, b) => String(b.ora_consegna || b.data_ora_consegna || "").localeCompare(String(a.ora_consegna || a.data_ora_consegna || "")))[0];

      return {
        autista,
        activeGiro,
        vehicle,
        assigned,
        completed,
        remaining: assigned.length - completed.length,
        colli: completed.reduce((sum, c) => sum + deliveredColli(c), 0),
        lastUpdate: lastDelivery?.ora_consegna || lastDelivery?.data_ora_consegna || activeGiro?.ora_inizio || null,
      };
    });
  }, [allDeliveries, report.autisti, report.giri, report.veicoli]);

  const selectedDriver = driverRows.find((row) => row.autista.id === selectedDriverId) || null;
  const todayGiri = (report.giri || []).filter((g) => g.data_giro === new Date().toISOString().split("T")[0] || isToday(g.created_at));
  const giroRows = todayGiri.map((giro) => {
    const giroDeliveries = allDeliveries.filter((d) => d.giro_id === giro.id);
    const closed = giroDeliveries.filter(isClosed);
    return {
      giro,
      total: giroDeliveries.length,
      consegnati: closed.filter((d) => (d.esito || "consegnato") === "consegnato").length,
      mancati: closed.filter((d) => d.esito === "non_consegnato").length,
      parziali: closed.filter((d) => d.esito === "parziale").length,
      colli: closed.reduce((sum, c) => sum + deliveredColli(c), 0),
      kmPercorsi: giro.km_finali && giro.km_iniziali ? giro.km_finali - giro.km_iniziali : null,
    };
  });
  const todayAssigned = allDeliveries.filter((d) => isToday(d.created_at) || isToday(d.doc_data)).length;
  const todayDelivered = allDeliveries.filter((d) => isClosed(d) && (isToday(d.ora_consegna) || isToday(d.data_ora_consegna))).length;
  const totalDeliveredColli = allDeliveries.reduce((sum, c) => sum + deliveredColli(c), 0);
  const activeVehicles = report.veicoli?.filter((v) => v.attivo).length || 0;
  const onlineDrivers = driverRows.filter((row) => row.activeGiro).length;
  const openGiri = (report.giri || []).filter((g) => g.stato === "aperto").length;
  const closedGiri = (report.giri || []).filter((g) => g.stato === "chiuso").length;

  const statCards = [
    { label: "Autisti online", value: onlineDrivers, icon: User, tone: "text-emerald-300" },
    { label: "Giri aperti", value: openGiri, icon: Clock, tone: "text-yellow-300" },
    { label: "Giri chiusi", value: closedGiri, icon: CheckCircle, tone: "text-emerald-300" },
    { label: "Veicoli attivi", value: activeVehicles, icon: Truck, tone: "text-blue-300" },
    { label: "DDT assegnati oggi", value: todayAssigned, icon: FileText, tone: "text-white" },
    { label: "DDT consegnati oggi", value: todayDelivered, icon: CheckCircle, tone: "text-emerald-300" },
    { label: "Colli consegnati", value: totalDeliveredColli, icon: Package, tone: "text-orange-300" },
    { label: "Anomalie", value: report.anomalie.length, icon: AlertOctagon, tone: "text-rose-300" },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 text-left">
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-3">
        {statCards.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="bg-slate-950 border border-slate-800 p-4 rounded-2xl">
            <Icon className={`w-4 h-4 mb-3 ${tone}`} />
            <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">{label}</span>
            <span className={`text-2xl font-black ${tone}`}>{value}</span>
          </div>
        ))}
      </div>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-orange-400" />
              DDT operativi
            </h3>
            <div className="relative md:w-80">
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
              <input
                value={adminSearch}
                onChange={(e) => onAdminSearchChange(e.target.value)}
                placeholder="Cerca cliente, autista, DDT..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full min-w-[980px] text-xs">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
                <tr>
                  {["Stato", "Cliente / destinazione", "Indirizzo", "Mittente", "DDT", "Autista", "Targa", "Giro", "Colli", "Foto"].map((h) => (
                    <th key={h} className="px-3 py-3 text-left font-black">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {filteredDeliveries.map((d) => {
                  const giro = report.giri.find((g) => g.id === d.giro_id);
                  const vehicle = report.veicoli?.find((v) => v.id === giro?.veicolo_id);
                  const badge = statusBadge(d);
                  return (
                    <tr key={d.id} className="hover:bg-slate-900/70">
                      <td className="px-3 py-3"><span className={`border rounded-full px-2 py-1 font-black text-[10px] ${badge.className}`}>{badge.label}</span></td>
                      <td className="px-3 py-3 font-black text-white uppercase">{d.dest_ragione_sociale || "N.D."}</td>
                      <td className="px-3 py-3">{[d.dest_via, d.dest_cap, d.dest_comune, d.dest_provincia].filter(Boolean).join(" ") || "N.D."}</td>
                      <td className="px-3 py-3">{d.mittente || "N.D."}</td>
                      <td className="px-3 py-3 font-mono">{d.doc_numero || "N.D."}</td>
                      <td className="px-3 py-3">{d.nome_autista || giro?.autista_id || "N.D."}</td>
                      <td className="px-3 py-3">{vehicle?.targa || "N.D."}</td>
                      <td className="px-3 py-3">{d.giro_id || "Non assegnato"}</td>
                      <td className="px-3 py-3 font-black">{d.esito === "parziale" ? `${d.colli_consegnati || 0}/${d.colli || 0}` : d.colli || 0}</td>
                      <td className="px-3 py-3">
                        <div className="flex gap-1">
                          {d.foto_bolla_url ? <a href={d.foto_bolla_url} target="_blank" className="text-orange-300 underline">Bolla</a> : <span className="text-slate-600">Bolla</span>}
                          {d.foto_consegna_url ? <a href={d.foto_consegna_url} target="_blank" className="text-emerald-300 underline">POD</a> : <span className="text-slate-600">POD</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-4 space-y-4">
          <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            Mappa Admin
          </h3>
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
            {driverRows.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">Nessun autista disponibile.</div>
            ) : driverRows.map((row) => (
              <button key={row.autista.id} onClick={() => setSelectedDriverId(row.autista.id)} className="w-full text-left bg-slate-900 border border-slate-800 rounded-xl p-3 hover:border-slate-700">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-black text-white text-xs">{row.autista.nome} — Targa {row.vehicle?.targa || "N.D."}</span>
                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${row.activeGiro ? "bg-emerald-500/10 text-emerald-300" : "bg-slate-800 text-slate-400"}`}>{row.activeGiro ? "online" : "offline"}</span>
                </div>
                <div className="mt-2 text-[11px] text-slate-400 grid grid-cols-2 gap-1">
                  <span>Completati: {row.completed.length}</span>
                  <span>Rimanenti: {row.remaining}</span>
                  <span>Ultimo: {row.lastUpdate ? new Date(row.lastUpdate).toLocaleString("it-IT") : "N.D."}</span>
                  <span className="text-amber-300">Posizione non disponibile</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-white uppercase tracking-wider">Giri del giorno</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs">
            <thead className="text-slate-400 uppercase text-[10px]">
              <tr>
                {["Autista", "Targa", "Giro", "Ora partenza", "DDT totali", "Consegnati", "Mancati", "Parziali", "Colli consegnati", "Km percorsi", "Stato giro", "Report finale"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {giroRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-3 py-8 text-center text-slate-500">Nessun giro operativo aperto o assegnato oggi.</td>
                </tr>
              ) : giroRows.map((row) => (
                <tr key={row.giro.id} className="hover:bg-slate-900 text-slate-300">
                  <td className="px-3 py-3 font-black text-white">{row.giro.autista_nome || row.giro.autista_id || "N.D."}</td>
                  <td className="px-3 py-3">{row.giro.targa || "N.D."}</td>
                  <td className="px-3 py-3">{[row.giro.giro_principale, row.giro.giro_secondario].filter(Boolean).join(" / ") || row.giro.id}</td>
                  <td className="px-3 py-3">{row.giro.ora_partenza ? new Date(row.giro.ora_partenza).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "N.D."}</td>
                  <td className="px-3 py-3">{row.total}</td>
                  <td className="px-3 py-3 text-emerald-300">{row.consegnati}</td>
                  <td className="px-3 py-3 text-rose-300">{row.mancati}</td>
                  <td className="px-3 py-3 text-amber-300">{row.parziali}</td>
                  <td className="px-3 py-3">{row.colli}</td>
                  <td className="px-3 py-3">{row.kmPercorsi ?? "N.D."}</td>
                  <td className="px-3 py-3">{row.giro.stato}</td>
                  <td className="px-3 py-3">
                    {row.giro.report_json ? (
                      <details className="max-w-xs">
                        <summary className="text-emerald-300 font-black cursor-pointer">Report finale</summary>
                        <pre className="mt-2 bg-slate-900 border border-slate-800 rounded-xl p-2 text-[10px] text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
                          {JSON.stringify(row.giro.report_json, null, 2)}
                        </pre>
                      </details>
                    ) : row.giro.stato === "chiuso" ? (
                      <span className="text-amber-300 font-black">Da inviare</span>
                    ) : (
                      <span className="text-slate-500">In corso</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-white uppercase tracking-wider">Autisti e mezzi</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-xs">
            <thead className="text-slate-400 uppercase text-[10px]">
              <tr>
                {["Autista", "Targa", "Stato", "Giro attivo", "DDT assegnati", "Consegnati", "Rimanenti", "Colli", "Ultimo aggiornamento"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {driverRows.map((row) => (
                <tr key={row.autista.id} onClick={() => setSelectedDriverId(row.autista.id)} className="hover:bg-slate-900 cursor-pointer text-slate-300">
                  <td className="px-3 py-3 font-black text-white">{row.autista.nome}</td>
                  <td className="px-3 py-3">{row.vehicle?.targa || "N.D."}</td>
                  <td className="px-3 py-3">{row.activeGiro ? "online" : "offline"}</td>
                  <td className="px-3 py-3">{row.activeGiro?.id || "Nessuno"}</td>
                  <td className="px-3 py-3">{row.assigned.length}</td>
                  <td className="px-3 py-3">{row.completed.length}</td>
                  <td className="px-3 py-3">{row.remaining}</td>
                  <td className="px-3 py-3">{row.colli}</td>
                  <td className="px-3 py-3">{row.lastUpdate ? new Date(row.lastUpdate).toLocaleString("it-IT") : "N.D."}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedDriver && (
        <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">Report giornata — {selectedDriver.autista.nome}</h3>
            <button onClick={() => setSelectedDriverId(null)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {[
              ["Data", new Date().toLocaleDateString("it-IT")],
              ["Targa", selectedDriver.vehicle?.targa || "N.D."],
              ["Giro", selectedDriver.activeGiro?.id || "Nessuno"],
              ["Ora inizio", selectedDriver.activeGiro?.ora_inizio ? new Date(selectedDriver.activeGiro.ora_inizio).toLocaleTimeString("it-IT") : "N.D."],
              ["Ora fine", selectedDriver.activeGiro?.ora_fine ? new Date(selectedDriver.activeGiro.ora_fine).toLocaleTimeString("it-IT") : "N.D."],
              ["Km iniziali", selectedDriver.activeGiro?.km_iniziali ?? "N.D."],
              ["Km finali", selectedDriver.activeGiro?.km_finali ?? "N.D."],
              ["Km percorsi", selectedDriver.activeGiro?.km_finali && selectedDriver.activeGiro?.km_iniziali ? selectedDriver.activeGiro.km_finali - selectedDriver.activeGiro.km_iniziali : "N.D."],
              ["DDT assegnati", selectedDriver.assigned.length],
              ["Consegnati", selectedDriver.completed.filter((c) => (c.esito || "consegnato") === "consegnato").length],
              ["Non consegnati", selectedDriver.completed.filter((c) => c.esito === "non_consegnato").length],
              ["Parziali", selectedDriver.completed.filter((c) => c.esito === "parziale").length],
              ["Colli consegnati", selectedDriver.colli],
              ["Colli mancanti", selectedDriver.completed.reduce((sum, c) => sum + (c.colli_mancanti || 0), 0)],
              ["Anomalie", report.anomalie.filter((a) => selectedDriver.assigned.some((d) => d.id === a.consegna_id)).length],
              ["Foto POD", selectedDriver.completed.filter((c) => c.foto_consegna_url).length],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                <span className="text-[9px] uppercase font-bold text-slate-500 block">{label}</span>
                <span className="font-black text-white">{value}</span>
              </div>
            ))}
          </div>
          <div className="text-xs text-slate-400 border-t border-slate-800 pt-3">
            Export PDF, Excel e WhatsApp pronti come placeholder operativo: collegare qui il generatore quando richiesto.
          </div>
        </section>
      )}
    </div>
  );
}
