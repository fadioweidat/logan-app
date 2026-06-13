import React, { useState, useMemo } from "react";
import { Calendar, Download, FileText, Search, Truck, User, CalendarDays, CalendarRange, ListTree, CheckCircle, AlertOctagon, Info, Share2, Printer } from "lucide-react";
import { safeColli, colliForSum } from "../lib/colli";

const TECH_ID = /^(driver[-_]|user[-_]|autista[-_]?\d|[a-f0-9]{8}-)/i;

function resolveAutistaName(autistaId: string | null | undefined, candidate: string | null | undefined, autistiList: any[]): string {
  if (autistaId) {
    const found = autistiList.find(a => a.id === autistaId || a.username === autistaId || a.nome === autistaId);
    if (found?.nome) return found.nome;
  }
  if (candidate && !TECH_ID.test(candidate)) return candidate;
  return "Autista N.D.";
}

function resolveGiroName(giro: any): string {
  if (!giro) return "Nessuno";
  const parts = [giro.giro_principale, giro.giro_secondario].filter(Boolean);
  if (parts.length) return parts.join(" / ");
  if (giro.nome && !TECH_ID.test(giro.nome)) return giro.nome;
  if (giro.descrizione && !TECH_ID.test(giro.descrizione)) return giro.descrizione;
  const date = giro.data_giro || (giro.created_at ? giro.created_at.slice(0, 10) : null);
  const label = date ? `Giro ${date}` : "Giro operativo";
  return label;
}

function isClosedDelivery(c: any) {
  return c.stato === "consegnata" || c.stato === "confermata" || c.stato === "anomalia";
}

function isAnomalia(c: any) {
  return c.stato === "anomalia" || c.esito === "non_consegnato" || c.esito === "parziale";
}

