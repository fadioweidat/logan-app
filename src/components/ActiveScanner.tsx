import React, { useEffect, useState, useRef, forwardRef, useImperativeHandle } from "react";
import { Camera, FileUp, Sparkles, FileText, PenLine } from "lucide-react";

export interface ActiveScannerHandle {
  triggerCamera: () => void;
  triggerFile: () => void;
  triggerManual: () => void;
}

interface ActiveScannerProps {
  onScanStart: (testSampleId: string | null) => void;
  onScanSuccess: (record: any) => void;
  onScanFailure: (errorMsg: string) => void;
  autistaId?: string;
  autistaNome?: string;
  /** When true, hides the scanner card (Fotocamera/Sfoglia) — recovery UI and manual form still render */
  hideCard?: boolean;
}

interface DemoSample {
  id: string;
  name: string;
  description: string;
  expected: {
    mittente: string;
    dest_ragione_sociale: string;
    dest_via: string;
    dest_cap: string;
    dest_comune: string;
    dest_provincia: string;
    colli: number;
    colli_confidence: "alta" | "media" | "bassa";
    doc_tipo: string;
    doc_numero: string;
    doc_data: string;
    vettore: string;
    due_indirizzi_rilevati: boolean;
  };
}

const EMPTY_FORM = {
  dest_ragione_sociale: "",
  dest_via: "",
  dest_cap: "",
  dest_comune: "",
  dest_provincia: "",
  mittente: "",
  colli: "",
  doc_numero: "",
  note: "",
};

