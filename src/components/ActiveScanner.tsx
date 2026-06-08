import React, { useEffect, useState, useRef } from "react";
import { Camera, FileUp, Sparkles, FileText } from "lucide-react";

interface ActiveScannerProps {
  onScanStart: (testSampleId: string | null) => void;
  onScanSuccess: (record: any) => void;
  onScanFailure: (errorMsg: string) => void;
  autistaId?: string;
  autistaNome?: string;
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

export function ActiveScanner({ onScanStart, onScanSuccess, onScanFailure, autistaId, autistaNome }: ActiveScannerProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [showSamples, setShowSamples] = useState(false);
  const [demoSamplesEnabled, setDemoSamplesEnabled] = useState(false);
  const [demoSamples, setDemoSamples] = useState<DemoSample[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    return () => {
      cancelled = true;
    };
  }, []);

  const generateDocumentCanvasBase64 = (sample: DemoSample): string => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 1100;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas non disponibile");

      // 1. White Background Paper
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Light vertical margin lines
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(30, 30, canvas.width - 60, canvas.height - 60);

      // 2. Sender Section (Mittente)
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText(sample.expected.mittente.toUpperCase(), 50, 80);
      
      ctx.fillStyle = "#475569";
      ctx.font = "14px sans-serif";
      ctx.fillText("Forniture Professionali e Materiale Tecnico logistico", 50, 105);
      ctx.fillText("Sede Operativa: Via dell'Artigianato, 15 - Milano", 50, 125);
      ctx.fillText("Telefono: 02-3994110 | P.IVA: IT08821941203", 50, 145);

      // Horizontal line splitter
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, 170);
      ctx.lineTo(770, 170);
      ctx.stroke();

      // 3. Document identification & Billing Recipient Box
      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText(`TIPO DOC: ${sample.expected.doc_tipo}`, 50, 205);
      ctx.fillText(`N. SERIE: ${sample.expected.doc_numero}`, 50, 230);
      ctx.fillText(`DATA DOC: ${sample.expected.doc_data}`, 50, 255);

      // Billing box (mock info)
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
        // Recipient is separate from physical delivery address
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

      // 4. DESTINAZIONE MERCE BOX (The core focus of standard extraction!)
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

      // 5. Logistics Table Row Grid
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

      // 6. Carrier and Logistics (Vettore & Colli Info)
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(50, 680, 700, 180);

      // Column lanes
      ctx.beginPath();
      ctx.moveTo(350, 680);
      ctx.lineTo(350, 860);
      ctx.moveTo(550, 680);
      ctx.lineTo(550, 860);
      ctx.moveTo(50, 770);
      ctx.lineTo(750, 770);
      ctx.stroke();

      // Top box headers
      ctx.fillStyle = "#64748b";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("VETTORE / TRASPORTATORE", 65, 705);
      ctx.fillText("NUMERO COLLI", 365, 705);
      ctx.fillText("PORTO / SPEDIZIONE", 565, 705);

      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 15px sans-serif";
      ctx.fillText(sample.expected.vettore, 65, 735);
      ctx.fillText("FRANCO", 565, 735);

      // Drawing Colli Count
      if (sample.expected.colli_confidence === "bassa") {
        // Low confidence example: draw it ambiguously or written by hand in grey ink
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

      // Bottom box labels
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

      // 7. Footer Signatures
      ctx.fillStyle = "#94a3b8";
      ctx.font = "10px sans-serif";
      ctx.fillText("Firma Conducente: ____________________", 70, 950);
      ctx.fillText("Firma Destinatario per ricevuta: ____________________", 380, 950);

      // Convert printed canvas diagram fully to dataUrl
      return canvas.toDataURL("image/jpeg", 0.85);
    } catch {
      throw new Error("Impossibile generare il campione di prova.");
    }
  };

  const processFileAndUpload = async (file: File, testSampleId: string | null = null) => {
    onScanStart(testSampleId);
    
    try {
      const base64String = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = (e) => reject(e);
        reader.readAsDataURL(file);
      });

      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          image: base64String,
          testSampleId,
          autistaId,
          autistaNome
        }),
      });

      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || "Impossibile elaborare l'immagine.");
      }
      onScanSuccess(json);
    } catch (err: any) {
      console.error(err);
      onScanFailure(err.message || "Caricamento fallito.");
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFileAndUpload(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFileAndUpload(e.dataTransfer.files[0]);
    }
  };

  const triggerUploadInput = () => {
    fileInputRef.current?.click();
  };

  const handleSampleClick = async (sample: DemoSample) => {
    onScanStart(sample.id);
    
    try {
      const simulatedBase64 = generateDocumentCanvasBase64(sample);

      // Perform standard fetch request
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          image: simulatedBase64,
          testSampleId: sample.id
        }),
      });

      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || "Impossibile elaborare il campione.");
      }
      onScanSuccess(json);
    } catch (err: any) {
      console.error(err);
      onScanFailure(err.message || "Errore elaborazione campione.");
    }
  };

  return (
    <div className="w-full max-w-md mx-auto flex flex-col gap-5 px-3 md:px-0">
      
      {/* Target Camera/Upload Card */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative overflow-hidden transition-all duration-300 rounded-[2rem] p-6 text-center border-2 shadow-xl ${
          isDragging
            ? "border-orange-500 bg-orange-500/5 scale-[1.01]"
            : "border-dashed border-slate-300 bg-white"
        }`}
      >
        {/* Soft decorative light blobs to keep UI distinctive */}
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center">
          <div className="w-16 h-16 rounded-full bg-slate-900 flex items-center justify-center text-white mb-4 shadow-lg shadow-slate-900/10">
            <Camera className="w-7 h-7 text-orange-400" />
          </div>

          <h2 className="text-xl font-black text-slate-800 tracking-tight">Scansiona nuova bolla</h2>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto mb-6">
            Inquadra il foglio DDT. L'intelligenza visuale isolerà la destinazione e il conteggio colli automaticamente.
          </p>

          {/* Core Action Button (Big size for mobile thumb-access) */}
          <button
            onClick={triggerUploadInput}
            className="w-full py-4 px-6 bg-slate-900 hover:bg-slate-800 active:scale-98 text-white font-black rounded-2xl flex items-center justify-center gap-3 shadow-lg shadow-slate-900/20 cursor-pointer transition-all text-base"
          >
            <Camera className="w-5 h-5 text-orange-400 shrink-0" />
            Apri Fotocamera
          </button>

          {/* Hidden capture parameter to trigger native mobile driver cameras */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={onFileChange}
            accept="image/*"
            capture="environment"
            className="hidden"
          />

          <div className="flex items-center gap-2 my-5 w-full">
            <hr className="flex-1 border-slate-200" />
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">oppure trascina</span>
            <hr className="flex-1 border-slate-200" />
          </div>

          {/* Drag & Drop Fallback action */}
          <button
            onClick={triggerUploadInput}
            className="w-full py-3.5 px-6 border border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold rounded-2xl flex items-center justify-center gap-2 transition-colors cursor-pointer text-sm"
          >
            <FileUp className="w-4 h-4 text-slate-500" />
            Sfoglia file locali
          </button>
        </div>
      </div>

      {/* Target Test documentation selector (§7 requirements validation) */}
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
                    <span className="text-xs font-black text-slate-800">
                      Bolla {sample.name}
                    </span>
                    <span className="text-[10px] text-slate-500 group-hover:text-slate-600">
                      {sample.description}
                    </span>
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
      ) : (
        null
      )}
    </div>
  );
}
