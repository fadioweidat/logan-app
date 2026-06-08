import React, { useState, useRef, useEffect } from "react";
import { DeliveryCard } from "./DeliveryCard";
import { 
  Play, 
  CheckCircle, 
  MapPin, 
  Calendar, 
  Car, 
  Clock, 
  FileText, 
  Package, 
  AlertTriangle, 
  Camera, 
  Navigation, 
  ArrowUp, 
  ArrowDown, 
  Fuel, 
  TrendingUp, 
  X, 
  Clipboard,
  Check,
  Flag,
  Truck
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ConsegnaRecord, GiroRecord, GiroStopRecord, VeicoloRecord, RifornimentoRecord } from "../types";

interface GiroManagerProps {
  autistaId: string;
  autistaNome: string;
  deliveries: ConsegnaRecord[];
  onRefreshDeliveries: () => Promise<ConsegnaRecord[]>;
  triggerToast: (msg: string) => void;
}

export function GiroManager({ 
  autistaId, 
  autistaNome, 
  deliveries, 
  onRefreshDeliveries, 
  triggerToast 
}: GiroManagerProps) {
  // Current tour state
  const [activeGiro, setActiveGiro] = useState<GiroRecord | null>(null);
  const [vehicles, setVehicles] = useState<VeicoloRecord[]>([]);
  
  // Forms & Selections
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [manualTarga, setManualTarga] = useState("");
  const [giroPrincipale, setGiroPrincipale] = useState("");
  const [giroSecondario, setGiroSecondario] = useState("");
  const [oraPartenza, setOraPartenza] = useState(() => new Date().toTimeString().slice(0, 5));
  const [kmIniziali, setKmIniziali] = useState("");
  const [kmFinali, setKmFinali] = useState("");
  const [noteGiro, setNoteGiro] = useState("");
  const [lastClosedReport, setLastClosedReport] = useState("");
  const [giroStops, setGiroStops] = useState<GiroStopRecord[]>([]);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [routeEstimate, setRouteEstimate] = useState<{ kmStimati: number; tempoStimatoMin: number; numeroFermate: number } | null>(null);
  const [odometerFile, setOdometerFile] = useState<string | null>(null);
  const [isOpeningGiro, setIsOpeningGiro] = useState(false);
  
  // Fuel Receipt
  const [receiptFile, setReceiptFile] = useState<string | null>(null);
  const [isLoggingFuel, setIsLoggingFuel] = useState(false);
  const [lastFuelLog, setLastFuelLog] = useState<RifornimentoRecord | null>(null);

  // Closing Giro
  const [isClosingGiroMode, setIsClosingGiroMode] = useState(false);
  const [isClosingGiroApi, setIsClosingGiroApi] = useState(false);

  // Active delivery operation modal
  const [selectedDelivery, setSelectedDelivery] = useState<ConsegnaRecord | null>(null);
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<string | null>(null);
  const [completionFile, setCompletionFile] = useState<string | null>(null);
  const [isCompletingApi, setIsCompletingApi] = useState(false);

  // Anomaly reporting
  const [showAnomalyForm, setShowAnomalyForm] = useState(false);
  const [anomalyType, setAnomalyType] = useState<"assente" | "danneggiato" | "mancante" | "rifiutata" | "indirizzo_errato" | "altro">("assente");
  const [anomalyNotes, setAnomalyNotes] = useState("");
  const [anomalyFile, setAnomalyFile] = useState<string | null>(null);
  const [isAnomalyApi, setIsAnomalyApi] = useState(false);

  // Load active tour and vehicles
  useEffect(() => {
    fetchActiveGiro();
    fetchVehicles();
  }, [autistaId]);

  useEffect(() => {
    if (activeGiro?.id) {
      fetchGiroStops(activeGiro.id);
    } else {
      setGiroStops([]);
      setRouteEstimate(null);
    }
  }, [activeGiro?.id, deliveries.length]);

  const fetchActiveGiro = async () => {
    try {
      const res = await fetch(`/api/giri/attivo?autistaId=${autistaId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveGiro(data || null);
      }
    } catch (err) {
      console.error("Errore fetch active giro:", err);
    }
  };

  const fetchVehicles = async () => {
    try {
      const res = await fetch("/api/veicoli");
      if (res.ok) {
        const data = await res.json();
        setVehicles(data || []);
        if (data.length > 0) {
          setSelectedVehicleId(data[0].id);
          setManualTarga(data[0].targa || "");
        }
      }
    } catch (err) {
      console.error("Errore fetch veicoli register:", err);
    }
  };

  const fetchGiroStops = async (giroId: string) => {
    try {
      const res = await fetch(`/api/giri/${giroId}/stops`);
      if (res.ok) {
        const data = await res.json();
        setGiroStops(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error("Errore fetch giro stop:", err);
    }
  };

  // Convert File object to Base64
  const toBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  // Handle opening Giro
  const handleStartGiro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTarga.trim()) {
      triggerToast("Inserisci la targa del mezzo.");
      return;
    }
    if (!giroPrincipale.trim()) {
      triggerToast("Inserisci il giro principale.");
      return;
    }
    if (!kmIniziali.trim()) {
      triggerToast("Inserisci i km iniziali.");
      return;
    }

    setIsOpeningGiro(true);
    try {
      const res = await fetch("/api/giri/inizio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autistaId,
          autistaNome,
          veicoloId: selectedVehicleId,
          targa: manualTarga.trim().toUpperCase(),
          giroPrincipale: giroPrincipale.trim(),
          giroSecondario: giroSecondario.trim() || null,
          oraPartenza,
          kmIniziali: Number(kmIniziali),
          note: noteGiro.trim() || null,
          imageOdo: odometerFile
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Impossibile avviare il giro.");
      }

      setActiveGiro(data);
      setOdometerFile(null);
      setKmFinali("");
      triggerToast(`Giro avviato con successo! Odom: ${data.km_iniziali} KM`);
      await onRefreshDeliveries();
    } catch (err: any) {
      alert(err.message || "Errore apertura giro");
    } finally {
      setIsOpeningGiro(false);
    }
  };

  // Handle closing Giro
  const handleCloseGiro = async () => {
    if (!kmFinali.trim()) {
      triggerToast("Inserisci i km finali.");
      return;
    }

    setIsClosingGiroApi(true);
    try {
      const res = await fetch("/api/giri/fine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          giroId: activeGiro?.id,
          kmFinali: Number(kmFinali),
          note: noteGiro.trim() || activeGiro?.note || null,
          imageOdo: odometerFile
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Impossibile chiudere il giro.");
      }

      const report = buildFinalReport(data);
      await fetch(`/api/giri/${data.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report }),
      });
      setActiveGiro(null);
      setLastClosedReport(report);
      setOdometerFile(null);
      setKmFinali("");
      setNoteGiro("");
      setIsClosingGiroMode(false);
      triggerToast(`Giro terminato! Km finali: ${data.km_finali} KM`);
      await onRefreshDeliveries();
    } catch (err: any) {
      alert(err.message || "Errore chiusura giro");
    } finally {
      setIsClosingGiroApi(false);
    }
  };

  // Log fuel receipt OCR
  const handleLogFuel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0 || !activeGiro) return;
    const file = e.target.files[0];
    setIsLoggingFuel(true);

    try {
      const b64 = await toBase64(file);
      const res = await fetch("/api/giri/rifornimento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          giroId: activeGiro.id,
          imageReceipt: b64
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lettura scontrino fallita.");

      setLastFuelLog(data);
      triggerToast(`Fatto! Riconosciuto: ${data.importo}€ (${data.litri}L spesi da ${data.distributore})`);
    } catch (err: any) {
      alert(err.message || "Errore lettura scontrino");
    } finally {
      setIsLoggingFuel(false);
    }
  };

  // Set initial status transit info
  const handleStartTransit = async (id: string) => {
    try {
      const res = await fetch(`/api/consegne/${id}/start`, { method: "POST" });
      if (res.ok) {
        const item = await res.json();
        setSelectedDelivery(item);
        await onRefreshDeliveries();
        triggerToast("Stato aggiornato: In corso di consegna!");
      }
    } catch (err) {
      console.error("Transit fail:", err);
    }
  };

  const handleOptimizeGiro = async () => {
    if (!activeGiro) return;
    setIsOptimizing(true);
    try {
      const res = await fetch(`/api/giri/${activeGiro.id}/ottimizza`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ottimizzazione non riuscita.");
      setGiroStops(data.stops || []);
      setRouteEstimate({
        kmStimati: data.kmStimati || 0,
        tempoStimatoMin: data.tempoStimatoMin || 0,
        numeroFermate: data.numeroFermate || 0,
      });
      await onRefreshDeliveries();
      triggerToast("Giro ottimizzato");
    } catch (err: any) {
      alert(err.message || "Errore ottimizzazione giro");
    } finally {
      setIsOptimizing(false);
    }
  };

  const openNextStopNavigation = () => {
    const nextStop = giroStops.find((stop) => !["CONSEGNATO", "MANCATO", "PARZIALE"].includes(stop.stato));
    if (!nextStop) {
      triggerToast("Nessuna fermata aperta.");
      return;
    }
    const destination = nextStop.lat !== null && nextStop.lng !== null
      ? `${nextStop.lat},${nextStop.lng}`
      : nextStop.indirizzo;
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`, "_blank");
  };

  // Grab location
  const getCurrentGPS = (): Promise<string> => {
    return new Promise((resolve) => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve(`${pos.coords.latitude.toFixed(4)},${pos.coords.longitude.toFixed(4)}`);
          },
          () => resolve("45.5085,9.2131 (Milano)")
        );
      } else {
        resolve("45.5085,9.2131 (Milano)");
      }
    });
  };

  // Complete delivery with camera feedback
  const handleCompleteDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDelivery) return;
    if (!completionFile) {
      triggerToast("Fornisci la foto come prova di consegna avvenuta!");
      return;
    }

    setIsCompletingApi(true);
    try {
      const gps = await getCurrentGPS();
      const res = await fetch(`/api/consegne/${selectedDelivery.id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageProof: completionFile,
          gpsCoord: gps
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Salvataggio consegna fallito.");

      setSelectedDelivery(null);
      setCompletionFile(null);
      triggerToast("Ottimo! Consegna registrata con successo.");
      await onRefreshDeliveries();
      if (activeGiro?.id) await fetchGiroStops(activeGiro.id);
      setTimeout(openNextStopNavigation, 300);
    } catch (err: any) {
      alert(err.message || "Errore salvataggio consegna");
    } finally {
      setIsCompletingApi(false);
    }
  };

  // Log delivery anomaly
  const handleLogAnomaly = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDelivery) return;

    setIsAnomalyApi(true);
    try {
      const gps = await getCurrentGPS();
      const res = await fetch(`/api/consegne/${selectedDelivery.id}/anomalia`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: anomalyType,
          note: anomalyNotes,
          imageAnomaly: anomalyFile,
          gpsCoord: gps
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Pianificazione anomalia fallita.");
      }

      setSelectedDelivery(null);
      setShowAnomalyForm(false);
      setAnomalyNotes("");
      setAnomalyFile(null);
      triggerToast("Incidente registrato correttamente.");
      await onRefreshDeliveries();
    } catch (err: any) {
      alert(err.message || "Errore log anomalia");
    } finally {
      setIsAnomalyApi(false);
    }
  };

  // Reorder itinerary sequence of deliveries currently attached to this driver session
  const moveItineraryItem = async (index: number, direction: "up" | "down") => {
    const activeDeliveriesList = deliveries.filter(d => d.giro_id === activeGiro?.id && d.stato !== "consegnata" && d.stato !== "anomalia");
    
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === activeDeliveriesList.length - 1) return;

    const targetIndex = direction === "up" ? index - 1 : index + 1;
    const reordered = [...activeDeliveriesList];
    const temp = reordered[index];
    reordered[index] = reordered[targetIndex];
    reordered[targetIndex] = temp;

    // Send order arrays to backoffice backend
    try {
      const response = await fetch("/api/giri/riordina", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consegnaIds: reordered.map((d) => d.id)
        })
      });
      if (response.ok) {
        await onRefreshDeliveries();
        triggerToast("Percorso ottimizzato / riordinato!");
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Filter deliveries belonging to this index open tour sheet
  const activeTourDeliveries = deliveries
    .filter((d) => d.giro_id === activeGiro?.id)
    .sort((a, b) => (a.ordine_percorso || 0) - (b.ordine_percorso || 0));
  const stopRows = giroStops
    .map((stop) => ({ stop, delivery: deliveries.find((item) => item.id === stop.consegna_id) }))
    .sort((a, b) => a.stop.ordine - b.stop.ordine);

  const totalColliAttivi = activeTourDeliveries.reduce((sum, d) => sum + (d.colli || 0), 0);
  const isDeliveryClosed = (d: ConsegnaRecord) => d.stato === "consegnata" || d.stato === "confermata";
  const completedDeliveriesCount = activeTourDeliveries.filter(d => isDeliveryClosed(d) && (d.esito || "consegnato") === "consegnato").length;
  const todoDeliveriesCount = activeTourDeliveries.filter(d => !isDeliveryClosed(d)).length;
  const missedDeliveriesCount = activeTourDeliveries.filter(d => isDeliveryClosed(d) && d.esito === "non_consegnato").length;
  const partialDeliveriesCount = activeTourDeliveries.filter(d => isDeliveryClosed(d) && d.esito === "parziale").length;
  const deliveredColliCount = activeTourDeliveries.reduce((sum, d) => {
    if (!isDeliveryClosed(d) || d.esito === "non_consegnato") return sum;
    if (d.esito === "parziale") return sum + (d.colli_consegnati || 0);
    return sum + (d.colli || 0);
  }, 0);
  const podSavedCount = activeTourDeliveries.filter((d) => d.foto_consegna_url).length;
  const totalDeliveriesCount = activeTourDeliveries.length;

  const buildFinalReport = (closedGiro: GiroRecord) => {
    const kmPercorsi = closedGiro.km_finali !== null ? closedGiro.km_finali - closedGiro.km_iniziali : 0;
    const oraInizio = closedGiro.ora_partenza || closedGiro.ora_inizio || null;
    const oraFine = closedGiro.ora_fine || new Date().toISOString();
    const durataMinuti = oraInizio ? Math.max(0, Math.round((new Date(oraFine).getTime() - new Date(oraInizio).getTime()) / 60000)) : null;
    const issues = activeTourDeliveries
      .filter((d) => d.esito === "non_consegnato" || d.esito === "parziale" || d.stato === "anomalia")
      .map((d) => ({
        consegna_id: d.id,
        ddt: d.doc_numero,
        cliente: d.dest_ragione_sociale,
        stato: d.esito || d.stato,
        motivo: d.esito_motivo || null,
        note: d.esito_note || null,
      }));

    return JSON.stringify({
      tipo: "REPORT_FINE_GIRO",
      data: closedGiro.data_giro || new Date().toISOString().split("T")[0],
      autista: closedGiro.autista_nome || autistaNome,
      targa: closedGiro.targa || null,
      giro: {
        id: closedGiro.id,
        principale: closedGiro.giro_principale || null,
        secondario: closedGiro.giro_secondario || null,
        ora_inizio: oraInizio,
        ora_fine: oraFine,
        durata_minuti: durataMinuti,
      },
      consegne: {
        assegnate: totalDeliveriesCount,
        consegnate: completedDeliveriesCount,
        mancate: missedDeliveriesCount,
        parziali: partialDeliveriesCount,
      },
      colli: {
        totali: totalColliAttivi,
        consegnati: deliveredColliCount,
      },
      km: {
        iniziali: closedGiro.km_iniziali,
        finali: closedGiro.km_finali,
        percorsi: kmPercorsi,
        stimati: routeEstimate?.kmStimati || null,
      },
      pod: {
        foto_salvate: podSavedCount,
      },
      anomalie: issues,
      note_autista: noteGiro.trim() || closedGiro.note || null,
    }, null, 2);
  };

  return (
    <div className="space-y-6 select-none">
      <AnimatePresence mode="wait">
        {!activeGiro ? (
          // --- SCREEN 1: CORRIERE DEVE APRIRE UN NUOVO GIRO ---
          <motion.div
            key="start-giro-panel"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="bg-white border border-slate-200 rounded-[2rem] p-6 text-left shadow-lg"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center">
                <Play className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 tracking-tight leading-none">Inizia Nuovo Giro</h2>
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mt-1">Registrazione veicolo e chilometri</span>
              </div>
            </div>

            <form onSubmit={handleStartGiro} className="space-y-4">
              {/* Mezzo Selection */}
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Seleziona Veicolo</label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => {
                    setSelectedVehicleId(e.target.value);
                    const vehicle = vehicles.find((v) => v.id === e.target.value);
                    if (vehicle) setManualTarga(vehicle.targa);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      🚚 {v.modello} — Targa: {v.targa}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Targa</label>
                  <input
                    value={manualTarga}
                    onChange={(e) => setManualTarga(e.target.value.toUpperCase())}
                    placeholder="Es. FK371GK"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Giro principale</label>
                  <input
                    value={giroPrincipale}
                    onChange={(e) => setGiroPrincipale(e.target.value)}
                    placeholder="Es. WhatsApp: Cinisello / MI Nord"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Giro secondario opzionale</label>
                  <input
                    value={giroSecondario}
                    onChange={(e) => setGiroSecondario(e.target.value)}
                    placeholder="Es. Recuperi / extra"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Ora partenza</label>
                    <input
                      type="time"
                      value={oraPartenza}
                      onChange={(e) => setOraPartenza(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Km iniziali</label>
                    <input
                      type="number"
                      min="0"
                      value={kmIniziali}
                      onChange={(e) => setKmIniziali(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Note giro</label>
                  <textarea
                    value={noteGiro}
                    onChange={(e) => setNoteGiro(e.target.value)}
                    placeholder="Note WhatsApp, consegne particolari, istruzioni..."
                    rows={2}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 resize-none"
                  />
                </div>
              </div>

              {/* Photo odometer */}
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Foto Contachilometri opzionale</label>
                {odometerFile ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 h-40 bg-slate-100 flex items-center justify-center">
                    <img src={odometerFile} className="w-full h-full object-cover" alt="Contachilometri" />
                    <button
                      type="button"
                      onClick={() => setOdometerFile(null)}
                      className="absolute top-2.5 right-2.5 bg-slate-900/80 text-white p-1 rounded-full hover:bg-slate-950"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="absolute bottom-2 left-2 bg-black/70 text-green-400 px-2 py-0.5 text-[9px] font-mono tracking-widest rounded uppercase">
                      Chilometraggio Pronto
                    </div>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-slate-200 rounded-2xl p-6 text-center hover:bg-slate-50 transition-all">
                    <label className="cursor-pointer flex flex-col items-center gap-2">
                      <Camera className="w-8 h-8 text-slate-400 animate-pulse" />
                      <span className="text-xs font-black text-slate-900">Fotografa Cruscotto</span>
                      <span className="text-[10px] text-slate-400">Inserisce automaticamente i KM tramite AI</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={async (e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            const b64 = await toBase64(e.target.files[0]);
                            setOdometerFile(b64);
                          }
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isOpeningGiro}
                className="w-full py-4 bg-orange-500 text-white font-black text-sm rounded-2xl hover:bg-orange-600 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-orange-500/15"
              >
                <Truck className="w-4 h-4 text-white" />
                {isOpeningGiro ? "Analisi contachilometri & Apertura..." : "Apri Giro e Carica Carico"}
              </button>
            </form>
          </motion.div>
        ) : (
          // --- SCREEN 2: ACTIVE RUNNING TOUR ---
          <motion.div
            key="active-giro-panel"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-5"
          >
            {/* Tour Sheet Details Box */}
            <div className="bg-slate-900 text-white border border-slate-800 rounded-[2rem] p-5 text-left shadow-lg space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="bg-green-500/15 border border-green-500/20 text-green-400 text-[10px] font-black px-2.5 py-1 rounded-full uppercase inline-block mb-2">
                    ● GIRO ATTIVO
                  </span>
                  <p className="text-sm text-slate-400 leading-none">Giro operativo:</p>
                  <h3 className="text-xl font-black text-white tracking-tight mt-1">
                    {activeGiro.giro_principale || "Giro giornaliero"}
                  </h3>
                  <p className="text-xs text-orange-400 font-bold mt-1">
                    Targa: {activeGiro.targa || vehicles.find(v => v.id === activeGiro.veicolo_id)?.targa || "N.D."}{activeGiro.giro_secondario ? ` • Extra: ${activeGiro.giro_secondario}` : ""}
                  </p>
                </div>

                <div className="text-right space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">KM Inizio</span>
                  <span className="text-lg font-mono font-black text-white block">{activeGiro.km_iniziali} km</span>
                  <span className="text-[10px] text-slate-400 block font-bold">
                    🕒 Start: {new Date(activeGiro.ora_inizio || "").toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {/* Progress and quick stats */}
              <div className="grid grid-cols-3 gap-2 border-t border-slate-800 pt-3 select-none">
                <div className="bg-slate-950 p-2 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block">DDT Totali</span>
                  <span className="text-sm font-black text-orange-400">{totalDeliveriesCount}</span>
                </div>
                <div className="bg-slate-950 p-2 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block">Colli Totali</span>
                  <span className="text-sm font-black text-white">{totalColliAttivi} Colli</span>
                </div>
                <div className="bg-slate-950 p-2 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block">Colli Consegnati</span>
                  <span className="text-sm font-black text-emerald-400">{deliveredColliCount}</span>
                </div>
                <div className="bg-slate-950 p-2 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block">Da fare</span>
                  <span className="text-sm font-black text-yellow-400">{todoDeliveriesCount}</span>
                </div>
                <div className="bg-slate-950 p-2 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block">Consegnati</span>
                  <span className="text-sm font-black text-emerald-400">{completedDeliveriesCount}</span>
                </div>
                <div className="bg-slate-950 p-2 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block">Mancati / Parziali</span>
                  <span className="text-sm font-black text-rose-300">{missedDeliveriesCount} / <span className="text-amber-300">{partialDeliveriesCount}</span></span>
                </div>
                {/* Odometer logs and fuel action */}
                <div className="relative bg-slate-950 hover:bg-slate-950/80 p-2 rounded-xl text-center border border-slate-800 cursor-pointer flex flex-col items-center justify-center col-span-3">
                  <Fuel className="w-3.5 h-3.5 text-orange-400 mb-0.5" />
                  <span className="text-[8px] uppercase font-bold text-slate-400 block">Rifornisci</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    onChange={handleLogFuel}
                    disabled={isLoggingFuel}
                  />
                </div>
              </div>

              {isLoggingFuel && (
                <div className="bg-slate-950 border border-slate-800 p-2 rounded-xl text-xs text-slate-400 flex items-center justify-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  <span>Analisi scontrino AI...</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOptimizeGiro}
                  disabled={isOptimizing || giroStops.length === 0}
                  className="py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 disabled:text-slate-400 text-white rounded-xl font-black text-xs"
                >
                  {isOptimizing ? "OTTIMIZZO..." : "OTTIMIZZA GIRO"}
                </button>
                <button
                  type="button"
                  onClick={openNextStopNavigation}
                  disabled={giroStops.length === 0}
                  className="py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-400 text-white rounded-xl font-black text-xs"
                >
                  INIZIA GIRO
                </button>
              </div>

              {routeEstimate && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <span className="text-[8px] uppercase text-slate-500 font-bold block">Fermate</span>
                    <span className="text-sm font-black text-white">{routeEstimate.numeroFermate}</span>
                  </div>
                  <div>
                    <span className="text-[8px] uppercase text-slate-500 font-bold block">Km stimati</span>
                    <span className="text-sm font-black text-emerald-400">{routeEstimate.kmStimati}</span>
                  </div>
                  <div>
                    <span className="text-[8px] uppercase text-slate-500 font-bold block">Tempo</span>
                    <span className="text-sm font-black text-orange-400">{routeEstimate.tempoStimatoMin} min</span>
                  </div>
                </div>
              )}

              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-2">
                <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Carico mezzo</h3>
                {stopRows.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-3 text-center">Nessuna fermata collegata al giro.</div>
                ) : stopRows.map(({ stop, delivery }) => (
                  <div key={stop.id} className="bg-slate-900 rounded-xl p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[9px] text-orange-400 font-black uppercase">STOP {stop.ordine}</span>
                        <div className="font-black text-white uppercase truncate">{delivery?.dest_ragione_sociale || "Cliente N.D."}</div>
                        <div className="text-slate-400 text-[11px] truncate">{stop.indirizzo}</div>
                      </div>
                      <span className="bg-slate-950 text-white font-black px-2 py-1 rounded-lg shrink-0">{delivery?.colli || 0} colli</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Action: Termina Giro */}
              <div className="pt-1">
                <button
                  onClick={() => {
                    setIsClosingGiroMode(true);
                    setOdometerFile(null);
                  }}
                  className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 font-extrabold text-xs text-white rounded-xl transition-all cursor-pointer"
                >
                  🛑 Concludi Giro (Fine Turno)
                </button>
              </div>
            </div>

            {/* Itinerary Progression list */}
            <div className="flex flex-col gap-3 text-left">
              <h3 className="text-xs uppercase font-black text-slate-400 tracking-wider flex items-center justify-between">
                <span>📍 Itinerario del Percorso ({activeTourDeliveries.length})</span>
                <span className="text-[10px] text-orange-500 font-extrabold lowercase">Riordina tracciato</span>
              </h3>

              {activeTourDeliveries.length === 0 ? (
                <div className="bg-slate-100 border border-dashed border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-xs">
                  Nessuna scarico registrato su questo foglio di viaggio. Scansiona una bolla cartacea qui sopra per indicizzarla in automatico!
                </div>
              ) : (
                <div className="space-y-3 select-none">
                  {activeTourDeliveries.map((delivery, dIdx) => (
                    <div
                      key={delivery.id}
                      onClick={() => setExpandedDeliveryId(expandedDeliveryId === delivery.id ? null : delivery.id)}
                      className={`border p-4 rounded-2xl shadow-sm transition-all flex flex-col gap-2.5 text-xs cursor-pointer hover:border-slate-350 select-none ${
                        delivery.stato === "consegnata"
                          ? "bg-emerald-50/70 border-emerald-200"
                          : delivery.stato === "anomalia"
                          ? "bg-rose-50 border-rose-200"
                          : delivery.stato === "in_corso"
                          ? "bg-orange-50 border-orange-300"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <div className="flex justify-between gap-2.5">
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="bg-slate-900 text-white font-mono rounded-full w-5 h-5 flex items-center justify-center text-[10px] uppercase">
                              {dIdx + 1}
                            </span>
                            <span className="text-slate-500 font-bold uppercase tracking-wider text-[9px]">
                              DDT N.{delivery.doc_numero}
                            </span>

                            {/* Status flags */}
                            {delivery.stato === "consegnata" ? (
                              <span className={`text-white text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                delivery.esito === "non_consegnato"
                                  ? "bg-rose-500"
                                  : delivery.esito === "parziale"
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                              }`}>
                                {delivery.esito === "non_consegnato" ? "NON CONSEGNATA" : delivery.esito === "parziale" ? "PARZIALE" : "CONSEGNATA"}
                              </span>
                            ) : delivery.stato === "anomalia" ? (
                              <span className="bg-rose-500 text-white text-[8px] font-bold px-1.5 py-0.5 rounded uppercase">
                                ANOMALIA
                              </span>
                            ) : delivery.stato === "in_corso" ? (
                              <span className="bg-orange-500 text-white text-[8px] font-bold px-1.5 py-0.5 rounded uppercase animate-pulse">
                                IN CONSEGNA
                              </span>
                            ) : (
                              <span className="bg-slate-100 text-slate-600 text-[8px] font-bold px-1.5 py-0.5 rounded uppercase">
                                PRONTA
                              </span>
                            )}
                          </div>

                          <div className="text-sm font-black text-slate-900 leading-tight uppercase truncate">
                            {delivery.dest_ragione_sociale || "Indirizzo Sconosciuto"}
                          </div>

                          <p className="text-xs text-slate-500 truncate">
                            📍 {delivery.dest_via}, {delivery.dest_comune}
                          </p>

                          <div className="flex items-center gap-2 text-[10px] text-slate-400 font-bold select-none pt-1">
                            <span className="bg-slate-100 px-1.5 py-0.5 rounded">
                              📦 {delivery.colli} Colli
                            </span>
                            {delivery.dest_telefono && (
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded">
                                📞 {delivery.dest_telefono}
                              </span>
                            )}
                          </div>

                          {/* Interactive triggers */}
                          {delivery.stato !== "consegnata" && delivery.stato !== "anomalia" && (
                            <div className="flex items-center gap-2 pt-2">
                              {delivery.stato !== "in_corso" ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartTransit(delivery.id);
                                  }}
                                  className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10px] rounded-lg transition-colors cursor-pointer"
                                >
                                  ▶️ Inizia Consegna
                                </button>
                              ) : (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedDelivery(delivery);
                                    setCompletionFile(null);
                                    setShowAnomalyForm(false);
                                  }}
                                  className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-[10px] rounded-lg transition-colors cursor-pointer"
                                >
                                  👍 Conferma Scarico
                                </button>
                              )}

                              {/* Anomaly trigger flag */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedDelivery(delivery);
                                  setShowAnomalyForm(true);
                                  setAnomalyNotes("");
                                  setAnomalyFile(null);
                                }}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[10px] rounded-lg transition-colors cursor-pointer"
                              >
                                ⚠️ Segnala Problema
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Route reorder controls */}
                        {delivery.stato !== "consegnata" && delivery.stato !== "anomalia" && (
                          <div className="flex flex-col justify-center gap-1 select-none shrink-0 border-l border-slate-100 pl-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                moveItineraryItem(dIdx, "up");
                              }}
                              className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700"
                              title="Sposta Su"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                moveItineraryItem(dIdx, "down");
                              }}
                              className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700"
                              title="Sposta Giù"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Expanded Section inside the Itinerary */}
                      {expandedDeliveryId === delivery.id && (
                        <div 
                          className="mt-3 pt-3 border-t border-slate-100 space-y-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-2 text-[11px] text-slate-600">
                            <div className="flex justify-between border-b border-slate-200/50 pb-1.5">
                              <span className="font-bold text-slate-400">Cliente</span>
                              <span className="font-black text-slate-900 uppercase text-right truncate max-w-[200px]">{delivery.dest_ragione_sociale || "N.D."}</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-200/50 pb-1.5">
                              <span className="font-bold text-slate-400">Mittente</span>
                              <span className="font-semibold text-slate-700 uppercase text-right truncate max-w-[200px]">{delivery.mittente || "N.D."}</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-200/50 pb-1.5">
                              <span className="font-bold text-slate-400">N. DDT</span>
                              <span className="font-mono font-bold text-slate-900">{delivery.doc_numero || "N.D."}</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-200/50 pb-1.5">
                              <span className="font-bold text-slate-400">Quantità Colli</span>
                              <span className="font-bold text-slate-900">{delivery.colli || 1} COLLI</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-200/50 pb-1.5">
                              <span className="font-bold text-slate-400">Stato Consegna</span>
                              <span className={`font-bold uppercase ${
                                delivery.stato === "consegnata" ? "text-emerald-600" :
                                delivery.stato === "anomalia" ? "text-rose-600" :
                                delivery.stato === "in_corso" ? "text-orange-600" : "text-slate-600"
                              }`}>
                                {delivery.stato === "consegnata" ? "Consegnata" :
                                 delivery.stato === "anomalia" ? "In Anomalia" :
                                 delivery.stato === "in_corso" ? "In Consegna" : "In Attesa (Pronta)"}
                              </span>
                            </div>
                            <div className="flex flex-col gap-0.5 pt-0.5">
                              <span className="font-bold text-slate-400">Indirizzo di Consegna</span>
                              <span className="font-black text-slate-800 leading-snug">
                                {delivery.dest_via}, {delivery.dest_cap || "CAP"} {delivery.dest_comune} ({delivery.dest_provincia?.toUpperCase() || "PR"})
                              </span>
                            </div>
                          </div>

                          {/* Action Buttons Panel */}
                          <div className="grid grid-cols-1 gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const query = [
                                  delivery.dest_ragione_sociale,
                                  delivery.dest_via,
                                  delivery.dest_cap,
                                  delivery.dest_comune,
                                  delivery.dest_provincia
                                ].filter(Boolean).join(", ");
                                const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
                                window.open(url, "_blank");
                              }}
                              className="w-full py-3 px-4 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white font-black text-xs uppercase rounded-xl flex items-center justify-center gap-2 shadow-md shadow-orange-500/10 cursor-pointer transition-all"
                            >
                              <Navigation className="w-4 h-4 shrink-0 text-white" />
                              Apri in Google Maps
                            </button>
                            
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const fullText = [
                                  delivery.dest_ragione_sociale,
                                  delivery.dest_via,
                                  delivery.dest_cap,
                                  delivery.dest_comune,
                                  delivery.dest_provincia
                                ].filter(Boolean).join(", ");
                                
                                const handleSuccess = () => {
                                  triggerToast("Indirizzo copiato negli appunti!");
                                };
                                
                                if (navigator.clipboard && navigator.clipboard.writeText) {
                                  navigator.clipboard.writeText(fullText)
                                    .then(handleSuccess)
                                    .catch(() => fallbackCopy(fullText));
                                } else {
                                  fallbackCopy(fullText);
                                }
                                
                                function fallbackCopy(text: string) {
                                  const textArea = document.createElement("textarea");
                                  textArea.value = text;
                                  textArea.style.top = "0";
                                  textArea.style.left = "0";
                                  textArea.style.position = "fixed";
                                  document.body.appendChild(textArea);
                                  textArea.focus();
                                  textArea.select();
                                  try {
                                    document.execCommand('copy');
                                    handleSuccess();
                                  } catch (err) {
                                    console.error(err);
                                  }
                                  document.body.removeChild(textArea);
                                }
                              }}
                              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-700 font-extrabold text-xs uppercase rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
                            >
                              <Clipboard className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                              Copia indirizzo
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {lastClosedReport && (
        <div className="bg-white border border-slate-200 rounded-[2rem] p-5 text-left shadow-lg space-y-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 uppercase">Report finale giro</h3>
            <p className="text-xs text-slate-500 font-semibold mt-1">Riepilogo generato alla chiusura del giro.</p>
          </div>
          <pre className="bg-slate-950 text-slate-100 rounded-2xl p-4 text-[11px] leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto select-text">
            {lastClosedReport}
          </pre>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(lastClosedReport);
                triggerToast("Report copiato");
              }}
              className="py-3 bg-slate-900 text-white rounded-xl font-black text-xs"
            >
              Copia report
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(lastClosedReport)}`}
              target="_blank"
              rel="noreferrer"
              className="py-3 bg-emerald-600 text-white rounded-xl font-black text-xs text-center"
            >
              INVIA REPORT
            </a>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem(`report_giro_${Date.now()}`, lastClosedReport);
                triggerToast("Report salvato");
              }}
              className="py-3 bg-orange-500 text-white rounded-xl font-black text-xs"
            >
              Salva report
            </button>
          </div>
        </div>
      )}

      {/* --- MODAL 1: CONFERMA SCARICO (FOTOGRAFIA PROVATA GPS) --- */}
      {selectedDelivery && !showAnomalyForm && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-start justify-center p-2 sm:p-4 overflow-y-auto overscroll-contain">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-lg bg-white rounded-[2rem] p-3 sm:p-4 text-left border border-slate-200 shadow-2xl relative max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain pb-8"
          >
            <button
              onClick={() => setSelectedDelivery(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 z-50 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="pt-2">
              <h3 className="text-sm font-black text-slate-900 tracking-tight uppercase mb-4 text-center">
                Completa Prova di Consegna (POD) DDT {selectedDelivery.doc_numero}
              </h3>
              <DeliveryCard
                consegna={selectedDelivery}
                autistaNome={autistaNome}
                onConfirm={async (id, correctedCount, modifiedAddress) => {
                  try {
                    setIsCompletingApi(true);
                    const response = await fetch(`/api/consegne/${id}/confirm`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ 
                        count: correctedCount,
                        ...modifiedAddress
                      }),
                    });

                    if (response.ok) {
                      triggerToast("Consegna salvata");
                      await onRefreshDeliveries();
                      if (activeGiro?.id) await fetchGiroStops(activeGiro.id);
                      setSelectedDelivery(null);
                      setTimeout(openNextStopNavigation, 300);
                    } else {
                      const errData = await response.json();
                      triggerToast(errData.error || "Errore nel salvataggio.");
                    }
                  } catch (err) {
                    console.error("Confirm error:", err);
                    triggerToast("Errore di rete.");
                  } finally {
                    setIsCompletingApi(false);
                  }
                }}
                onReset={() => setSelectedDelivery(null)}
                triggerToast={triggerToast}
              />
            </div>
          </motion.div>
        </div>
      )}

      {/* --- MODAL 2: SEGNALA INCIDENTE / ANOMALIA --- */}
      {selectedDelivery && showAnomalyForm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm bg-white rounded-[2rem] p-5 text-left border border-slate-200 select-none shadow-2xl relative"
          >
            <button
              onClick={() => {
                setSelectedDelivery(null);
                setShowAnomalyForm(false);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black text-rose-600 tracking-tight leading-tight uppercase flex items-center gap-1.5 mb-1 pr-6">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              Segnala Anomalia DDT {selectedDelivery.doc_numero}
            </h3>
            <p className="text-xs text-slate-500 font-semibold mb-4 truncate">
              {selectedDelivery.dest_ragione_sociale}
            </p>

            <form onSubmit={handleLogAnomaly} className="space-y-4">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1 font-black">Tipo di Problema</label>
                <select
                  value={anomalyType}
                  onChange={(e) => setAnomalyType(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800 focus:outline-none"
                >
                  <option value="assente">Cliente Assente (Chiuso)</option>
                  <option value="danneggiato">Colli Danneggiati / Bagnati</option>
                  <option value="mancante">Merce Mancante rispetto a Bolla</option>
                  <option value="rifiutata">Consegna Rifiutata dal Destinatario</option>
                  <option value="indirizzo_errato">Indirizzo Inesistente / Errato</option>
                  <option value="altro">Altro motivo (Specifica nelle note)</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Dettagli / Note aggiuntive</label>
                <textarea
                  value={anomalyNotes}
                  onChange={(e) => setAnomalyNotes(e.target.value)}
                  placeholder="Descrivi brevemente il problema riscontrato..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-semibold focus:outline-none h-20 resize-none text-slate-800"
                />
              </div>

              {/* Anomaly camera snapshot */}
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Foto Documentale (Opzionale)</label>
                {anomalyFile ? (
                  <div className="relative rounded-2xl overflow-hidden h-28 bg-slate-100 border">
                    <img src={anomalyFile} className="w-full h-full object-cover" alt="Anomaly documentation" />
                    <button
                      type="button"
                      onClick={() => setAnomalyFile(null)}
                      className="absolute top-1.5 right-1.5 bg-slate-900/80 text-white p-1 rounded-full"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="border border-dashed border-slate-200 rounded-2xl p-4 text-center hover:bg-slate-50 cursor-pointer">
                    <label className="cursor-pointer flex flex-col items-center gap-1.5">
                      <Camera className="w-5 h-5 text-slate-400" />
                      <span className="text-xs font-black text-slate-800">Scatta Foto del Problema</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={async (e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            const b64 = await toBase64(e.target.files[0]);
                            setAnomalyFile(b64);
                          }
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isAnomalyApi}
                className="w-full py-3 bg-rose-500 text-white rounded-xl font-black text-xs hover:bg-rose-600 transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Flag className="w-4 h-4 text-white" />
                {isAnomalyApi ? "Registrazione incidente in corso..." : "Salva Incidente / Blocca Scarico"}
              </button>
            </form>
          </motion.div>
        </div>
      )}

      {/* --- MODAL 3: CLOSING GIRO (FOTO SPEEDOMETER ENDING) --- */}
      {isClosingGiroMode && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-sm bg-white rounded-[2rem] p-5 text-left border border-slate-200 select-none shadow-2xl relative"
          >
            <button
              onClick={() => setIsClosingGiroMode(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black text-slate-900 tracking-tight leading-tight uppercase mb-1 pr-6 flex items-center gap-2">
              🏁 Fine Turno / Concludi Giro
            </h3>
            <p className="text-xs text-slate-500 font-semibold mb-4">
              Fotografa il cruscotto per convalidare i chilometri totali percorsi.
            </p>

            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-[11px] text-slate-600">
                <p>📍 <strong>Km Iniziali registrati:</strong> {activeGiro?.km_iniziali} KM</p>
                <p>🛒 <strong>Consegne eseguite:</strong> {completedDeliveriesCount} scarichi completati</p>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Km finali</label>
                <input
                  type="number"
                  min={activeGiro?.km_iniziali || 0}
                  value={kmFinali}
                  onChange={(e) => setKmFinali(e.target.value)}
                  placeholder="Inserisci lettura finale"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Note autista</label>
                <textarea
                  value={noteGiro}
                  onChange={(e) => setNoteGiro(e.target.value)}
                  rows={2}
                  placeholder="Note di fine giornata"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 resize-none"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Foto Contachilometri Finale opzionale</label>
                {odometerFile ? (
                  <div className="relative rounded-2xl overflow-hidden h-40 bg-slate-100 border">
                    <img src={odometerFile} className="w-full h-full object-cover" alt="Contachilometri Finale" />
                    <button
                      type="button"
                      onClick={() => setOdometerFile(null)}
                      className="absolute top-2 right-2 bg-slate-900/80 text-white p-1 rounded-full hover:bg-slate-950"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="border border-dashed border-slate-200 rounded-2xl p-6 text-center hover:bg-slate-50 cursor-pointer">
                    <label className="cursor-pointer flex flex-col items-center gap-2">
                      <Camera className="w-7 h-7 text-slate-400" />
                      <span className="text-xs font-black text-slate-900">Scatta Foto Contachilometri</span>
                      <span className="text-[9px] text-slate-400">Lettura automatica KM finali tramite AI</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={async (e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            const b64 = await toBase64(e.target.files[0]);
                            setOdometerFile(b64);
                          }
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleCloseGiro}
                disabled={isClosingGiroApi}
                className="w-full py-3.5 bg-slate-900 text-white rounded-xl font-black text-xs hover:bg-slate-800 transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4 text-green-400" />
                {isClosingGiroApi ? "Chiusura giro & Sincronizzazione AI..." : "Salva Chilometri & Chiudi Foglio"}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
