import React, { useState, useEffect } from "react";
import { 
  TrendingUp, 
  Car, 
  DollarSign, 
  AlertOctagon, 
  FileText, 
  Truck, 
  MapPin, 
  Clock, 
  User, 
  Maximize, 
  Download,
  Search,
  Package,
  Calendar,
  X,
  CheckCircle,
  AlertTriangle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface OfficeReportsProps {
  onBackToQueue: () => void;
}

export function OfficeReports({ onBackToQueue }: OfficeReportsProps) {
  const [data, setData] = useState<{
    consegne: any[];
    giri: any[];
    rifornimenti: any[];
    anomalie: any[];
    autisti?: any[];
    veicoli?: any[];
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDriverId, setSelectedDriverId] = useState("all");
  const [selectedVehicleId, setSelectedVehicleId] = useState("all");

  const [detailModalItem, setDetailModalItem] = useState<any | null>(null);
  const [viewOriginal, setViewOriginal] = useState(false);

  useEffect(() => {
    fetchReportDetails();
  }, []);

  const fetchReportDetails = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/ufficio/reports");
      if (res.ok) {
        const payload = await res.json();
        setData(payload);
      }
    } catch (err) {
      console.error("Fetch report error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading || !data) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-3">
        <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Compilazione report direzionali in corso...</p>
      </div>
    );
  }

  // --- STATS COMPILING ---
  // 1. Travel Distance
  const closedGiri = data.giri.filter((g) => g.stato === "chiuso");
  const totalKmTravelled = closedGiri.reduce((sum, g) => {
    const km = (g.km_finali || 0) - (g.km_iniziali || 0);
    return sum + (km > 0 ? km : 0);
  }, 0);

  // 2. Refueling stats
  const totalFuelSpending = data.rifornimenti.reduce((sum, r) => sum + (r.importo || 0), 0);
  const totalLitersRefueled = data.rifornimenti.reduce((sum, r) => sum + (r.litri || 0), 0);

  // 3. Deliveries aggregation
  const completedDeliveries = data.consegne.filter((c) => c.stato === "consegnata");
  const anomalousDeliveries = data.consegne.filter((c) => c.stato === "anomalia");

  const daConsegnare = data.consegne.filter(
    (c) => c.stato === "da_fare" || c.stato === "in_corso" || c.stato === "da_confermare"
  ).length;

  const consegnati = data.consegne.filter(
    (c) => (c.stato === "consegnata" || c.stato === "confermata") && c.esito === "consegnato"
  ).length;

  const nonConsegnati = data.consegne.filter(
    (c) => (c.stato === "consegnata" || c.stato === "confermata") && c.esito === "non_consegnato"
  ).length;

  const parziali = data.consegne.filter(
    (c) => (c.stato === "consegnata" || c.stato === "confermata") && c.esito === "parziale"
  ).length;

  const colliMancanti = data.consegne.reduce((sum, c) => {
    if (c.stato === "consegnata" || c.stato === "confermata") {
      if (c.esito === "parziale") {
        return sum + (c.colli_mancanti || 0);
      } else if (c.esito === "non_consegnato") {
        return sum + (c.colli || 0);
      }
    }
    return sum;
  }, 0);

  // Dynamic filter lists
  const driversMap = new Map<string, string>();
  (data.autisti || []).forEach((driver) => driversMap.set(driver.id, driver.nome));

  const vehiclesMap = new Map<string, string>();
  (data.veicoli || []).forEach((vehicle) => vehiclesMap.set(vehicle.id, `${vehicle.modello} (${vehicle.targa})`));

  // Filter deliveries
  const filteredConsegne = data.consegne.filter((c) => {
    // Search keyword
    const matchSearch = searchTerm === "" || 
      (c.dest_ragione_sociale && c.dest_ragione_sociale.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.dest_via && c.dest_via.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.dest_comune && c.dest_comune.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.doc_numero && c.doc_numero.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.mittente && c.mittente.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.nome_autista && c.nome_autista.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.doc_data && c.doc_data.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.data_ora_consegna && c.data_ora_consegna.toLowerCase().includes(searchTerm.toLowerCase()));

    // Filter by Driver
    let matchDriver = true;
    if (selectedDriverId !== "all") {
      // Find giro associated
      const matchedGiro = data.giri.find(g => g.id === c.giro_id);
      matchDriver = matchedGiro && matchedGiro.autista_id === selectedDriverId;
    }

    // Filter by Vehicle
    let matchVehicle = true;
    if (selectedVehicleId !== "all") {
      const matchedGiro = data.giri.find(g => g.id === c.giro_id);
      matchVehicle = matchedGiro && matchedGiro.veicolo_id === selectedVehicleId;
    }

    return matchSearch && matchDriver && matchVehicle;
  });

  // Download complete report JSON payload
  const handleDownloadReport = () => {
    const reportStr = JSON.stringify(data, null, 2);
    const blob = new Blob([reportStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `report_logistica_${new Date().toISOString().split("T")[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 text-slate-100 select-none text-left">
      
      {/* 5 Cards Stats Highlights - Monitoraggio Consegne & POD */}
      <div className="space-y-2 select-none animate-fade-in-down mb-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">📊 Monitoraggio Consegne & POD Giornalieri</h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
          {/* Da Consegnare */}
          <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-2xl flex flex-col justify-between">
            <div className="w-8 h-8 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-lg flex items-center justify-center mb-2">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Da Consegnare</span>
              <span className="text-xl font-black font-mono text-white">{daConsegnare}</span>
            </div>
          </div>

          {/* Consegnati */}
          <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-2xl flex flex-col justify-between">
            <div className="w-8 h-8 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg flex items-center justify-center mb-2">
              <CheckCircle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Consegnati (OK)</span>
              <span className="text-xl font-black font-mono text-emerald-400">{consegnati}</span>
            </div>
          </div>

          {/* Non Consegnati */}
          <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-2xl flex flex-col justify-between">
            <div className="w-8 h-8 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg flex items-center justify-center mb-2">
              <X className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Mancati (KO)</span>
              <span className="text-xl font-black font-mono text-rose-400">{nonConsegnati}</span>
            </div>
          </div>

          {/* Parziali */}
          <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-2xl flex flex-col justify-between">
            <div className="w-8 h-8 bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-lg flex items-center justify-center mb-2">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Parziali</span>
              <span className="text-xl font-black font-mono text-amber-400">{parziali}</span>
            </div>
          </div>

          {/* Colli Mancanti */}
          <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-2xl flex flex-col justify-between col-span-2 md:col-span-1">
            <div className="w-8 h-8 bg-orange-500/10 border border-orange-500/20 text-orange-400 rounded-lg flex items-center justify-center mb-2">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Colli Mancanti/Resi</span>
              <span className="text-xl font-black font-mono text-orange-500">{colliMancanti}</span>
            </div>
          </div>
        </div>
      </div>
      
      {/* 4 Cards Stats Highlights */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Distance Travelled */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-orange-500/10 border border-orange-500/20 text-orange-400 rounded-xl flex items-center justify-center mb-3">
              <TrendingUp className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold text-slate-400 block tracking-wider uppercase mb-1">Chilometri Percorsi</span>
            <span className="text-2xl font-black font-mono text-white leading-none block">{totalKmTravelled} KM</span>
          </div>
          <span className="text-[10px] text-slate-500 font-bold block mt-3">Tracciabilità certificata ODO</span>
        </div>

        {/* Closed routes count */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-xl flex items-center justify-center mb-3">
              <Truck className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold text-slate-400 block tracking-wider uppercase mb-1">Giri Svolti (Chiusi)</span>
            <span className="text-2xl font-black font-mono text-white leading-none block">{closedGiri.length} Foglie</span>
          </div>
          <span className="text-[10px] text-slate-500 font-bold block mt-3">Operatività driver e mezzi</span>
        </div>

        {/* Operating Spendings */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl flex items-center justify-center mb-3">
              <DollarSign className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold text-slate-400 block tracking-wider uppercase mb-1">Spesa Carburante</span>
            <span className="text-2xl font-black font-mono text-emerald-400 leading-none block">{totalFuelSpending.toFixed(2)} €</span>
          </div>
          <span className="text-[10px] text-slate-500 font-bold block mt-3 font-mono">Totale litri: {totalLitersRefueled.toFixed(1)}L</span>
        </div>

        {/* Anomalies rate */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl flex items-center justify-center mb-3">
              <AlertOctagon className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold text-slate-400 block tracking-wider uppercase mb-1">Incidenza Anomalie</span>
            <span className="text-2xl font-black font-mono text-rose-500 leading-none block">{data.anomalie.length} segnalazioni</span>
          </div>
          <span className="text-[10px] text-slate-500 font-bold block mt-3">Tasso errore: {((data.anomalie.length / (data.consegne.length || 1)) * 100).toFixed(1)}%</span>
        </div>
      </div>

      {/* Main filter container */}
      <div className="bg-slate-950 border border-slate-800 rounded-3xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-orange-400 shrink-0" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">Ricerca e Filtri Documentali</h3>
          </div>

          <div className="flex items-center gap-2">
            {/* Download JSON data file */}
            <button
              onClick={handleDownloadReport}
              className="py-1.5 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-white rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Esporta Dati
            </button>
          </div>
        </div>

        {/* Dynamic filters inputs row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <input
              type="text"
              placeholder="Cerca cliente o numero DDT..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-300 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div>
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-300 focus:outline-none focus:ring-1 focus:ring-orange-500"
            >
              <option value="all">Scegli Autista: Tutti</option>
              {Array.from(driversMap.entries()).map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-300 focus:outline-none focus:ring-1 focus:ring-orange-500"
            >
              <option value="all">Scegli Veicolo: Tutti</option>
              {Array.from(vehiclesMap.entries()).map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Aggregated deliveries list table */}
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden max-h-[380px] overflow-y-auto">
          {filteredConsegne.length === 0 ? (
            <div className="py-16 text-center text-slate-500 text-xs font-semibold">
              Nessun record corrisponde ai filtri selezionati.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800 font-bold select-none text-[10px] uppercase">
                  <th className="px-4 py-3">Stato</th>
                  <th className="px-4 py-3">DDT / Documento</th>
                  <th className="px-4 py-3">Cliente / Destinatario</th>
                  <th className="px-4 py-3">Colli</th>
                  <th className="px-4 py-3 font-semibold text-right pr-6">Dettagli / Foto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-semibold text-slate-300 select-all">
                {filteredConsegne.map((consegna) => {
                  const matchedGiro = data.giri.find((g) => g.id === consegna.giro_id);
                  return (
                    <tr key={consegna.id} className="hover:bg-slate-900/60 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {consegna.stato === "consegnata" ? (
                          <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                            Consegnata ✔️
                          </span>
                        ) : consegna.stato === "anomalia" ? (
                          <span className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                            Anomalia ⚠️
                          </span>
                        ) : (
                          <span className="bg-slate-800 border border-slate-700 text-slate-400 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                            {consegna.stato}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-white block font-black uppercase">N. {consegna.doc_numero}</span>
                        <span className="text-[10px] text-slate-500 block font-bold">{consegna.doc_tipo || "DDT"} • {consegna.doc_data}</span>
                      </td>
                      <td className="px-4 py-3 max-w-[200px] truncate">
                        <span className="text-white block uppercase font-bold text-sm leading-tight">{consegna.dest_ragione_sociale}</span>
                        <span className="text-[11px] text-slate-400 block font-semibold truncate leading-none mt-1">📍 {consegna.dest_via}, {consegna.dest_comune}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="bg-slate-950 border border-slate-800 font-mono text-xs text-white px-2.5 py-1 rounded">
                          {consegna.colli || 0}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right pr-6 whitespace-nowrap">
                        <button
                          onClick={() => setDetailModalItem(consegna)}
                          className="p-1.5 bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-lg text-slate-400 hover:text-white transition-all inline-flex items-center gap-1 cursor-pointer font-bold text-[10px]"
                        >
                          <Maximize className="w-3.5 h-3.5" />
                          POD
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Anomalies Activity Incident Log feed rail */}
      <div className="bg-slate-950 border border-slate-800 rounded-3xl p-5 text-left">
        <h3 className="text-xs uppercase font-black tracking-wider text-rose-400 flex items-center gap-2 mb-3">
          <AlertOctagon className="w-4 h-4 text-rose-500 animate-pulse" />
          Registro Incidenti in Tempo Reale ({data.anomalie.length})
        </h3>

        {data.anomalie.length === 0 ? (
          <div className="py-6 border border-slate-800 rounded-2xl bg-slate-900/20 text-center text-slate-500 text-xs">
            Ottimo! Non è stato riscontrato alcun problema logistico durante la giornata lavorativa odierna.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.anomalie.map((anomalia) => {
              const consegna = data.consegne.find((c) => c.id === anomalia.consegna_id);
              return (
                <div key={anomalia.id} className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[9px] font-black px-2 py-0.5 rounded-md uppercase">
                        {anomalia.tipo.toUpperCase()}
                      </span>
                      <span className="text-[10px] text-slate-500 tracking-tight block font-bold font-mono">
                        {new Date(anomalia.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="text-base font-black text-white uppercase mt-1">
                      {consegna?.dest_ragione_sociale || "Scarico Sconosciuto"}
                    </div>

                    <p className="text-xs text-rose-300 font-bold leading-relaxed pt-1 select-all">
                      🔍 <strong>Incidente:</strong> "{anomalia.note || "Nessuna nota fornita"}"
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                    <div className="text-[10px] text-slate-400 font-bold flex items-center gap-1 select-all">
                      <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      GPS: <code>{anomalia.geo || "N.D."}</code>
                    </div>

                    {anomalia.foto_url && (
                      <button
                        onClick={() => setDetailModalItem(consegna)}
                        className="text-[10px] underline font-extrabold text-orange-400 hover:text-orange-300 cursor-pointer"
                      >
                        Vedi Foto
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* --- DETAIL MODAL: PROOF OF DELIVERY (POD) / PHOTO VERIFICATION --- */}
      {detailModalItem && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-[2.5rem] p-6 text-left shadow-2xl relative select-none max-h-[96vh] overflow-y-auto"
          >
            <button
              onClick={() => {
                setDetailModalItem(null);
                setViewOriginal(false);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-white"
            >
              <X className="w-6 h-6" />
            </button>

            <h3 className="text-lg font-black text-white tracking-tight uppercase pr-8 block">
              Dettagli Consegna DDT {detailModalItem.doc_numero}
            </h3>
            <p className="text-xs text-slate-400 font-bold mb-4">
              Cliente: {detailModalItem.dest_ragione_sociale}
            </p>

            <div className="space-y-4">
              {/* Photo proof switcher */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden h-52 flex flex-col items-center justify-center relative group">
                {(() => {
                  const hasOriginal = !!detailModalItem.foto_consegna_originale_url;
                  const displayUrl = viewOriginal && hasOriginal
                    ? detailModalItem.foto_consegna_originale_url
                    : detailModalItem.foto_consegna_url;

                  if (displayUrl) {
                    return (
                      <>
                        <img 
                          src={displayUrl} 
                          className="w-full h-full object-cover" 
                          alt="POD Proof of Delivery" 
                          referrerPolicy="no-referrer"
                        />
                        {hasOriginal && (
                          <button
                            onClick={() => setViewOriginal(!viewOriginal)}
                            className="absolute bottom-2.5 right-2.5 bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-[9px] uppercase px-3 py-1.5 rounded-lg shadow-md transition-all active:scale-95 cursor-pointer"
                          >
                            💻 Switch: {viewOriginal ? "Vedi Watermark" : "Vedi Originale"}
                          </button>
                        )}
                        <div className="absolute top-2.5 left-2.5 bg-black/75 px-2 py-0.5 rounded text-[8px] tracking-wider text-green-400 uppercase font-bold border border-white/5">
                          {viewOriginal ? "Foto Originale Pulita" : "Foto Final-POD Watermark"}
                        </div>
                      </>
                    );
                  }

                  return (
                    <div className="text-slate-500 text-xs py-10 flex flex-col items-center gap-1">
                      <AlertOctagon className="w-6 h-6 text-slate-600 animate-pulse" />
                      Nessun file o fotografia POD presente
                    </div>
                  );
                })()}
              </div>

              {/* Geographical verification lines */}
              <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl text-xs text-slate-300 space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-extrabold text-[10px] uppercase tracking-wide">Autista (Driver):</span>
                  <span className="font-extrabold text-white uppercase">{detailModalItem.nome_autista || "Autista Non Specificato"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-extrabold text-[10px] uppercase tracking-wide">Mittente:</span>
                  <span className="font-extrabold text-slate-300 uppercase">{detailModalItem.mittente || "N.D."}</span>
                </div>
                <div className="flex justify-between border-t border-slate-800/30 pt-2">
                  <span className="text-slate-500 font-extrabold text-[10px] uppercase tracking-wide">Colli Totali DDT:</span>
                  <span className="font-extrabold text-white">{detailModalItem.colli || 1} COLLI</span>
                </div>
                <div className="flex justify-between items-center border-t border-slate-800/50 pt-2">
                  <span className="text-slate-500 font-extrabold text-[10px] uppercase tracking-wide">Stato Consegna:</span>
                  <span className={`font-black uppercase px-2.5 py-1 text-[10px] rounded-full border ${
                    detailModalItem.esito === "consegnato" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" :
                    detailModalItem.esito === "non_consegnato" ? "bg-rose-500/10 text-rose-400 border-rose-500/20" :
                    detailModalItem.esito === "parziale" ? "bg-amber-500/10 text-amber-400 border-amber-500/20" :
                    "bg-slate-800 text-slate-400 border-slate-700"
                  }`}>
                    {detailModalItem.esito === "consegnato" ? "CONSEGNATO (OK)" :
                     detailModalItem.esito === "non_consegnato" ? "NON CONSEGNATO (KO)" :
                     detailModalItem.esito === "parziale" ? "PARZIALE" : "N.D."}
                  </span>
                </div>

                {detailModalItem.esito === "non_consegnato" && (
                  <div className="bg-rose-500/[0.04] border border-rose-500/10 p-3 rounded-xl text-rose-300 mt-2">
                    <p className="font-black uppercase text-[9px] tracking-wider text-rose-400">Motivo della Mancata Consegna:</p>
                    <p className="mt-1 font-bold text-xs text-white">"{detailModalItem.esito_motivo || "Non specificato"}"</p>
                    {detailModalItem.esito_note && (
                      <p className="mt-1.5 text-[11px] text-slate-300 italic">Nota aggiuntiva autista: {detailModalItem.esito_note}</p>
                    )}
                  </div>
                )}

                {detailModalItem.esito === "parziale" && (
                  <div className="bg-amber-500/[0.04] border border-amber-500/10 p-3 rounded-xl text-amber-300 mt-2 space-y-1">
                    <p className="font-black uppercase text-[9px] tracking-wider text-amber-400">Dettaglio Consegna Parziale:</p>
                    <div className="flex justify-between items-center text-xs mt-1">
                      <span>Colli consegnati:</span>
                      <span className="font-extrabold text-white text-sm">{detailModalItem.colli_consegnati} su {detailModalItem.colli}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs text-rose-400">
                      <span>Colli mancanti/resi:</span>
                      <span className="font-extrabold text-rose-400">{detailModalItem.colli_mancanti || 0}</span>
                    </div>
                    {detailModalItem.esito_motivo && (
                      <p className="border-t border-slate-800/50 pt-1.5 mt-1.5 text-[11px] text-slate-300">Causa: "{detailModalItem.esito_motivo}"</p>
                    )}
                    {detailModalItem.esito_note && (
                      <p className="text-[11px] text-slate-400 italic">Nota aggiuntiva autista: {detailModalItem.esito_note}</p>
                    )}
                  </div>
                )}

                <div className="flex justify-between border-t border-slate-800/80 pt-2 mt-2">
                  <span className="text-slate-500 font-extrabold text-[10px] uppercase tracking-wide">Destinazione:</span>
                  <span className="font-bold uppercase text-white truncate text-right max-w-[200px]" title={detailModalItem.dest_via}>
                    {detailModalItem.dest_via}, {detailModalItem.dest_comune} ({detailModalItem.dest_provincia})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-extrabold text-[10px] uppercase tracking-wide">Data e Ora:</span>
                  <span className="font-mono text-white text-right">
                    {detailModalItem.data_ora_consegna || detailModalItem.ora_consegna || "N.D."}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800/50 pt-2 relative">
                  <span className="text-slate-500 font-extrabold text-[10px] uppercase tracking-wide flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                    Posizione GPS:
                  </span>
                  <span className="font-mono text-emerald-400 font-black select-all text-[11px]">
                    <code>{detailModalItem.geo_consegna || "posizione non disponibile"}</code>
                  </span>
                </div>
              </div>

              <div className="flex select-none gap-2 pt-1">
                {detailModalItem.geo_consegna && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${detailModalItem.geo_consegna.split(" ")[0]}`}
                    target="_blank"
                    referrerPolicy="no-referrer"
                    className="flex-1 py-3.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-center text-xs transition-transform active:scale-95 inline-flex items-center justify-center gap-1.5 cursor-pointer border border-slate-700/50"
                  >
                    🗺️ Google Maps
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDetailModalItem(null);
                    setViewOriginal(false);
                  }}
                  className="flex-1 py-3.5 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-300 rounded-xl font-bold text-xs cursor-pointer transition-colors"
                >
                  Chiudi Dettaglio
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
