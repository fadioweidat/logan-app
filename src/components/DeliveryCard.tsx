import React, { useState, useEffect, useRef } from "react";
import { 
  Plus, 
  Minus, 
  Check, 
  AlertTriangle, 
  ChevronDown, 
  ChevronUp, 
  MapPin, 
  Package, 
  FileText, 
  RotateCcw,
  Edit2,
  Camera,
  X,
  Loader2,
  Sparkles,
  CheckCircle2,
  Compass,
  Clock,
  User,
  Scan,
  Navigation,
  Clipboard
} from "lucide-react";
import { ConsegnaRecord } from "../types";
import { safeColli } from "../lib/colli";

// Dynamic canvas watermarking utility for secure Proof of Delivery documents (compact camera-style)
const addWatermarkToImage = (
  base64Src: string,
  cliente: string,
  via: string,
  comune: string,
  cap: string,
  provincia: string,
  colliCount: number,
  mittente: string = "",
  colliOriginali: number = 1,
  esitoVal: "consegnato" | "non_consegnato" | "parziale" | null = null,
  docNumero: string = "",
  autistaNome: string = ""
): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(base64Src);
        return;
      }
      
      // Draw original camera captured / uploaded frame
      ctx.drawImage(img, 0, 0);

      const h = canvas.height;
      const w = canvas.width;
      
      // Significantly scaled down overall sizing (45% smaller)
      let baseFontSize = Math.max(9, Math.round(h * 0.013)); 
      let padding = Math.max(8, Math.round(h * 0.011));

      // Formatted Italian date/time (e.g., 06 Giu 2026 22:07)
      const today = new Date();
      const months = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
      const day = String(today.getDate()).padStart(2, '0');
      const monthStr = months[today.getMonth()];
      const yearStr = today.getFullYear();
      const hours = String(today.getHours()).padStart(2, '0');
      const minutes = String(today.getMinutes()).padStart(2, '0');
      const firstLine = `${day} ${monthStr} ${yearStr} ${hours}:${minutes}`;

      // Build data elements
      const addr1 = via || "Indirizzo N.D.";
      const addr2 = `${comune || "Comune N.D."}${provincia ? ` (${provincia.toUpperCase()})` : " (MI)"}`;
      const clientName = (cliente || "Cliente N.D.").toUpperCase().substring(0, 45);
      const senderLine = mittente || "N.D.";
      const ddtLine = `DDT ${docNumero || "N.D."}`;
      
      let colliLine = `${colliCount} COLLI`;
      if (esitoVal === "parziale" && colliOriginali) {
        colliLine = `${colliCount}/${colliOriginali} COLLI`;
      } else if (esitoVal === "non_consegnato") {
        colliLine = "NON CONSEGNATO";
      }

      const driverLine = `Autista: ${autistaNome || "Autista"}`;

      const lines = [
        firstLine,
        "", // blank line
        clientName,
        senderLine,
        "", // blank line
        ddtLine,
        colliLine,
        "", // blank line
        driverLine,
        "", // blank line
        addr1,
        addr2
      ];

      // Smart loop optimizer to downscale font size to fit inside image bounds
      for (let attempt = 0; attempt < 10; attempt++) {
        let maxTextWidth = 0;
        ctx.font = `bold ${baseFontSize}px "JetBrains Mono", "Courier New", Courier, monospace, system-ui, -apple-system, sans-serif`;
        
        lines.forEach((line) => {
          if (line === "") return;
          const metrics = ctx.measureText(line);
          if (metrics.width > maxTextWidth) {
            maxTextWidth = metrics.width;
          }
        });

        if (maxTextWidth < w - padding * 2.5) {
          break;
        }
        
        baseFontSize = Math.max(7, baseFontSize - 1.2);
        padding = Math.max(6, padding - 1);
        if (baseFontSize === 7) break;
      }

      const lineSpacing = 1.35;
      let totalTextHeight = 0;
      lines.forEach((line) => {
        if (line === "") {
          totalTextHeight += baseFontSize * 0.6;
        } else {
          totalTextHeight += baseFontSize * lineSpacing;
        }
      });

      // Position in the bottom right corner with some safe margins
      const x = w - padding;
      let drawY = h - totalTextHeight - padding;
      drawY = Math.max(padding, drawY);

      // Render camera-style stamp directly overlaying the image
      ctx.textAlign = "right";
      ctx.textBaseline = "top";

      lines.forEach((line) => {
        ctx.font = `bold ${baseFontSize}px "JetBrains Mono", "Courier New", Courier, monospace, system-ui, -apple-system, sans-serif`;

        if (line === "") {
          drawY += baseFontSize * 0.6;
          return;
        }

        // Reset canvas shadow for clean stroke rendering
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        // Draw deep solid black backing outline for multi-terrain legibility
        ctx.strokeStyle = "rgba(0, 0, 0, 0.95)";
        ctx.lineWidth = Math.max(1.5, Math.round(baseFontSize * 0.08));
        ctx.strokeText(line, x, drawY);

        // Turn on drop shadow for filled text to pop
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = Math.max(2, Math.round(baseFontSize * 0.12));
        ctx.shadowOffsetX = Math.max(1, Math.round(baseFontSize * 0.06));
        ctx.shadowOffsetY = Math.max(1, Math.round(baseFontSize * 0.06));

        // High visibility camera-amber yellow print
        ctx.fillStyle = "#fbbf24"; 
        ctx.fillText(line, x, drawY);

        drawY += baseFontSize * lineSpacing;
      });

      resolve(canvas.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => {
      resolve(base64Src);
    };
    img.src = base64Src;
  });
};

interface DeliveryCardProps {
  consegna: ConsegnaRecord;
  onConfirm: (id: string, correctedCount: number, modifiedAddress?: Partial<ConsegnaRecord>) => void;
  onReset: () => void;
  onDelete?: (id: string) => void;
  autistaNome?: string;
  triggerToast?: (msg: string) => void;
  onOpenInternalMap?: () => void;
}