function getWeekNumber(d: Date) {
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

function getWeekString(dateStr: string) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-W${getWeekNumber(d).toString().padStart(2, '0')}`;
}

function safeNum(val: any): number {
  const n = Number(val);
  return isNaN(n) || !isFinite(n) ? 0 : n;
}

function hoursDiff(startIso: string | null | undefined, endIso: string | null | undefined): number {
  if (!startIso || !endIso) return 0;
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (isNaN(s) || isNaN(e)) return 0;
  return Math.max(0, (e - s) / 3600000);
}

export function AdminReports({ payload }: { payload: any }) {
  const [tab, setTab] = useState<"daily" | "weekly" | "monthly">("daily");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };
  
  const todayDate = new Date().toISOString().split("T")[0];
  const currentMonth = todayDate.slice(0, 7);
  const currentWeek = getWeekString(todayDate) || "";

  const [dateDaily, setDateDaily] = useState(todayDate);
  const [dateWeekly, setDateWeekly] = useState(currentWeek);
  const [dateMonthly, setDateMonthly] = useState(currentMonth);

  const report = payload || { consegne: [], giri: [], rifornimenti: [], anomalie: [], autisti: [], veicoli: [], guasti: [] };

  // Generate WhatsApp summary — opens wa.me and copies to clipboard as fallback
  const openWhatsApp = (text: string) => {
    // Copy to clipboard silently as fallback
    navigator.clipboard.writeText(text).catch(() => {});
    // Open WhatsApp Web / WhatsApp with pre-filled message
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    showToast("✅ Apertura WhatsApp...");
  };

  const handlePrint = () => {
    window.print();
  };

  const downloadCsv = (filename: string, headers: string[], rows: any[][]) => {
    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(","), ...rows.map(e => e.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- DAILY LOGIC ---
  const dailyData = useMemo(() => {
    const giri = report.giri.filter((g: any) => g.data_giro === dateDaily || (g.created_at && g.created_at.slice(0, 10) === dateDaily));
    const giriIds = giri.map((g: any) => g.id);
    const consegne = report.consegne.filter((c: any) => giriIds.includes(c.giro_id) || (c.data_consegna && c.data_consegna.slice(0, 10) === dateDaily));
    const guasti = report.guasti.filter((g: any) => g.created_at && g.created_at.slice(0, 10) === dateDaily);
    const rifornimenti = report.rifornimenti.filter((r: any) => giriIds.includes(r.giro_id) || (r.created_at && r.created_at.slice(0, 10) === dateDaily));
    const anomalie = report.anomalie.filter((a: any) => consegne.some((c: any) => c.id === a.consegna_id));

    const closedConsegne = consegne.filter(isClosedDelivery);
    const consegnati = closedConsegne.filter((c: any) => (c.esito || "consegnato") === "consegnato" && c.tipo_stop !== "pickup").length;
    const ritiriEffettuati = closedConsegne.filter((c: any) => (c.esito || "consegnato") === "consegnato" && c.tipo_stop === "pickup").length;
    const mancati = closedConsegne.filter((c: any) => c.esito === "non_consegnato" && c.tipo_stop !== "pickup").length;
    const ritiriMancati = closedConsegne.filter((c: any) => c.esito === "non_consegnato" && c.tipo_stop === "pickup").length;
    const parziali = closedConsegne.filter((c: any) => c.esito === "parziale" && c.tipo_stop !== "pickup").length;
    const ritiriParziali = closedConsegne.filter((c: any) => c.esito === "parziale" && c.tipo_stop === "pickup").length;
    
    const colli = consegne.reduce((sum: number, c: any) => sum + safeColli(c.colli), 0);
    const colliConsegnati = closedConsegne.reduce((sum: number, c: any) => {
      if (c.esito === "non_consegnato") return sum;
      if (c.esito === "parziale") return sum + colliForSum(c.colli_consegnati);
      return sum + colliForSum(c.colli);
    }, 0);

    const giriWithGps = giri.filter((g: any) => g.km_finali != null && g.km_iniziali != null);
    const kmReali = giriWithGps.length > 0
      ? giriWithGps.reduce((sum: number, g: any) => sum + (g.km_finali - g.km_iniziali), 0)
      : null;
    
    const giriWithRoute = giri.filter((g: any) => g.km_route != null);
    const kmStimati = giriWithRoute.length > 0
      ? giriWithRoute.reduce((sum: number, g: any) => sum + safeNum(g.km_route), 0)
      : null;

    const diffKm = (kmReali != null && kmStimati != null) ? kmReali - kmStimati : null;
    const colliMancanti = colli - colliConsegnati;

    const totaleCarburante = rifornimenti.reduce((sum: number, r: any) => sum + safeNum(r.importo), 0);
    const costoKm = (totaleCarburante > 0 && kmReali && kmReali > 0) ? totaleCarburante / kmReali : null;
    const costoDdt = (totaleCarburante > 0 && consegne.length > 0) ? totaleCarburante / consegne.length : null;

    const autistiAttivi = new Set(giri.map((g: any) => g.autista_id).filter(Boolean)).size;

    const autistiStats = giri.map((g: any) => {
      const gConsegne = consegne.filter((c: any) => c.giro_id === g.id);
      const gClosed = gConsegne.filter(isClosedDelivery);
      const gAnomalie = anomalie.filter((a: any) => gConsegne.some((c: any) => c.id === a.consegna_id));
      const gGuasti = guasti.filter((gu: any) => gu.veicolo_id === g.veicolo_id || gu.autista_id === g.autista_id);
      
      const km = (g.km_finali != null && g.km_iniziali != null) ? g.km_finali - g.km_iniziali : null;
      const colliAs = gConsegne.reduce((sum: number, c: any) => sum + safeColli(c.colli), 0);
      const colliCons = gClosed.reduce((sum: number, c: any) => sum + (c.esito !== "non_consegnato" ? (c.esito === "parziale" ? colliForSum(c.colli_consegnati) : colliForSum(c.colli)) : 0), 0);
      return {
        autista: resolveAutistaName(g.autista_id, g.autista_nome, report.autisti),
        targa: g.targa || "N.D.",
        giro_mattina: g.giro_principale || "N.D.",
        giro_pomeriggio: g.giro_secondario || "N.D.",
        ora_partenza: g.ora_partenza || g.ora_inizio || "N.D.",
        ora_fine: g.ora_fine || "N.D.",
        assegnati: gConsegne.length,
        consegnati: gClosed.filter((c: any) => (c.esito || "consegnato") === "consegnato").length,
        mancati: gClosed.filter((c: any) => c.esito === "non_consegnato").length,
        parziali: gClosed.filter((c: any) => c.esito === "parziale").length,
        colliAssegnati: colliAs,
        colliConsegnati: colliCons,
        colliMancanti: colliAs - colliCons,
        km,
        anomalie: gAnomalie.length,
        guasti: gGuasti.length,
        stato: g.stato
      };
    });

    return {
      date: dateDaily,
      autistiAttivi,
      giriAperti: giri.filter((g: any) => ["aperto", "in_corso"].includes(g.stato)).length,
      giriChiusi: giri.filter((g: any) => g.stato === "chiuso").length,
      ddtAssegnati: consegne.length,
      ddtConsegnati: consegnati,
      ddtMancati: mancati,
      ddtParziali: parziali,
      ritiriEffettuati,
      ritiriMancati,
      ritiriParziali,
      colliAssegnati: colli,
      colliConsegnati,
      colliMancanti,
      anomalieCount: anomalie.length,
      guastiCount: guasti.length,
      kmStimati,
      kmReali,
      diffKm,
      rifornimentiCount: rifornimenti.length,
      totaleCarburante,
      costoKm,
      costoDdt,
      fotoPod: closedConsegne.filter((c: any) => c.foto_consegna_url).length,
      autistiStats,
      topAutista: autistiStats.slice().sort((a,b) => b.assegnati - a.assegnati)[0]?.autista || "N.D.",
      topMezzo: autistiStats.slice().sort((a,b) => b.assegnati - a.assegnati)[0]?.targa || "N.D."
    };
  }, [report, dateDaily]);

  const waDaily = `REPORT GIORNALIERO ${dailyData.date.split("-").reverse().join("/")}
Autisti attivi: ${dailyData.autistiAttivi}
Giri completati: ${dailyData.giriChiusi}
DDT assegnati (totale stop): ${dailyData.ddtAssegnati}
Consegne OK: ${dailyData.ddtConsegnati}
Consegne Mancate: ${dailyData.ddtMancati}
Consegne Parziali: ${dailyData.ddtParziali}
Ritiri OK: ${dailyData.ritiriEffettuati}
Ritiri Mancati: ${dailyData.ritiriMancati}
Ritiri Parziali: ${dailyData.ritiriParziali}

Colli consegnati: ${dailyData.colliConsegnati}

KM GPS reali: ${dailyData.kmReali != null ? dailyData.kmReali.toFixed(1) + " km" : "N.D."}
Differenza KM: ${dailyData.diffKm != null ? (dailyData.diffKm > 0 ? "+" : "") + dailyData.diffKm.toFixed(1) + " km" : "N.D."}

Autista più attivo: ${dailyData.topAutista}
Mezzo più utilizzato: ${dailyData.topMezzo}
Guasti veicoli aperti: ${dailyData.guastiCount}
Anomalie: ${dailyData.anomalieCount}`;


  // --- WEEKLY LOGIC ---
  const weeklyData = useMemo(() => {
    const giri = report.giri.filter((g: any) => {
      const d = g.data_giro || (g.created_at && g.created_at.slice(0, 10));
      return d && getWeekString(d) === dateWeekly;
    });
    const giriIds = giri.map((g: any) => g.id);
    const consegne = report.consegne.filter((c: any) => giriIds.includes(c.giro_id));
    const closedConsegne = consegne.filter(isClosedDelivery);
    const guasti = report.guasti.filter((g: any) => g.created_at && getWeekString(g.created_at.slice(0, 10)) === dateWeekly);
    const rifornimenti = report.rifornimenti.filter((r: any) => giriIds.includes(r.giro_id));
    const anomalie = report.anomalie.filter((a: any) => consegne.some((c: any) => c.id === a.consegna_id));

    const autistiMap = new Map<string, any>();
    giri.forEach((g: any) => {
      const aName = resolveAutistaName(g.autista_id, g.autista_nome, report.autisti);
      if (!autistiMap.has(aName)) {
        autistiMap.set(aName, {
          autista: aName,
          giorniSet: new Set<string>(),
          giriFatti: 0,
          ddtTotali: 0,
          consegnati: 0,
          mancati: 0,
          parziali: 0,
          colli: 0,
          colliAssegnati: 0,
          kmTotali: 0,
          oreLavorate: 0,
          guasti: 0,
          anomalie: 0
        });
      }
      const st = autistiMap.get(aName);
      if (g.data_giro || g.created_at) st.giorniSet.add((g.data_giro || g.created_at).slice(0, 10));
      st.giriFatti += 1;
      st.kmTotali += (g.km_finali != null && g.km_iniziali != null ? g.km_finali - g.km_iniziali : 0);
      st.oreLavorate += hoursDiff(g.ora_partenza || g.ora_inizio, g.ora_fine);
    });

    consegne.forEach((c: any) => {
      const g = giri.find((gi: any) => gi.id === c.giro_id);
      if (!g) return;
      const aName = resolveAutistaName(g.autista_id, g.autista_nome, report.autisti);
      const st = autistiMap.get(aName);
      if (!st) return;
      st.ddtTotali += 1;
      st.colliAssegnati += safeColli(c.colli);
      if (isClosedDelivery(c)) {
        if ((c.esito || "consegnato") === "consegnato") st.consegnati += 1;
        if (c.esito === "non_consegnato") st.mancati += 1;
        if (c.esito === "parziale") st.parziali += 1;
        if (c.esito !== "non_consegnato") st.colli += (c.esito === "parziale" ? colliForSum(c.colli_consegnati) : colliForSum(c.colli));
      }
    });

    const autistiStats = Array.from(autistiMap.values()).map(st => {
      const gLav = st.giorniSet.size;
      return {
        ...st,
        giorniLavorati: gLav,
        mediaDdt: gLav > 0 ? (st.ddtTotali / gLav).toFixed(1) : "0.0",
        mediaKm: gLav > 0 ? (st.kmTotali / gLav).toFixed(1) : "0.0",
      };
    });

    const totKm = autistiStats.reduce((s, a) => s + a.kmTotali, 0);
    const kmStimati = giri.reduce((sum: number, g: any) => sum + safeNum(g.km_route), 0);
    const diffKm = totKm - kmStimati;

    const totaleRitiriEffettuatiW = closedConsegne.filter((c: any) => (c.esito || "consegnato") === "consegnato" && c.tipo_stop === "pickup").length;
    const totaleRitiriMancatiW = closedConsegne.filter((c: any) => c.esito === "non_consegnato" && c.tipo_stop === "pickup").length;
    const totaleRitiriParzialiW = closedConsegne.filter((c: any) => c.esito === "parziale" && c.tipo_stop === "pickup").length;
    const totaleConsegnatiSoloDelivery = closedConsegne.filter((c: any) => (c.esito || "consegnato") === "consegnato" && c.tipo_stop !== "pickup").length;
    const totaleMancatiSoloDelivery = closedConsegne.filter((c: any) => c.esito === "non_consegnato" && c.tipo_stop !== "pickup").length;
    const totaleParzialeSoloDelivery = closedConsegne.filter((c: any) => c.esito === "parziale" && c.tipo_stop !== "pickup").length;

    return {
      week: dateWeekly,
      totaleGiri: giri.length,
      totaleAutisti: autistiMap.size,
      totaleDdt: consegne.length,
      totaleConsegnati: totaleConsegnatiSoloDelivery,
      totaleMancati: totaleMancatiSoloDelivery,
      totaleParziali: totaleParzialeSoloDelivery,
      totaleRitiriEffettuati: totaleRitiriEffettuatiW,
      totaleRitiriMancati: totaleRitiriMancatiW,
      totaleRitiriParziali: totaleRitiriParzialiW,
      totaleColli: autistiStats.reduce((s, a) => s + a.colli, 0),
      totaleColliAssegnati: autistiStats.reduce((s, a) => s + a.colliAssegnati, 0),
      totaleKm: totKm,
      kmStimati,
      diffKm,
      totaleRifornimenti: rifornimenti.length,
      totaleAnomalie: anomalie.length,
      totaleGuasti: guasti.length,
      mediaConsegne: autistiMap.size ? Math.round(consegne.length / autistiMap.size) : 0,
      mediaKmGiro: giri.length ? (totKm / giri.length).toFixed(1) : 0,
      autistiStats
    };
  }, [report, dateWeekly]);

  const waWeekly = `REPORT SETTIMANALE ${weeklyData.week}
Totale Giri: ${weeklyData.totaleGiri}
Totale Autisti: ${weeklyData.totaleAutisti}
DDT Assegnati: ${weeklyData.totaleDdt}
Consegne OK: ${weeklyData.totaleConsegnati}
Consegne Mancate: ${weeklyData.totaleMancati}
Consegne Parziali: ${weeklyData.totaleParziali}
Ritiri OK: ${weeklyData.totaleRitiriEffettuati}
Ritiri Mancati: ${weeklyData.totaleRitiriMancati}
Ritiri Parziali: ${weeklyData.totaleRitiriParziali}
Km GPS reali: ${weeklyData.totaleKm.toFixed(1)} km
Differenza KM: ${(weeklyData.diffKm > 0 ? "+" : "") + weeklyData.diffKm.toFixed(1)} km
Media consegne x autista: ${weeklyData.mediaConsegne}

Autista più attivo: ${weeklyData.autistiStats.slice().sort((a,b) => b.giorniLavorati - a.giorniLavorati)[0]?.autista || "N.D."}
Mezzo più utilizzato: ${weeklyData.autistiStats.slice().sort((a,b) => b.giorniLavorati - a.giorniLavorati)[0]?.targa || "N.D."}
Guasti veicoli aperti: ${weeklyData.totaleGuasti}
Anomalie: ${weeklyData.totaleAnomalie}`;


  // --- MONTHLY LOGIC ---
  const monthlyData = useMemo(() => {
    const giri = report.giri.filter((g: any) => {
      const d = g.data_giro || (g.created_at && g.created_at.slice(0, 10));
      return d && d.slice(0, 7) === dateMonthly;
    });
    const giriIds = giri.map((g: any) => g.id);
    const consegne = report.consegne.filter((c: any) => giriIds.includes(c.giro_id));
    const closedConsegne = consegne.filter(isClosedDelivery);
    const guasti = report.guasti.filter((g: any) => g.created_at && g.created_at.slice(0, 7) === dateMonthly);
    const rifornimenti = report.rifornimenti.filter((r: any) => giriIds.includes(r.giro_id));
    const anomalie = report.anomalie.filter((a: any) => consegne.some((c: any) => c.id === a.consegna_id));

    const consegneDelivery = consegne.filter((c: any) => c.tipo_stop !== "pickup");
    const consegnati = closedConsegne.filter((c: any) => (c.esito || "consegnato") === "consegnato" && c.tipo_stop !== "pickup").length;
    const ritiriEffettuatiM = closedConsegne.filter((c: any) => (c.esito || "consegnato") === "consegnato" && c.tipo_stop === "pickup").length;
    const ritiriMancatiM = closedConsegne.filter((c: any) => c.esito === "non_consegnato" && c.tipo_stop === "pickup").length;
    const ritiriParzialiM = closedConsegne.filter((c: any) => c.esito === "parziale" && c.tipo_stop === "pickup").length;
    const totaleMancatiM = closedConsegne.filter((c: any) => c.esito === "non_consegnato" && c.tipo_stop !== "pickup").length;
    const totaleParzialiM = closedConsegne.filter((c: any) => c.esito === "parziale" && c.tipo_stop !== "pickup").length;
    const totKm = giri.reduce((sum: number, g: any) => sum + (g.km_finali != null && g.km_iniziali != null ? g.km_finali - g.km_iniziali : 0), 0);
    const perc = consegneDelivery.length ? Math.round((consegnati / consegneDelivery.length) * 100) : 0;

    const autistiMap = new Map<string, any>();
    const mezziMap = new Map<string, any>();
    const guastiMap = new Map<string, any>();

    giri.forEach((g: any) => {
      const aName = resolveAutistaName(g.autista_id, g.autista_nome, report.autisti);
      if (!autistiMap.has(aName)) autistiMap.set(aName, { name: aName, giorniSet: new Set(), ddt: 0, colli: 0, colliAssegnati: 0, km: 0 });
      const aObj = autistiMap.get(aName);
      if (g.data_giro || g.created_at) aObj.giorniSet.add((g.data_giro || g.created_at).slice(0, 10));
      aObj.km += (g.km_finali != null && g.km_iniziali != null ? g.km_finali - g.km_iniziali : 0);

      const targa = g.targa || "N.D.";
      if (!mezziMap.has(targa)) mezziMap.set(targa, { name: targa, giorniSet: new Set(), km: 0, ddt: 0 });
      const mObj = mezziMap.get(targa);
      if (g.data_giro || g.created_at) mObj.giorniSet.add((g.data_giro || g.created_at).slice(0, 10));
      mObj.km += (g.km_finali != null && g.km_iniziali != null ? g.km_finali - g.km_iniziali : 0);
    });

    consegne.forEach((c: any) => {
      const g = giri.find((gi: any) => gi.id === c.giro_id);
      if (!g) return;
      const aName = resolveAutistaName(g.autista_id, g.autista_nome, report.autisti);
      const aObj = autistiMap.get(aName);
      if (aObj) {
        aObj.ddt += 1;
        aObj.colliAssegnati += safeColli(c.colli);
        if (isClosedDelivery(c) && c.esito !== "non_consegnato") {
          aObj.colli += (c.esito === "parziale" ? colliForSum(c.colli_consegnati) : colliForSum(c.colli));
        }
      }
      const targa = g.targa || "N.D.";
      const mObj = mezziMap.get(targa);
      if (mObj) mObj.ddt += 1;
    });

    guasti.forEach((g: any) => {
      const targa = g.veicoli?.targa || g.targa || "N.D.";
      if (!guastiMap.has(targa)) guastiMap.set(targa, { name: targa, count: 0, lastDate: "", stato: "aperto" });
      const mObj = guastiMap.get(targa);
      mObj.count += 1;
      const dt = (g.data_guasto || g.created_at || "").slice(0, 10);
      if (dt > mObj.lastDate) {
        mObj.lastDate = dt;
        mObj.stato = g.stato || "aperto";
      }
    });

    const topAutisti = Array.from(autistiMap.values()).map(v => ({ ...v, giorni: v.giorniSet.size })).sort((a,b) => b.giorni - a.giorni).slice(0, 5);
    const topMezzi = Array.from(mezziMap.values()).map(v => ({ ...v, giorni: v.giorniSet.size })).sort((a,b) => b.giorni - a.giorni).slice(0, 5);
    const topGuasti = Array.from(guastiMap.values()).sort((a,b) => b.count - a.count).slice(0, 5);

    const colli = consegne.reduce((sum: number, c: any) => sum + safeColli(c.colli), 0);
    const colliConsegnati = closedConsegne.reduce((sum: number, c: any) => {
      if (c.esito === "non_consegnato") return sum;
      if (c.esito === "parziale") return sum + colliForSum(c.colli_consegnati);
      return sum + colliForSum(c.colli);
    }, 0);
    const colliMancanti = colli - colliConsegnati;

    const kmStimati = giri.reduce((sum: number, g: any) => sum + safeNum(g.km_route), 0);
    const diffKm = totKm - kmStimati;

    return {
      month: dateMonthly,
      totaleGiri: giri.length,
      totaleDdt: consegne.length,
      totaleConsegnati: consegnati,
      percConsegnati: perc,
      totaleMancati: totaleMancatiM,
      totaleParziali: totaleParzialiM,
      totaleRitiriEffettuati: ritiriEffettuatiM,
      totaleRitiriMancati: ritiriMancatiM,
      totaleRitiriParziali: ritiriParzialiM,
      totaleKm: totKm,
      totaleKmStimati: kmStimati,
      diffKm,
      colliAssegnati: colli,
      colliConsegnati,
      colliMancanti,
      totaleRifornimenti: rifornimenti.length,
      totaleAnomalie: anomalie.length,
      totaleGuasti: guasti.length,
      guastiAperti: guasti.filter((g: any) => g.stato !== "risolto").length,
      topAutisti,
      topMezzi,
      topGuasti
    };
  }, [report, dateMonthly]);

  const waMonthly = `REPORT MENSILE ${monthlyData.month}
Totale Giri: ${monthlyData.totaleGiri}
DDT Assegnati: ${monthlyData.totaleDdt}
Consegne OK: ${monthlyData.totaleConsegnati} (${monthlyData.percConsegnati}%)
Consegne Mancate: ${monthlyData.totaleMancati}
Consegne Parziali: ${monthlyData.totaleParziali}
Ritiri OK: ${monthlyData.totaleRitiriEffettuati}
Ritiri Mancati: ${monthlyData.totaleRitiriMancati}
Ritiri Parziali: ${monthlyData.totaleRitiriParziali}

Km GPS reali: ${monthlyData.totaleKm.toFixed(1)} km
Differenza KM: ${(monthlyData.diffKm > 0 ? "+" : "") + monthlyData.diffKm.toFixed(1)} km
Autista più attivo: ${monthlyData.topAutisti[0]?.name || "N.D."}
Mezzo più utilizzato: ${monthlyData.topMezzi[0]?.name || "N.D."}

Guasti veicoli aperti: ${monthlyData.guastiAperti}
Anomalie: ${monthlyData.totaleAnomalie}`;

  return (
    <div className="space-y-6 text-left">
      
      {/* HEADER TABS & ACTIONS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-950 p-4 border border-slate-800 rounded-2xl no-print">
        <div className="flex bg-slate-900 rounded-xl p-1 border border-slate-800 self-start">
          <button onClick={() => setTab("daily")} className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${tab === "daily" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "text-slate-400 hover:text-white hover:bg-slate-800"}`}>Giornaliero</button>
          <button onClick={() => setTab("weekly")} className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${tab === "weekly" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "text-slate-400 hover:text-white hover:bg-slate-800"}`}>Settimanale</button>
          <button onClick={() => setTab("monthly")} className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${tab === "monthly" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "text-slate-400 hover:text-white hover:bg-slate-800"}`}>Mensile</button>
        </div>
        
        <div className="flex items-center gap-2">
          {tab === "daily" && <input type="date" value={dateDaily} onChange={(e) => setDateDaily(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-orange-500" />}
          {tab === "weekly" && <input type="week" value={dateWeekly} onChange={(e) => setDateWeekly(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-orange-500" />}
          {tab === "monthly" && <input type="month" value={dateMonthly} onChange={(e) => setDateMonthly(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-orange-500" />}
          
          <div className="h-6 w-px bg-slate-800 mx-1"></div>

          <button onClick={() => {
            if (tab === "daily") {
              downloadCsv(`Report_Giornaliero_${dateDaily}.csv`, 
                ["Autista", "Targa", "Mattina", "Pomeriggio", "Partenza", "Fine", "DDT Assegnati", "Consegnati", "Mancati", "Parziali", "Colli", "Km", "Anomalie", "Guasti"],
                dailyData.autistiStats.map(s => [s.autista, s.targa, s.giro_mattina, s.giro_pomeriggio, s.ora_partenza, s.ora_fine, s.assegnati, s.consegnati, s.mancati, s.parziali, s.colli, s.km, s.anomalie, s.guasti])
              );
            } else if (tab === "weekly") {
              downloadCsv(`Report_Settimanale_${dateWeekly}.csv`,
                ["Autista", "Giorni Lavorati", "Giri Fatti", "DDT Totali", "Consegnati", "Mancati", "Parziali", "Colli", "Km Totali", "Anomalie", "Guasti"],
                weeklyData.autistiStats.map(s => [s.autista, s.giorniLavorati, s.giriFatti, s.ddtTotali, s.consegnati, s.mancati, s.parziali, s.colli, s.kmTotali.toFixed(1), s.anomalie, s.guasti])
              );
            } else {
              alert("Export tabellare disponibile solo per giornaliero e settimanale.");
            }
          }} className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl border border-slate-700 transition-colors" title="Esporta CSV">
            <Download className="w-4 h-4" />
          </button>
          <button onClick={handlePrint} className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl border border-slate-700 transition-colors" title="Stampa / Esporta PDF">
            <Printer className="w-4 h-4" />
          </button>
          <button onClick={() => openWhatsApp(tab === "daily" ? waDaily : tab === "weekly" ? waWeekly : waMonthly)} className="flex items-center gap-2 px-3 py-2 bg-[#25D366]/20 hover:bg-[#25D366]/30 text-[#25D366] font-bold text-xs rounded-xl border border-[#25D366]/30 transition-colors">
            <Share2 className="w-4 h-4" /> WhatsApp
          </button>
        </div>
      </div>

      {/* --- DAILY TAB CONTENT --- */}
      {tab === "daily" && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
            {[
              { l: "Autisti attivi", v: dailyData.autistiAttivi, t: "text-blue-400" },
              { l: "Giri (Aperti / Chiusi)", v: `${dailyData.giriAperti} / ${dailyData.giriChiusi}`, t: "text-slate-300" },
              { l: "DDT Assegnati", v: dailyData.ddtAssegnati, t: "text-white" },
              { l: "Consegne OK", v: dailyData.ddtConsegnati, t: "text-emerald-400" },
              { l: "Consegne Manc. / Parz.", v: `${dailyData.ddtMancati} / ${dailyData.ddtParziali}`, t: "text-amber-400" },
              { l: "Ritiri OK", v: dailyData.ritiriEffettuati, t: "text-blue-300" },
              { l: "Ritiri Manc. / Parz.", v: `${dailyData.ritiriMancati} / ${dailyData.ritiriParziali}`, t: "text-sky-400" },
              { l: "Colli Consegnati", v: `${dailyData.colliConsegnati} / ${dailyData.colliAssegnati}`, t: "text-orange-400" },
              { l: "Colli Mancanti", v: dailyData.colliMancanti, t: "text-rose-400" },
              { l: "Km GPS Reali", v: dailyData.kmReali != null ? `${dailyData.kmReali.toFixed(1)} km` : "N.D.", t: "text-emerald-300" },
              { l: "Km Stimati", v: dailyData.kmStimati != null ? `${dailyData.kmStimati.toFixed(1)} km` : "N.D.", t: "text-slate-400" },
              { l: "Differenza Km", v: dailyData.diffKm != null ? (dailyData.diffKm > 0 ? "+" : "") + dailyData.diffKm.toFixed(1) + " km" : "N.D.", t: dailyData.diffKm != null && dailyData.diffKm > 20 ? "text-rose-400" : "text-amber-300" },
              { l: "Anomalie", v: dailyData.anomalieCount, t: "text-rose-400" },
              { l: "Guasti Veicoli", v: dailyData.guastiCount, t: "text-rose-400" },
              { l: "Rifornimenti (Costo)", v: dailyData.rifornimentiCount + (dailyData.totaleCarburante > 0 ? ` (${dailyData.totaleCarburante.toFixed(2)}€)` : ""), t: "text-amber-300" },
              { l: "Costo medio / Km", v: dailyData.costoKm != null ? `${dailyData.costoKm.toFixed(2)} €/km` : "N.D.", t: "text-amber-300" },
              { l: "Costo medio / DDT", v: dailyData.costoDdt != null ? `${dailyData.costoDdt.toFixed(2)} €/DDT` : "text-amber-300" },
              { l: "Foto POD", v: dailyData.fotoPod, t: "text-sky-400" },
            ].map(k => (
              <div key={k.l} className="bg-slate-950 border border-slate-800 p-3 rounded-2xl">
                <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider block mb-1">{k.l}</span>
                <span className={`text-xl font-black ${k.t}`}>{k.v}</span>
              </div>
            ))}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4">Dettaglio Autisti — {dailyData.date.split("-").reverse().join("/")}</h3>
            <table className="w-full min-w-[1000px] text-xs">
              <thead className="text-slate-400 uppercase text-[10px] bg-slate-900 border-y border-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left">Autista</th>
                  <th className="px-3 py-2 text-left">Targa</th>
                  <th className="px-3 py-2 text-left">Giri</th>
                  <th className="px-3 py-2 text-left">Partenza</th>
                  <th className="px-3 py-2 text-left">Fine</th>
                  <th className="px-3 py-2 text-left">DDT Ass.</th>
                  <th className="px-3 py-2 text-left text-emerald-400">Cons.</th>
                  <th className="px-3 py-2 text-left text-rose-400">Manc.</th>
                  <th className="px-3 py-2 text-left text-amber-400">Parz.</th>
                  <th className="px-3 py-2 text-left text-orange-400">Colli (Manc.)</th>
                  <th className="px-3 py-2 text-left text-emerald-300">Km GPS</th>
                  <th className="px-3 py-2 text-left text-rose-400">Anomalie / Guasti</th>
                  <th className="px-3 py-2 text-left">Stato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {dailyData.autistiStats.length === 0 ? (
                  <tr><td colSpan={13} className="text-center py-6 text-slate-500">Nessun dato per questa giornata.</td></tr>
                ) : dailyData.autistiStats.map((s, idx) => (
                  <tr key={idx} className="hover:bg-slate-900">
                    <td className="px-3 py-3 font-bold text-white">{s.autista}</td>
                    <td className="px-3 py-3">{s.targa}</td>
                    <td className="px-3 py-3 text-xs leading-tight">
                      {s.giro_mattina && s.giro_mattina !== "N.D." ? <div className="mb-1"><span className="text-slate-500 uppercase text-[9px] font-black">Mattina:</span><br/>{s.giro_mattina}</div> : null}
                      {s.giro_pomeriggio && s.giro_pomeriggio !== "N.D." ? <div><span className="text-slate-500 uppercase text-[9px] font-black">Pomeriggio:</span><br/>{s.giro_pomeriggio}</div> : null}
                      {(!s.giro_mattina || s.giro_mattina === "N.D.") && (!s.giro_pomeriggio || s.giro_pomeriggio === "N.D.") ? "N.D." : null}
                    </td>
                    <td className="px-3 py-3">{s.ora_partenza ? String(s.ora_partenza).slice(11, 16) : "N.D."}</td>
                    <td className="px-3 py-3">{s.ora_fine && s.ora_fine !== "N.D." ? String(s.ora_fine).slice(11, 16) : "N.D."}</td>
                    <td className="px-3 py-3">{s.assegnati}</td>
                    <td className="px-3 py-3 text-emerald-400 font-bold">{s.consegnati}</td>
                    <td className="px-3 py-3 text-rose-400">{s.mancati}</td>
                    <td className="px-3 py-3 text-amber-400">{s.parziali}</td>
                    <td className="px-3 py-3 font-bold">{s.colliConsegnati} / {s.colliAssegnati} <span className="text-[10px] text-slate-500 font-normal">({s.colliMancanti})</span></td>
                    <td className="px-3 py-3">{s.km != null ? `${s.km.toFixed(1)} km` : "N.D."}</td>
                    <td className="px-3 py-3 text-rose-400">{s.anomalie} / {s.guasti}</td>
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${s.stato === 'chiuso' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-orange-500/20 text-orange-300'}`}>
                        {s.stato}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- WEEKLY TAB CONTENT --- */}
      {tab === "weekly" && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              { l: "Totale Giri / Autisti", v: `${weeklyData.totaleGiri} / ${weeklyData.totaleAutisti}`, t: "text-blue-400" },
              { l: "DDT Totali", v: weeklyData.totaleDdt, t: "text-white" },
              { l: "Consegne OK", v: weeklyData.totaleConsegnati, t: "text-emerald-400" },
              { l: "Cons. Manc. / Parz.", v: `${weeklyData.totaleMancati} / ${weeklyData.totaleParziali}`, t: "text-amber-400" },
              { l: "Ritiri OK", v: weeklyData.totaleRitiriEffettuati, t: "text-blue-300" },
              { l: "Ritiri Manc. / Parz.", v: `${weeklyData.totaleRitiriMancati} / ${weeklyData.totaleRitiriParziali}`, t: "text-sky-400" },
              { l: "Colli Totali", v: `${weeklyData.totaleColli} / ${weeklyData.totaleColliAssegnati}`, t: "text-orange-400" },
              { l: "Km GPS Totali", v: `${weeklyData.totaleKm.toFixed(1)} km`, t: "text-emerald-300" },
              { l: "Differenza Km", v: (weeklyData.diffKm > 0 ? "+" : "") + weeklyData.diffKm.toFixed(1) + " km", t: "text-amber-300" },
              { l: "Media Km / Giro", v: `${weeklyData.mediaKmGiro} km`, t: "text-slate-400" },
              { l: "Media Cons. / Autista", v: weeklyData.mediaConsegne, t: "text-slate-400" },
              { l: "Guasti / Anomalie", v: `${weeklyData.totaleGuasti} / ${weeklyData.totaleAnomalie}`, t: "text-rose-400" },
              { l: "Rifornimenti", v: weeklyData.totaleRifornimenti, t: "text-amber-300" },
            ].map(k => (
              <div key={k.l} className="bg-slate-950 border border-slate-800 p-3 rounded-2xl">
                <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider block mb-1">{k.l}</span>
                <span className={`text-xl font-black ${k.t}`}>{k.v}</span>
              </div>
            ))}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4">Metriche Autisti — Settimana {weeklyData.week}</h3>
            <table className="w-full min-w-[800px] text-xs">
              <thead className="text-slate-400 uppercase text-[10px] bg-slate-900 border-y border-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left">Autista</th>
                  <th className="px-3 py-2 text-left">Giorni Lavorati</th>
                  <th className="px-3 py-2 text-left">Giri Fatti</th>
                  <th className="px-3 py-2 text-left">Ore Lav.</th>
                  <th className="px-3 py-2 text-left">DDT Tot.</th>
                  <th className="px-3 py-2 text-left">Media DDT/g</th>
                  <th className="px-3 py-2 text-left text-emerald-400">Cons.</th>
                  <th className="px-3 py-2 text-left">Colli (Conseg / Ass)</th>
                  <th className="px-3 py-2 text-left text-emerald-300">Km Tot.</th>
                  <th className="px-3 py-2 text-left">Media Km/g</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {weeklyData.autistiStats.length === 0 ? (
                  <tr><td colSpan={10} className="text-center py-6 text-slate-500">Nessun dato per questa settimana.</td></tr>
                ) : weeklyData.autistiStats.map((s, idx) => (
                  <tr key={idx} className="hover:bg-slate-900">
                    <td className="px-3 py-3 font-bold text-white">{s.autista}</td>
                    <td className="px-3 py-3">{s.giorniLavorati}</td>
                    <td className="px-3 py-3">{s.giriFatti}</td>
                    <td className="px-3 py-3">{s.oreLavorate > 0 ? `${s.oreLavorate.toFixed(1)} h` : "N.D."}</td>
                    <td className="px-3 py-3">{s.ddtTotali}</td>
                    <td className="px-3 py-3">{s.mediaDdt}</td>
                    <td className="px-3 py-3 text-emerald-400 font-bold">{s.consegnati}</td>
                    <td className="px-3 py-3">{s.colli} / {s.colliAssegnati}</td>
                    <td className="px-3 py-3 text-emerald-300 font-mono">{s.kmTotali.toFixed(1)} km</td>
                    <td className="px-3 py-3">{s.mediaKm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- MONTHLY TAB CONTENT --- */}
      {tab === "monthly" && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              { l: "Totale Giri Mese", v: monthlyData.totaleGiri, t: "text-blue-400" },
              { l: "DDT Totali Mese", v: monthlyData.totaleDdt, t: "text-white" },
              { l: "Consegne OK", v: `${monthlyData.totaleConsegnati} (${monthlyData.percConsegnati}%)`, t: "text-emerald-400" },
              { l: "Cons. Manc. / Parz.", v: `${monthlyData.totaleMancati} / ${monthlyData.totaleParziali}`, t: "text-amber-400" },
              { l: "Ritiri OK", v: monthlyData.totaleRitiriEffettuati, t: "text-blue-300" },
              { l: "Ritiri Manc. / Parz.", v: `${monthlyData.totaleRitiriMancati} / ${monthlyData.totaleRitiriParziali}`, t: "text-sky-400" },
              { l: "Colli Consegnati", v: `${monthlyData.colliConsegnati} / ${monthlyData.colliAssegnati}`, t: "text-orange-400" },
              { l: "Colli Mancanti", v: monthlyData.colliMancanti, t: "text-rose-400" },
              { l: "Km GPS Totali", v: `${monthlyData.totaleKm.toFixed(1)} km`, t: "text-emerald-300" },
              { l: "Km Stimati Totali", v: `${monthlyData.totaleKmStimati.toFixed(1)} km`, t: "text-slate-400" },
              { l: "Differenza Km", v: (monthlyData.diffKm > 0 ? "+" : "") + monthlyData.diffKm.toFixed(1) + " km", t: "text-amber-300" },
              { l: "Totale Rifornimenti", v: monthlyData.totaleRifornimenti, t: "text-amber-300" },
              { l: "Totale Guasti (Aperti)", v: `${monthlyData.totaleGuasti} (${monthlyData.guastiAperti})`, t: "text-rose-400" },
              { l: "Totale Anomalie", v: monthlyData.totaleAnomalie, t: "text-rose-400" },
            ].map(k => (
              <div key={k.l} className="bg-slate-950 border border-slate-800 p-4 rounded-2xl">
                <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider block mb-1">{k.l}</span>
                <span className={`text-2xl font-black ${k.t}`}>{k.v}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
              <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4 text-emerald-400 flex items-center gap-2">
                <User className="w-4 h-4 text-emerald-400" /> Autisti più attivi
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-500 uppercase text-[9px] font-black">
                      <th className="pb-2">Pos</th>
                      <th className="pb-2">Nome</th>
                      <th className="pb-2 text-center">GG Lav</th>
                      <th className="pb-2 text-center">DDT</th>
                      <th className="pb-2 text-center">Colli</th>
                      <th className="pb-2 text-right">Km GPS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900 text-slate-300">
                    {monthlyData.topAutisti.map((t, i) => (
                      <tr key={i} className="hover:bg-slate-900/40">
                        <td className="py-2.5 font-bold text-slate-500">{i+1}</td>
                        <td className="py-2.5 font-bold text-white">{t.name}</td>
                        <td className="py-2.5 text-center font-bold text-emerald-400">{t.giorni}</td>
                        <td className="py-2.5 text-center">{t.ddt}</td>
                        <td className="py-2.5 text-center">{t.colli} / {t.colliAssegnati}</td>
                        <td className="py-2.5 text-right font-mono text-emerald-300">{t.km.toFixed(0)} km</td>
                      </tr>
                    ))}
                    {monthlyData.topAutisti.length === 0 && (
                      <tr><td colSpan={6} className="text-center py-4 text-slate-500">Nessun dato.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
              <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4 text-blue-400 flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-400" /> Mezzi più utilizzati
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-500 uppercase text-[9px] font-black">
                      <th className="pb-2">Pos</th>
                      <th className="pb-2">Targa</th>
                      <th className="pb-2 text-center">GG Uso</th>
                      <th className="pb-2 text-center">DDT</th>
                      <th className="pb-2 text-right">Km GPS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900 text-slate-300">
                    {monthlyData.topMezzi.map((t, i) => (
                      <tr key={i} className="hover:bg-slate-900/40">
                        <td className="py-2.5 font-bold text-slate-500">{i+1}</td>
                        <td className="py-2.5 font-bold text-white">{t.name}</td>
                        <td className="py-2.5 text-center font-bold text-blue-400">{t.giorni}</td>
                        <td className="py-2.5 text-center">{t.ddt}</td>
                        <td className="py-2.5 text-right font-mono text-emerald-300">{t.km.toFixed(0)} km</td>
                      </tr>
                    ))}
                    {monthlyData.topMezzi.length === 0 && (
                      <tr><td colSpan={5} className="text-center py-4 text-slate-500">Nessun dato.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
              <h3 className="text-sm font-black text-white uppercase tracking-wider mb-4 text-rose-400 flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-rose-400" /> Mezzi con più guasti
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-500 uppercase text-[9px] font-black">
                      <th className="pb-2">Pos</th>
                      <th className="pb-2">Targa</th>
                      <th className="pb-2 text-center">Guasti</th>
                      <th className="pb-2">Ultimo Guasto</th>
                      <th className="pb-2 text-right">Stato</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900 text-slate-300">
                    {monthlyData.topGuasti.map((t, i) => (
                      <tr key={i} className="hover:bg-slate-900/40">
                        <td className="py-2.5 font-bold text-slate-500">{i+1}</td>
                        <td className="py-2.5 font-bold text-white">{t.name}</td>
                        <td className="py-2.5 text-center font-bold text-rose-400">{t.count}</td>
                        <td className="py-2.5 font-mono text-slate-400">{t.lastDate.split("-").reverse().join("/")}</td>
                        <td className="py-2.5 text-right">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            t.stato === 'risolto' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {t.stato}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {monthlyData.topGuasti.length === 0 && (
                      <tr><td colSpan={5} className="text-center py-4 text-slate-500">Nessun guasto registrato.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: "24px",
            right: "24px",
            zIndex: 9999,
            background: "#25D366",
            color: "#fff",
            padding: "12px 20px",
            borderRadius: "12px",
            fontWeight: 700,
            fontSize: "13px",
            boxShadow: "0 4px 24px rgba(37,211,102,0.35)",
            animation: "fadeInUp 0.25s ease",
          }}
        >
          {toast}
        </div>
      )}

      {/* STYLES FOR PRINT / PDF */}
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @media print {
          body * { visibility: hidden; }
          .no-print { display: none !important; }
          .AdminReports, .AdminReports * { visibility: visible; }
          .AdminReports { position: absolute; left: 0; top: 0; width: 100%; color: black !important; background: white !important; }
          .AdminReports * { color: black !important; background: transparent !important; border-color: #ccc !important; }
          .AdminReports table { border-collapse: collapse; width: 100%; }
          .AdminReports th, .AdminReports td { border: 1px solid #ccc; padding: 4px; font-size: 10px; }
        }
      `}</style>
    </div>
  );
}