export const ActiveScanner = forwardRef<ActiveScannerHandle, ActiveScannerProps>(
  function ActiveScanner({ onScanStart, onScanSuccess, onScanFailure, autistaId, autistaNome, hideCard = false }, ref) {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showSamples, setShowSamples] = useState(false);
  const [demoSamplesEnabled, setDemoSamplesEnabled] = useState(false);
  const [demoSamples, setDemoSamples] = useState<DemoSample[]>([]);

  // AI 503 recovery state
  const [aiPendingFotoUrl, setAiPendingFotoUrl] = useState<string | null>(null);
  const [pendingBase64, setPendingBase64] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [aiQuotaExceeded, setAiQuotaExceeded] = useState(false);

  // Manual entry: "recovery" = after AI failure (photo kept), "standalone" = no scan attempted
  const [manualEntryMode, setManualEntryMode] = useState<"none" | "recovery" | "standalone">("none");
  const [isSavingManual, setIsSavingManual] = useState(false);
  const [manualForm, setManualForm] = useState(EMPTY_FORM);
  const [manualFormError, setManualFormError] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    triggerCamera: () => cameraInputRef.current?.click(),
    triggerFile: () => fileInputRef.current?.click(),
    triggerManual: () => {
      setManualForm(EMPTY_FORM);
      setManualFormError(null);
      setManualEntryMode("standalone");
    },
  }));

  useEffect(() => {
    let cancelled = false;
    fetch("/api/demo-samples")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const enabled = Boolean(data?.enabled);
        const samples = Array.isArray(data?.samples) ? data.samples : [];
        setDemoSamplesEnabled(enabled);
        setDemoSamples(enabled ? samples : []);
      })
      .catch(() => {
        if (!cancelled) {
          setDemoSamplesEnabled(false);
          setDemoSamples([]);
        }
      });
    return () => { cancelled = true; };
  }, []);

  const clearAiPending = () => {
    setAiPendingFotoUrl(null);
    setPendingBase64(null);
    setAiQuotaExceeded(false);
    setManualEntryMode("none");
    setManualForm(EMPTY_FORM);
    setManualFormError(null);
  };

  const openManualFromRecovery = () => {
    setManualForm(EMPTY_FORM);
    setManualFormError(null);
    setManualEntryMode("recovery");
  };

  const handleRetryAi = async () => {
    if (!aiPendingFotoUrl || !pendingBase64) return;
    setIsRetrying(true);
    onScanStart(null);
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: pendingBase64, autistaId, autistaNome }),
      });
      const json = await response.json();
      if (response.status === 503 && json.errorType === "AI_QUOTA_EXCEEDED") {
        setAiQuotaExceeded(true);
        onScanFailure("");
        return;
      }
      if (response.status === 503 && json.errorType === "AI_UNAVAILABLE") {
        onScanFailure("");
        return;
      }
      if (!response.ok) throw new Error(json.error || "Riprova fallita.");
      clearAiPending();
      onScanSuccess(json);
    } catch (err: any) {
      clearAiPending();
      onScanFailure(err.message || "Errore durante il ritentativo.");
    } finally {
      setIsRetrying(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.dest_ragione_sociale.trim()) {
      setManualFormError("Il campo Destinatario è obbligatorio.");
      return;
    }
    setManualFormError(null);
    setIsSavingManual(true);
    try {
      const response = await fetch("/api/consegne/manuale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...manualForm,
          colli: manualForm.colli ? Number(manualForm.colli) : null,
          foto_bolla_url: manualEntryMode === "recovery" ? pendingBase64 : null,
          autistaId,
          autistaNome,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Salvataggio manuale fallito.");
      clearAiPending();
      onScanSuccess(json);
    } catch (err: any) {
      setManualFormError(err.message || "Errore salvataggio manuale.");
    } finally {
      setIsSavingManual(false);
    }
  };

  const generateDocumentCanvasBase64 = (sample: DemoSample): string => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 1100;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas non disponibile");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(30, 30, canvas.width - 60, canvas.height - 60);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText(sample.expected.mittente.toUpperCase(), 50, 80);
      ctx.fillStyle = "#475569";
      ctx.font = "14px sans-serif";
      ctx.fillText("Forniture Professionali e Materiale Tecnico logistico", 50, 105);
      ctx.fillText("Sede Operativa: Via dell'Artigianato, 15 - Milano", 50, 125);
      ctx.fillText("Telefono: 02-3994110 | P.IVA: IT08821941203", 50, 145);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, 170);
      ctx.lineTo(770, 170);
      ctx.stroke();
      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText(`TIPO DOC: ${sample.expected.doc_tipo}`, 50, 205);
      ctx.fillText(`N. SERIE: ${sample.expected.doc_numero}`, 50, 230);
      ctx.fillText(`DATA DOC: ${sample.expected.doc_data}`, 50, 255);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(400, 185, 350, 100);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(400, 185, 350, 100);
      ctx.fillStyle = "#475569";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("DESTINATARIO DI FATTURAZIONE / CLIENTE SPETT.:", 415, 205);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 14px sans-serif";
      if (sample.expected.due_indirizzi_rilevati) {
        ctx.fillText("SEDE LEGALE - ACQUIRENTE SPA", 415, 230);
        ctx.font = "13px sans-serif";
        ctx.fillStyle = "#475569";
        ctx.fillText("Piazza Duomo, 1 - 20121 Milano (MI)", 415, 255);
      } else {
        ctx.fillText(sample.expected.dest_ragione_sociale.toUpperCase(), 415, 230);
        ctx.font = "13px sans-serif";
        ctx.fillStyle = "#475569";
        ctx.fillText(`${sample.expected.dest_via}`, 415, 250);
        ctx.fillText(`${sample.expected.dest_cap} ${sample.expected.dest_comune} (${sample.expected.dest_provincia})`, 415, 270);
      }
      ctx.fillStyle = "#fffbeb";
      ctx.fillRect(50, 310, 700, 110);
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 2;
      ctx.strokeRect(50, 310, 700, 110);
      ctx.fillStyle = "#b45309";
      ctx.font = "bold 13px sans-serif";
      ctx.fillText("📍 LUOGO DI DESTINAZIONE / CONSEGNA MERCI (DESTINAZIONE):", 70, 335);
      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(sample.expected.dest_ragione_sociale.toUpperCase(), 70, 365);
      ctx.fillStyle = "#334155";
      ctx.font = "16px sans-serif";
      ctx.fillText(`${sample.expected.dest_via} - ${sample.expected.dest_cap} ${sample.expected.dest_comune.toUpperCase()} (${sample.expected.dest_provincia})`, 70, 395);
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(50, 460, 700, 40);
      ctx.fillStyle = "#475569";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText("COD. ARTICOLO", 70, 485);
      ctx.fillText("DESCRIZIONE BENI SPEDITI", 220, 485);
      ctx.fillText("U.M.", 520, 485);
      ctx.fillText("Q.TA'", 640, 485);
      ctx.fillStyle = "#0f172a";
      ctx.font = "13px sans-serif";
      ctx.fillText("E-CAB-9921", 70, 530);
      ctx.fillText("Cavo unipolare rame FG16OR16 3G2.5 grigio", 220, 530);
      ctx.fillText("MT", 520, 530);
      ctx.fillText("150", 640, 530);
      ctx.fillText("E-PLS-4412", 70, 565);
      ctx.fillText("Placca compatibile bticino 3 moduli bianco", 220, 565);
      ctx.fillText("PZ", 520, 565);
      ctx.fillText("12", 640, 565);
      ctx.fillText("E-BOX-1010", 70, 600);
      ctx.fillText("Centralino stagno IP65 da parete 8 moduli", 220, 600);
      ctx.fillText("PZ", 520, 600);
      ctx.fillText("2", 640, 600);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(50, 680, 700, 180);
      ctx.beginPath();
      ctx.moveTo(350, 680);
      ctx.lineTo(350, 860);
      ctx.moveTo(550, 680);
      ctx.lineTo(550, 860);
      ctx.moveTo(50, 770);
      ctx.lineTo(750, 770);
      ctx.stroke();
      ctx.fillStyle = "#64748b";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("VETTORE / TRASPORTATORE", 65, 705);
      ctx.fillText("NUMERO COLLI", 365, 705);
      ctx.fillText("PORTO / SPEDIZIONE", 565, 705);
      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 15px sans-serif";
      ctx.fillText(sample.expected.vettore, 65, 735);
      ctx.fillText("FRANCO", 565, 735);
      if (sample.expected.colli_confidence === "bassa") {
        ctx.fillStyle = "#4b5563";
        ctx.font = "italic bold 32px sans-serif";
        ctx.fillText("??? (1 - un collo)", 365, 745);
        ctx.fillStyle = "#ef4444";
        ctx.font = "bold 11px sans-serif";
        ctx.fillText("⚠️ COLLI CON SCRITTURA POCO LEGGIBILE", 365, 762);
      } else {
        ctx.fillStyle = "#1e293b";
        ctx.font = "bold 38px sans-serif";
        ctx.fillText(String(sample.expected.colli), 365, 745);
      }
      ctx.fillStyle = "#64748b";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("CAUSALE TRASPORTO", 65, 795);
      ctx.fillText("ASPETTO ESTERNO BENI", 365, 795);
      ctx.fillText("PESO LORDO (KG)", 565, 795);
      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 13px sans-serif";
      ctx.fillText("VENDITA", 65, 825);
      ctx.fillText("CARTONE / SFUSO", 365, 825);
      ctx.fillText("42.50", 565, 825);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "10px sans-serif";
      ctx.fillText("Firma Conducente: ____________________", 70, 950);
      ctx.fillText("Firma Destinatario per ricevuta: ____________________", 380, 950);
      return canvas.toDataURL("image/jpeg", 0.85);
    } catch {
      throw new Error("Impossibile generare il campione di prova.");
    }
  };

  const compressImage = (dataUrl: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const MAX_SIDE = 960;
        const longSide = Math.max(img.width, img.height);
        const scale = longSide > MAX_SIDE ? MAX_SIDE / longSide : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.60));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const processFileAndUpload = async (file: File, testSampleId: string | null = null) => {
    if (isProcessing) return;
    setIsProcessing(true);
    const t0 = performance.now();
    onScanStart(testSampleId);
    try {
      const rawBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = (e) => reject(e);
        reader.readAsDataURL(file);
      });
      const origKB = (rawBase64.length / 1024).toFixed(1);
      const tComp0 = performance.now();
      const base64String = await compressImage(rawBase64);
      const tComp1 = performance.now();
      const compKB = (base64String.length / 1024).toFixed(1);
      console.log(`[scan] originale=${origKB}KB → compressa=${compKB}KB | compressione=${(tComp1 - tComp0).toFixed(0)}ms`);
      const tFetch0 = performance.now();
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64String, testSampleId, autistaId, autistaNome }),
      });
      const tFetch1 = performance.now();
      console.log(`[scan] risposta server (Gemini+save)=${((tFetch1 - tFetch0) / 1000).toFixed(2)}s | totale=${((tFetch1 - t0) / 1000).toFixed(2)}s`);
      const json = await response.json();
      if (response.status === 503 && json.errorType === "AI_QUOTA_EXCEEDED") {
        setAiPendingFotoUrl("pending");
        setPendingBase64(base64String);
        setAiQuotaExceeded(true);
        onScanFailure("");
        return;
      }
      if (response.status === 503 && json.errorType === "AI_UNAVAILABLE") {
        setAiPendingFotoUrl("pending");
        setPendingBase64(base64String);
        onScanFailure("");
        return;
      }
      if (!response.ok) {
        throw new Error(json.error || "Impossibile elaborare l'immagine.");
      }
      onScanSuccess(json);
    } catch (err: any) {
      console.error(err);
      onScanFailure(err.message || "Caricamento fallito.");
    } finally {
      setIsProcessing(false);
    }
  };

  const onCameraChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) processFileAndUpload(e.target.files[0]);
    e.target.value = "";
  };
  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) processFileAndUpload(e.target.files[0]);
    e.target.value = "";
  };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) processFileAndUpload(e.dataTransfer.files[0]);
  };

  const handleSampleClick = async (sample: DemoSample) => {
    onScanStart(sample.id);
    try {
      const simulatedBase64 = generateDocumentCanvasBase64(sample);
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: simulatedBase64, testSampleId: sample.id, autistaId, autistaNome }),
      });
      const json = await response.json();
      if (response.status === 503 && json.errorType === "AI_QUOTA_EXCEEDED") {
        setAiPendingFotoUrl("pending");
        setPendingBase64(simulatedBase64);
        setAiQuotaExceeded(true);
        onScanFailure("");
        return;
      }
      if (response.status === 503 && json.errorType === "AI_UNAVAILABLE") {
        setAiPendingFotoUrl("pending");
        setPendingBase64(simulatedBase64);
        onScanFailure("");
        return;
      }
      if (!response.ok) throw new Error(json.error || "Impossibile elaborare il campione.");
      onScanSuccess(json);
    } catch (err: any) {
      console.error(err);
      onScanFailure(err.message || "Errore elaborazione campione.");
    }
  };

  const showManualForm = manualEntryMode !== "none";

  return (
    <div className="w-full max-w-md mx-auto flex flex-col gap-5 px-3 md:px-0">

      {/* ── AI Recovery: shown after Gemini 503/quota, before manual entry ── */}
      {aiPendingFotoUrl && manualEntryMode !== "recovery" && (
        aiQuotaExceeded ? (
          <div className="bg-red-50 border border-red-300 rounded-2xl p-4 space-y-3 text-left">
            <div>
              <p className="text-sm font-black text-red-800">⚠️ Quota AI temporaneamente esaurita</p>
              <p className="text-[11px] text-red-700 mt-1 leading-snug">
                Procedi con inserimento manuale o riprova tra circa 60 secondi.
              </p>
            </div>
            <button
              type="button"
              onClick={openManualFromRecovery}
              className="w-full py-2.5 bg-slate-700 hover:bg-slate-800 text-white font-black text-[10px] rounded-xl uppercase transition-colors"
            >
              ✏️ Inserimento manuale
            </button>
            <button
              type="button"
              onClick={clearAiPending}
              className="text-[9px] text-red-600 underline font-bold"
            >
              Annulla foto e scansiona di nuovo
            </button>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3 text-left">
            <div>
              <p className="text-sm font-black text-amber-800">AI temporaneamente occupata</p>
              <p className="text-[11px] text-amber-700 mt-1 leading-snug">
                La foto è già stata salvata. Riprova l'AI oppure inserisci i dati manualmente per continuare subito.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleRetryAi}
                disabled={isRetrying}
                className="py-2.5 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-black text-[10px] rounded-xl uppercase transition-colors"
              >
                {isRetrying ? "Riprovo..." : "🔄 Ripeti AI"}
              </button>
              <button
                type="button"
                onClick={openManualFromRecovery}
                className="py-2.5 bg-slate-700 hover:bg-slate-800 text-white font-black text-[10px] rounded-xl uppercase transition-colors"
              >
                ✏️ Inserimento manuale
              </button>
            </div>
            <button
              type="button"
              onClick={clearAiPending}
              className="text-[9px] text-amber-600 underline font-bold"
            >
              Annulla foto e scansiona di nuovo
            </button>
          </div>
        )
      )}

      {/* ── Manual entry form ────────────────────────────────────────────── */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-left shadow-sm"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-black text-slate-700 uppercase tracking-wide">
              {manualEntryMode === "recovery" ? "Inserimento manuale DDT" : "Nuova fermata manuale"}
            </p>
            <button
              type="button"
              onClick={() => {
                setManualEntryMode("none");
                setManualForm(EMPTY_FORM);
                setManualFormError(null);
              }}
              className="text-[9px] text-slate-400 hover:text-slate-600 underline"
            >
              ← Annulla
            </button>
          </div>

          {manualEntryMode === "recovery" && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <p className="text-[10px] text-amber-700 font-bold">📎 Foto già salvata — verrà allegata automaticamente</p>
            </div>
          )}

          {manualFormError && (
            <p className="text-[11px] text-rose-600 font-bold bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{manualFormError}</p>
          )}

          {/* Required */}
          <div>
            <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">
              Destinatario <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={manualForm.dest_ragione_sociale}
              onChange={(e) => setManualForm((f) => ({ ...f, dest_ragione_sociale: e.target.value }))}
              placeholder="Ragione sociale"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-400"
            />
          </div>

          {[
            { key: "doc_numero",    label: "N. DDT",    placeholder: "Es. 12345" },
            { key: "mittente",      label: "Mittente",  placeholder: "Nome azienda mittente" },
            { key: "dest_via",      label: "Indirizzo", placeholder: "Via e numero civico" },
            { key: "dest_comune",   label: "Comune",    placeholder: "Milano" },
            { key: "dest_cap",      label: "CAP",       placeholder: "20100" },
            { key: "dest_provincia",label: "Prov.",     placeholder: "MI" },
          ].map(({ key, label, placeholder }) => (
            <div key={key}>
              <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">{label}</label>
              <input
                type="text"
                value={manualForm[key as keyof typeof manualForm]}
                onChange={(e) => setManualForm((f) => ({ ...f, [key]: e.target.value }))}
                placeholder={placeholder}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-400"
              />
            </div>
          ))}

          <div>
            <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Colli</label>
            <input
              type="number"
              min="1"
              max="999"
              value={manualForm.colli}
              onChange={(e) => setManualForm((f) => ({ ...f, colli: e.target.value }))}
              placeholder="0"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-400"
            />
          </div>

          <div>
            <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Note (opzionale)</label>
            <textarea
              value={manualForm.note}
              onChange={(e) => setManualForm((f) => ({ ...f, note: e.target.value }))}
              placeholder="Istruzioni, accesso, citofono..."
              rows={2}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-400 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSavingManual}
            className="w-full py-3 bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 text-white font-black text-xs rounded-xl uppercase transition-colors"
          >
            {isSavingManual ? "Salvataggio..." : "Crea fermata"}
          </button>
        </form>
      )}

      {/* ── AI processing banner ─────────────────────────────────────────── */}
      {isProcessing && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 text-center space-y-2 select-none">
          <div className="flex items-center justify-center gap-2.5">
            <span className="w-4 h-4 border-2 border-orange-400 border-t-transparent rounded-full animate-spin shrink-0" />
            <span className="text-sm font-black text-white">Lettura AI in corso...</span>
          </div>
          <p className="text-xs text-slate-400">Tempo medio <span className="font-bold text-slate-300">5–10 secondi</span></p>
          <p className="text-[10px] font-black uppercase tracking-wider text-amber-400">⚠ Non chiudere la pagina</p>
        </div>
      )}

      {/* ── Scanner compatto — hidden via prop when orange card shows buttons ── */}
      {!hideCard && (
        <div
          onDragOver={!isProcessing ? handleDragOver : undefined}
          onDragLeave={!isProcessing ? handleDragLeave : undefined}
          onDrop={!isProcessing ? handleDrop : undefined}
          className={`transition-all duration-200 rounded-2xl p-3 border ${
            isProcessing
              ? "border-slate-200 bg-slate-50 opacity-60 pointer-events-none"
              : isDragging
              ? "border-orange-400 bg-orange-50"
              : "border-slate-200 bg-white"
          }`}
        >
          <p className="text-[9px] font-black uppercase text-slate-400 tracking-wider mb-2.5 flex items-center gap-1.5">
            <Camera className="w-3 h-3 text-orange-500 shrink-0" />
            Scansiona Bolla DDT
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => cameraInputRef.current?.click()}
              disabled={isProcessing}
              className="py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              Fotocamera
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              Sfoglia
            </button>
          </div>

          {/* Inserimento manuale standalone */}
          {!showManualForm && (
            <button
              type="button"
              onClick={() => {
                setManualForm(EMPTY_FORM);
                setManualFormError(null);
                setManualEntryMode("standalone");
              }}
              disabled={isProcessing}
              className="mt-2.5 w-full py-2 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-500 font-bold text-[10px] rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <PenLine className="w-3 h-3 shrink-0" />
              Inserimento manuale
            </button>
          )}
        </div>
      )}

      {/* Hidden file inputs */}
      <input
        type="file"
        ref={cameraInputRef}
        onChange={onCameraChange}
        accept="image/*"
        capture="environment"
        disabled={isProcessing}
        className="hidden"
      />
      <input
        type="file"
        ref={fileInputRef}
        onChange={onFileChange}
        accept="image/*"
        disabled={isProcessing}
        className="hidden"
      />

      {/* Target Test documentation selector */}
      {demoSamplesEnabled && demoSamples.length > 0 && showSamples ? (
        <div className="bg-slate-50 border border-slate-200 rounded-[2rem] p-5 shadow-sm relative">
          <button
            onClick={() => setShowSamples(false)}
            className="absolute top-4 right-5 text-[10px] font-black text-slate-400 hover:text-rose-600 bg-slate-200/50 hover:bg-rose-50 px-2 py-1 rounded-md transition-colors cursor-pointer select-none"
          >
            Nascondi
          </button>
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-orange-500" />
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-widest leading-none">
              Campioni DDT di Prova
            </h4>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed mb-4">
            Ambiente di prova: scegli un campione abilitato esplicitamente per collaudo.
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {demoSamples.map((sample) => (
              <button
                key={sample.id}
                onClick={() => handleSampleClick(sample)}
                className="w-full text-left bg-white border border-slate-200 hover:border-orange-300 hover:bg-orange-500/[0.01] active:scale-[0.99] p-3 rounded-xl transition-all flex items-center justify-between group shadow-sm cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center group-hover:bg-orange-500 group-hover:text-white transition-colors shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-black text-slate-800">Bolla {sample.name}</span>
                    <span className="text-[10px] text-slate-500 group-hover:text-slate-600">{sample.description}</span>
                  </div>
                </div>
                <div className="text-[10px] font-black bg-slate-100 text-slate-600 px-2 py-1 rounded-md group-hover:bg-orange-100 group-hover:text-orange-700 transition-colors uppercase select-none">
                  PROVA
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : demoSamplesEnabled && demoSamples.length > 0 ? (
        <button
          onClick={() => setShowSamples(true)}
          className="text-[10px] font-black uppercase tracking-wider text-slate-400 hover:text-orange-500 transition-colors mx-auto py-2 flex items-center gap-1.5 cursor-pointer"
        >
          Mostra Campioni di Prova
        </button>
      ) : null}
    </div>
  );
});
