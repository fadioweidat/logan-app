import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bot, CalendarDays, Check, FileUp, Loader2, MapPinned, PackageCheck, Plus, RefreshCw, Route, Save, Trash2, Upload } from "lucide-react";
import { ConsegnaRecord, DocumentoScansionatoRecord, EstrazioneAiRecord, GiornataLavoroRecord, GiroAiPropostaRecord } from "../types";

type BootstrapPayload = {
  giornate: GiornataLavoroRecord[];
  documenti: DocumentoScansionatoRecord[];
  estrazioni: EstrazioneAiRecord[];
  consegne: ConsegnaRecord[];
  proposte: GiroAiPropostaRecord[];
  autisti: any[];
  veicoli: any[];
};

type BatchProgress = {
  running: boolean;
  done: number;
  total: number;
  currentName: string | null;
};

const EMPTY_PAYLOAD: BootstrapPayload = {
  giornate: [],
  documenti: [],
  estrazioni: [],
  consegne: [],
  proposte: [],
  autisti: [],
  veicoli: [],
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function confidenceLabel(value?: number) {
  if (value == null) return "0%";
  return `${Math.round(value * 100)}%`;
}

function confidenceScore(fields: any) {
  const values = Object.values(fields || {})
    .map((field: any) => typeof field?.confidence === "number" ? field.confidence : null)
    .filter((value): value is number => value !== null);
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function AdminOperativo() {
  const [payload, setPayload] = useState<BootstrapPayload>(EMPTY_PAYLOAD);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedGiornataId, setSelectedGiornataId] = useState<string>("");
  const [docType, setDocType] = useState<"ddt" | "bolla" | "collo" | "packing_list">("ddt");
  const [form, setForm] = useState({ data: today(), magazzino: "", mittente: "" });
  const [edits, setEdits] = useState<Record<string, Partial<ConsegnaRecord>>>({});
  const [failedUpload, setFailedUpload] = useState<{ documentoId: string; errorType: string; errorMsg: string } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());
  const [batchProgress, setBatchProgress] = useState<BatchProgress>({ running: false, done: 0, total: 0, currentName: null });
  const [batchResults, setBatchResults] = useState<Record<string, { status: "OK" | "fallito" | "da correggere"; message?: string }>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedGiornata = useMemo(
    () => payload.giornate.find((g) => g.id === selectedGiornataId) || payload.giornate[0] || null,
    [payload.giornate, selectedGiornataId]
  );

  const consegneDaValidare = useMemo(() => {
    return payload.consegne.filter((c) => {
      const matchGiornata = selectedGiornata ? c.giornata_id === selectedGiornata.id : true;
      return matchGiornata && (c.validation_status || "da_validare") !== "scartata";
    });
  }, [payload.consegne, selectedGiornata]);

  const latestProposal = useMemo(() => {
    const rows = selectedGiornata
      ? payload.proposte.filter((p) => p.giornata_id === selectedGiornata.id)
      : payload.proposte;
    return rows[0] || null;
  }, [payload.proposte, selectedGiornata]);

  const documentiGiornata = useMemo(() => {
    return payload.documenti.filter((doc) => selectedGiornata ? doc.giornata_id === selectedGiornata.id : true);
  }, [payload.documenti, selectedGiornata]);

  const failedDocuments = useMemo(() => documentiGiornata.filter((doc) => doc.stato === "failed"), [documentiGiornata]);

  const consegnaByDocumentoId = useMemo(() => {
    return new Map(payload.consegne.filter((c) => c.documento_id).map((c) => [c.documento_id as string, c]));
  }, [payload.consegne]);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin-operativo/bootstrap");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Caricamento dati non riuscito.");
      setPayload(json);
      if (!selectedGiornataId && json.giornate?.[0]?.id) setSelectedGiornataId(json.giornate[0].id);
    } catch (err: any) {
      setError(err.message || "Errore caricamento.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    const visibleIds = new Set(documentiGiornata.map((doc) => doc.id));
    setSelectedDocIds((prev) => new Set([...prev].filter((id) => visibleIds.has(id))));
  }, [documentiGiornata]);

  async function createGiornata(e: React.FormEvent) {
    e.preventDefault();
    setBusy("giornata");
    setError(null);
    try {
      const res = await fetch("/api/admin-operativo/giornate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: form.data,
          magazzino: form.magazzino,
          mittente: form.mittente,
          autistiDisponibili: payload.autisti.map((a) => ({ id: a.id, nome: a.nome })),
          veicoliDisponibili: payload.veicoli.map((v) => ({ id: v.id, targa: v.targa })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Creazione giornata fallita.");
      setSelectedGiornataId(json.id);
      await refresh();
    } catch (err: any) {
      setError(err.message || "Errore creazione giornata.");
    } finally {
      setBusy(null);
    }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy("upload");
    setError(null);
    setFailedUpload(null);
    try {
      for (const file of Array.from(files)) {
        const image = await fileToDataUrl(file);
        const res = await fetch("/api/admin-operativo/documenti/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image,
            tipo: docType,
            nomeFile: file.name,
            giornataId: selectedGiornata?.id || null,
            uploadedBy: "admin",
            analyze: false,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `Upload fallito per ${file.name}`);
      }
      await refresh();
    } catch (err: any) {
      setError(err.message || "Upload fallito.");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function retryExtraction() {
    if (!failedUpload?.documentoId) return;
    const docId = failedUpload.documentoId;
    setRetrying(true);
    setFailedUpload(null);
    try {
      const res = await fetch(`/api/admin-operativo/documenti/${docId}/riestrai`, { method: "POST" });
      const json = await res.json();
      if (res.status === 202 && json.extractionFailed) {
        setFailedUpload({
          documentoId: json.documento?.id || docId,
          errorType: json.extractionErrorType || "AI_UNAVAILABLE",
          errorMsg: json.error || "AI ancora occupata.",
        });
        return;
      }
      if (res.status === 503) {
        setFailedUpload({ documentoId: docId, errorType: "AI_QUOTA_EXCEEDED", errorMsg: json.error || "Quota AI esaurita." });
        return;
      }
      if (!res.ok) throw new Error(json.error || "Riesecuzione estrazione fallita.");
      await refresh();
    } catch (err: any) {
      setError(err.message || "Errore durante il retry.");
    } finally {
      setRetrying(false);
    }
  }

  function toggleDocSelection(id: string) {
    setSelectedDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setAllDocSelection(checked: boolean) {
    setSelectedDocIds(checked ? new Set(documentiGiornata.map((doc) => doc.id)) : new Set());
  }

  function documentResult(doc: DocumentoScansionatoRecord): { status: "OK" | "fallito" | "da correggere"; message: string } {
    const batch = batchResults[doc.id];
    if (batch) return { status: batch.status, message: batch.message || batch.status };
    if (doc.stato === "failed") return { status: "fallito", message: doc.error_message || "Analisi fallita" };
    const consegna = consegnaByDocumentoId.get(doc.id);
    if (doc.stato === "extracted" && consegna?.validation_status === "da_validare") return { status: "da correggere", message: "Da validare" };
    if (doc.stato === "validated") return { status: "OK", message: "Validato" };
    if (doc.stato === "extracted") return { status: "da correggere", message: "Estratto" };
    return { status: "da correggere", message: "In attesa" };
  }

  async function analyzeDocuments(docs: DocumentoScansionatoRecord[]) {
    const queue = docs.filter((doc) => !["processing", "extracted", "validated", "archived"].includes(doc.stato));
    if (queue.length === 0) return;
    setBusy("batch");
    setError(null);
    setFailedUpload(null);
    setBatchProgress({ running: true, done: 0, total: queue.length, currentName: null });

    for (let index = 0; index < queue.length; index += 1) {
      const doc = queue[index];
      setBatchProgress({ running: true, done: index, total: queue.length, currentName: doc.nome_file || doc.tipo });
      try {
        const res = await fetch(`/api/admin-operativo/documenti/${doc.id}/riestrai`, { method: "POST" });
        const json = await res.json();
        if (res.status === 202 && json.extractionFailed) {
          setBatchResults((prev) => ({
            ...prev,
            [doc.id]: { status: "fallito", message: json.error || "AI temporaneamente non disponibile" },
          }));
        } else if (!res.ok) {
          setBatchResults((prev) => ({
            ...prev,
            [doc.id]: { status: "fallito", message: json.error || "Analisi fallita" },
          }));
        } else {
          setBatchResults((prev) => ({
            ...prev,
            [doc.id]: { status: "da correggere", message: "Estratto, da validare" },
          }));
        }
      } catch (err: any) {
        setBatchResults((prev) => ({
          ...prev,
          [doc.id]: { status: "fallito", message: err.message || "Errore rete" },
        }));
      } finally {
        setBatchProgress({ running: true, done: index + 1, total: queue.length, currentName: null });
      }
    }

    setBatchProgress((prev) => ({ ...prev, running: false, currentName: null }));
    setBusy(null);
    await refresh();
  }

  function analyzeSelected() {
    const docs = documentiGiornata.filter((doc) => selectedDocIds.has(doc.id));
    void analyzeDocuments(docs);
  }

  function analyzeAll() {
    void analyzeDocuments(documentiGiornata);
  }

  function retryFailedBatch() {
    void analyzeDocuments(failedDocuments);
  }

  function getEdit(c: ConsegnaRecord) {
    return { ...c, ...(edits[c.id] || {}) };
  }

  function updateEdit(id: string, key: keyof ConsegnaRecord, value: any) {
    setEdits((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [key]: value } }));
  }

  async function saveConsegna(c: ConsegnaRecord, approve: boolean) {
    setBusy(c.id);
    setError(null);
    try {
      const data = getEdit(c);
      const res = await fetch(`/api/admin-operativo/consegne/${c.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approve,
          reviewedBy: "admin",
          mittente: data.mittente,
          dest_ragione_sociale: data.dest_ragione_sociale,
          dest_via: data.dest_via,
          dest_cap: data.dest_cap,
          dest_comune: data.dest_comune,
          dest_provincia: data.dest_provincia,
          dest_telefono: data.dest_telefono,
          colli: data.colli,
          doc_tipo: data.doc_tipo,
          doc_numero: data.doc_numero,
          doc_data: data.doc_data,
          vettore: data.vettore,
          peso_kg: data.peso_kg,
          priorita: data.priorita,
          note_operative: data.note_operative,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Salvataggio fallito.");
      setEdits((prev) => {
        const next = { ...prev };
        delete next[c.id];
        return next;
      });
      await refresh();
    } catch (err: any) {
      setError(err.message || "Salvataggio fallito.");
    } finally {
      setBusy(null);
    }
  }

  async function scartaConsegna(c: ConsegnaRecord) {
    setBusy(c.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin-operativo/consegne/${c.id}/scarta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewedBy: "admin", motivo: "Documento non valido" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Scarto documento fallito.");
      await refresh();
    } catch (err: any) {
      setError(err.message || "Scarto documento fallito.");
    } finally {
      setBusy(null);
    }
  }

  async function generateGiri() {
    setBusy("genera");
    setError(null);
    try {
      const res = await fetch("/api/admin-operativo/giri/genera", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ giornataId: selectedGiornata?.id || null, createdBy: "admin" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Generazione giri fallita.");
      await refresh();
    } catch (err: any) {
      setError(err.message || "Generazione giri fallita.");
    } finally {
      setBusy(null);
    }
  }

  async function approveProposal(id: string) {
    setBusy("approva-proposta");
    setError(null);
    try {
      const res = await fetch(`/api/admin-operativo/giri/proposte/${id}/approva`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedBy: "admin" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Approvazione proposta fallita.");
      await refresh();
    } catch (err: any) {
      setError(err.message || "Approvazione proposta fallita.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black tracking-tight flex items-center gap-2">
            <Bot className="w-5 h-5 text-orange-400" />
            Sistema operativo consegne AI
          </h2>
          <p className="text-xs text-slate-400 mt-1">Documenti, validazione admin, proposta giri e assegnazione autisti.</p>
        </div>
        <button onClick={refresh} className="self-start lg:self-auto inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-black text-slate-300 hover:text-white">
          <RefreshCw className="w-4 h-4" />
          Aggiorna
        </button>
      </div>

      {error && (
        <div className="border border-rose-500/30 bg-rose-500/10 text-rose-200 rounded-lg p-3 text-sm flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {failedUpload && (
        <div className="border border-amber-500/40 bg-amber-500/10 text-amber-200 rounded-lg p-4 space-y-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-400 shrink-0" />
            <div>
              <p className="text-sm font-bold">
                {failedUpload.errorType === "AI_QUOTA_EXCEEDED" ? "⚠️ Quota AI esaurita" : "⚠️ AI temporaneamente occupata"}
              </p>
              <p className="text-xs text-amber-300 mt-0.5">{failedUpload.errorMsg}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={retryExtraction}
              disabled={retrying}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black disabled:opacity-60"
            >
              {retrying ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {retrying ? "Elaborazione..." : "Riprova estrazione AI"}
            </button>
            <button
              type="button"
              onClick={() => setFailedUpload(null)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-black text-slate-300 hover:text-white"
            >
              Ignora
            </button>
          </div>
        </div>
      )}

      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <form onSubmit={createGiornata} className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-black uppercase tracking-wide flex items-center gap-2"><CalendarDays className="w-4 h-4 text-orange-400" /> Giornata lavoro</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs" />
            <input value={form.magazzino} onChange={(e) => setForm({ ...form, magazzino: e.target.value })} placeholder="Magazzino" className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs" />
            <input value={form.mittente} onChange={(e) => setForm({ ...form, mittente: e.target.value })} placeholder="Mittente" className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs" />
          </div>
          <div className="flex gap-2">
            <button disabled={busy === "giornata"} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-500 text-white text-xs font-black disabled:opacity-60">
              {busy === "giornata" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Crea
            </button>
            <select value={selectedGiornata?.id || ""} onChange={(e) => setSelectedGiornataId(e.target.value)} className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs">
              {payload.giornate.length === 0 && <option value="">Nessuna giornata</option>}
              {payload.giornate.map((g) => <option key={g.id} value={g.id}>{g.data} - {g.magazzino || "Magazzino n.d."}</option>)}
            </select>
          </div>
        </form>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-black uppercase tracking-wide flex items-center gap-2"><FileUp className="w-4 h-4 text-cyan-400" /> Upload documenti</h3>
          <div className="flex flex-wrap gap-2">
            <select value={docType} onChange={(e) => setDocType(e.target.value as any)} className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs">
              <option value="ddt">DDT</option>
              <option value="bolla">Bolla</option>
              <option value="collo">Collo</option>
              <option value="packing_list">Packing list</option>
            </select>
            <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple onChange={(e) => uploadFiles(e.target.files)} className="hidden" />
            <button onClick={() => fileRef.current?.click()} disabled={busy === "upload"} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-black disabled:opacity-60">
              {busy === "upload" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Nuova scansione
            </button>
          </div>
          <p className="text-[11px] text-slate-500">{documentiGiornata.length} documenti nella giornata, {payload.estrazioni.length} estrazioni AI salvate.</p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={analyzeSelected}
              disabled={busy === "batch" || selectedDocIds.size === 0}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-500 text-white text-xs font-black disabled:opacity-50"
            >
              {busy === "batch" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
              Analizza selezionati
            </button>
            <button
              type="button"
              onClick={analyzeAll}
              disabled={busy === "batch" || documentiGiornata.length === 0}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 text-slate-950 text-xs font-black disabled:opacity-50"
            >
              Analizza tutti
            </button>
            <button
              type="button"
              onClick={retryFailedBatch}
              disabled={busy === "batch" || failedDocuments.length === 0}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs font-black disabled:opacity-50"
            >
              Riprova falliti
            </button>
          </div>

          {(batchProgress.running || batchProgress.total > 0) && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">
              <div className="flex items-center justify-between gap-3">
                <span className="font-black">Analizzati {batchProgress.done} di {batchProgress.total}</span>
                {batchProgress.running && <Loader2 className="w-4 h-4 animate-spin" />}
              </div>
              {batchProgress.currentName && <p className="mt-1 text-[11px] text-cyan-200">In corso: {batchProgress.currentName}</p>}
            </div>
          )}

          <div className="rounded-lg border border-slate-800 overflow-hidden">
            <div className="grid grid-cols-[28px_1fr_90px_100px] gap-2 bg-slate-950 px-2 py-2 text-[10px] font-black uppercase text-slate-500">
              <input
                type="checkbox"
                checked={documentiGiornata.length > 0 && selectedDocIds.size === documentiGiornata.length}
                onChange={(e) => setAllDocSelection(e.target.checked)}
                aria-label="Seleziona tutti i documenti"
              />
              <span>Documento</span>
              <span>Stato</span>
              <span>Risultato</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800">
              {documentiGiornata.map((doc) => {
                const result = documentResult(doc);
                return (
                  <label key={doc.id} className="grid grid-cols-[28px_1fr_90px_100px] gap-2 px-2 py-2 text-[10px] bg-slate-950/60 hover:bg-slate-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedDocIds.has(doc.id)}
                      onChange={() => toggleDocSelection(doc.id)}
                      disabled={busy === "batch"}
                      aria-label={`Seleziona ${doc.nome_file || doc.tipo}`}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-slate-200 font-bold">{doc.nome_file || doc.tipo}</span>
                      {doc.error_message && <span className="block truncate text-amber-300 mt-0.5">{doc.error_message}</span>}
                    </span>
                    <span className="font-black uppercase text-slate-400">{doc.stato}</span>
                    <span className={`font-black ${
                      result.status === "OK" ? "text-emerald-300" :
                      result.status === "fallito" ? "text-rose-300" :
                      "text-amber-300"
                    }`} title={result.message}>
                      {result.status}
                    </span>
                  </label>
                );
              })}
              {documentiGiornata.length === 0 && (
                <div className="px-3 py-6 text-center text-xs text-slate-500">Carica uno o piu documenti per iniziare il batch.</div>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Il batch invia un solo documento alla volta a Gemini; se un documento fallisce resta in lista e puoi riprovarlo.
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-black uppercase tracking-wide flex items-center gap-2"><Route className="w-4 h-4 text-emerald-400" /> Generazione giri</h3>
          <button onClick={generateGiri} disabled={busy === "genera"} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-black disabled:opacity-60">
            {busy === "genera" ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPinned className="w-4 h-4" />}
            Genera giri AI
          </button>
          <p className="text-[11px] text-slate-500">Input: consegne validate, autisti attivi, colli, peso, priorità e comuni.</p>
        </div>
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wide flex items-center gap-2"><PackageCheck className="w-4 h-4 text-orange-400" /> Consegne da validare</h3>
          {loading && <Loader2 className="w-4 h-4 animate-spin text-slate-500" />}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1250px] text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
              <tr>
                {["Stato", "DDT", "Data", "Mittente", "Cliente", "Indirizzo", "Comune", "Telefono", "Colli", "Peso", "UDS", "Articoli", "Conf.", "Azioni"].map((h) => <th key={h} className="px-3 py-3 text-left font-black">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {consegneDaValidare.map((c) => {
                const data = getEdit(c);
                const conf = c.ai_fields || {};
                return (
                  <tr key={c.id} className="hover:bg-slate-950/60 align-top">
                    <td className="px-3 py-3"><span className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700 font-black text-[10px]">{c.validation_status || "da_validare"}</span></td>
                    <td className="px-3 py-3"><input value={data.doc_numero || ""} onChange={(e) => updateEdit(c.id, "doc_numero", e.target.value)} className="w-28 bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono" /></td>
                    <td className="px-3 py-3"><input value={data.doc_data || ""} onChange={(e) => updateEdit(c.id, "doc_data", e.target.value)} className="w-28 bg-slate-950 border border-slate-700 rounded px-2 py-1" /></td>
                    <td className="px-3 py-3"><input value={data.mittente || ""} onChange={(e) => updateEdit(c.id, "mittente", e.target.value)} className="w-40 bg-slate-950 border border-slate-700 rounded px-2 py-1" /></td>
                    <td className="px-3 py-3"><input value={data.dest_ragione_sociale || ""} onChange={(e) => updateEdit(c.id, "dest_ragione_sociale", e.target.value)} className="w-44 bg-slate-950 border border-slate-700 rounded px-2 py-1 font-bold text-white" /></td>
                    <td className="px-3 py-3"><input value={data.dest_via || ""} onChange={(e) => updateEdit(c.id, "dest_via", e.target.value)} className="w-56 bg-slate-950 border border-slate-700 rounded px-2 py-1" /></td>
                    <td className="px-3 py-3"><input value={data.dest_comune || ""} onChange={(e) => updateEdit(c.id, "dest_comune", e.target.value)} className="w-36 bg-slate-950 border border-slate-700 rounded px-2 py-1" /></td>
                    <td className="px-3 py-3"><input value={data.dest_telefono || ""} onChange={(e) => updateEdit(c.id, "dest_telefono", e.target.value)} className="w-32 bg-slate-950 border border-slate-700 rounded px-2 py-1" /></td>
                    <td className="px-3 py-3"><input type="number" value={data.colli ?? ""} onChange={(e) => updateEdit(c.id, "colli", e.target.value ? Number(e.target.value) : null)} className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-1" /></td>
                    <td className="px-3 py-3"><input type="number" value={data.peso_kg ?? ""} onChange={(e) => updateEdit(c.id, "peso_kg", e.target.value ? Number(e.target.value) : null)} className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-1" /></td>
                    <td className="px-3 py-3 text-slate-300 max-w-40 truncate">{(c.codici_uds || []).join(", ") || "n.d."}</td>
                    <td className="px-3 py-3 text-slate-300 max-w-56 truncate" title={JSON.stringify(c.articoli || [])}>{(c.articoli || []).length ? `${(c.articoli || []).length} righe` : "n.d."}</td>
                    <td className="px-3 py-3 text-slate-400">
                      Score {confidenceLabel(confidenceScore(conf))}<br />
                      DDT {confidenceLabel((conf as any).doc_numero?.confidence)}<br />
                      Colli {confidenceLabel((conf as any).colli?.confidence)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex gap-2">
                        <button onClick={() => saveConsegna(c, false)} disabled={busy === c.id} className="p-2 rounded bg-slate-800 border border-slate-700 text-slate-200 hover:text-white" title="Salva correzioni"><Save className="w-4 h-4" /></button>
                        <button onClick={() => saveConsegna(c, true)} disabled={busy === c.id} className="p-2 rounded bg-emerald-500 text-slate-950" title="Approva"><Check className="w-4 h-4" /></button>
                        <button onClick={() => scartaConsegna(c)} disabled={busy === c.id} className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:text-white" title="Scarta documento"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && consegneDaValidare.length === 0 && (
                <tr><td colSpan={14} className="px-4 py-10 text-center text-slate-500">Nessuna consegna da validare per la giornata selezionata.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {latestProposal && (
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-black uppercase tracking-wide flex items-center gap-2"><Route className="w-4 h-4 text-emerald-400" /> Ultima proposta giri</h3>
            <button onClick={() => approveProposal(latestProposal.id)} disabled={busy === "approva-proposta" || latestProposal.stato === "approvata"} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-black disabled:opacity-60">
              <Check className="w-4 h-4" />
              Approva e assegna
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {(latestProposal.output_json?.giri || []).map((g: any) => (
              <div key={g.nome} className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="font-black text-white">{g.nome} - {g.autista_nome}</div>
                <div className="text-[11px] text-slate-400 mt-1">{g.stops.length} stop, {g.numero_colli} colli, comuni: {g.comuni_coperti.join(", ") || "n.d."}</div>
                {g.alert?.length > 0 && <div className="text-[11px] text-amber-300 mt-2">{g.alert.join(" ")}</div>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
