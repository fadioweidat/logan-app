import React from "react";
import { CheckCircle, Clock, MapPin, Package, Smartphone, X } from "lucide-react";
import { ConsegnaRecord } from "../types";

interface DeliveryListProps {
  consegne: ConsegnaRecord[];
  onSelect: (record: ConsegnaRecord) => void;
}

export function DeliveryList({ consegne, onSelect }: DeliveryListProps) {
  const [activeFilter, setActiveFilter] = React.useState<"operative" | "archive" | "todo" | "working" | "consegnato" | "non_consegnato" | "parziale">("operative");
  const isClosed = (c: ConsegnaRecord) => c.stato === "confermata" || c.stato === "consegnata";
  const isTodo = (c: ConsegnaRecord) => !isClosed(c) && c.stato !== "in_corso";
  const isWorking = (c: ConsegnaRecord) => !isClosed(c) && c.stato === "in_corso";
  const isOperational = (c: ConsegnaRecord) => isTodo(c) || isWorking(c);

  const totColli = consegne
    .filter((c) => isClosed(c) && c.esito !== "non_consegnato")
    .reduce((acc, c) => {
      if (c.esito === "parziale" && c.colli_consegnati !== undefined) {
        return acc + c.colli_consegnati;
      }
      return acc + (c.colli || 0);
    }, 0);

  const filteredConsegne = consegne.filter((item) => {
    if (activeFilter === "operative") return isOperational(item);
    if (activeFilter === "archive") return isClosed(item);
    if (activeFilter === "todo") return isTodo(item);
    if (activeFilter === "working") return isWorking(item);
    if (activeFilter === "consegnato") return isClosed(item) && (item.esito || "consegnato") === "consegnato";
    if (activeFilter === "non_consegnato") return isClosed(item) && item.esito === "non_consegnato";
    if (activeFilter === "parziale") return isClosed(item) && item.esito === "parziale";
    return true;
  });

  const renderEsitoBadge = (item: ConsegnaRecord) => {
    if (isWorking(item)) {
      return (
        <div className="bg-blue-100 text-blue-800 text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 select-none">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          🔵 IN LAVORAZIONE
        </div>
      );
    }

    if (!isClosed(item)) {
      return (
        <div className="bg-yellow-100 text-yellow-800 text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 select-none">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          🟡 DA FARE
        </div>
      );
    }

    const esito = item.esito || "consegnato";

    if (esito === "non_consegnato") {
      return (
        <div className="bg-rose-100 text-rose-800 text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 select-none max-w-[210px] truncate">
          <X className="w-3.5 h-3.5 shrink-0" />
          🔴 NON CONSEGNATO - {item.esito_motivo || "Altro"}
        </div>
      );
    }

    if (esito === "parziale") {
      const colliAttesi = item.colli || 1;
      const colliConsegnati = item.colli_consegnati !== undefined ? item.colli_consegnati : (item.colli || 1);
      return (
        <div className="bg-amber-100 text-amber-800 text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 select-none">
          <Package className="w-3.5 h-3.5 shrink-0" />
          🟠 PARZIALE - {colliConsegnati}/{colliAttesi} colli
        </div>
      );
    }

    return (
      <div className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 select-none">
        <CheckCircle className="w-3.5 h-3.5 shrink-0" />
        🟢 CONSEGNATO
      </div>
    );
  };

  if (consegne.length === 0) {
    return (
      <div className="w-full max-w-md mx-auto text-center py-10 px-5 bg-white rounded-3xl border border-dashed border-slate-200">
        <Smartphone className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h4 className="text-sm font-black text-slate-800 uppercase tracking-wide">
          Nessuna consegna registrata
        </h4>
        <p className="text-xs text-slate-500 mt-1">
          Esegui la tua prima scansione cliccando sul pulsante fotocamera qui sopra.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto flex flex-col gap-4 px-3 md:px-0 mb-10">
      <div className="bg-slate-900 rounded-3xl p-4 text-white shadow-xl flex items-center justify-between text-left">
        <div>
          <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">
            Lista operativa
          </span>
          <div className="text-xl font-black text-white">{consegne.filter(isOperational).length} DDT aperte</div>
        </div>
        <div className="text-right border-l border-slate-800 pl-4">
          <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">
            Colli Consegnati Totali
          </span>
          <span className="text-xl font-black text-orange-400">{totColli}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-2">
          <h4 className="text-xs font-black text-slate-700 uppercase tracking-widest leading-none">
            Giornale Consegne Giro
          </h4>
          <div className="text-[10px] bg-slate-200 text-slate-600 font-bold px-2.5 py-1 rounded-full">
            Completate {consegne.filter(isClosed).length} / {consegne.length}
          </div>
        </div>

        <div className="flex gap-1 overflow-x-auto pb-1 select-none text-[10px] px-1 scrollbar-hide">
          <button
            onClick={() => setActiveFilter("operative")}
            className={`py-2 px-3 rounded-full shrink-0 font-extrabold uppercase tracking-tight transition-all cursor-pointer ${
              activeFilter === "operative" ? "bg-slate-900 text-white shadow-sm" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300"
            }`}
          >
            Operative ({consegne.filter(isOperational).length})
          </button>
          <button
            onClick={() => setActiveFilter("archive")}
            className={`py-2 px-3 rounded-full shrink-0 font-extrabold uppercase tracking-tight transition-all cursor-pointer ${
              activeFilter === "archive" ? "bg-slate-900 text-white shadow-sm" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300"
            }`}
          >
            Archivio ({consegne.filter(isClosed).length})
          </button>
          <button
            onClick={() => setActiveFilter("todo")}
            className={`py-2 px-3 rounded-full shrink-0 font-extrabold uppercase tracking-tight transition-all cursor-pointer ${
              activeFilter === "todo" ? "bg-amber-500 text-white shadow-sm" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300"
            }`}
          >
            🟡 Da fare ({consegne.filter(isTodo).length})
          </button>
          <button
            onClick={() => setActiveFilter("working")}
            className={`py-2 px-3 rounded-full shrink-0 font-extrabold uppercase tracking-tight transition-all cursor-pointer ${
              activeFilter === "working" ? "bg-blue-600 text-white shadow-sm" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300"
            }`}
          >
            🔵 In lavorazione ({consegne.filter(isWorking).length})
          </button>
          <button
            onClick={() => setActiveFilter("consegnato")}
            className={`py-2 px-3 rounded-full shrink-0 font-extrabold uppercase tracking-tight transition-all cursor-pointer ${
              activeFilter === "consegnato" ? "bg-emerald-600 text-white shadow-sm" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300"
            }`}
          >
            🟢 Consegnati ({consegne.filter((c) => isClosed(c) && (c.esito || "consegnato") === "consegnato").length})
          </button>
          <button
            onClick={() => setActiveFilter("non_consegnato")}
            className={`py-2 px-3 rounded-full shrink-0 font-extrabold uppercase tracking-tight transition-all cursor-pointer ${
              activeFilter === "non_consegnato" ? "bg-rose-600 text-white shadow-sm" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300"
            }`}
          >
            🔴 Mancate ({consegne.filter((c) => isClosed(c) && c.esito === "non_consegnato").length})
          </button>
          <button
            onClick={() => setActiveFilter("parziale")}
            className={`py-2 px-3 rounded-full shrink-0 font-extrabold uppercase tracking-tight transition-all cursor-pointer ${
              activeFilter === "parziale" ? "bg-amber-600 text-white shadow-sm" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300"
            }`}
          >
            🟠 Parziali ({consegne.filter((c) => isClosed(c) && c.esito === "parziale").length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {filteredConsegne.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-200 rounded-3xl p-8 text-center text-xs text-slate-400 font-medium">
            Nessuna consegna trovata in questa categoria.
          </div>
        ) : (
          filteredConsegne.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelect(item)}
              className="w-full text-left bg-white border border-slate-200 hover:border-slate-300 p-4 rounded-3xl transition-all cursor-pointer flex flex-col gap-3 shadow-sm group"
            >
              <div className="flex items-start justify-between gap-1.5">
                <span className="text-[10px] text-slate-500 font-semibold tracking-tight block max-w-[150px] truncate pt-1">
                  {item.doc_tipo || "DDT"} - {item.doc_numero || "N.D."}
                </span>
                {renderEsitoBadge(item)}
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 group-hover:bg-slate-900 group-hover:text-white transition-all shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h5 className="text-sm font-black text-slate-900 uppercase truncate leading-tight">
                    {item.dest_ragione_sociale || "Nessun destinatario"}
                  </h5>
                  <p className="text-xs text-slate-500 leading-normal truncate mt-0.5">
                    {item.dest_via}, {item.dest_cap} {item.dest_comune} ({item.dest_provincia})
                  </p>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100/80 flex items-center justify-between text-slate-500 text-xs">
                <span className="font-semibold text-slate-600">
                  Mittente: <span className="font-normal text-slate-500 truncate inline-block max-w-[150px] align-bottom">{item.mittente || "Non specificato"}</span>
                </span>
                <span className="font-black text-slate-900 flex items-center gap-1 shrink-0 bg-slate-100 px-2.5 py-1 rounded-lg text-[11px]">
                  <Package className="w-4 h-4 text-orange-500 shrink-0" />
                  {isClosed(item) && item.esito === "non_consegnato" ? (
                    <span className="text-rose-600">0 Colli</span>
                  ) : isClosed(item) && item.esito === "parziale" && item.colli_consegnati !== undefined ? (
                    <span>{item.colli_consegnati} / {item.colli || 0} Colli</span>
                  ) : (
                    <span>{item.colli !== null ? `${item.colli} Colli` : "Da specificare"}</span>
                  )}
                </span>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
