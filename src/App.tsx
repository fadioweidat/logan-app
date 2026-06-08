import React, { useEffect, useState } from "react";
import { 
  Truck, 
  Sparkles, 
  AlertCircle, 
  ChevronRight, 
  HelpCircle,
  TrendingUp,
  Package,
  X,
  Plus,
  Lock,
  User,
  Mail,
  Shield,
  LogOut,
  MapPin,
  Calendar,
  Activity,
  Search,
  CheckCircle,
  Clock,
  Briefcase,
  FileText,
  QrCode,
  Smartphone,
  Send,
  MessageCircle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ConsegnaRecord, UserSession } from "./types";
import { ActiveScanner } from "./components/ActiveScanner";
import { DeliveryCard } from "./components/DeliveryCard";
import { DeliveryList } from "./components/DeliveryList";
import { LoadingOverlay } from "./components/LoadingOverlay";
import { GiroManager } from "./components/GiroManager";
import { OfficeReports } from "./components/OfficeReports";
import { AdminDashboard } from "./components/AdminDashboard";

export default function App() {
  // Session details
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  
  // App operational state
  const [activeRoleTab, setActiveRoleTab] = useState<"autista" | "ufficio">("autista");
  const [driverSubTab, setDriverSubTab] = useState<"list" | "scan" | "giro">("list");
  const [adminSubTab, setAdminSubTab] = useState<"scans" | "reports">("scans");
  const [activeGiroForDriver, setActiveGiroForDriver] = useState<any | null>(null);
  const [showPhoneQrModal, setShowPhoneQrModal] = useState(false);
  const [qrErrorCount, setQrErrorCount] = useState(0);

  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "https://ais-pre-lbxxepxrxlvdi7mg7zvao7-50592675349.europe-west2.run.app";

  const [deliveries, setDeliveries] = useState<ConsegnaRecord[]>([]);
  const [activeSelection, setActiveSelection] = useState<ConsegnaRecord | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [testSampleId, setTestSampleId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Login inputs Autista
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");

  // Login inputs Ufficio
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Ufficio view search query
  const [adminSearch, setAdminSearch] = useState("");

  const checkActiveGiro = async (autistaId: string) => {
    try {
      const res = await fetch(`/api/giri/attivo?autistaId=${autistaId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveGiroForDriver(data || null);
      }
    } catch {
      setActiveGiroForDriver(null);
    }
  };

  // Initialize and check persistent session
  useEffect(() => {
    const saved = localStorage.getItem("user_session");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setCurrentUser(parsed);
        if (parsed.role === "autista" && parsed.autistaId) {
          checkActiveGiro(parsed.autistaId);
        }
      } catch (e) {
        localStorage.removeItem("user_session");
      }
    }
    fetchDeliveries();
  }, []);

  const fetchDeliveries = async () => {
    try {
      const response = await fetch("/api/consegne");
      if (response.ok) {
        const data = await response.json();
        const list = Array.isArray(data) ? data : [];
        console.log("Consegne caricate:", list.length);
        setErrorMsg(null);
        setDeliveries(list);
        return list;
      } else {
        const errJson = await response.json();
        setErrorMsg(errJson.error || "Impossibile comunicare con il database.");
      }
    } catch (err: any) {
      console.error("Failed to fetch deliveries queue:", err);
      setErrorMsg("Errore di connessione al server.");
    }
    return [];
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setErrorMsg(null);

    try {
      const body = activeRoleTab === "autista" 
        ? { role: "autista", username, pin } 
        : { role: "ufficio", email, password };

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || "Impossibile completare l'autenticazione.");
      }

      // Save user session
      const parsedSession: UserSession = json;
      localStorage.setItem("user_session", JSON.stringify(parsedSession));
      setCurrentUser(parsedSession);
      triggerToast(`Benvenuto, ${parsedSession.nome}!`);
      
      if (parsedSession.role === "autista" && parsedSession.autistaId) {
        await checkActiveGiro(parsedSession.autistaId);
      }
      
      // Cleanup inputs
      setUsername("");
      setPin("");
      setEmail("");
      setPassword("");
    } catch (err: any) {
      console.error("Auth submit error:", err);
      setErrorMsg(err.message || "Errore di login");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("user_session");
    setCurrentUser(null);
    setActiveSelection(null);
    triggerToast("Logout effettuato!");
  };

  const handleScanStart = (sampleId: string | null) => {
    setIsLoading(true);
    setTestSampleId(sampleId);
    setErrorMsg(null);
  };

  const handleScanSuccess = (newRecord: ConsegnaRecord) => {
    setIsLoading(false);
    setTestSampleId(null);
    setDeliveries((prev) => [newRecord, ...prev]);
    setDriverSubTab("list");
    triggerToast("Consegna salvata con successo");
  };

  const handleScanFailure = (errorText: string) => {
    setIsLoading(false);
    setTestSampleId(null);
    setErrorMsg(errorText);
  };

  const handleConfirm = async (
    id: string, 
    correctedCount: number, 
    modifiedAddress?: Partial<ConsegnaRecord>
  ) => {
    try {
      const response = await fetch(`/api/consegne/${id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          count: correctedCount,
          ...modifiedAddress
        }),
      });

      if (!response.ok) {
        const json = await response.json();
        throw new Error(json.error || "Impossibile confermare la bolla.");
      }

      const updated = await response.json();
      triggerToast("Consegna salvata con successo");
      setDeliveries((prev) => prev.map((item) => item.id === id ? updated : item));
      await fetchDeliveries();
      setDriverSubTab("list");
      setActiveSelection(null);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Errore durante il salvataggio.");
    }
  };

  const handleDeleteDelivery = async (id: string) => {
    try {
      const response = await fetch(`/api/consegne/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const json = await response.json();
        throw new Error(json.error || "Impossibile eliminare la bolla.");
      }

      await fetchDeliveries();
      setActiveSelection(null);
      triggerToast("Bolla eliminata con successo!");
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Errore durante l'eliminazione.");
    }
  };

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(null);
    }, 3000);
  };

  // Filter deliveries for office admin view
  const filteredDeliveries = deliveries.filter(d => {
    if (!adminSearch) return true;
    const query = adminSearch.toLowerCase();
    return (
      (d.dest_ragione_sociale && d.dest_ragione_sociale.toLowerCase().includes(query)) ||
      (d.dest_via && d.dest_via.toLowerCase().includes(query)) ||
      (d.dest_comune && d.dest_comune.toLowerCase().includes(query)) ||
      (d.doc_numero && d.doc_numero.toLowerCase().includes(query)) ||
      (d.vettore && d.vettore.toLowerCase().includes(query))
    );
  });

  if (errorMsg && errorMsg.includes("Database non raggiungibile")) {
    return (
      <div className="min-h-screen w-full bg-slate-100 flex items-center justify-center font-sans antialiased p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 shadow-2xl rounded-[2.5rem] p-8 text-center select-none">
          <div className="flex flex-col items-center mb-6">
            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center shadow-lg mb-4">
              <AlertCircle className="w-8 h-8 animate-bounce" />
            </div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Accesso Disattivato</h2>
            <p className="text-xs text-rose-600/90 font-bold mt-2 leading-relaxed">
              Database non raggiungibile. Controllare connessione o configurazione Supabase.
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left text-xs text-slate-600 space-y-2">
            <p className="font-semibold text-slate-800">Dettagli Tecnici:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>L'applicazione è configurata in **Strict Production Mode**.</li>
              <li>Il database Supabase non è raggiungibile o non risponde al DNS.</li>
              <li>Il salvataggio in Fallback Locale è disattivato per motivi di sicurezza dei dati.</li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => fetchDeliveries()}
            className="mt-6 w-full py-3.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider rounded-2xl transition-all cursor-pointer shadow-lg shadow-slate-900/10 active:scale-95"
          >
            Riprova Connessione
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-slate-100 flex items-center justify-center font-sans antialiased py-0 sm:py-8">
      
      {/* Toast Message banner */}
      <AnimatePresence>
        {toastMsg && (
          <div className="fixed top-5 z-50 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-800 text-white font-extrabold text-xs px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-2 select-none">
            <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {!currentUser ? (
          
          // --- AUTHENTICATION LOGIN PORTAL (ROLE SWITCH INTERFACES) ---
          <motion.div
            key="login-portal"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="w-full max-w-md bg-white border border-slate-200 shadow-2xl rounded-[2.5rem] p-6 text-center select-none"
          >
            {/* Header identity */}
            <div className="flex flex-col items-center mb-6">
              <div className="w-14 h-14 bg-slate-900 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-slate-900/15 mb-3">
                <Truck className="w-7 h-7 text-orange-400 animate-pulse" />
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">App Corrieri Logan</h2>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Gestione logistica intelligente, fotocamere assistite e notifiche automatizzate.
              </p>
            </div>

            {/* Prova su telefono badge */}
            <button
              type="button"
              onClick={() => setShowPhoneQrModal(true)}
              className="mb-6 inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-black text-[11px] uppercase tracking-wider rounded-2xl shadow-md hover:shadow-lg transition-all cursor-pointer group active:scale-95"
            >
              <Smartphone className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" />
              <span>📱 Prova sul tuo Telefono / QR</span>
            </button>

            {/* Error alerts */}
            {errorMsg && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3.5 mb-5 text-left text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Role switch visual buttons */}
            <div className="grid grid-cols-2 bg-slate-100 p-1.5 rounded-2xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setActiveRoleTab("autista");
                  setErrorMsg(null);
                }}
                className={`py-2 px-4 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeRoleTab === "autista" 
                    ? "bg-white text-slate-900 shadow" 
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                🚚 Autista (Mobile)
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveRoleTab("ufficio");
                  setErrorMsg(null);
                }}
                className={`py-2 px-4 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  activeRoleTab === "ufficio" 
                    ? "bg-white text-slate-900 shadow shrink-0" 
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                🏢 Ufficio (Desktop)
              </button>
            </div>

            {/* FORM */}
            <form onSubmit={handleLoginSubmit} className="space-y-4 text-left">
              {activeRoleTab === "autista" ? (
                <>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                      Username Autista
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Inserisci username"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                      Codice Personale PIN
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                      <input
                        type="tel"
                        maxLength={5}
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Cinque cifre (es: 12345)"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-3 text-xs font-bold tracking-widest text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="bg-orange-50 border border-orange-100 p-3 rounded-2xl text-[11px] text-orange-800">
                    💡 <strong>Credenziali Prova:</strong> Username: <span className="font-bold underline">fadi</span> | PIN: <span className="font-bold underline">12345</span>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                      Email Amministratore
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@logistica.it"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                      Password di Accesso
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="bg-amber-50 border border-amber-100 p-3 rounded-2xl text-[11px] text-amber-800">
                    🔑 <strong>Credenziali Prova:</strong> Email: <span className="font-bold underline text-slate-800">fenice@logistica.it</span> | PWD: <span className="font-bold text-slate-800 underline">fenice123</span>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-4 bg-slate-900 text-white rounded-2xl font-black text-sm hover:bg-slate-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer pt-3.5 shadow-lg shadow-slate-900/10"
              >
                {authLoading ? "Verifica credenziali..." : "Accedi alla piattaforma"}
              </button>
            </form>
          </motion.div>

        ) : currentUser.role === "autista" ? (
          
          // --- ROLE 1: AUTISTA WORKSPACE (MOBILE PHONE LAYOUT EMULATOR) ---
          <motion.div
            key="autista-role"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="w-full max-w-md h-[100dvh] sm:h-[850px] bg-slate-50 sm:rounded-[3rem] sm:border-8 sm:border-slate-800 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)] relative overflow-hidden flex flex-col justify-between"
          >
            {/* Phone Speaker & Notch representation on desktop for extreme polish */}
            <div className="hidden sm:block absolute top-0 left-12 right-12 h-6 bg-slate-800 rounded-b-3xl z-40 flex items-center justify-center">
              <div className="w-12 h-1 bg-slate-900 rounded-full mb-1" />
            </div>

            {/* --- Driver Header --- */}
            <header className="bg-slate-900 text-white pt-8 pb-5 px-6 rounded-b-[2rem] shadow-md relative z-10 select-none">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 bg-orange-500 rounded-xl">
                    <Truck className="w-5 h-5 text-white animate-pulse" />
                  </div>
                  <div className="text-left">
                    <h1 className="text-base font-black tracking-tight leading-none">
                      {currentUser.nome}
                    </h1>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 inline-block">
                      🚚 Autista Attivo • {activeGiroForDriver ? "Giro in Corso" : "Nessun Giro Aperto"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Smartphone QR trigger */}
                  <button
                    onClick={() => setShowPhoneQrModal(true)}
                    className="p-2 bg-slate-800 hover:bg-slate-700 text-orange-400 hover:text-orange-300 rounded-xl transition-all cursor-pointer flex items-center justify-center"
                    title="Prova su Telefono"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>

                  {/* Logout Trigger button */}
                  <button
                    onClick={handleLogout}
                    className="p-2 bg-slate-800 hover:bg-slate-700 active:bg-rose-950 text-slate-400 hover:text-white rounded-xl transition-colors cursor-pointer"
                    title="Logout"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </header>

            {/* --- Driver Main Body --- */}
            <main className="flex-1 min-h-0 py-5 px-4 pb-32 flex flex-col gap-5 overflow-y-auto overscroll-contain font-sans">
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-2.5 text-left relative">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1 pr-4">
                    <p className="text-xs text-rose-700/90 font-bold leading-relaxed">{errorMsg}</p>
                  </div>
                  <button onClick={() => setErrorMsg(null)} className="absolute top-2 right-2 text-rose-400">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STATES FOR THE SCOPE TRANSITION (SCANNER OR CARDS REVIEW) */}
              <AnimatePresence mode="wait">
                {driverSubTab !== "giro" ? (
                  activeSelection ? (
                    <motion.div
                      key="delivery-card-active"
                      initial={{ opacity: 0, x: 50 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -50 }}
                    >
                      <DeliveryCard
                        consegna={activeSelection}
                        onConfirm={handleConfirm}
                        onReset={() => {
                          setActiveSelection(null);
                          setErrorMsg(null);
                        }}
                        onDelete={handleDeleteDelivery}
                        autistaNome={currentUser?.nome}
                        triggerToast={triggerToast}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="scanner-dashboard-active"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-6"
                    >
                      {/* Active capture block */}
                      {driverSubTab === "scan" && !activeGiroForDriver && (
                        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 text-left shadow-sm">
                          <div className="flex items-start gap-3">
                            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                            <div className="space-y-3">
                              <div>
                                <h3 className="text-sm font-black text-amber-950 uppercase">Apri un giro prima di scansionare</h3>
                                <p className="text-xs text-amber-800 font-semibold mt-1">
                                  Ogni bolla deve essere collegata a targa, autista e giro operativo.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setDriverSubTab("giro")}
                                className="px-4 py-2.5 bg-slate-900 text-white rounded-2xl text-xs font-black"
                              >
                                Vuoi collegare questa bolla a un nuovo giro?
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {driverSubTab === "scan" && activeGiroForDriver && (
                        <ActiveScanner
                          onScanStart={handleScanStart}
                          onScanSuccess={handleScanSuccess}
                          onScanFailure={handleScanFailure}
                          autistaId={currentUser.autistaId}
                          autistaNome={currentUser.nome}
                        />
                      )}

                      {/* Association helper banner */}
                      {activeGiroForDriver && deliveries.some(d => d.stato === "confermata" && !d.giro_id) && (
                        <div className="bg-orange-950 text-white p-4 rounded-3xl text-left space-y-2.5 shadow-xl select-none">
                          <h4 className="text-xs font-black text-orange-400 uppercase tracking-tight">📦 Associa carichi al tuo viaggio attivo</h4>
                          <p className="text-[11px] text-slate-300 leading-snug">Rilevate bolle confermate pronte. Tecnicamente pronte per essere caricate sul mezzo:</p>
                          <div className="space-y-1.5 pt-1">
                            {deliveries.filter(d => d.stato === "confermata" && !d.giro_id).map(df => (
                              <button
                                key={df.id}
                                onClick={async () => {
                                  try {
                                    const res = await fetch(`/api/consegne/${df.id}/link-giro`, {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ giroId: activeGiroForDriver.id })
                                    });
                                    if (res.ok) {
                                      await fetchDeliveries();
                                      triggerToast(`Bolla N. ${df.doc_numero} associata!`);
                                      setDriverSubTab("giro");
                                    }
                                  } catch (er) { console.error(er); }
                                }}
                                className="w-full text-[10px] font-black uppercase text-left py-2 px-3 bg-slate-900 border border-slate-800 hover:border-orange-500/50 rounded-xl transition-all cursor-pointer flex justify-between items-center text-white"
                              >
                                <span className="truncate pr-2">📄 N. {df.doc_numero} {df.dest_ragione_sociale}</span>
                                <span className="text-orange-400 shrink-0">+ Associa</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Archives listed */}
                      <DeliveryList
                        consegne={deliveries}
                        onSelect={(item) => {
                          setActiveSelection(item);
                          setErrorMsg(null);
                        }}
                      />
                    </motion.div>
                  )
                ) : (
                  <motion.div
                    key="giro-sheet-manager"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <GiroManager
                      autistaId={currentUser.autistaId || ""}
                      autistaNome={currentUser.nome}
                      deliveries={deliveries}
                      onRefreshDeliveries={async () => {
                        const list = await fetchDeliveries();
                        if (currentUser.autistaId) {
                          await checkActiveGiro(currentUser.autistaId);
                        }
                        return list;
                      }}
                      triggerToast={triggerToast}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </main>

            {/* Loading Overlay */}
            {isLoading && (
              <LoadingOverlay 
                statusText={testSampleId ? `Collaudo: ${testSampleId.toUpperCase()}` : "Analisi Bolla..."}
                testSampleId={testSampleId}
              />
            )}

            <footer className="absolute bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-2.5 shadow-[0_-10px_30px_rgba(15,23,42,0.08)] sm:rounded-b-[2.5rem]">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSelection(null);
                    setDriverSubTab("list");
                  }}
                  className={`py-2.5 rounded-2xl text-[11px] font-black transition-all ${
                    driverSubTab === "list" && !activeSelection ? "bg-slate-900 text-white shadow" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Lista
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSelection(null);
                    setDriverSubTab("scan");
                  }}
                  className={`py-2.5 rounded-2xl text-[11px] font-black transition-all ${
                    driverSubTab === "scan" && !activeSelection ? "bg-orange-500 text-white shadow" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Scanner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSelection(null);
                    setDriverSubTab("giro");
                    if (currentUser.autistaId) {
                      checkActiveGiro(currentUser.autistaId);
                    }
                  }}
                  className={`py-2.5 rounded-2xl text-[11px] font-black transition-all ${
                    driverSubTab === "giro" ? "bg-slate-900 text-white shadow" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Giro
                </button>
              </div>
            </footer>
          </motion.div>

        ) : (
          
          // --- ROLE 2: UFFICIO ADMINISTRATIVE SYSTEM (DESKTOP GRID WORKSPACE) ---
          <motion.div
            key="ufficio-role"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-7xl mx-auto bg-slate-900 border border-slate-800 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col min-h-[780px]"
          >
            {/* Header console bar */}
            <header className="bg-slate-950 border-b border-slate-800/80 px-6 py-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-500/10 rounded-xl border border-orange-500/20">
                  <Briefcase className="w-6 h-6 text-orange-400" />
                </div>
                <div>
                  <h1 className="text-lg font-black text-white tracking-tight leading-none">Console Logan Amministratore</h1>
                  <p className="text-xs text-slate-400 mt-1">
                    Logistica Backoffice Amministrativo • Operatore: {currentUser.nome}
                  </p>
                </div>
              </div>

              {/* Status indicator + Global Logout */}
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setShowPhoneQrModal(true)}
                  className="py-2.5 px-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-orange-500/10 active:scale-95"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>Prova su Telefono (QR)</span>
                </button>

                <div className="hidden md:flex items-center gap-2 bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800">
                  <div className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-[10px] font-black tracking-wider uppercase text-green-400">Database connesso</span>
                </div>
                
                <button
                  onClick={handleLogout}
                  className="py-2.5 px-4 bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Esci Console
                </button>
              </div>
            </header>

            {/* Sub Tabs controller selection */}
            <div className="bg-slate-950 px-6 py-3 border-b border-slate-850 flex items-center gap-4 select-none">
              <button
                type="button"
                onClick={() => setAdminSubTab("scans")}
                className={`py-2 px-4 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer ${
                  adminSubTab === "scans" 
                    ? "bg-slate-900 border border-slate-800 text-white" 
                    : "text-slate-400 hover:text-white"
                }`}
              >
                📊 Bacheca Scanner DDT
              </button>
              
              <button
                type="button"
                onClick={() => setAdminSubTab("reports")}
                className={`py-2 px-4 rounded-xl text-xs font-black tracking-wide transition-all cursor-pointer ${
                  adminSubTab === "reports" 
                    ? "bg-slate-900 border border-slate-800 text-white" 
                    : "text-slate-400 hover:text-white"
                }`}
              >
                📈 Reportistica & Incidenti (KPI)
              </button>
            </div>

            <AnimatePresence mode="wait">
              {adminSubTab === "scans" ? (
                <motion.div
                  key="admin-scans-panel"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex flex-col font-sans"
                >
                  <AdminDashboard
                    deliveries={deliveries}
                    adminSearch={adminSearch}
                    onAdminSearchChange={setAdminSearch}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="admin-reports-panel"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 p-6"
                >
                  <OfficeReports onBackToQueue={() => setAdminSubTab("scans")} />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

        )}
      </AnimatePresence>

      {/* Phone QR Testing Modal */}
      <AnimatePresence>
        {showPhoneQrModal && (
          <motion.div
            key="phone-qr-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-slate-900 border border-slate-800 text-white max-w-md w-full rounded-3xl overflow-hidden p-6 shadow-2xl relative text-left"
            >
              <button
                onClick={() => setShowPhoneQrModal(false)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white bg-slate-800/50 hover:bg-slate-800 rounded-full transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 mb-4 select-none">
                <div className="p-2.5 bg-orange-500/10 rounded-2xl border border-orange-500/20 text-orange-400">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white leading-tight">📱 Prova sul tuo Telefono</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Scansiona il QR Code per accedere da smartphone</p>
                </div>
              </div>

              {/* QR Code Container */}
              <div className="bg-white p-4 rounded-2xl flex flex-col items-center justify-center relative shadow-inner mb-5">
                <div className="absolute top-2 left-2 bg-orange-500 text-white font-extrabold text-[8px] px-2 py-0.5 rounded uppercase tracking-wider select-none animate-pulse">
                  Pronto per la Scansione
                </div>
                <img
                  src={
                    qrErrorCount === 0
                      ? `https://chart.googleapis.com/chart?cht=qr&chs=250x250&chl=${encodeURIComponent(currentOrigin)}`
                      : qrErrorCount === 1
                      ? `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(currentOrigin)}`
                      : `https://quickchart.io/chart?cht=qr&chs=250x250&chl=${encodeURIComponent(currentOrigin)}`
                  }
                  onError={() => setQrErrorCount((prev) => prev + 1)}
                  alt="QR Code Prova"
                  className="w-44 h-44 select-none pointer-events-none"
                  referrerPolicy="no-referrer"
                />
                <span className="text-[10px] text-slate-500 font-bold bg-slate-100 py-1 px-4 rounded-full mt-2 select-all break-all text-center w-full max-w-[280px] truncate">
                  {currentOrigin}
                </span>
              </div>

              {/* Instructions */}
              <div className="space-y-4">
                <div className="text-xs text-slate-300 leading-relaxed bg-slate-950 p-4 rounded-2xl border border-slate-800">
                  <h4 className="text-xs font-black text-orange-400 uppercase tracking-tight mb-2">🚀 Come procedere:</h4>
                  <ul className="space-y-2 list-decimal list-inside text-slate-300 text-[11px]">
                    <li>Inquadra il QR Code con la <strong>fotocamera</strong> del cellulare.</li>
                    <li>Fai tap sul link per aprire l'applicazione nel browser mobile.</li>
                    <li>Scegli l'accesso come <strong className="text-orange-400">Autista (Mobile)</strong> usando:
                      <div className="mt-1 pl-4 border-l border-orange-500/30 text-slate-400">
                        • Username: <code className="bg-slate-900 px-1 py-0.5 rounded text-white font-black">fadi</code><br/>
                        • PIN: <code className="bg-slate-900 px-1 py-0.5 rounded text-white font-black">12345</code>
                      </div>
                    </li>
                    <li>Divertiti a fare foto e testare lo <strong>Scanner con Intelligenza Artificiale</strong> direttamente con la fotocamera del tuo cellulare reale!</li>
                  </ul>
                </div>

                {/* Send via WhatsApp quick button */}
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Ciao! Ecco il link per provare l'applicazione DDT Logistica con Scanner AI sul tuo telefono: ${currentOrigin}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs font-black transition-all text-center flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer"
                >
                  <MessageCircle className="w-5 h-5 shrink-0" />
                  <span>Invia su WhatsApp 💬</span>
                </a>

                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setShowPhoneQrModal(false);
                      setQrErrorCount(0); // Reset error count on close
                    }}
                    className="flex-1 py-3 bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 rounded-xl text-xs font-black transition-all cursor-pointer text-center"
                  >
                    Chiudi Finestra
                  </button>
                  <a
                    href={currentOrigin}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-black transition-all text-center flex items-center justify-center gap-1"
                  >
                    Apri Link ↗
                  </a>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
