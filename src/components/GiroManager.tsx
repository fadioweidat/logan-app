import React, { useState, useRef, useEffect } from "react";
import { DeliveryCard } from "./DeliveryCard";
import { ActiveScanner, ActiveScannerHandle } from "./ActiveScanner";
import {
  Play,
  FileText,
  Package,
  AlertTriangle,
  Camera,
  Fuel,
  X,
  Check,
  Flag,
  Truck
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ConsegnaRecord, GiroRecord, GiroStopRecord, VeicoloRecord, RifornimentoRecord } from "../types";
import { safeColli, colliForSum, colliWithUnit } from "../lib/colli";

const PREDEFINED_GIRI = [
  "Area C", "Sesto", "Corvetto", "Lambrate", "Paderno", "Lissone",
  "San Giuliano", "Vigevano", "Villacortese", "Varese Basso", "Monza",
  "Corbetta", "Verbania", "Seveso", "Carate", "Cernusco", "Pregnana",
  "Rozzano", "Carlazzo", "Certosa", "Bergamo", "Trezzo", "Erba",
  "Vimercate", "Pavia", "Cureggio", "Novara", "Navette OVAM"
];

// Safe JSON parser — prevents "Unexpected token '<'" when server returns HTML on error
async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Risposta non valida dal server (HTTP ${res.status})`);
  }
}

// Preserve user_session, clear all local storage, then restore session
function clearLocalSessionKeepUser() {
  const session = localStorage.getItem("user_session");
  localStorage.clear();
  sessionStorage.clear();
  if (session) localStorage.setItem("user_session", session);
}

export interface NavStop {
  lat: number | null;
  lng: number | null;
  address: string;
  label: string;
}

interface GiroManagerProps {
  autistaId: string;
  autistaNome: string;
  deliveries: ConsegnaRecord[];
  onRefreshDeliveries: () => Promise<ConsegnaRecord[]>;
  onGiroClosed: () => void;
  triggerToast: (msg: string) => void;
  onScanStart: (testSampleId: string | null) => void;
  onScanSuccess: (record: ConsegnaRecord) => void;
  onScanFailure: (errorMsg: string) => void;
  initialActiveGiro?: GiroRecord | null;
  onNavigateTo?: (stop: NavStop) => void;
}

export function GiroManager({
  autistaId,
  autistaNome,
  deliveries,
  onRefreshDeliveries,
  onGiroClosed,
  triggerToast,
  onScanStart,
  onScanSuccess,
  onScanFailure,
  initialActiveGiro,
  onNavigateTo,
}: GiroManagerProps) {
  // Current tour state
  const [activeGiro, setActiveGiro] = useState<GiroRecord | null>(initialActiveGiro ?? null);
  const [isLoadingGiro, setIsLoadingGiro] = useState<boolean>(initialActiveGiro == null);
  const [vehicles, setVehicles] = useState<VeicoloRecord[]>([]);
  const [plannedGiro, setPlannedGiro] = useState<any | null>(null);
  
  // Forms & Selections
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [manualTarga, setManualTarga] = useState("");
  const [giroPrincipale, setGiroPrincipale] = useState("");
  const [giroSecondario, setGiroSecondario] = useState("");
  const [giroMattinaMode, setGiroMattinaMode] = useState<"list" | "manual">("list");
  const [giroPomeriggioMode, setGiroPomeriggioMode] = useState<"list" | "manual">("list");
  const [fasciaGiro, setFasciaGiro] = useState("");
  const [oraPartenza, setOraPartenza] = useState(() => new Date().toTimeString().slice(0, 5));
  const [kmIniziali, setKmIniziali] = useState("");
  const [kmFinali, setKmFinali] = useState("");
  const [noteGiro, setNoteGiro] = useState("");
  const [lastClosedReport, setLastClosedReport] = useState("");
  const [lastClosedReportWA, setLastClosedReportWA] = useState("");
  const [giroStops, setGiroStops] = useState<GiroStopRecord[]>([]);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<{
    ordered: { stop: GiroStopRecord; newOrdine: number; motivo: string; warnings: string[] }[];
    conflitti: string[];
    numeroFermate: number;
  } | null>(null);
  const [routeEstimate, setRouteEstimate] = useState<{ kmStimati: number; tempoStimatoMin: number; numeroFermate: number } | null>(null);
  const [odometerFile, setOdometerFile] = useState<string | null>(null);
  const [isOpeningGiro, setIsOpeningGiro] = useState(false);
  const [gpsBlocked, setGpsBlocked] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLastSentAt, setGpsLastSentAt] = useState<string | null>(null);
  const [giroFormErrors, setGiroFormErrors] = useState<Record<string, string>>({});
  const [addingPhoneForId, setAddingPhoneForId] = useState<string | null>(null);
  const [manualPhone, setManualPhone] = useState("");

  // Scanner ref — used to trigger camera/file/manual from the orange hero card
  const scannerRef = useRef<ActiveScannerHandle>(null);

  // Fuel Receipt
  const [receiptFile, setReceiptFile] = useState<string | null>(null);
  const [isLoggingFuel, setIsLoggingFuel] = useState(false);
  const [lastFuelLog, setLastFuelLog] = useState<RifornimentoRecord | null>(null);

  // Closing Giro
  const [isClosingGiroMode, setIsClosingGiroMode] = useState(false);
  const [isClosingGiroApi, setIsClosingGiroApi] = useState(false);

  // Active delivery operation modal
  const [selectedDelivery, setSelectedDelivery] = useState<ConsegnaRecord | null>(null);
  const [selectedStopDetailId, setSelectedStopDetailId] = useState<string | null>(null);
  const [showQuickVincolo, setShowQuickVincolo] = useState(false);
  const [savingQuickVincolo, setSavingQuickVincolo] = useState(false);
  const [tassativoTime, setTassativoTime] = useState("10:00");
  const [completionFile, setCompletionFile] = useState<string | null>(null);
  const [isCompletingApi, setIsCompletingApi] = useState(false);

  // Tracks which giro ID has already had its draft state restored (prevents double-restore)
  const draftRestoredRef = useRef<string | null>(null);

  // Anomaly reporting
  const [showAnomalyForm, setShowAnomalyForm] = useState(false);
  const [anomalyType, setAnomalyType] = useState<"assente" | "danneggiato" | "mancante" | "rifiutata" | "indirizzo_errato" | "altro">("assente");
  const [anomalyNotes, setAnomalyNotes] = useState("");
  const [anomalyFile, setAnomalyFile] = useState<string | null>(null);
  const [isAnomalyApi, setIsAnomalyApi] = useState(false);
  const [showVehicleFaultForm, setShowVehicleFaultForm] = useState(false);
  const [faultType, setFaultType] = useState<"gomma" | "batteria" | "motore" | "incidente" | "guasto_meccanico" | "altro">("motore");
  const [faultDescription, setFaultDescription] = useState("");
  const [faultUrgency, setFaultUrgency] = useState<"bassa" | "media" | "alta" | "grave">("media");
  const [faultFile, setFaultFile] = useState<string | null>(null);
  const [isFaultApi, setIsFaultApi] = useState(false);
  const [faultGpsStatus, setFaultGpsStatus] = useState<string | null>(null);

  // Load active tour and vehicles
  useEffect(() => {
    fetchActiveGiro();
    fetchVehicles();
    fetchPlannedGiro();
  }, [autistaId]);

  useEffect(() => {
    if (activeGiro?.id) {
      fetchGiroStops(activeGiro.id);
    } else {
      setGiroStops([]);
      setRouteEstimate(null);
    }
  }, [activeGiro?.id, deliveries.length]);

  // --- DRAFT PERSISTENCE: save UI state to sessionStorage so it survives camera/Maps returns ---
  useEffect(() => {
    if (selectedDelivery?.id) sessionStorage.setItem("giro_draft_selected_id", selectedDelivery.id);
    else sessionStorage.removeItem("giro_draft_selected_id");
  }, [selectedDelivery?.id]);

  useEffect(() => {
    sessionStorage.setItem("giro_draft_closing", isClosingGiroMode ? "1" : "");
  }, [isClosingGiroMode]);

  useEffect(() => {
    if (kmFinali) sessionStorage.setItem("giro_draft_km_finali", kmFinali);
    else sessionStorage.removeItem("giro_draft_km_finali");
  }, [kmFinali]);

  // --- GPS SENDER: POST driver position to server every ~20s when giro is active ---
  const lastGpsSentRef = useRef<number>(0);
  useEffect(() => {
    console.log("[GPS EFFECT]", {
      hasActiveGiro: Boolean(activeGiro),
      giroId: activeGiro?.id || null,
      autistaId: autistaId || null,
    });
    if (!activeGiro || !autistaId) {
      console.log("[GPS SKIP]", "giro attivo o autistaId mancanti");
      return;
    }
    if (!navigator.geolocation) {
      console.error("[GPS UNSUPPORTED]", "navigator.geolocation non disponibile");
      setGpsBlocked(true);
      setGpsError("GPS non supportato dal browser.");
      return;
    }

    console.log("GPS START");
    navigator.permissions?.query({ name: "geolocation" as PermissionName })
      .then((permission) => console.log("[GPS PERMISSION]", permission.state))
      .catch((err) => console.warn("[GPS PERMISSION_UNAVAILABLE]", err));

    const sendPos = (pos: GeolocationPosition) => {
      console.log("GPS POSITION", pos.coords);
      const now = Date.now();
      if (now - lastGpsSentRef.current < 20000) {
        console.log("[GPS THROTTLED]", {
          elapsedMs: now - lastGpsSentRef.current,
          minIntervalMs: 20000,
        });
        return; // throttle: max 1 send / 20s
      }
      lastGpsSentRef.current = now;
      const payload = {
        autistaId,
        giroId: activeGiro.id,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        speed: pos.coords.speed != null ? Math.round(pos.coords.speed * 3.6) : null,
        heading: pos.coords.heading,
        accuracy: pos.coords.accuracy,
      };
      console.log("[GPS API REQUEST]", {
        url: "/api/autisti/posizione",
        payload,
      });
      fetch("/api/autisti/posizione", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(async (res) => {
          const responseText = await res.text();
          let responseBody: unknown = responseText;
          try {
            responseBody = responseText ? JSON.parse(responseText) : null;
          } catch {
            // Keep raw response text for diagnostics.
          }
          console.log("[GPS API RESPONSE]", {
            status: res.status,
            ok: res.ok,
            body: responseBody,
          });
          if (!res.ok) {
            const json = typeof responseBody === "object" && responseBody !== null
              ? responseBody as { error?: string }
              : {};
            throw new Error(json.error || "Salvataggio GPS non riuscito.");
          }
          setGpsBlocked(false);
          setGpsError(null);
          setGpsLastSentAt(new Date().toISOString());
        })
        .catch((err) => {
          console.error("[GPS API ERROR]", err);
          setGpsBlocked(true);
          setGpsError(err.message || "Invio GPS non riuscito.");
        });
    };

    const handleGpsError = (err: GeolocationPositionError) => {
      setGpsBlocked(true);
      const msg = err.code === err.PERMISSION_DENIED
        ? "Permesso posizione negato."
        : err.code === err.TIMEOUT
        ? "Timeout GPS: posizione non ricevuta."
        : "GPS non disponibile.";
      setGpsError(msg);
      console.error("GPS ERROR", err);
      console.warn("[GPS_BROWSER_ERROR]", err.code, err.message);
    };

    console.log("[GPS GET_CURRENT_POSITION_START]");
    navigator.geolocation.getCurrentPosition(sendPos, handleGpsError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000,
    });

    console.log("[GPS WATCH_POSITION_START]");
    const watchId = navigator.geolocation.watchPosition(sendPos, handleGpsError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000,
    });
    console.log("[GPS WATCH_POSITION_ID]", watchId);
    return () => {
      console.log("[GPS WATCH_POSITION_CLEAR]", watchId);
      navigator.geolocation.clearWatch(watchId);
    };
  }, [activeGiro?.id, autistaId]);

  // --- DRAFT RESTORE: once per giro after deliveries are available ---
  useEffect(() => {
    if (!activeGiro || deliveries.length === 0) return;
    if (draftRestoredRef.current === activeGiro.id) return;
    draftRestoredRef.current = activeGiro.id;

    const savedSelectedId = sessionStorage.getItem("giro_draft_selected_id");
    const savedClosing = sessionStorage.getItem("giro_draft_closing");
    const savedKm = sessionStorage.getItem("giro_draft_km_finali");
    let didRestore = false;

    if (savedSelectedId) {
      const found = deliveries.find((d) => d.id === savedSelectedId && d.giro_id === activeGiro.id);
      if (found && found.stato !== "consegnata" && found.stato !== "anomalia") {
        setSelectedDelivery(found);
        setShowAnomalyForm(false);
        setCompletionFile(null);
        didRestore = true;
      }
    }
    if (savedClosing === "1") { setIsClosingGiroMode(true); didRestore = true; }
    if (savedKm) { setKmFinali(savedKm); didRestore = true; }

    if (didRestore) triggerToast("Ripristino ultimo stato...");
  }, [activeGiro?.id, deliveries.length]);

  const fetchActiveGiro = async () => {
    try {
      const res = await fetch(`/api/giri/attivo?autistaId=${autistaId}`);
      if (res.ok) {
        const data = await res.json();
        console.log("[ACTIVE_GIRO_SOURCE] GiroManager fetchActiveGiro autistaId:", autistaId);
        console.log("[ACTIVE_GIRO_PAYLOAD] GiroManager ricevuto:", data ? JSON.stringify({ id: data.id, stato: data.stato, targa: data.targa, km_iniziali: data.km_iniziali, giro_principale: data.giro_principale, data_giro: data.data_giro }) : "null");
        setActiveGiro(data || null);
      }
    } catch (err) {
      console.error("Errore fetch active giro:", err);
    } finally {
      setIsLoadingGiro(false);
    }
  };

  const fetchVehicles = async () => {
    try {
      const res = await fetch("/api/veicoli");
      if (res.ok) {
        const data = await res.json();
        setVehicles(data || []);
      }
    } catch (err) {
      console.error("Errore fetch veicoli register:", err);
    }
  };

  const fetchPlannedGiro = async () => {
    try {
      const res = await fetch(`/api/giri-programmati/oggi?autistaId=${encodeURIComponent(autistaId)}`);
      if (res.ok) {
        const payload = await res.json();
        const data = Array.isArray(payload) ? payload[0] : payload;
        setPlannedGiro(data || null);
        if (data) {
          setSelectedVehicleId(data.veicolo_id || "");
          setManualTarga(data.veicoli?.targa || "");
          setGiroPrincipale(data.giro_mattina || "");
          setGiroSecondario(data.giro_pomeriggio || "");
          setFasciaGiro(data.giro_pomeriggio ? "giornata intera" : "mattina");
          if (data.ora_partenza) setOraPartenza(String(data.ora_partenza).slice(0, 5));
        }
      }
    } catch (err) {
      console.error("Errore fetch giro programmato:", err);
      setPlannedGiro(null);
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
  const handleStartGiro = async () => {
    // Double-submit guard — prevents concurrent calls
    if (isOpeningGiro) return;

    const errors: Record<string, string> = {};
    if (!plannedGiro && !manualTarga.trim()) errors.targa = "La targa è obbligatoria.";
    if (!plannedGiro && !giroPrincipale.trim()) errors.giroPrincipale = "Il giro principale è obbligatorio.";
    if (!plannedGiro && !giroSecondario.trim()) errors.giroSecondario = "Il giro secondario è obbligatorio.";
    if (!plannedGiro && !fasciaGiro) errors.fasciaGiro = "Seleziona la fascia oraria.";
    if (!kmIniziali.trim() || isNaN(Number(kmIniziali)) || Number(kmIniziali) <= 0) {
      errors.kmIniziali = "Inserisci i km iniziali (numero > 0).";
    }
    if (Object.keys(errors).length > 0) {
      setGiroFormErrors(errors);
      return;
    }
    setGiroFormErrors({});

    console.log("[START_GIRO_CLICK]", {
      autistaId,
      targa: manualTarga,
      giroPrincipale,
      giroSecondario,
      kmIniziali,
    });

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
          giroSecondario: giroSecondario.trim(),
          fasciaGiro: fasciaGiro || null,
          oraPartenza,
          giroProgrammatoId: plannedGiro?.id || null,
          kmIniziali: Number(kmIniziali),
          note: noteGiro.trim() || null,
          imageOdo: odometerFile
        })
      });

      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data.error || "Impossibile avviare il giro.");
      }

      setActiveGiro(data);
      setOdometerFile(null);
      setKmFinali("");
      setGiroPrincipale("");
      setGiroSecondario("");
      setFasciaGiro("");
      setKmIniziali("");
      setNoteGiro("");
      setSelectedVehicleId("");
      setManualTarga("");
      setPlannedGiro(null);
      if (odometerFile && !data.kmFromAi) {
        triggerToast(`Giro avviato. Lettura AI km non riuscita — usato km manuale: ${data.km_iniziali}`);
      } else {
        triggerToast(`Giro avviato! Km iniziali: ${data.km_iniziali}${data.kmFromAi ? " (letti da foto)" : ""}`);
      }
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
    if (Number(kmFinali) <= (activeGiro?.km_iniziali ?? 0)) {
      triggerToast("Km finali non validi: deve essere maggiore dei km iniziali.");
      return;
    }

    setIsClosingGiroApi(true);
    try {
      // Build draft report from current state (before reset) using form km value
      const draftGiro: GiroRecord = {
        ...activeGiro!,
        km_finali: Number(kmFinali),
        ora_fine: new Date().toISOString(),
        stato: "chiuso" as const,
      };
      const report = buildFinalReport(draftGiro);
      const waText = buildWhatsAppText(draftGiro);

      const res = await fetch("/api/giri/fine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          giroId: activeGiro?.id,
          kmFinali: Number(kmFinali),
          note: noteGiro.trim() || activeGiro?.note || null,
          imageOdo: odometerFile,
          reportJson: JSON.parse(report),
        })
      });

      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data.error || "Impossibile chiudere il giro.");
      }

      // Clear ALL local storage (giro data) — preserve only user_session so driver stays logged in
      clearLocalSessionKeepUser();

      // Reset ALL operative state immediately after successful close
      setActiveGiro(null);
      setGiroStops([]);
      setRouteEstimate(null);
      setLastClosedReport(report);
      setLastClosedReportWA(waText);
      setOdometerFile(null);
      setKmFinali("");
      setNoteGiro("");
      setIsClosingGiroMode(false);
      setSelectedDelivery(null);
      setSelectedStopDetailId(null);
      setCompletionFile(null);
      setShowAnomalyForm(false);
      setGiroFormErrors({});
      // Reset new-giro form fields so they start blank at next open
      setManualTarga("");
      setSelectedVehicleId("");
      setGiroPrincipale("");
      setGiroSecondario("");
      setFasciaGiro("");
      setKmIniziali("");
      setOraPartenza(new Date().toTimeString().slice(0, 5));
      // Notify App.tsx immediately so header + delivery list reset without waiting for re-fetch
      onGiroClosed();
      triggerToast(`Giro terminato! Km finali: ${data.km_finali} KM`);
      await onRefreshDeliveries();
    } catch (err: any) {
      alert(err.message || "Errore chiusura giro");
    } finally {
      setIsClosingGiroApi(false);
    }
  };

  // Bolla scanned successfully inside the operative screen:
  // stop the App-level overlay, refresh deliveries (the bolla auto-links to this giro
  // server-side), then open the review card so the driver can verify colli/indirizzo.
  const handleScannerSuccess = async (record: ConsegnaRecord & { geocodingPending?: boolean }) => {
    onScanSuccess(record);
    const msg = record.geocodingPending
      ? "DDT salvato — geocoding in corso in background."
      : "Bolla scansionata e collegata al giro.";
    triggerToast(msg);
    await onRefreshDeliveries();
    if (activeGiro?.id) await fetchGiroStops(activeGiro.id);
    setSelectedDelivery(record);
    setShowAnomalyForm(false);
    setCompletionFile(null);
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

      const data = await safeJson(res);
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

  const savePhone = async (deliveryId: string, phone: string) => {
    if (!phone.trim()) return;
    try {
      const res = await fetch(`/api/consegne/${deliveryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dest_telefono: phone.trim() }),
      });
      if (!res.ok) throw new Error("Errore salvataggio telefono");
      setAddingPhoneForId(null);
      setManualPhone("");
      await onRefreshDeliveries();
      triggerToast("Numero salvato!");
    } catch (err: any) {
      alert(err.message);
    }
  };

  const applyQuickVincolo = async (stopId: string, type: string, start?: string, end?: string) => {
    setSavingQuickVincolo(true);
    try {
      await fetch(`/api/giro-stops/${stopId}/vincolo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          time_window_type: type,
          time_window_start: start || null,
          time_window_end: end || null,
          is_time_sensitive: type === "tassativo",
          priority_level: type === "tassativo" ? 2 : type === "entro_orario" ? 1 : 0,
          note_orario: null,
        }),
      });
      if (activeGiro?.id) await fetchGiroStops(activeGiro.id);
      setShowQuickVincolo(false);
      triggerToast("Orario aggiornato");
    } catch { /* noop */ } finally {
      setSavingQuickVincolo(false);
    }
  };

  const handleOptimizeGiro = async () => {
    if (!activeGiro) return;
    setIsOptimizing(true);
    try {
      const res = await fetch(`/api/giri/${activeGiro.id}/ottimizza`, { method: "POST" });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Ottimizzazione non riuscita.");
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

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const rawVeicId = activeGiro?.veicolo_id || "";
  const activeVehicleId: string | null =
    (UUID_RE.test(rawVeicId) ? rawVeicId : null) ||
    vehicles.find((v) => v.targa === activeGiro?.targa)?.id ||
    null;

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

  const getCurrentGPSPoint = (): Promise<{ lat: number; lng: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("GPS non supportato dal browser."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => reject(new Error("GPS reale non disponibile: abilita la posizione e riprova.")),
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
      );
    });
  };

  const handleVehicleFault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGiro?.id) {
      triggerToast("Nessun giro attivo.");
      return;
    }
    if (!faultType) {
      triggerToast("Inserisci il tipo guasto.");
      return;
    }

    setIsFaultApi(true);
    try {
      let gps: { lat: number; lng: number } | null = null;
      try {
        gps = await getCurrentGPSPoint();
        setFaultGpsStatus(null);
      } catch {
        setFaultGpsStatus("posizione non disponibile");
        triggerToast("Posizione non disponibile: guasto inviato senza GPS.");
      }
      const sosPayload = {
        tipoGuasto: faultType,
        descrizione: faultDescription.trim() || null,
        foto: faultFile,
        urgenza: faultUrgency,
        lat: gps?.lat ?? null,
        lng: gps?.lng ?? null,
        giroId: activeGiro.id,
        veicoloId: activeVehicleId || null,
        autistaId,
      };
      console.log("[SOS_PAYLOAD]", sosPayload);
      const res = await fetch("/api/guasti-veicolo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sosPayload),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || "Segnalazione guasto fallita.");
      setShowVehicleFaultForm(false);
      setFaultType("motore");
      setFaultDescription("");
      setFaultUrgency("media");
      setFaultFile(null);
      setFaultGpsStatus(null);
      triggerToast("Guasto segnalato alla centrale.");
    } catch (err: any) {
      alert(err.message || "Errore segnalazione guasto");
    } finally {
      setIsFaultApi(false);
    }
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

      const data = await safeJson(res);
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
    .sort((a, b) => (a.optimized_order ?? a.ordine_percorso ?? 999) - (b.optimized_order ?? b.ordine_percorso ?? 999));

  const firstActiveDeliveryIdx = activeTourDeliveries.findIndex(
    (d) => d.stato !== "consegnata" && d.stato !== "anomalia" && d.stato !== "confermata"
  );

  const totalColliAttivi = activeTourDeliveries.reduce((sum, d) => sum + colliForSum(d.colli), 0);
  const isDeliveryClosed = (d: ConsegnaRecord) => d.stato === "consegnata" || d.stato === "confermata";
  const completedDeliveriesCount = activeTourDeliveries.filter(d => isDeliveryClosed(d) && (d.esito || "consegnato") === "consegnato").length;
  const todoDeliveriesCount = activeTourDeliveries.filter(d => !isDeliveryClosed(d)).length;
  const missedDeliveriesCount = activeTourDeliveries.filter(d => isDeliveryClosed(d) && d.esito === "non_consegnato").length;
  const partialDeliveriesCount = activeTourDeliveries.filter(d => isDeliveryClosed(d) && d.esito === "parziale").length;
  const deliveredColliCount = activeTourDeliveries.reduce((sum, d) => {
    if (!isDeliveryClosed(d) || d.esito === "non_consegnato") return sum;
    if (d.esito === "parziale") return sum + colliForSum(d.colli_consegnati);
    return sum + colliForSum(d.colli);
  }, 0);
  const podSavedCount = activeTourDeliveries.filter((d) => d.foto_consegna_url).length;
  const totalDeliveriesCount = activeTourDeliveries.length;

  // Auto-advance: when the selected stop becomes completed, move to the next active one
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!selectedStopDetailId) return;
    const sel = activeTourDeliveries.find(d => d.id === selectedStopDetailId);
    if (!sel || sel.stato === "consegnata" || sel.stato === "anomalia") {
      const nextActive = activeTourDeliveries.find(d => d.stato !== "consegnata" && d.stato !== "anomalia");
      setSelectedStopDetailId(nextActive?.id ?? null);
    }
  }, [activeTourDeliveries]); // intentionally omit selectedStopDetailId to avoid loop


  const buildWhatsAppText = (closedGiro: GiroRecord) => {
    const kmPercorsi = closedGiro.km_finali !== null ? closedGiro.km_finali - closedGiro.km_iniziali : 0;
    const oraInizio = closedGiro.ora_partenza || closedGiro.ora_inizio;
    const oraFine = closedGiro.ora_fine || new Date().toISOString();
    const durataMinuti = oraInizio
      ? Math.max(0, Math.round((new Date(oraFine).getTime() - new Date(oraInizio).getTime()) / 60000))
      : null;
    const durataStr = durataMinuti !== null
      ? `${Math.floor(durataMinuti / 60)}h ${durataMinuti % 60}m`
      : "N.D.";
    const statoLabel = (d: ConsegnaRecord) => {
      const s = d.esito || d.stato;
      if (s === "consegnato") return d.tipo_stop === "pickup" ? "📥" : "✅";
      if (s === "non_consegnato") return "❌";
      if (s === "parziale") return "⚠️";
      if (s === "anomalia") return "🔴";
      return "⬜";
    };

    const deliveryItems = activeTourDeliveries.filter(d => d.tipo_stop !== "pickup");
    const pickupItems = activeTourDeliveries.filter(d => d.tipo_stop === "pickup");
    const consegneOK = deliveryItems.filter(d => isDeliveryClosed(d) && (d.esito || "consegnato") === "consegnato").length;
    const consegneManc = deliveryItems.filter(d => isDeliveryClosed(d) && d.esito === "non_consegnato").length;
    const consegneParz = deliveryItems.filter(d => isDeliveryClosed(d) && d.esito === "parziale").length;
    const ritiriOK = pickupItems.filter(d => isDeliveryClosed(d) && (d.esito || "consegnato") === "consegnato").length;
    const ritiriManc = pickupItems.filter(d => isDeliveryClosed(d) && d.esito === "non_consegnato").length;

    const righeConsegne = activeTourDeliveries.map((d, i) =>
      `${i + 1}. ${statoLabel(d)} ${d.tipo_stop === "pickup" ? "[RITIRO]" : ""} ${d.doc_numero || "—"} — ${d.dest_ragione_sociale || "—"}`.trim()
    );

    const hasPickup = pickupItems.length > 0;
    return [
      `📦 REPORT FINE GIRO — ${new Date().toLocaleDateString("it-IT")}`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      `Autista: ${closedGiro.autista_nome || autistaNome}`,
      `Targa: ${closedGiro.targa || "N.D."}`,
      `Giro: ${[closedGiro.giro_principale, closedGiro.giro_secondario].filter(Boolean).join(" / ") || "N.D."}`,
      `Fascia: ${closedGiro.fascia_giro ? closedGiro.fascia_giro.charAt(0).toUpperCase() + closedGiro.fascia_giro.slice(1) : "N.D."}`,
      `Ora inizio: ${oraInizio ? new Date(oraInizio).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "N.D."}`,
      `Ora fine: ${new Date(oraFine).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`,
      ``,
      `Stop totali: ${totalDeliveriesCount}`,
      `Consegne OK: ${consegneOK} / Mancate: ${consegneManc} / Parz.: ${consegneParz}`,
      ...(hasPickup ? [`Ritiri OK: ${ritiriOK} / Mancati: ${ritiriManc}`] : []),
      ``,
      `Colli totali: ${totalColliAttivi}`,
      `Colli consegnati: ${deliveredColliCount}`,
      ``,
      `Km iniziali: ${closedGiro.km_iniziali}`,
      `Km finali: ${closedGiro.km_finali ?? "N.D."}`,
      `Km percorsi: ${kmPercorsi}`,
      `Durata: ${durataStr}`,
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      ...righeConsegne,
    ].join("\n");
  };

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
        fascia: closedGiro.fascia_giro || null,
        ora_inizio: oraInizio,
        ora_fine: oraFine,
        durata_minuti: durataMinuti,
      },
      consegne: {
        assegnate: activeTourDeliveries.filter(d => d.tipo_stop !== "pickup").length,
        consegnate: activeTourDeliveries.filter(d => d.tipo_stop !== "pickup" && isDeliveryClosed(d) && (d.esito || "consegnato") === "consegnato").length,
        mancate: activeTourDeliveries.filter(d => d.tipo_stop !== "pickup" && isDeliveryClosed(d) && d.esito === "non_consegnato").length,
        parziali: activeTourDeliveries.filter(d => d.tipo_stop !== "pickup" && isDeliveryClosed(d) && d.esito === "parziale").length,
      },
      ritiri: {
        assegnati: activeTourDeliveries.filter(d => d.tipo_stop === "pickup").length,
        effettuati: activeTourDeliveries.filter(d => d.tipo_stop === "pickup" && isDeliveryClosed(d) && (d.esito || "consegnato") === "consegnato").length,
        mancati: activeTourDeliveries.filter(d => d.tipo_stop === "pickup" && isDeliveryClosed(d) && d.esito === "non_consegnato").length,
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
      dettaglio_consegne: activeTourDeliveries.map((d, idx) => ({
        n: idx + 1,
        tipo: d.tipo_stop === "pickup" ? "ritiro" : "consegna",
        consegna_id: d.id,
        ddt: d.doc_numero || null,
        cliente: d.dest_ragione_sociale || null,
        indirizzo: [d.dest_via, `${d.dest_cap || ""} ${d.dest_comune || ""} ${d.dest_provincia ? `(${d.dest_provincia})` : ""}`.trim()].filter(Boolean).join(", ") || null,
        colli: safeColli(d.colli),
        stato: d.esito || d.stato || null,
        foto_bolla_url: d.foto_bolla_url || null,
        foto_consegna_url: d.foto_consegna_url || null,
      })),
      anomalie: issues,
      note_autista: noteGiro.trim() || closedGiro.note || null,
    }, null, 2);
  };

  return (
    <div className="space-y-6 select-none">
      <AnimatePresence mode="wait">
        {isLoadingGiro && !activeGiro ? (
          // --- LOADING: waiting for active giro from server ---
          <motion.div
            key="loading-giro"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400"
          >
            <div className="w-8 h-8 border-2 border-slate-300 border-t-orange-500 rounded-full animate-spin" />
            <p className="text-xs font-bold">Caricamento giro in corso...</p>
          </motion.div>
        ) : !activeGiro ? (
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

            <form
              onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); } }}
              className="space-y-4"
            >
              {/* Driver identity (read-only) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                <Truck className="w-4 h-4 text-orange-500 shrink-0" />
                <div className="leading-tight">
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Autista</span>
                  <span className="text-xs font-black text-slate-800">{autistaNome || "Autista"}</span>
                </div>
              </div>

              {plannedGiro && (
                <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 space-y-2">
                  <p className="text-[10px] uppercase font-black text-emerald-700 tracking-wider">Giro programmato per oggi</p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div><span className="text-slate-400 font-bold block">Veicolo</span><span className="font-black text-slate-900">{plannedGiro.veicoli?.targa || manualTarga}</span></div>
                    <div><span className="text-slate-400 font-bold block">Partenza</span><span className="font-black text-slate-900">{String(plannedGiro.ora_partenza || oraPartenza).slice(0, 5)}</span></div>
                    <div><span className="text-slate-400 font-bold block">Mattina</span><span className="font-black text-slate-900">{plannedGiro.giro_mattina}</span></div>
                    <div><span className="text-slate-400 font-bold block">Pomeriggio</span><span className="font-black text-slate-900">{plannedGiro.giro_pomeriggio || "N.D."}</span></div>
                  </div>
                </div>
              )}

              {/* Mezzo Selection */}
              {!plannedGiro && <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Seleziona Veicolo</label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedVehicleId(val);
                    if (!val) {
                      setManualTarga("");
                    } else {
                      const vehicle = vehicles.find((v) => v.id === val);
                      if (vehicle) {
                        setManualTarga(vehicle.targa);
                        setGiroFormErrors((p) => ({ ...p, targa: "" }));
                      }
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                >
                  <option value="">— Seleziona veicolo —</option>
                  {vehicles.length === 0 && (
                    <option value="" disabled>Nessun veicolo configurato</option>
                  )}
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      🚚 {v.modello ? `${v.modello} — ` : ""}Targa: {v.targa}
                    </option>
                  ))}
                </select>
              </div>}

              {!plannedGiro && <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Targa <span className="text-rose-500">*</span>
                  </label>
                  <input
                    value={manualTarga}
                    onChange={(e) => { setManualTarga(e.target.value.toUpperCase()); setGiroFormErrors((p) => ({ ...p, targa: "" })); }}
                    placeholder="Es. FK371GK"
                    className={`w-full bg-slate-50 border rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 ${giroFormErrors.targa ? "border-rose-400" : "border-slate-200"}`}
                  />
                  {giroFormErrors.targa && <p className="text-[10px] text-rose-500 font-bold mt-1">{giroFormErrors.targa}</p>}
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Giro Mattina <span className="text-rose-500">*</span>
                  </label>
                  {giroMattinaMode === "list" ? (
                    <select
                      value={giroPrincipale}
                      onChange={(e) => {
                        if (e.target.value === "altro") {
                          setGiroMattinaMode("manual");
                          setGiroPrincipale("");
                        } else {
                          setGiroPrincipale(e.target.value);
                          setGiroFormErrors((p) => ({ ...p, giroPrincipale: "" }));
                        }
                      }}
                      className={`w-full bg-slate-50 border rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 ${giroFormErrors.giroPrincipale ? "border-rose-400" : "border-slate-200"}`}
                    >
                      <option value="">— Seleziona giro mattina —</option>
                      {PREDEFINED_GIRI.map(g => <option key={g} value={g}>{g}</option>)}
                      <option value="altro">Altro / scrivi manualmente</option>
                    </select>
                  ) : (
                    <div className="relative">
                      <input
                        value={giroPrincipale}
                        onChange={(e) => { setGiroPrincipale(e.target.value); setGiroFormErrors((p) => ({ ...p, giroPrincipale: "" })); }}
                        placeholder="Scrivi nome giro manualmente..."
                        className={`w-full bg-slate-50 border rounded-xl px-3.5 py-3 pr-10 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 ${giroFormErrors.giroPrincipale ? "border-rose-400" : "border-slate-200"}`}
                      />
                      <button type="button" onClick={() => { setGiroMattinaMode("list"); setGiroPrincipale(""); }} className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600">
                         <X className="w-4 h-4"/>
                      </button>
                    </div>
                  )}
                  {giroFormErrors.giroPrincipale && <p className="text-[10px] text-rose-500 font-bold mt-1">{giroFormErrors.giroPrincipale}</p>}
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Giro Pomeriggio
                  </label>
                  {giroPomeriggioMode === "list" ? (
                    <select
                      value={giroSecondario}
                      onChange={(e) => {
                        if (e.target.value === "altro") {
                          setGiroPomeriggioMode("manual");
                          setGiroSecondario("");
                        } else {
                          setGiroSecondario(e.target.value);
                          setGiroFormErrors((p) => ({ ...p, giroSecondario: "" }));
                        }
                      }}
                      className={`w-full bg-slate-50 border rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 ${giroFormErrors.giroSecondario ? "border-rose-400" : "border-slate-200"}`}
                    >
                      <option value="">Nessun giro pomeriggio</option>
                      {PREDEFINED_GIRI.map(g => <option key={g} value={g}>{g}</option>)}
                      <option value="altro">Altro / scrivi manualmente</option>
                    </select>
                  ) : (
                    <div className="relative">
                      <input
                        value={giroSecondario}
                        onChange={(e) => { setGiroSecondario(e.target.value); setGiroFormErrors((p) => ({ ...p, giroSecondario: "" })); }}
                        placeholder="Scrivi nome giro manualmente..."
                        className={`w-full bg-slate-50 border rounded-xl px-3.5 py-3 pr-10 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 ${giroFormErrors.giroSecondario ? "border-rose-400" : "border-slate-200"}`}
                      />
                      <button type="button" onClick={() => { setGiroPomeriggioMode("list"); setGiroSecondario(""); }} className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600">
                         <X className="w-4 h-4"/>
                      </button>
                    </div>
                  )}
                  {giroFormErrors.giroSecondario && <p className="text-[10px] text-rose-500 font-bold mt-1">{giroFormErrors.giroSecondario}</p>}
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Fascia oraria <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={fasciaGiro}
                    onChange={(e) => { setFasciaGiro(e.target.value); setGiroFormErrors((p) => ({ ...p, fasciaGiro: "" })); }}
                    className={`w-full bg-slate-50 border rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 ${giroFormErrors.fasciaGiro ? "border-rose-400" : "border-slate-200"}`}
                  >
                    <option value="">— Seleziona fascia —</option>
                    <option value="mattina">Mattina</option>
                    <option value="pomeriggio">Pomeriggio</option>
                    <option value="giornata intera">Giornata intera</option>
                    <option value="serale">Serale</option>
                  </select>
                  {giroFormErrors.fasciaGiro && <p className="text-[10px] text-rose-500 font-bold mt-1">{giroFormErrors.fasciaGiro}</p>}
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
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Km iniziali <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={kmIniziali}
                      onChange={(e) => { setKmIniziali(e.target.value); setGiroFormErrors((prev: Record<string,string>) => ({ ...prev, kmIniziali: "" })); }}
                      placeholder="Es. 45230"
                      className={`w-full bg-slate-50 border rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500 ${giroFormErrors.kmIniziali ? "border-rose-400" : "border-slate-200"}`}
                    />
                    {giroFormErrors.kmIniziali && <p className="text-[10px] text-rose-500 font-bold mt-1">{giroFormErrors.kmIniziali}</p>}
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
              </div>}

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
                type="button"
                onClick={handleStartGiro}
                disabled={isOpeningGiro}
                className="w-full py-4 bg-orange-500 text-white font-black text-sm rounded-2xl hover:bg-orange-600 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-orange-500/15"
              >
                <Truck className="w-4 h-4 text-white" />
                {isOpeningGiro ? "Analisi contachilometri & Apertura..." : "APRI GIRO"}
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
            {/* Tour Sheet — compact */}
            <div className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-4 text-left shadow-lg space-y-3">
              {/* Row 1: Badge + name + meta */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="bg-green-500/15 border border-green-500/20 text-green-400 text-[9px] font-black px-2 py-0.5 rounded-full uppercase shrink-0 whitespace-nowrap">● ATTIVO</span>
                    {gpsBlocked ? (
                      <span title={gpsError || "GPS non attivo"} className="bg-amber-500/15 border border-amber-500/20 text-amber-400 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 whitespace-nowrap">GPS OFF</span>
                    ) : gpsLastSentAt ? (
                      <span title={`Ultimo invio GPS ${new Date(gpsLastSentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`} className="bg-blue-500/15 border border-blue-500/20 text-blue-300 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 whitespace-nowrap">GPS ON</span>
                    ) : (
                      <span className="bg-slate-500/15 border border-slate-500/20 text-slate-300 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 whitespace-nowrap">GPS...</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-white leading-tight truncate">{activeGiro.giro_principale || "Giro giornaliero"}</p>
                    <p className="text-[10px] text-orange-400 font-bold leading-none mt-0.5 truncate">
                      {activeGiro.targa || vehicles.find(v => v.id === activeGiro.veicolo_id)?.targa || "N.D."}
                      {activeGiro.giro_secondario ? ` • ${activeGiro.giro_secondario}` : ""}{" · "}{autistaNome}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block">Km inizio</span>
                  <span className="text-sm font-mono font-black text-white">{activeGiro.km_iniziali}</span>
                  <span className="text-[9px] text-slate-400 block font-bold">
                    {new Date(activeGiro.ora_inizio || "").toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {/* Row 2: Compact 5-cell stats */}
              <div className="grid grid-cols-5 gap-1.5 border-t border-slate-800 pt-3 select-none">
                <div className="bg-slate-950 p-1.5 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block leading-none mb-0.5">DDT</span>
                  <span className="text-xs font-black text-orange-400">{totalDeliveriesCount}</span>
                </div>
                <div className="bg-slate-950 p-1.5 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block leading-none mb-0.5">Colli</span>
                  <span className="text-xs font-black text-white">{totalColliAttivi}</span>
                </div>
                <div className="bg-slate-950 p-1.5 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block leading-none mb-0.5">Cons.</span>
                  <span className="text-xs font-black text-emerald-400">{completedDeliveriesCount}</span>
                </div>
                <div className="bg-slate-950 p-1.5 rounded-xl text-center">
                  <span className="text-[8px] uppercase font-bold text-slate-500 block leading-none mb-0.5">Da fare</span>
                  <span className="text-xs font-black text-yellow-400">{todoDeliveriesCount}</span>
                </div>
                <div className="relative bg-slate-950 hover:bg-slate-950/80 p-1.5 rounded-xl text-center border border-slate-800 cursor-pointer">
                  <Fuel className="w-3 h-3 text-orange-400 mx-auto mb-0.5" />
                  <span className="text-[8px] uppercase font-bold text-slate-400 block leading-none">
                    {isLoggingFuel ? "..." : "Riforn."}
                  </span>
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

              {/* Progress bar */}
              {totalDeliveriesCount > 0 && (
                <div>
                  <div className="flex justify-between text-[9px] font-bold text-slate-400 mb-1 uppercase">
                    <span>Avanzamento</span>
                    <span className="text-white">{completedDeliveriesCount + missedDeliveriesCount + partialDeliveriesCount}/{totalDeliveriesCount}</span>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500"
                      style={{ width: `${Math.round(((completedDeliveriesCount + missedDeliveriesCount + partialDeliveriesCount) / totalDeliveriesCount) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {isLoggingFuel && (
                <div className="bg-slate-950 border border-slate-800 p-2 rounded-xl text-xs text-slate-400 flex items-center justify-center gap-2">
                  <div className="w-3.5 h-3.5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  <span>Analisi scontrino AI...</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowVehicleFaultForm(true)}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-xl text-xs font-black uppercase flex items-center justify-center gap-2 shadow-lg shadow-rose-950/20"
              >
                <AlertTriangle className="w-4 h-4" />
                SOS Veicolo
              </button>

              {giroStops.length > 0 && (
                <button
                  type="button"
                  onClick={handleOptimizeGiro}
                  disabled={isOptimizing}
                  className="w-full py-2.5 border border-sky-400 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-500 disabled:opacity-40 rounded-xl font-black text-[11px] transition-all"
                >
                  {isOptimizing ? "⟳ Ricalcolo in corso..." : "🔄 Ricalcola percorso"}
                </button>
              )}

              {routeEstimate && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 grid grid-cols-3 gap-2 text-center">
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

              {/* Conclude giro */}
              <div className="pt-0.5">
                <button
                  onClick={() => {
                    setIsClosingGiroMode(true);
                    setOdometerFile(null);
                  }}
                  className="w-full py-2 border border-rose-800/40 bg-rose-950/20 text-rose-400 hover:bg-rose-950/40 font-bold text-[10px] rounded-xl transition-all cursor-pointer"
                >
                  ⛔ Fine Giro
                </button>
              </div>
            </div>

            {/* CARICO INIZIALE hero — shown only when giro just opened with no deliveries yet */}
            {activeTourDeliveries.length === 0 && (
              <div className="bg-orange-500 rounded-2xl overflow-hidden shadow-lg text-left">
                <div className="p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-white font-black text-sm leading-tight">Carica le bolle del giro</p>
                      <p className="text-orange-100 text-[10px] mt-0.5">Scansiona le bolle cartacee per costruire il tuo itinerario</p>
                    </div>
                  </div>
                  {/* Scan buttons embedded directly in the hero card */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => scannerRef.current?.triggerCamera()}
                      className="py-3 bg-white/20 hover:bg-white/30 active:bg-white/40 text-white font-black text-[11px] rounded-xl flex items-center justify-center gap-2 transition-colors"
                    >
                      <Camera className="w-4 h-4 shrink-0" />
                      Fotocamera
                    </button>
                    <button
                      type="button"
                      onClick={() => scannerRef.current?.triggerFile()}
                      className="py-3 bg-white/10 hover:bg-white/20 active:bg-white/30 text-white font-bold text-[11px] rounded-xl flex items-center justify-center gap-2 transition-colors border border-white/20"
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      Sfoglia file
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => scannerRef.current?.triggerManual()}
                    className="w-full py-2 bg-white/10 hover:bg-white/20 text-white/80 font-bold text-[10px] rounded-xl flex items-center justify-center gap-1.5 transition-colors border border-white/10"
                  >
                    ✏️ Inserimento manuale
                  </button>
                </div>
              </div>
            )}

            {/* Scanner Bolla */}
            <div className="flex flex-col gap-3 text-left">
              {activeTourDeliveries.length > 0 && (
                <h3 className="text-xs uppercase font-black text-slate-400 tracking-wider flex items-center gap-2">
                  <Camera className="w-3.5 h-3.5 text-orange-500" />
                  <span>Scanner Bolla</span>
                </h3>
              )}
              <ActiveScanner
                ref={scannerRef}
                hideCard={activeTourDeliveries.length === 0}
                onScanStart={onScanStart}
                onScanSuccess={handleScannerSuccess}
                onScanFailure={onScanFailure}
                autistaId={autistaId}
                autistaNome={autistaNome}
              />
            </div>

            {/* Itinerary list — simplified non-expandable rows */}
            {activeTourDeliveries.length > 0 && (
            <div className="flex flex-col gap-3 text-left">
              <h3 className="text-xs uppercase font-black text-slate-400 tracking-wider">
                📍 Itinerario ({activeTourDeliveries.length})
              </h3>

              <div className="space-y-1.5 select-none">
                  {activeTourDeliveries.map((delivery, dIdx) => {
                    const isDone = delivery.stato === "consegnata";
                    const isAnomaly = delivery.stato === "anomalia";
                    const isInProgress = delivery.stato === "in_corso";
                    const stopForDel = giroStops.find((s) => s.consegna_id === delivery.id);
                    const stopNum = delivery.optimized_order ?? delivery.ordine_percorso ?? dIdx + 1;
                    const isNextActive = dIdx === firstActiveDeliveryIdx && !isDone && !isAnomaly;
                    const tw = stopForDel?.time_window_type || "nessuno";
                    const isSelected = selectedStopDetailId === delivery.id;
                    const isAddingPhone = addingPhoneForId === delivery.id;
                    const hasPhone = !!delivery.dest_telefono;

                    const vincoloLine = () => {
                      if (tw === "tassativo") return <span className="font-bold text-rose-600">🔴 Tassativo {stopForDel?.time_window_start || ""}</span>;
                      if (tw === "entro_orario") return <span className="font-bold text-orange-600">🟠 Prima delle {stopForDel?.time_window_end || "?"}</span>;
                      if (tw === "dopo_orario") return <span className="font-bold text-teal-600">🟡 Apre alle {stopForDel?.time_window_start || "?"}</span>;
                      if (tw === "mattina") return <span className="font-bold text-sky-600">🟡 Mattina</span>;
                      if (tw === "pomeriggio") return <span className="font-bold text-violet-600">🟡 Pomeriggio</span>;
                      if (tw === "fascia_oraria") return <span className="font-bold text-indigo-600">🟠 {stopForDel?.time_window_start}–{stopForDel?.time_window_end}</span>;
                      if (tw === "prima_possibile") return <span className="font-bold text-amber-600">🟡 Prima possibile</span>;
                      return <span className="font-bold text-emerald-600">🟢 Nessun vincolo</span>;
                    };

                    return (
                      <div
                        key={delivery.id}
                        className={`rounded-2xl border overflow-hidden transition-all select-none ${
                          isSelected
                            ? "border-orange-400 shadow-md"
                            : isDone && delivery.esito !== "non_consegnato" && delivery.esito !== "parziale"
                            ? "border-emerald-200"
                            : isAnomaly || delivery.esito === "non_consegnato"
                            ? "border-rose-200"
                            : delivery.esito === "parziale"
                            ? "border-amber-200"
                            : isInProgress
                            ? "border-orange-300"
                            : isNextActive
                            ? "border-orange-300"
                            : "border-slate-200"
                        }`}
                      >
                        {/* Compact header row */}
                        <div
                          onClick={() => { setSelectedStopDetailId(isSelected ? null : delivery.id); if (!isSelected) setShowQuickVincolo(false); }}
                          className={`flex items-center gap-2.5 p-3 cursor-pointer ${
                            isDone && delivery.esito !== "non_consegnato" && delivery.esito !== "parziale"
                              ? "bg-emerald-50/60"
                              : isAnomaly || delivery.esito === "non_consegnato"
                              ? "bg-rose-50"
                              : delivery.esito === "parziale"
                              ? "bg-amber-50"
                              : isInProgress
                              ? "bg-orange-50"
                              : isSelected
                              ? "bg-orange-50"
                              : "bg-white"
                          }`}
                        >
                          <span className={`w-7 h-7 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 ${
                            isDone && delivery.esito !== "non_consegnato" && delivery.esito !== "parziale" ? "bg-emerald-500 text-white" :
                            isAnomaly || delivery.esito === "non_consegnato" ? "bg-rose-500 text-white" :
                            delivery.esito === "parziale" ? "bg-amber-500 text-white" :
                            isInProgress ? "bg-orange-500 text-white" :
                            isSelected ? "bg-orange-600 text-white" :
                            "bg-slate-800 text-white"
                          }`}>
                            {isDone && delivery.esito !== "non_consegnato" && delivery.esito !== "parziale" ? "✓" :
                             isAnomaly || delivery.esito === "non_consegnato" ? "!" :
                             stopNum}
                          </span>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              {delivery.tipo_stop === "pickup" ? (
                                <span className="text-[9px] font-black bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded uppercase">
                                  📥 RITIRO
                                </span>
                              ) : (
                                <span className="text-[9px] font-black bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded uppercase">
                                  📦 CONSEGNA
                                </span>
                              )}
                            </div>
                            <div className="font-black text-slate-900 text-[11px] uppercase truncate leading-tight">
                              {delivery.dest_ragione_sociale || (delivery.tipo_stop === "pickup" ? "Mittente N.D." : "Cliente N.D.")}
                            </div>
                            {delivery.mittente && delivery.tipo_stop !== "pickup" && (
                              <div className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">
                                🏢 {delivery.mittente}
                              </div>
                            )}
                            <div className="text-[10px] mt-0.5">{vincoloLine()}</div>
                          </div>

                          <div className="flex flex-col items-end gap-0.5 shrink-0">
                            {isDone ? (
                              <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                delivery.esito === "non_consegnato" ? "bg-rose-100 text-rose-700" :
                                delivery.esito === "parziale" ? "bg-amber-100 text-amber-700" :
                                "bg-emerald-100 text-emerald-700"
                              }`}>
                                {delivery.esito === "non_consegnato" ? "✗ N.C." : delivery.esito === "parziale" ? "~ PARZ." : "✓ CONS."}
                              </span>
                            ) : isAnomaly ? (
                              <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 uppercase">! ANOM.</span>
                            ) : isInProgress ? (
                              <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 uppercase animate-pulse">▶ CORSO</span>
                            ) : isNextActive ? (
                              <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 uppercase">PROSS.</span>
                            ) : (
                              <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-400 uppercase">—</span>
                            )}
                            <span className={`text-slate-400 text-[10px] mt-0.5 transition-transform duration-200 ${isSelected ? "rotate-90" : ""}`}>▸</span>
                          </div>
                        </div>

                        {/* Expanded bolla detail */}
                        {isSelected && (
                          <div className="px-3 pb-3 pt-2 bg-white space-y-3 border-t border-slate-100">
                            {/* Indirizzo */}
                            <div className="text-xs text-slate-700">
                              <div className="font-bold text-slate-400 text-[9px] uppercase mb-0.5">Indirizzo</div>
                              <div className="whitespace-pre-line font-medium leading-snug">
                                {[
                                  delivery.dest_via,
                                  `${delivery.dest_cap || ""} ${delivery.dest_comune || delivery.dest_citta || ""} ${delivery.dest_provincia ? `(${delivery.dest_provincia})` : ""}`.trim()
                                ].filter(Boolean).join("\n") || "N.D."}
                              </div>
                            </div>

                            {/* DDT + Colli */}
                            <div className="flex flex-wrap gap-1.5">
                              <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                                DDT {delivery.doc_numero || "N.D."}
                              </span>
                              {delivery.colli != null && (
                                <span className="text-[10px] font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <Package className="w-2.5 h-2.5" /> {delivery.colli} colli
                                </span>
                              )}
                              {(delivery as any).peso_kg != null && (
                                <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                                  {(delivery as any).peso_kg} kg
                                </span>
                              )}
                            </div>

                            {/* Telefono */}
                            <div>
                              <div className="font-bold text-slate-400 text-[9px] uppercase mb-1">Telefono</div>
                              {!isAddingPhone ? (
                                hasPhone ? (
                                  <a
                                    href={`tel:${delivery.dest_telefono}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-green-600 text-white px-3 py-1.5 rounded-xl"
                                  >
                                    📞 Chiama {delivery.dest_telefono}
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); setAddingPhoneForId(delivery.id); setManualPhone(""); }}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold bg-slate-100 text-slate-600 px-3 py-1.5 rounded-xl"
                                  >
                                    + Aggiungi numero
                                  </button>
                                )
                              ) : (
                                <div className="flex gap-2 items-center" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="tel"
                                    autoFocus
                                    value={manualPhone}
                                    onChange={(e) => setManualPhone(e.target.value)}
                                    placeholder="es. 3331234567"
                                    className="flex-1 text-xs border border-slate-300 rounded-xl px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-orange-400"
                                  />
                                  <button type="button" onClick={() => savePhone(delivery.id, manualPhone)} className="text-[10px] font-bold bg-green-600 text-white px-2.5 py-1.5 rounded-xl">Salva</button>
                                  <button type="button" onClick={() => { setAddingPhoneForId(null); setManualPhone(""); }} className="text-[10px] font-bold bg-slate-200 text-slate-600 px-2 py-1.5 rounded-xl">✕</button>
                                </div>
                              )}
                            </div>

                            {/* Vincolo orario */}
                            {stopForDel && (
                              <div>
                                <div className="font-bold text-slate-400 text-[9px] uppercase mb-1">Vincolo orario</div>
                                <div className="text-xs">{vincoloLine()}</div>
                                {!showQuickVincolo ? (
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); setShowQuickVincolo(true); }}
                                    className="mt-1.5 text-[10px] font-bold text-orange-600 underline"
                                  >
                                    Modifica orario
                                  </button>
                                ) : (
                                  <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                                    <div className="grid grid-cols-2 gap-1.5">
                                      {[
                                        { label: "🟢 Nessun vincolo", type: "nessuno" },
                                        { label: "🟠 Prima delle 10", type: "entro_orario", end: "10:00" },
                                        { label: "🟠 Prima delle 11", type: "entro_orario", end: "11:00" },
                                        { label: "🟠 Prima delle 12", type: "entro_orario", end: "12:00" },
                                        { label: "🟡 Apre 08:30", type: "dopo_orario", start: "08:30" },
                                        { label: "🟡 Apre 09:00", type: "dopo_orario", start: "09:00" },
                                      ].map(({ label, type, end, start }: { label: string; type: string; end?: string; start?: string }) => (
                                        <button
                                          key={type + (end || "") + (start || "")}
                                          type="button"
                                          disabled={savingQuickVincolo}
                                          onClick={() => applyQuickVincolo(stopForDel.id, type, start, end)}
                                          className="text-[9px] font-bold bg-slate-100 text-slate-700 px-2 py-1.5 rounded-lg active:bg-orange-100 disabled:opacity-50"
                                        >
                                          {label}
                                        </button>
                                      ))}
                                    </div>
                                    <div className="flex gap-1.5 items-center">
                                      <span className="text-[9px] font-bold text-rose-600">🔴 Tassativo ore</span>
                                      <input
                                        type="time"
                                        value={tassativoTime}
                                        onChange={(e) => setTassativoTime(e.target.value)}
                                        className="text-[10px] border border-slate-300 rounded-lg px-1.5 py-1 w-20 outline-none"
                                      />
                                      <button
                                        type="button"
                                        disabled={savingQuickVincolo}
                                        onClick={() => applyQuickVincolo(stopForDel.id, "tassativo", tassativoTime, tassativoTime)}
                                        className="text-[9px] font-bold bg-rose-600 text-white px-2 py-1.5 rounded-lg disabled:opacity-50"
                                      >
                                        Imposta
                                      </button>
                                    </div>
                                    <button type="button" onClick={() => setShowQuickVincolo(false)} className="text-[9px] text-slate-400 underline">
                                      Annulla
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Main CTA */}
                            {!isDone && !isAnomaly && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setSelectedDelivery(delivery); setCompletionFile(null); setShowAnomalyForm(false); }}
                                className="w-full py-3 bg-gradient-to-br from-orange-500 to-orange-600 text-white font-black text-sm rounded-2xl shadow-lg shadow-orange-200 active:scale-95 transition-transform flex items-center justify-center gap-2"
                              >
                                <Check className="w-4 h-4" /> Completa consegna / Apri POD
                              </button>
                            )}

                            {/* Re-open POD for completed/anomaly */}
                            {(isDone || isAnomaly) && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setSelectedDelivery(delivery); setCompletionFile(null); setShowAnomalyForm(isAnomaly); }}
                                className="w-full py-2 bg-slate-100 text-slate-600 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
                              >
                                <FileText className="w-3.5 h-3.5" /> Visualizza POD
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
            </div>
            )}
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
            {lastClosedReportWA || lastClosedReport}
          </pre>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(lastClosedReportWA || lastClosedReport);
                triggerToast("Report copiato");
              }}
              className="py-3 bg-slate-900 text-white rounded-xl font-black text-xs"
            >
              Copia report
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(lastClosedReportWA || lastClosedReport)}`}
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

      {showVehicleFaultForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleVehicleFault} className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-4 text-left shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 uppercase">Segnala guasto</h3>
                <p className="text-[11px] text-slate-500 font-bold mt-1">Il giro resta attivo. La centrale vede GPS, veicolo e urgenza.</p>
              </div>
              <button type="button" onClick={() => setShowVehicleFaultForm(false)} className="p-1.5 bg-slate-100 rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>

            <select
              value={faultType}
              onChange={(e) => setFaultType(e.target.value as typeof faultType)}
              required
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900"
            >
              <option value="gomma">Gomma</option>
              <option value="batteria">Batteria</option>
              <option value="motore">Motore</option>
              <option value="incidente">Incidente</option>
              <option value="guasto_meccanico">Guasto meccanico</option>
              <option value="altro">Altro</option>
            </select>
            <textarea
              value={faultDescription}
              onChange={(e) => setFaultDescription(e.target.value)}
              placeholder="Descrizione"
              rows={3}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 resize-none"
            />
            <select
              value={faultUrgency}
              onChange={(e) => setFaultUrgency(e.target.value as any)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900"
            >
              <option value="bassa">Urgenza bassa</option>
              <option value="media">Urgenza media</option>
              <option value="alta">Urgenza alta</option>
              <option value="grave">Grave</option>
            </select>
            {faultGpsStatus && (
              <p className="text-[11px] font-bold text-amber-600 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                {faultGpsStatus}
              </p>
            )}

            {faultFile ? (
              <div className="relative h-36 rounded-2xl overflow-hidden bg-slate-100">
                <img src={faultFile} alt="Foto guasto" className="w-full h-full object-cover" />
                <button type="button" onClick={() => setFaultFile(null)} className="absolute top-2 right-2 bg-slate-900/80 text-white p-1 rounded-full">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="block border-2 border-dashed border-slate-200 rounded-2xl p-5 text-center cursor-pointer">
                <Camera className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <span className="text-xs font-black text-slate-800">Aggiungi foto guasto</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={async (e) => {
                    if (e.target.files?.[0]) setFaultFile(await toBase64(e.target.files[0]));
                  }}
                />
              </label>
            )}

            <button
              type="submit"
              disabled={isFaultApi}
              className="w-full py-3 rounded-2xl bg-rose-600 text-white text-xs font-black disabled:opacity-60"
            >
              {isFaultApi ? "Invio segnalazione..." : "Invia guasto"}
            </button>
          </form>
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
                onOpenInternalMap={onNavigateTo ? () => {
                  const stop = {
                    lat: selectedDelivery.dest_lat ?? null,
                    lng: selectedDelivery.dest_lng ?? null,
                    address: [selectedDelivery.dest_indirizzo, selectedDelivery.dest_cap, selectedDelivery.dest_citta].filter(Boolean).join(", "),
                    label: selectedDelivery.dest_ragione_sociale || "Destinazione",
                  };
                  setSelectedDelivery(null);
                  onNavigateTo(stop);
                } : undefined}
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
              {/* Riepilogo giro */}
              {(() => {
                const start = activeGiro?.ora_partenza || activeGiro?.ora_inizio;
                const durataMinuti = start ? Math.max(0, Math.round((Date.now() - new Date(start).getTime()) / 60000)) : null;
                const durataStr = durataMinuti !== null ? `${Math.floor(durataMinuti / 60)}h ${durataMinuti % 60}m` : "N.D.";
                const anomalieCount = activeTourDeliveries.filter((d) => d.stato === "anomalia").length;
                return (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-3">
                    <p className="text-[9px] uppercase font-black text-slate-400 tracking-widest">Riepilogo Giro</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { label: "DDT Totali", value: totalDeliveriesCount, cls: "text-white" },
                        { label: "Consegnati", value: completedDeliveriesCount, cls: "text-emerald-400" },
                        { label: "Mancati", value: missedDeliveriesCount, cls: "text-rose-400" },
                        { label: "Parziali", value: partialDeliveriesCount, cls: "text-amber-400" },
                        { label: "Colli cons.", value: deliveredColliCount, cls: "text-blue-400" },
                        { label: "Foto POD", value: podSavedCount, cls: "text-violet-400" },
                      ].map(({ label, value, cls }) => (
                        <div key={label} className="bg-slate-900 rounded-lg p-2 text-center">
                          <div className={`text-base font-black ${cls}`}>{value}</div>
                          <div className="text-[8px] text-slate-500 uppercase font-bold mt-0.5">{label}</div>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-slate-800 pt-2 space-y-1 text-[10px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Km iniziali</span>
                        <span className="font-black text-white">{activeGiro?.km_iniziali ?? "—"} km</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Durata giro</span>
                        <span className="font-black text-white">{durataStr}</span>
                      </div>
                      {anomalieCount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-400">Anomalie</span>
                          <span className="font-black text-rose-400">{anomalieCount}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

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