export function DeliveryCard({ consegna, onConfirm, onReset, onDelete, autistaNome, triggerToast, onOpenInternalMap }: DeliveryCardProps) {
  // Colli attesi dal DDT, sanitizzati: protegge da letture OCR errate (es. barcode 53655167).
  // Se non valido → 1 (default sicuro, il driver conferma manualmente).
  const expectedColli = safeColli(consegna.colli) ?? 1;
  // Main counter - initially expected, but will auto-adjust based on AI analysis
  const [colliCount, setColliCount] = useState<number>(safeColli(consegna.colli) ?? 0);
  const [isDetailsCollapsed, setIsDetailsCollapsed] = useState(true);
  const [isAddrEditing, setIsAddrEditing] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  // Address editing states
  const [ragioneSociale, setRagioneSociale] = useState(consegna.dest_ragione_sociale || "");
  const [via, setVia] = useState(consegna.dest_via || "");
  const [cap, setCap] = useState(consegna.dest_cap || "");
  const [comune, setComune] = useState(consegna.dest_comune || "");
  const [provincia, setProvincia] = useState(consegna.dest_provincia || "");

  // Delivery Outcomes States
  const [esito, setEsito] = useState<"consegnato" | "non_consegnato" | "parziale" | null>(
    consegna.esito || null
  );
  const [esitoMotivo, setEsitoMotivo] = useState<string>(
    consegna.esito_motivo || ""
  );
  const [esitoNote, setEsitoNote] = useState<string>(
    consegna.esito_note || ""
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isColliManuallyConfirmed, setIsColliManuallyConfirmed] = useState(false);

  // Photo Delivery verification states
  const [fotoConsegnaOriginale, setFotoConsegnaOriginale] = useState<string | null>(consegna.foto_consegna_originale_url || null);
  const [fotoConsegna, setFotoConsegna] = useState<string | null>(consegna.foto_consegna_url || null);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [visionFeedback, setVisionFeedback] = useState<{
    id?: string;
    ddtColli?: number;
    colliRilevati: number;
    clientNameRilevato?: string;
    indirizzoRilevato?: string;
    barcodeRilevati?: string[];
    labelsRilevate?: string[];
    controlloStato?: "OK" | "ATTENZIONE";
    confrontoDettaglio?: string;
    colloRilevato?: boolean;
    etichettaRilevata?: boolean;
    is_simulated?: boolean;
    simulated_reason?: string;
  } | null>(null);

  // Geo & Time variables for Proof of Delivery
  const [gpsCoordinates, setGpsCoordinates] = useState<string | null>(consegna.geo_consegna || null);
  const [oraConsegna, setOraConsegna] = useState<string | null>(consegna.ora_consegna || null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Direct camera overlay HUD state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);

  // Real-time ticking clock active only during camera operation
  const [liveTime, setLiveTime] = useState<Date>(new Date());
  useEffect(() => {
    if (!isCameraActive) return;
    const interval = setInterval(() => {
      setLiveTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, [isCameraActive]);

  // Synchronize watermarked photo dynamically with manual count or address corrections to ensure watermark matches actual delivery
  useEffect(() => {
    if (!fotoConsegnaOriginale) return;
    
    let isMounted = true;
    const updateWatermark = async () => {
      const watermarked = await addWatermarkToImage(
        fotoConsegnaOriginale,
        ragioneSociale,
        via,
        comune,
        cap,
        provincia,
        colliCount,
        consegna.mittente || "",
        expectedColli,
        esito,
        consegna.doc_numero || ""
      );
      if (isMounted) {
        setFotoConsegna(watermarked);
      }
    };
    
    const timer = setTimeout(updateWatermark, 250);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [colliCount, ragioneSociale, via, comune, cap, provincia, fotoConsegnaOriginale, esito, consegna.mittente, consegna.colli]);

  // --- DRAFT RESTORE: recover esito/colli/foto from sessionStorage on mount ---
  useEffect(() => {
    const k = consegna.id;
    const savedEsito = sessionStorage.getItem(`pod_draft_esito_${k}`) as "consegnato" | "non_consegnato" | "parziale" | null;
    if (savedEsito) setEsito(savedEsito);
    const savedColli = sessionStorage.getItem(`pod_draft_colli_${k}`);
    if (savedColli && !isNaN(Number(savedColli))) setColliCount(Number(savedColli));
    const savedFoto = sessionStorage.getItem(`pod_draft_foto_${k}`);
    if (savedFoto) setFotoConsegnaOriginale(savedFoto);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- DRAFT SAVE: persist esito, colli, foto on every change ---
  useEffect(() => {
    if (esito) sessionStorage.setItem(`pod_draft_esito_${consegna.id}`, esito);
    else sessionStorage.removeItem(`pod_draft_esito_${consegna.id}`);
  }, [esito, consegna.id]);

  useEffect(() => {
    sessionStorage.setItem(`pod_draft_colli_${consegna.id}`, String(colliCount));
  }, [colliCount, consegna.id]);

  useEffect(() => {
    if (!fotoConsegnaOriginale || !fotoConsegnaOriginale.startsWith("data:")) return;
    try { sessionStorage.setItem(`pod_draft_foto_${consegna.id}`, fotoConsegnaOriginale); } catch { /* quota exceeded — silent */ }
  }, [fotoConsegnaOriginale, consegna.id]);

  // Automatic GPS resolution on component mount
  useEffect(() => {
    if (!gpsCoordinates && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setGpsCoordinates(`${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`);
        },
        (err) => {
          console.warn("Could not retrieve precise coordinates, preparing backup simulation: ", err.message);
          // Auto backup Milano area coords if user blocked
          setGpsCoordinates("45.464203, 9.189982 (GPS Stimato)");
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }
  }, [gpsCoordinates]);

  // Handle direct camera stream
  const startCamera = async () => {
    setIsCameraActive(true);
    setHasCameraPermission(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      setHasCameraPermission(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      console.warn("Camera streaming permission denied or unavailable, using fallbacks:", err);
      setHasCameraPermission(false);
      // Auto fallback immediately to native capture if stream is blocked inside iframe
      setTimeout(() => {
        setIsCameraActive(false);
        fileInputRef.current?.click();
      }, 500);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }
    setIsCameraActive(false);
  };

  // Capture frame from the <video> element with async watermarking
  const captureFrame = async () => {
    if (videoRef.current) {
      const video = videoRef.current;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        
        // Dynamic watermarking
        const watermarked = await addWatermarkToImage(
          dataUrl,
          ragioneSociale,
          via,
          comune,
          cap,
          provincia,
          colliCount,
          consegna.mittente || "",
          expectedColli,
          esito,
          consegna.doc_numero || ""
        );
        handlePhotoProcessing(dataUrl, watermarked);
      }
      stopCamera();
    }
  };

  // Convert uploaded image or capture input to base64 with async watermarking
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        if (typeof event.target?.result === "string") {
          const originalBase64 = event.target.result;
          const watermarked = await addWatermarkToImage(
            originalBase64,
            ragioneSociale,
            via,
            comune,
            cap,
            provincia,
            colliCount,
            consegna.mittente || "",
            expectedColli,
            esito,
            consegna.doc_numero || ""
          );
          handlePhotoProcessing(originalBase64, watermarked);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Common point helper to update state, trigger AI analysis endpoint, and update counter
  const handlePhotoProcessing = async (originalBase64: string, watermarkedBase64: string) => {
    setFotoConsegnaOriginale(originalBase64);
    setFotoConsegna(watermarkedBase64);
    setIsAnalyzingPhoto(true);
    setVisionFeedback(null);

    // Physical delivery tracking
    setOraConsegna(new Date().toISOString());

    // Resolve accurate location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setGpsCoordinates(`${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`);
      });
    }

    try {
      const response = await fetch(`/api/consegne/${consegna.id}/analyze-photo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: originalBase64 }) // Send original to AI so it is unblocked by watermark
      });

      if (!response.ok) {
        throw new Error("Impossibile analizzare l'immagine della consegna.");
      }

      const report = await response.json();
      setVisionFeedback(report);
      setIsColliManuallyConfirmed(false);

      // Rule #5 & New Discrepancy requirement: "Se l'AI rileva una discrepanza, non impostare automaticamente il contatore a zero. Mantenere il valore del DDT"
      if (typeof report.colliRilevati === "number") {
        if (report.colliRilevati === expectedColli) {
          setColliCount(report.colliRilevati);
        } else {
          // Keep DDT value! Do not mismatch or go to zero blindly
          setColliCount(expectedColli);
        }
      }
    } catch (err: any) {
      console.error("AI photo audit error:", err);
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  const handleIncrementColli = () => {
    setColliCount((prev) => prev + 1);
    setIsColliManuallyConfirmed(false);
  };

  const handleDecrementColli = () => {
    setColliCount((prev) => (prev > 0 ? prev - 1 : 0));
    setIsColliManuallyConfirmed(false);
  };

  const clearDraft = () => {
    sessionStorage.removeItem(`pod_draft_esito_${consegna.id}`);
    sessionStorage.removeItem(`pod_draft_colli_${consegna.id}`);
    sessionStorage.removeItem(`pod_draft_foto_${consegna.id}`);
  };

  const handleConfirmSubmit = () => {
    // Basic status validation
    if (!esito) {
      setValidationError("Scegli un esito per la consegna (CONSEGNATO, NON CONSEGNATO o PARZIALE) prima di chiudere il DDT.");
      return;
    }

    if (esito === "consegnato") {
      if (!fotoConsegna) {
        setValidationError("La foto POD (Prova di Consegna) e obbligatoria per confermare un DDT come consegnato. Inquadra e fotografa la merce prima di fare clic su conferma.");
        return;
      }
      if (!isColliManuallyConfirmed) {
        setValidationError("Conferma manualmente il numero di colli dopo la verifica AI prima di salvare la consegna.");
        return;
      }
    }

    if (esito === "non_consegnato") {
      if (!esitoMotivo) {
        setValidationError("Seleziona obbligatoriamente un motivo per la mancata consegna.");
        return;
      }
      if (esitoMotivo === "Altro" && !esitoNote.trim()) {
        setValidationError("Quando si seleziona 'Altro' come motivo, e obbligatorio inserire una spiegazione nelle Note.");
        return;
      }
    }

    if (esito === "parziale") {
      if (colliCount >= (expectedColli)) {
        setValidationError(`Per una consegna parziale, i colli effettivamente consegnati (${colliCount}) devono essere inferiori ai colli previsti dal DDT (${expectedColli}). Se non ci sono colli mancanti, scegli l'esito 'Consegnato'.`);
        return;
      }
      if (!fotoConsegna) {
        setValidationError("La foto POD (Prova di Consegna) e obbligatoria anche in caso di consegna parziale per certificare i colli consegnati.");
        return;
      }
      if (!isColliManuallyConfirmed) {
        setValidationError("Conferma manualmente il numero di colli consegnati prima di registrare una consegna parziale.");
        return;
      }
      if (!esitoMotivo) {
        setValidationError("Seleziona obbligatoriamente un motivo per la consegna parziale della merce.");
        return;
      }
      if (!esitoNote.trim()) {
        setValidationError("Le note sono obbligatorie per registrare una consegna parziale. Fornisci un dettaglio logistico dei colli mancanti.");
        return;
      }
    }

    setValidationError(null);

    // Prepare archiving metadata payloads for official dispute solutions
    const confirmedAtIso = new Date().toISOString();

    const addressUpdates = {
      dest_ragione_sociale: ragioneSociale,
      dest_via: via,
      dest_cap: cap,
      dest_comune: comune,
      dest_provincia: provincia,
      ...(fotoConsegna ? { foto_consegna: fotoConsegna } : {}),
      ...(fotoConsegnaOriginale ? { foto_consegna_originale: fotoConsegnaOriginale } : {}),
      ...(gpsCoordinates ? { geo_consegna: gpsCoordinates } : {}),
      ora_consegna: confirmedAtIso,
      nome_autista: autistaNome || "Autista Non Rilevato",
      data_ora_consegna: confirmedAtIso,
      esito,
      esito_motivo: esito === "consegnato" ? "Ok" : esitoMotivo,
      esito_note: esitoNote,
      colli_consegnati: esito === "non_consegnato" ? 0 : colliCount,
      colli_mancanti: esito === "parziale" ? Math.max(0, (expectedColli) - colliCount) : 0
    };

    clearDraft();
    onConfirm(consegna.id, esito === "non_consegnato" ? 0 : colliCount, addressUpdates);
  };

  return (
    <div className="w-full max-w-md mx-auto bg-white rounded-[2.5rem] border border-slate-200 shadow-2xl p-6 relative flex flex-col gap-5 px-4 md:px-6 text-left pb-24">
      
      {/* Background Soft Blobs */}
      <div className="absolute -top-24 -right-24 w-48 h-48 bg-orange-500/[0.04] rounded-full blur-3xl pointer-events-none" />

      {/* Header Info Banner */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
          Scheda Estratta da AI
        </span>
        <button
          onClick={() => { clearDraft(); onReset(); }}
          className="text-xs font-black text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Annulla e resetta
        </button>
      </div>

      {consegna.foto_bolla_url && (
        <div className="w-full h-24 bg-slate-950 rounded-2xl overflow-hidden relative border border-slate-200/60 shadow-inner group">
          <img 
            src={consegna.foto_bolla_url} 
            alt="Foto Bolla" 
            className="w-full h-full object-cover opacity-60 hover:opacity-100 transition-opacity"
            referrerPolicy="no-referrer"
          />
          <div className="absolute bottom-2 left-3 bg-slate-900/80 backdrop-blur text-[9px] text-white px-2 py-0.5 rounded font-black uppercase tracking-wider select-none">
            Foto Bolla Scansita
          </div>
        </div>
      )}

      {/* WARNING BADGE: Due indirizzi rilevati (Requirements check §7) */}
      {consegna.due_indirizzi_rilevati && (
        <div className="bg-amber-50/75 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-2.5 shadow-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-[11px] font-black text-amber-800 leading-none">
              DESTINAZIONE DISTINTA DALL'INTESTAZIONE
            </div>
            <p className="text-[10px] text-amber-700/80 leading-relaxed mt-1">
              La bolla riporta indirizzi separati. L'AI ha isolato correttamente la <strong>Destinazione Merce</strong> reale anziché la sede legale/fatturazione.
            </p>
          </div>
        </div>
      )}

      {/* DETAILED INFORMATION REVIEW BOARD */}
      <div className="flex flex-col gap-4">
        
        {/* FIELD 1: DESTINAZIONE MERCI O MITTENTE (📍 HIGH VISIBILITY DOMINANCE) */}
        <div className="bg-slate-50 border border-slate-100 rounded-3xl p-4 md:p-5 flex flex-col gap-2.5 text-left shadow-sm relative">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-slate-500 font-bold text-[10px] uppercase tracking-wider">
              <MapPin className="w-4 h-4 text-orange-500" />
              {consegna.tipo_stop === "pickup" ? "📍 Mittente / Luogo Ritiro" : "📍 Destinazione Merce"}
            </div>
            <button
              onClick={() => setIsAddrEditing(!isAddrEditing)}
              className="text-[10px] font-black bg-slate-200/80 text-slate-700 hover:bg-orange-100 hover:text-orange-700 px-2.5 py-1 rounded-full transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Edit2 className="w-3 h-3" />
              {isAddrEditing ? "Fatto" : "Modifica"}
            </button>
          </div>

          {isAddrEditing ? (
            <div className="space-y-2 mt-1.5">
              <input
                type="text"
                value={ragioneSociale}
                onChange={(e) => setRagioneSociale(e.target.value)}
                placeholder="Ragione Sociale"
                className="w-full text-xs font-bold bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:ring-1 focus:ring-orange-500 focus:outline-none"
              />
              <input
                type="text"
                value={via}
                onChange={(e) => setVia(e.target.value)}
                placeholder="Via e numero civico"
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:ring-1 focus:ring-orange-500 focus:outline-none"
              />
              <div className="grid grid-cols-4 gap-1.5">
                <input
                  type="text"
                  value={cap}
                  onChange={(e) => setCap(e.target.value)}
                  placeholder="CAP"
                  className="col-span-1 text-xs text-center bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={comune}
                  onChange={(e) => setComune(e.target.value)}
                  placeholder="Comune"
                  className="col-span-2 text-xs bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={provincia}
                  onChange={(e) => setProvincia(e.target.value)}
                  placeholder="PR"
                  maxLength={2}
                  className="col-span-1 text-xs text-center uppercase bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1 pr-1">
              <h1 className="text-xl font-black text-slate-900 tracking-tight leading-tight uppercase">
                {ragioneSociale || "Non rilevato"}
              </h1>
              <p className="text-sm font-semibold text-slate-700 leading-snug">
                {via || "Indirizzo non rilevato"}
              </p>
              <p className="text-xs font-black text-slate-900 tracking-wide uppercase">
                🏷️ {cap || "CAP"} {comune || "Comune"} ({provincia || "PR"})
              </p>
              {consegna.mittente && (
                <div className="mt-2 pt-2 border-t border-slate-200/50 flex items-center justify-between">
                  <span className="text-[9px] uppercase font-bold text-slate-400">Mittente</span>
                  <span className="text-xs font-semibold text-slate-600 truncate">{consegna.mittente}</span>
                </div>
              )}

              {esito !== null ? (
                /* Completed delivery/pickup: show summary instead of navigation buttons */
                <div className="mt-4 pt-3 border-t border-slate-200/50 space-y-2">
                  <p className="text-[9px] uppercase font-black text-slate-400 tracking-wider">
                    {consegna.tipo_stop === "pickup" ? "Riepilogo ritiro" : "Riepilogo consegna"}
                  </p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    {oraConsegna && (
                      <>
                        <span className="text-slate-500 font-bold">Data</span>
                        <span className="font-black text-slate-900">{new Date(oraConsegna).toLocaleDateString("it-IT")}</span>
                        <span className="text-slate-500 font-bold">Ora</span>
                        <span className="font-black text-slate-900">{new Date(oraConsegna).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
                      </>
                    )}
                    {consegna.autista_nome && (
                      <>
                        <span className="text-slate-500 font-bold">Autista</span>
                        <span className="font-black text-slate-900 truncate">{consegna.autista_nome}</span>
                      </>
                    )}
                    <span className="text-slate-500 font-bold">Colli</span>
                    <span className="font-black text-slate-900">{safeColli(consegna.colli) ?? "Da verificare"}</span>
                  </div>
                  {(consegna.foto_bolla_url || consegna.foto_consegna_url) && (
                    <div className="flex gap-2 pt-1">
                      {consegna.foto_bolla_url && (
                        <a href={consegna.foto_bolla_url} target="_blank" rel="noreferrer" className="flex-1 min-w-0">
                          <img src={consegna.foto_bolla_url} alt="Foto DDT" className="w-full h-16 object-cover rounded-xl border border-slate-200" />
                          <p className="text-[9px] text-center text-slate-500 font-bold mt-0.5">Foto DDT</p>
                        </a>
                      )}
                      {consegna.foto_consegna_url && (
                        <a href={consegna.foto_consegna_url} target="_blank" rel="noreferrer" className="flex-1 min-w-0">
                          <img src={consegna.foto_consegna_url} alt="Foto POD" className="w-full h-16 object-cover rounded-xl border border-slate-200" />
                          <p className="text-[9px] text-center text-slate-500 font-bold mt-0.5">Foto POD</p>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Pending delivery: show navigation actions */
                <div className="mt-4 pt-3 border-t border-slate-200/50 flex flex-col gap-2 select-none">
                  {onOpenInternalMap ? (
                    <button
                      type="button"
                      onClick={onOpenInternalMap}
                      className="w-full py-3 px-4 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white font-black text-xs uppercase rounded-xl flex items-center justify-center gap-2 shadow-md shadow-orange-500/10 cursor-pointer transition-all"
                    >
                      <MapPin className="w-4 h-4 shrink-0 text-white" />
                      Vedi su Mappa
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const query = [ragioneSociale, via, cap, comune, provincia].filter(Boolean).join(", ");
                        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, "_blank");
                      }}
                      className="w-full py-3 px-4 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white font-black text-xs uppercase rounded-xl flex items-center justify-center gap-2 shadow-md shadow-orange-500/10 cursor-pointer transition-all"
                    >
                      <Navigation className="w-4 h-4 shrink-0 text-white" />
                      Apri in Google Maps
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const fullText = [ragioneSociale, via, cap, comune, provincia].filter(Boolean).join(", ");
                      if (navigator.clipboard?.writeText) {
                        navigator.clipboard.writeText(fullText).then(() => triggerToast?.("Indirizzo copiato!"));
                      }
                    }}
                    className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-700 font-extrabold text-xs uppercase rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <Clipboard className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                    Copia indirizzo
                  </button>
                  {onOpenInternalMap && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([ragioneSociale, via, cap, comune, provincia].filter(Boolean).join(", "))}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-center text-[10px] text-slate-400 underline"
                    >
                      Apri in Google Maps
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* FEATURE 2 & 6: PROVA DI CONSEGNA CON FOTOGRAFIA + CONTROLLO IA */}
        <div className="border border-slate-200 rounded-[2rem] p-4 bg-slate-50 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-black text-slate-500 tracking-wider flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-orange-500" />
              Riconoscimento & Foto Consegna
            </span>
            {visionFeedback && (
              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full select-none ${
                visionFeedback.controlloStato === "OK" 
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200" 
                  : "bg-amber-100 text-amber-800 border border-amber-200 animate-pulse"
              }`}>
                {visionFeedback.controlloStato === "OK" ? "✅ OK - Match" : "⚠️ Attenzione"}
              </span>
            )}
          </div>

          {/* Trigger layout blocks */}
          {!fotoConsegna ? (
            <div className="flex flex-col gap-3">
              <div className="border-2 border-dashed border-slate-200 rounded-2xl p-5 text-center flex flex-col items-center justify-center bg-white hover:bg-slate-100/50 transition-colors">
                <Camera className="w-8 h-8 text-slate-300 mb-2" />
                <span className="text-[11px] text-slate-500 font-medium">Inquadra i colli e scatta una foto per verificare automaticamente con l'AI</span>
              </div>
              
              <div className="flex gap-2">
                {/* Live camera feed activation button */}
                <button
                  onClick={startCamera}
                  className="flex-1 py-3 px-4 bg-slate-900 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors cursor-pointer shadow-md"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  Scatta Foto Consegna
                </button>

                {/* Device camera fallback trigger */}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="py-3 px-4 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold text-xs flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Carica Foto
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Image Preview & Delivery Tracker Panel */}
              <div className="w-full relative rounded-2xl overflow-hidden border border-slate-200/50 shadow bg-slate-950 aspect-[4/3] flex items-center justify-center">
                <img 
                  src={fotoConsegna} 
                  alt="Proof of Delivery" 
                  className="w-full h-full object-cover"
                />

                {/* Retake buttons */}
                <button
                  onClick={() => {
                    setFotoConsegna(null);
                    setVisionFeedback(null);
                    setIsColliManuallyConfirmed(false);
                  }}
                  className="absolute bottom-2.5 right-2.5 bg-rose-600 hover:bg-rose-700 text-white font-black px-3 py-1.5 text-[10px] uppercase rounded-lg flex items-center gap-1.5 shadow z-10"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rifai Foto
                </button>
              </div>

              {/* AI Verification Analysis & Feedback Engine */}
              {isAnalyzingPhoto && (
                <div className="bg-orange-50/50 border border-orange-200 rounded-xl p-4 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
                  <span className="text-[11px] font-bold text-orange-850">Analisi foto consegna in corso con IA Vision...</span>
                  <span className="text-[9px] text-slate-400">Verifica quantitativi ed etichette spedizione</span>
                </div>
              )}

              {/* AUTOMATED COMPLIANCE AND CHECK-STATUS DETAILS */}
              {visionFeedback && (
                <div className="space-y-3">
                  {/* Quality Control Warnings */}
                  {visionFeedback.colloRilevato === false && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-3.5 text-xs font-bold leading-relaxed flex items-start gap-2.5 shadow-sm">
                      <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 animate-bounce" />
                      <div>
                        <div className="text-rose-800 font-extrabold uppercase text-[11px] tracking-wide">⚠️ Nessun collo rilevato</div>
                        <div className="text-[10px] text-rose-700 font-medium mt-0.5">Inquadra i colli o il materiale fotografato prima di continuare.</div>
                      </div>
                    </div>
                  )}

                  {visionFeedback.etichettaRilevata === false && (
                    <div className="bg-yellow-50 border border-yellow-250 text-yellow-900 rounded-2xl p-3.5 text-xs font-bold leading-relaxed flex items-start gap-2.5 shadow-sm">
                      <AlertTriangle className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-yellow-800 font-extrabold uppercase text-[11px] tracking-wide">⚠️ Etichetta spedizione non rilevata</div>
                        <div className="text-[10px] text-yellow-700 font-medium mt-0.5">Verifica l'inquadratura per assicurare la presenza delle etichette collo leggibili.</div>
                      </div>
                    </div>
                  )}

                  {/* Discrepancy block as required by Rule #5 (Mantenere valore DDT, chiedere conferma manuale) */}
                  {visionFeedback.colliRilevati !== (expectedColli) && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-4 text-[11px] font-bold leading-relaxed flex flex-col gap-1.5 shadow-sm">
                      <div className="flex items-center gap-1.5 text-rose-800 font-extrabold uppercase text-[11px]">
                        <AlertTriangle className="w-4.5 h-4.5 text-rose-600 animate-pulse shrink-0" />
                        ⚠️ Discrepanza rilevata
                      </div>
                      <div className="grid grid-cols-2 gap-2 mt-1.5 py-1.5 border-y border-rose-200/50 text-center">
                        <div className="text-left pl-1">
                          <span className="text-[9px] text-rose-700/80 uppercase block font-black">Merce Attesa (DDT):</span>
                          <span className="text-base font-black text-rose-950">{expectedColli} {(expectedColli) === 1 ? 'collo' : 'colli'}</span>
                        </div>
                        <div className="text-left border-l border-rose-200/50 pl-3">
                          <span className="text-[9px] text-rose-700/80 uppercase block font-black font-mono">Conta AI Rilevata:</span>
                          <span className="text-base font-black text-rose-950">{visionFeedback.colliRilevati} {visionFeedback.colliRilevati === 1 ? 'collo' : 'colli'}</span>
                        </div>
                      </div>
                      <div className="text-rose-750 font-normal leading-relaxed text-[10px] mt-1">
                        Il contatore è stato mantenuto al valore originale del DDT. Verifica manuale richiesta: controlla fisicamente ed aumenta o diminuisci se necessario con i tasti +/- prima della chiusura.
                      </div>
                    </div>
                  )}

                  {/* Complete AI Report Under Photo */}
                  <div className={`rounded-xl p-3.5 border text-xs ${
                    visionFeedback.colliRilevati === (expectedColli)
                      ? "bg-emerald-500/[0.03] border-emerald-200" 
                      : "bg-amber-500/[0.03] border-amber-200"
                  }`}>
                    <div className="flex items-start gap-2 text-left">
                      {visionFeedback.colliRilevati === (expectedColli) ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="flex flex-col gap-1 w-full">
                        <span className={`text-[11px] font-extrabold uppercase leading-none ${
                          visionFeedback.colliRilevati === (expectedColli) ? "text-emerald-800" : "text-amber-800"
                        }`}>
                          {visionFeedback.colliRilevati === (expectedColli) ? "✓ Verifica AI completata con successo" : "⚠️ Corrispondenza non perfetta"}
                        </span>
                        
                        <p className="text-[11px] text-slate-700 font-medium leading-normal mt-0.5">
                          {visionFeedback.colliRilevati === (expectedColli)
                            ? `L'AI ha confermato il conteggio esatto del DDT (${expectedColli} colli).`
                            : `Discrepanza di ${Math.abs(visionFeedback.colliRilevati - (expectedColli))} colli tra i documenti e la foto.`
                          }
                        </p>

                        {/* Display extracted data points */}
                        <div className="mt-2.5 pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-2 text-[10px]">
                          <div>
                            <span className="text-slate-400 font-bold block">Colli contati dall'AI:</span>
                            <span className="font-extrabold text-slate-850 flex items-center gap-1">
                              <Package className="w-3.5 h-3.5 text-slate-500" /> {visionFeedback.colliRilevati} {visionFeedback.colliRilevati === 1 ? "collo" : "colli"}
                            </span>
                          </div>
                          {visionFeedback.clientNameRilevato && (
                            <div className="col-span-1 truncate">
                              <span className="text-slate-400 font-bold block">Destinatario letto:</span>
                              <span className="font-extrabold text-slate-850 truncate block uppercase">{visionFeedback.clientNameRilevato}</span>
                            </div>
                          )}
                          {visionFeedback.barcodeRilevati && visionFeedback.barcodeRilevati.length > 0 && (
                            <div className="col-span-2 bg-white border border-slate-100 p-1.5 rounded-lg mt-1">
                              <span className="text-slate-400 font-bold block text-[9px]">Barcode & Tracking rilevati:</span>
                              <div className="flex flex-wrap gap-1 mt-0.5">
                                {visionFeedback.barcodeRilevati.map((bar, idx) => (
                                  <span key={idx} className="bg-slate-100 text-slate-700 font-mono px-1.5 py-0.5 rounded text-[9px] select-all">
                                    {bar}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* SELETTORE STATO CONSEGNA (MANDATORY RULE #1) */}
        <div id="stato-consegna-container" className="bg-white border border-slate-200 rounded-[2rem] p-4 md:p-5 shadow-sm flex flex-col gap-4 relative">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-black text-slate-500 tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-orange-500" />
              {consegna.tipo_stop === "pickup" ? "Esito Ritiro (Obbligatorio)" : "Esito Consegna (Obbligatorio)"}
            </span>
            {esito ? (
              <span className={`text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full select-none ${
                esito === "consegnato" ? "bg-emerald-100 text-emerald-800" :
                esito === "non_consegnato" ? "bg-rose-100 text-rose-800" :
                "bg-amber-100 text-amber-800 animate-pulse"
              }`}>
                {esito === "consegnato" ? (consegna.tipo_stop === "pickup" ? "RITIRATO" : "CONSEGNATO") : 
                 esito === "non_consegnato" ? (consegna.tipo_stop === "pickup" ? "NON RITIRATO" : "NON CONSEGNATO") : "PARZIALE"}
              </span>
            ) : (
              <span className="bg-slate-100 text-slate-600 text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full animate-bounce">
                Seleziona Stato
              </span>
            )}
          </div>

          {/* Button Choices */}
          <div className="grid grid-cols-3 gap-1.5 select-none">
            <button
              type="button"
              onClick={() => {
                setEsito("consegnato");
                setValidationError(null);
                setColliCount(expectedColli);
                setIsColliManuallyConfirmed(false);
              }}
              className={`py-3 px-1 rounded-2xl flex flex-col items-center justify-center gap-1.5 border transition-all text-center cursor-pointer ${
                esito === "consegnato"
                  ? "bg-emerald-500/[0.03] border-emerald-500 text-emerald-700 shadow-sm font-black scale-[1.02]"
                  : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700 font-bold"
              }`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span className="text-[9px] uppercase tracking-tighter font-black">
                {consegna.tipo_stop === "pickup" ? "Ritirato" : "Consegnato"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEsito("non_consegnato");
                setValidationError(null);
                setColliCount(0);
                setIsColliManuallyConfirmed(false);
              }}
              className={`py-3 px-1 rounded-2xl flex flex-col items-center justify-center gap-1.5 border transition-all text-center cursor-pointer ${
                esito === "non_consegnato"
                  ? "bg-rose-500/[0.03] border-rose-500 text-rose-700 shadow-sm font-black scale-[1.02]"
                  : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700 font-bold"
              }`}
            >
              <X className="w-5 h-5 shrink-0" />
              <span className="text-[9px] uppercase tracking-tighter font-black">
                {consegna.tipo_stop === "pickup" ? "Non Ritir." : "Non Conseg."}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEsito("parziale");
                setValidationError(null);
                const prevColli = expectedColli;
                setColliCount(prevColli > 1 ? prevColli - 1 : 0);
                setIsColliManuallyConfirmed(false);
              }}
              className={`py-3 px-1 rounded-2xl flex flex-col items-center justify-center gap-1.5 border transition-all text-center cursor-pointer ${
                esito === "parziale"
                  ? "bg-amber-500/[0.03] border-amber-500 text-amber-700 shadow-sm font-black scale-[1.02]"
                  : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700 font-bold"
              }`}
            >
              <Package className="w-5 h-5 shrink-0" />
              <span className="text-[9px] uppercase tracking-tighter font-black">Parziale</span>
            </button>
          </div>

          {/* SUB-FORMS BASED ON SELECTION */}
          {esito === "consegnato" && (
            <div className="space-y-3.5 pt-2 border-t border-slate-100 text-xs text-left">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 leading-relaxed text-[11px] font-bold text-emerald-800 flex items-start gap-2.5">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  La merce è considerata consegnata per intero.
                  <div className="text-[10px] text-emerald-700 font-normal mt-0.5">Assicurati che i colli corrispondano a quelli previsti nel DDT.</div>
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase font-extrabold text-slate-400 block mb-1">
                  Note Consegna (Opzionali)
                </label>
                <textarea
                  value={esitoNote}
                  onChange={(e) => setEsitoNote(e.target.value)}
                  placeholder="Inserisci eventuali annotazioni o dettagli per l'ufficio..."
                  className="w-full h-16 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {esito === "non_consegnato" && (
            <div className="space-y-3.5 pt-2 border-t border-slate-100 text-xs text-left">
              <div>
                <label className="text-[10px] uppercase font-extrabold text-slate-400 block mb-1">
                  Motivo Mancata Consegna (Obbligatorio)
                </label>
                <select
                  value={esitoMotivo}
                  onChange={(e) => {
                    setEsitoMotivo(e.target.value);
                    setValidationError(null);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none focus:bg-white font-bold text-slate-800"
                >
                  <option value="">Seleziona un motivo...</option>
                  {consegna.tipo_stop === "pickup" ? (
                    <>
                      <option value="Cliente assente">Cliente assente</option>
                      <option value="Merce non pronta">Merce non pronta</option>
                      <option value="Rifiutato">Rifiutato</option>
                      <option value="Indirizzo errato">Indirizzo errato</option>
                      <option value="Telefono irraggiungibile">Telefono irraggiungibile</option>
                      <option value="Altro">Altro (Nota obbligatoria)</option>
                    </>
                  ) : (
                    <>
                      <option value="Cliente chiuso">Cliente chiuso</option>
                      <option value="Cliente assente">Cliente assente</option>
                      <option value="Indirizzo errato">Indirizzo errato</option>
                      <option value="Merce rifiutata">Merce rifiutata</option>
                      <option value="Accesso non possibile">Accesso non possibile</option>
                      <option value="Mancanza tempo">Mancanza tempo</option>
                      <option value="Altro">Altro (Nota obbligatoria)</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase font-extrabold text-slate-400 block mb-1">
                  Note {esitoMotivo === "Altro" ? "(Obbligatorie)" : "(Opzionali)"}
                </label>
                <textarea
                  value={esitoNote}
                  onChange={(e) => {
                    setEsitoNote(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder={esitoMotivo === "Altro" ? "Specifica obbligatoriamente il motivo della mancata consegna..." : "Aggiungi eventuali dettagli della mancata consegna..."}
                  className="w-full h-16 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {esito === "parziale" && (
            <div className="space-y-3.5 pt-2 border-t border-slate-100 text-xs text-left">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-col gap-2 shadow-sm">
                <div className="text-[11px] uppercase font-extrabold text-amber-800 flex items-center gap-1">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Riepilogo Consegna Parziale
                </div>
                <div className="grid grid-cols-3 gap-2 text-center mt-0.5">
                  <div className="bg-white rounded-xl p-2 border border-slate-200/60">
                    <span className="text-[8px] text-slate-400 block font-bold leading-none uppercase">Previsti DDT</span>
                    <span className="text-sm font-black text-slate-800 mt-1 block">{expectedColli}</span>
                  </div>
                  <div className="bg-emerald-500/[0.03] rounded-xl p-2 border border-emerald-200">
                    <span className="text-[8px] text-emerald-700 block font-bold leading-none uppercase">Consegnati</span>
                    <span className="text-sm font-black text-emerald-900 mt-1 block">{colliCount}</span>
                  </div>
                  <div className="bg-rose-500/[0.03] rounded-xl p-2 border border-rose-250">
                    <span className="text-[8px] text-rose-700 block font-bold leading-none uppercase">Mancanti</span>
                    <span className="text-sm font-black text-rose-900 mt-1 block">
                      {Math.max(0, (expectedColli) - colliCount)}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase font-extrabold text-slate-400 block mb-1">
                  Motivo Consegna Parziale (Obbligatorio)
                </label>
                <select
                  value={esitoMotivo}
                  onChange={(e) => {
                    setEsitoMotivo(e.target.value);
                    setValidationError(null);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none focus:bg-white font-bold text-slate-800"
                >
                  <option value="">Seleziona un motivo...</option>
                  <option value="Colli mancanti alla partenza">Colli mancanti alla partenza</option>
                  <option value="Merce danneggiata">Merce danneggiata</option>
                  <option value="Merce rifiutata parzialmente">Merce rifiutata parzialmente</option>
                  <option value="Altro">Altro</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase font-extrabold text-slate-400 block mb-1">
                  Note Consegna Parziale (Obbligatorie)
                </label>
                <textarea
                  value={esitoNote}
                  onChange={(e) => {
                    setEsitoNote(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder="Specificare obbligatoriamente i colli mancanti e le ragioni dello scostamento..."
                  className="w-full h-16 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Hidden native input file with capture capability */}
        <input 
          type="file" 
          ref={fileInputRef}
          onChange={handleFileInputChange}
          accept="image/*"
          capture="environment"
          className="hidden"
        />

        {/* FIELD 2: COLLI INDICATOR (📦 LARGE FOCUS SIZE) */}
        <div className="bg-slate-900 border border-slate-850 rounded-3xl p-5 text-white shadow-lg flex flex-col gap-2 relative">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] uppercase font-bold tracking-wider flex items-center gap-1.5">
              <Package className="w-4 h-4 text-orange-400" />
              📦 Colli da consegnare
            </span>
            {consegna.colli_confidence === "bassa" && (
              <div className="bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full flex items-center gap-1 select-none">
                <AlertTriangle className="w-3.5 h-3.5 animate-pulse" />
                BASSA CONFIDENZA
              </div>
            )}
          </div>

          <div className="flex items-center justify-between mt-1">
            <div className="flex flex-col text-left">
              <span className="text-4xl font-black tracking-tight flex items-baseline">
                {colliCount}
                <span className="text-lg font-bold text-slate-500 ml-1.5 uppercase tracking-wide">
                   {colliCount === 1 ? "collo" : "colli"}
                </span>
              </span>
              <p className="text-[10px] text-slate-400 leading-tight pr-2">
                L'operatore e l'autista possono modificare manualmente il conteggio finale tramite i pulsanti se l'ispezione fisica differisce.
              </p>
            </div>

            {/* Steppers */}
            <div className="flex items-center gap-1 select-none">
              <button
                onClick={handleDecrementColli}
                className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-orange-500/10 active:text-orange-500 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0 border border-slate-700"
              >
                <Minus className="w-5 h-5" />
              </button>
              <button
                onClick={handleIncrementColli}
                className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-orange-500/10 active:text-orange-500 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0 border border-slate-700"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          {visionFeedback && (
            <div className={`rounded-2xl border px-3 py-2 text-[11px] font-bold ${
              visionFeedback.controlloStato === "OK" && visionFeedback.colloRilevato !== false && visionFeedback.etichettaRilevata !== false
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-100"
                : "bg-amber-500/10 border-amber-500/30 text-amber-100"
            }`}>
              AI: {visionFeedback.colliRilevati} {visionFeedback.colliRilevati === 1 ? "collo rilevato" : "colli rilevati"}
              {(visionFeedback.controlloStato !== "OK" || visionFeedback.colloRilevato === false || visionFeedback.etichettaRilevata === false) && (
                <span className="block mt-0.5 text-amber-200 font-semibold">
                  Confidenza bassa: verifica fisicamente e conferma il numero corretto.
                </span>
              )}
            </div>
          )}

          <label className={`flex items-start gap-3 rounded-2xl border p-3 cursor-pointer transition-colors ${
            isColliManuallyConfirmed
              ? "bg-emerald-500/10 border-emerald-400/40 text-emerald-100"
              : "bg-slate-800 border-slate-700 text-slate-200"
          }`}>
            <input
              type="checkbox"
              checked={isColliManuallyConfirmed}
              onChange={(e) => {
                setIsColliManuallyConfirmed(e.target.checked);
                setValidationError(null);
              }}
              className="mt-0.5 h-4 w-4 accent-emerald-500 shrink-0"
            />
            <span className="text-[11px] font-bold leading-snug">
              Confermo manualmente {colliCount} {colliCount === 1 ? "collo" : "colli"} dopo controllo visivo.
            </span>
          </label>
        </div>

        {/* FIELD 3: COLLAPSED DETAILS */}
        <div className="border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          <button
            onClick={() => setIsDetailsCollapsed(!isDetailsCollapsed)}
            className="w-full bg-slate-50 hover:bg-slate-100 flex items-center justify-between px-4 py-3 text-slate-700 font-bold text-xs select-none cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-400" />
              <span>Altri dati del DDT (Documento e Vettore)</span>
            </div>
            {isDetailsCollapsed ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronUp className="w-4 h-4 text-slate-500" />}
          </button>

          {!isDetailsCollapsed && (
            <div className="bg-white border-t border-slate-200 p-4 space-y-3.5 text-xs text-left">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Tipo Documento</span>
                  <span className="font-semibold text-slate-800">{consegna.doc_tipo || "DDT"}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Numero Bolla</span>
                  <span className="font-semibold text-slate-800">{consegna.doc_numero || "N.D."}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Data Emissione</span>
                  <span className="font-semibold text-slate-800">{consegna.doc_data || "N.D."}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Corriere / Vettore</span>
                  <span className="font-semibold text-slate-800">{consegna.vettore || "Mittente Interno"}</span>
                </div>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Validation Error Banner */}
      {validationError && (
        <div className="bg-rose-50 border-2 border-rose-250 text-rose-900 rounded-2xl p-4 text-[11px] font-bold leading-normal flex items-start gap-2.5 shadow-sm text-left relative overflow-hidden transition-all">
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-rose-500" />
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="text-[10px] uppercase font-black text-rose-800 tracking-wider">Errore di validazione</span>
            <p className="text-[11px] text-rose-700 leading-normal mt-0.5 font-bold">
              {validationError}
            </p>
          </div>
        </div>
      )}

      {/* CORE workflow confirm trigger button */}
      <div className="flex flex-col gap-2">
        <button
          onClick={handleConfirmSubmit}
          className="w-full py-4 px-6 bg-orange-500 hover:bg-orange-600 active:scale-98 text-white font-black rounded-2xl flex items-center justify-center gap-3 shadow-lg shadow-orange-500/20 text-md cursor-pointer transition-all"
        >
          <Check className="w-6 h-6 text-white shrink-0" />
          {consegna.tipo_stop === "pickup" ? "Conferma & Chiudi Ritiro" : "Conferma & Chiudi DDT"}
        </button>

        {onDelete && (
          <button
            onClick={() => {
              if (isConfirmingDelete) {
                onDelete(consegna.id);
              } else {
                setIsConfirmingDelete(true);
                setTimeout(() => setIsConfirmingDelete(false), 4000);
              }
            }}
            className={`w-full py-2.5 px-6 border rounded-2xl flex items-center justify-center gap-2 transition-all cursor-pointer text-xs font-black ${
              isConfirmingDelete 
                ? "border-rose-500 bg-rose-500 text-white hover:bg-rose-600 animate-pulse" 
                : "border-slate-200 hover:border-rose-300 hover:bg-rose-50/50 text-slate-500 hover:text-rose-600"
            }`}
          >
            {isConfirmingDelete ? "⚠️ Clicca per confermare l'eliminazione" : "Elimina questo DDT (Demo / Scansione errata)"}
          </button>
        )}
      </div>

      {/* FULL SCREEN LIVE CAMERA OVERLAY WITH GRAPHIC HUD */}
      {isCameraActive && (
        <div className="fixed inset-0 bg-slate-950 flex flex-col z-[99]" id="camera-overlay-pane">
          {/* Header toolbar */}
          <div className="bg-slate-900 border-b border-white/15 px-4 py-3 flex items-center justify-between text-white select-none">
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-orange-500 animate-pulse" />
              <span className="text-xs font-black uppercase tracking-wider">Cattura Prova Consegna IA</span>
            </div>
            <button 
              onClick={stopCamera}
              className="w-9 h-9 bg-white/10 hover:bg-white/20 active:scale-95 rounded-full flex items-center justify-center text-white cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Viewfinder block with HUD overlay overlay */}
          <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
            <video 
              ref={videoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />

            {/* LIVE COMPACT HUD CARD */}
            <div className="absolute inset-x-4 top-16 bg-slate-950/85 backdrop-blur-md rounded-2xl border border-white/10 p-3.5 text-white text-[11px] leading-relaxed flex flex-col gap-1 z-30 pointer-events-none text-left shadow-2xl">
              <div className="flex items-center gap-1.5 text-orange-400 font-extrabold text-[10px] tracking-wide uppercase">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                {(() => {
                  const day = String(liveTime.getDate()).padStart(2, "0");
                  const italianMonths = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
                  const monthStr = italianMonths[liveTime.getMonth()];
                  const yearStr = liveTime.getFullYear();
                  const timeStr = liveTime.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
                  return `${day} ${monthStr} ${yearStr} • ${timeStr}`;
                })()}
              </div>
              <div className="text-sm font-black uppercase text-white truncate my-0.5">
                {ragioneSociale || "Cliente N.D."}
              </div>
              <div className="text-slate-300 font-semibold leading-none">
                Mittente: <span className="font-extrabold text-white">{consegna.mittente || "N.D."}</span>
              </div>
              <div className="text-slate-300 font-semibold leading-none mt-1">
                DDT: <span className="font-extrabold text-white">{consegna.doc_numero || "N.D."}</span>
              </div>
              <div className="font-extrabold text-orange-400 flex items-center gap-1.5 text-xs uppercase tracking-wide mt-1.5">
                <Package className="w-3.5 h-3.5 shrink-0 text-orange-400 animate-pulse" />
                {expectedColli} colli attesi
              </div>
              <div className="border-t border-white/10 pt-1.5 mt-1.5 text-slate-300 font-semibold block uppercase text-[10px]">
                {via || "Indirizzo N.D."}
                <br />
                {cap || ""} {comune || ""} ({provincia ? provincia.toUpperCase() : "PR"})
              </div>
            </div>

            {/* Extremely compact float guide (Inquadra i colli - doesn't occupy space) */}
            <div className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 select-none pointer-events-none bg-slate-900/40 text-white/50 border border-white/5 px-2 py-1 rounded-full backdrop-blur-[1px] text-[8px] uppercase tracking-wider z-20">
              Inquadra i colli
            </div>

            {/* Subtle center marker lines/brackets - clean viewfinder layout */}
            <div className="absolute inset-x-12 inset-y-24 border border-white/10 pointer-events-none rounded-3xl flex items-center justify-center">
              <div className="w-8 h-8 border-t-2 border-l-2 border-orange-500 absolute top-0 left-0 rounded-tl-xl" />
              <div className="w-8 h-8 border-t-2 border-r-2 border-orange-500 absolute top-0 right-0 rounded-tr-xl" />
              <div className="w-8 h-8 border-b-2 border-l-2 border-orange-500 absolute bottom-0 left-0 rounded-bl-xl" />
              <div className="w-8 h-8 border-b-2 border-r-2 border-orange-500 absolute bottom-0 right-0 rounded-br-xl" />
            </div>
          </div>

          {/* Action Trigger shelf */}
          <div className="bg-slate-900 border-t border-white/10 py-5 px-6 flex items-center justify-center">
            <button
              onClick={captureFrame}
              className="w-20 h-20 rounded-full border-4 border-white bg-orange-500 hover:bg-orange-600 active:scale-95 flex items-center justify-center text-white shadow-2xl transition-all cursor-pointer"
              title="Cattura Fotografia"
            >
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center">
                <Camera className="w-5 h-5 text-orange-600" />
              </div>
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
