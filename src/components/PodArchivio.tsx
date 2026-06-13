import React, { useState, useCallback, useEffect } from "react";
import { Search, ExternalLink, Camera, Calendar, X, Filter } from "lucide-react";
import { ConsegnaRecord } from "../types";

interface Filters {
  dal: string;
  al: string;
  autista: string;
  targa: string;
  cliente: string;
  ddt: string;
  giro: string;
}

const EMPTY_FILTERS: Filters = {
  dal: "",
  al: "",
  autista: "",
  targa: "",
  cliente: "",
  ddt: "",
  giro: "",
};

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

function daysAgoStr(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().split("T")[0];
}

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return "—";
  try {
    return new Date(raw).toLocaleString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return raw;
  }
}

function formatDate(raw: string | null | undefined): string {
  if (!raw) return "—";
  try {
    return new Date(raw).toLocaleDateString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return raw;
  }
}

export function PodArchivio() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [rows, setRows] = useState<ConsegnaRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const setFilter = (key: keyof Filters, value: string) =>
    setFilters((f) => ({ ...f, [key]: value }));

  const applyPreset = (preset: "oggi" | "3gg" | "mese") => {
    const today = todayStr();
    if (preset === "oggi") setFilters((f) => ({ ...f, dal: today, al: today }));
    else if (preset === "3gg") setFilters((f) => ({ ...f, dal: daysAgoStr(2), al: today }));
    else setFilters((f) => ({ ...f, dal: daysAgoStr(29), al: today }));
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setRows([]);
    setSearched(false);
    setError(null);
  };

  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filters.dal) params.set("dal", filters.dal);
      if (filters.al) params.set("al", filters.al);
      if (filters.autista.trim()) params.set("autista", filters.autista.trim());
      if (filters.targa.trim()) params.set("targa", filters.targa.trim().toUpperCase());
      if (filters.cliente.trim()) params.set("cliente", filters.cliente.trim());
      if (filters.ddt.trim()) params.set("ddt", filters.ddt.trim());
      if (filters.giro.trim()) params.set("giro", filters.giro.trim());

      const res = await fetch(`/api/consegne/pod-archivio?${params}`);
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setRows(Array.isArray(data) ? data : []);
      setSearched(true);
    } catch (e: any) {
      setError(e.message || "Errore durante la ricerca.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Auto-search on first mount with preset "oggi"
  useEffect(() => {
    setFilters((f) => ({ ...f, dal: todayStr(), al: todayStr() }));
  }, []);

  // Run search whenever filters have a date set (after the initial preset load)
  useEffect(() => {
    if (filters.dal || filters.al) {
      search();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 flex flex-col gap-0 font-sans overflow-hidden">
      {/* Filter bar */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 py-4 space-y-4">
        {/* Preset buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest mr-1">Preset:</span>
          {(["oggi", "3gg", "mese"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => applyPreset(p)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-lg text-[11px] font-black uppercase tracking-wide transition-all cursor-pointer"
            >
              {p === "oggi" ? "Oggi" : p === "3gg" ? "Ultimi 3 gg" : "Ultimo mese"}
            </button>
          ))}
          <button
            type="button"
            onClick={clearFilters}
            className="ml-auto px-3 py-1.5 bg-slate-800 hover:bg-rose-900/40 border border-slate-700 hover:border-rose-700 text-slate-400 hover:text-rose-400 rounded-lg text-[11px] font-black uppercase transition-all cursor-pointer flex items-center gap-1.5"
          >
            <X className="w-3 h-3" />
            Reset
          </button>
        </div>

        {/* Date range */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="col-span-1">
            <label className="text-[9px] uppercase font-bold text-slate-500 block mb-1 flex items-center gap-1">
              <Calendar className="w-2.5 h-2.5" /> Dal
            </label>
            <input
              type="date"
              value={filters.dal}
              onChange={(e) => setFilter("dal", e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-200 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
          <div className="col-span-1">
            <label className="text-[9px] uppercase font-bold text-slate-500 block mb-1 flex items-center gap-1">
              <Calendar className="w-2.5 h-2.5" /> Al
            </label>
            <input
              type="date"
              value={filters.al}
              onChange={(e) => setFilter("al", e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-200 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
          <div>
            <label className="text-[9px] uppercase font-bold text-slate-500 block mb-1">Autista</label>
            <input
              type="text"
              value={filters.autista}
              onChange={(e) => setFilter("autista", e.target.value)}
              placeholder="Nome autista..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
          <div>
            <label className="text-[9px] uppercase font-bold text-slate-500 block mb-1">Targa</label>
            <input
              type="text"
              value={filters.targa}
              onChange={(e) => setFilter("targa", e.target.value.toUpperCase())}
              placeholder="Es. FK371GK"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
          <div>
            <label className="text-[9px] uppercase font-bold text-slate-500 block mb-1">Cliente</label>
            <input
              type="text"
              value={filters.cliente}
              onChange={(e) => setFilter("cliente", e.target.value)}
              placeholder="Ragione sociale..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
          <div>
            <label className="text-[9px] uppercase font-bold text-slate-500 block mb-1">N. DDT</label>
            <input
              type="text"
              value={filters.ddt}
              onChange={(e) => setFilter("ddt", e.target.value)}
              placeholder="Es. 12345"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
          <div>
            <label className="text-[9px] uppercase font-bold text-slate-500 block mb-1">Giro</label>
            <input
              type="text"
              value={filters.giro}
              onChange={(e) => setFilter("giro", e.target.value)}
              placeholder="Giro principale..."
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={search}
          disabled={loading}
          className="flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:bg-orange-900/50 text-white rounded-xl text-xs font-black uppercase tracking-wide transition-all cursor-pointer shadow-lg shadow-orange-500/10 active:scale-95"
        >
          {loading ? (
            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <Search className="w-3.5 h-3.5" />
          )}
          {loading ? "Ricerca..." : "Cerca Foto POD"}
        </button>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-6">
        {error && (
          <div className="bg-rose-950/40 border border-rose-700/40 text-rose-300 rounded-xl p-4 text-sm mb-4 flex items-center gap-2">
            <X className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {!searched && !loading && (
          <div className="text-center py-16 text-slate-600">
            <Camera className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-bold">Seleziona un periodo e clicca "Cerca Foto POD"</p>
          </div>
        )}

        {searched && rows.length === 0 && !loading && (
          <div className="text-center py-16 text-slate-600">
            <Filter className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-bold">Nessuna foto POD trovata con i filtri selezionati.</p>
          </div>
        )}

        {rows.length > 0 && (
          <>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">
              {rows.length} foto POD trovate
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
              {rows.map((r) => {
                const consegnata = r.ora_consegna || r.data_ora_consegna;
                const indirizzo = [r.dest_via, r.dest_comune].filter(Boolean).join(", ") || "—";
                const giro = [r.giro_principale, r.giro_secondario].filter(Boolean).join(" / ") || "—";
                const esito = r.esito === "non_consegnato"
                  ? { label: "NON CONS.", cls: "bg-rose-500/20 text-rose-300" }
                  : r.esito === "parziale"
                  ? { label: "PARZIALE", cls: "bg-amber-500/20 text-amber-300" }
                  : { label: "CONSEGNATO", cls: "bg-emerald-500/20 text-emerald-300" };

                return (
                  <div
                    key={r.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden hover:border-slate-700 transition-all"
                  >
                    {/* Thumbnail */}
                    <div className="relative h-40 bg-slate-950 flex items-center justify-center overflow-hidden">
                      <img
                        src={r.foto_consegna_url!}
                        alt={`POD ${r.doc_numero}`}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                      <a
                        href={r.foto_consegna_url!}
                        target="_blank"
                        rel="noreferrer"
                        className="absolute top-2 right-2 bg-slate-900/80 hover:bg-orange-500 text-white rounded-lg p-1.5 transition-all"
                        title="Apri foto a schermo intero"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <span className={`absolute bottom-2 left-2 text-[9px] font-black px-2 py-0.5 rounded uppercase ${esito.cls}`}>
                        {esito.label}
                      </span>
                    </div>

                    {/* Data */}
                    <div className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-black text-white uppercase truncate leading-tight">
                            {r.dest_ragione_sociale || "Cliente N.D."}
                          </p>
                          <p className="text-slate-400 text-[11px] truncate mt-0.5">{indirizzo}</p>
                        </div>
                        <span className="bg-slate-800 text-slate-300 font-mono font-bold px-2 py-0.5 rounded text-[10px] shrink-0">
                          {r.doc_numero || "—"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px]">
                        <div>
                          <span className="text-slate-500 font-bold block">Consegnato</span>
                          <span className="text-slate-200 font-bold">{formatDateTime(consegnata)}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold block">Colli</span>
                          <span className="text-slate-200 font-bold">
                            {r.esito === "parziale"
                              ? `${r.colli_consegnati ?? "?"} / ${r.colli ?? "?"}`
                              : r.colli ?? "—"}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold block">Autista</span>
                          <span className="text-slate-200 font-bold truncate block">{r.autista_nome || r.nome_autista || "—"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold block">Targa</span>
                          <span className="text-slate-200 font-bold font-mono">{r.targa || "—"}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-slate-500 font-bold block">Giro</span>
                          <span className="text-slate-200 font-bold truncate block">{giro}</span>
                        </div>
                      </div>

                      <a
                        href={r.foto_consegna_url!}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full flex items-center justify-center gap-1.5 py-2 bg-slate-800 hover:bg-orange-500 border border-slate-700 hover:border-orange-500 text-slate-300 hover:text-white rounded-xl text-[11px] font-black uppercase tracking-wide transition-all cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Apri foto POD
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
