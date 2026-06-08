import React, { useEffect, useState } from "react";
import { Loader2, Sparkles, CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";

interface LoadingOverlayProps {
  onClose?: () => void;
  statusText?: string;
  testSampleId?: string | null;
}

const PHASES = [
  "Cariamento dell'immagine sulla piattaforma...",
  "Inizializzazione del modello Gemini Flash AI...",
  "Scansione semantica del layout della bolla...",
  "Estrazione della 'Destinazione Merce' reale...",
  "Valutazione del numero di colli e del livello di confidenza...",
  "Salvataggio della scheda DDT nel database..."
];

export function LoadingOverlay({ statusText, testSampleId }: LoadingOverlayProps) {
  const [phaseIndex, setPhaseIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setPhaseIndex((prev) => (prev < PHASES.length - 1 ? prev + 1 : prev));
    }, 1300);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col items-center"
      >
        {/* Animated AI Core Icon */}
        <div className="relative w-20 h-20 mb-6">
          <div className="absolute inset-0 bg-orange-500/20 rounded-full animate-ping" />
          <div className="absolute inset-2 bg-gradient-to-tr from-orange-500 to-amber-400 rounded-full flex items-center justify-center shadow-lg">
            <Sparkles className="w-8 h-8 text-white animate-pulse" />
          </div>
        </div>

        {/* Heading */}
        <h3 className="text-lg font-black text-white tracking-tight">
          {testSampleId ? `Elaborazione Campione ${testSampleId.toUpperCase()}` : "Lettura Bolla in corso..."}
        </h3>
        <p className="text-xs text-slate-400 mt-1 mb-6">
          L'intelligenza artificiale sta analizzando il documento
        </p>

        {/* Phase progress loops */}
        <div className="w-full space-y-3.5 text-left bg-slate-950/50 p-4 rounded-2xl border border-slate-800/40">
          {PHASES.map((phase, idx) => {
            const isDone = idx < phaseIndex;
            const isActive = idx === phaseIndex;
            return (
              <div
                key={idx}
                className={`flex items-start gap-2.5 text-xs transition-opacity duration-300 ${
                  isDone ? "text-green-400 font-medium" : isActive ? "text-orange-400 font-bold" : "text-slate-600"
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : isActive ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-orange-400" />
                ) : (
                  <div className="w-4 h-4 rounded-full border border-slate-800 shrink-0 flex items-center justify-center text-[10px]">
                    {idx + 1}
                  </div>
                )}
                <span className="leading-tight">{phase}</span>
              </div>
            );
          })}
        </div>

        {statusText && (
          <div className="mt-4 text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            {statusText}
          </div>
        )}
      </motion.div>
    </div>
  );
}
