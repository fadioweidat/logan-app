import React, { useEffect, useMemo, useState } from "react";
import { Activity, AlertOctagon, Camera, CheckCircle, Clock, ExternalLink, FileText, MapPin, Package, Search, Truck, User, X } from "lucide-react";
import { ConsegnaRecord } from "../types";
import { safeColli, colliForSum } from "../lib/colli";
import { MapView, ExternalMarker, ExternalPathPoint } from "./MapView";
import { AdminReports } from "./AdminReports";

interface AdminDashboardProps {
  deliveries: ConsegnaRecord[];
  adminSearch: string;
  onAdminSearchChange: (value: string) => void;
}

type ReportPayload = {
  consegne: ConsegnaRecord[];
  giri: any[];
  rifornimenti: any[];
  anomalie: any[];
  autisti?: any[];
  veicoli?: any[];
  guasti?: any[];
};

interface DriverPosition {
  autista_id: string;
  giro_id: string | null;
  lat: number;
  lng: number;
  speed: number | null;   // km/h
  heading: number | null;
  accuracy: number | null;
  updated_at: string;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function secondsSince(iso: string): number {
  return (Date.now() - new Date(iso).getTime()) / 1000;
}

function driverStatus(pos: DriverPosition | undefined): "online" | "warning" | "offline" {
  if (!pos) return "offline";
  const secs = secondsSince(pos.updated_at);
  if (secs < 60) return "online";
  if (secs < 300) return "warning";
  return "offline";
}

function calcEta(pos: DriverPosition, nextStop: ConsegnaRecord): string | null {
  if (nextStop.dest_lat == null || nextStop.dest_lng == null) return null;
  const dist = haversineKm(pos.lat, pos.lng, nextStop.dest_lat, nextStop.dest_lng);
  if (!pos.speed || pos.speed <= 0) return null;
  const speed = pos.speed;
  return `${Math.max(1, Math.round((dist / speed) * 60))} min`;
}

function faultType(fault: any): string {
  return fault?.tipo || fault?.tipo_guasto || "Guasto";
}

// Nominatim reverse geocoding — structured Italian postal address
interface GeoResult {
  /** Line 1: e.g. "Via Antonio Oroboni 12"  (null if no road found) */
  streetLine: string | null;
  /** Corner/intersection line, e.g. "angolo Via XXXXX" (null if not available) */
  corner: string | null;
  /** Neighbourhood / district / suburb, e.g. "Affori" (null if not available) */
  neighborhood: string | null;
  /** Line 2: e.g. "20161 Milano (MI)" */
  cityLine: string | null;
  /** Raw coords string always present: "45.52893, 9.17199" */
  coords: string;
  /** True when geocoding succeeded but produced no usable address fields */
  unresolved: boolean;
}

const _geoCache = new Map<string, GeoResult>();

async function reverseGeocode(lat: number, lng: number): Promise<GeoResult> {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (_geoCache.has(key)) return _geoCache.get(key)!;
  const coords = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=it`,
      { headers: { "User-Agent": "GeoTargetAnalytics/1.0" } }
    );
    if (!res.ok) throw new Error("nominatim error");
    const data = await res.json();
    const a = data.address || {};

    // ── Line 1: Via + Numero civico ──────────────────────────────────────────
    const road = a.road || a.pedestrian || a.footway || a.cycleway || a.path || null;
    const num  = a.house_number || null;
    const streetLine = road ? (num ? `${road} ${num}` : road) : null;

    // ── Corner / incrocio ────────────────────────────────────────────────────
    // Nominatim doesn't expose cross-streets directly; field left for future use.
    const corner: string | null = null;

    // ── Neighbourhood / quartiere ────────────────────────────────────────────
    const neighborhood: string | null =
      a.neighbourhood || a.suburb || a.quarter || a.borough || null;

    // ── Line 2: CAP + Comune + (Provincia) ───────────────────────────────────
    const cap   = a.postcode || null;
    const city  = a.city || a.town || a.village || a.municipality || null;
    // Provincia abbreviation: Nominatim returns "state_district" or "county" for IT provinces
    // Try to derive the 2-letter code from the "ISO3166-2-lvl6" tag when present
    const provinceRaw: string | null =
      a["ISO3166-2-lvl6"]?.replace(/^IT-/, "") ||
      a.state_district ||
      a.county ||
      null;
    // Keep only the 2-letter code if it's short enough, otherwise drop
    const province = provinceRaw && provinceRaw.length <= 5 ? provinceRaw : null;

    let cityLine: string | null = null;
    if (city) {
      const cityPart = province ? `${city} (${province})` : city;
      cityLine = cap ? `${cap} ${cityPart}` : cityPart;
    }

    const unresolved = !streetLine && !cityLine;
    const result: GeoResult = { streetLine, corner, neighborhood, cityLine, coords, unresolved };
    _geoCache.set(key, result);
    return result;
  } catch {
    const result: GeoResult = { streetLine: null, corner: null, neighborhood: null, cityLine: null, coords, unresolved: true };
    _geoCache.set(key, result);
    return result;
  }
}

function isClosed(c: ConsegnaRecord) {
  return c.stato === "consegnata" || c.stato === "confermata";
}

// todayStr: YYYY-MM-DD in UTC — same format used by server for data_giro
const todayStr = new Date().toISOString().split("T")[0];

function isToday(value?: string | null) {
  if (!value) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toDateString() === new Date().toDateString();
}

// Giro is "today" if data_giro matches UTC date OR created_at is today
function isGiroToday(g: any): boolean {
  return g.data_giro === todayStr || isToday(g.created_at);
}

function deliveredColli(c: ConsegnaRecord) {
  if (!isClosed(c) || c.esito === "non_consegnato") return 0;
  if (c.esito === "parziale") return colliForSum(c.colli_consegnati);
  return colliForSum(c.colli);
}

function statusBadge(c: ConsegnaRecord) {
  if (isClosed(c) && c.esito === "non_consegnato") return { label: "🔴 Non consegnato", className: "bg-rose-500/10 text-rose-300 border-rose-500/20" };
  if (isClosed(c) && c.esito === "parziale") return { label: "🟠 Parziale", className: "bg-amber-500/10 text-amber-300 border-amber-500/20" };
  if (isClosed(c)) return { label: "🟢 Consegnato", className: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20" };
  if (c.stato === "in_corso") return { label: "🔵 In lavorazione", className: "bg-blue-500/10 text-blue-300 border-blue-500/20" };
  return { label: "🟡 Da fare", className: "bg-yellow-500/10 text-yellow-300 border-yellow-500/20" };
}

export function AdminDashboard({ deliveries, adminSearch, onAdminSearchChange }: AdminDashboardProps) {
  const [payload, setPayload] = useState<ReportPayload | null>(null);
  const [viewMode, setViewMode] = useState<"live" | "reports">("live");
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "da_fare" | "consegnati" | "parziali" | "anomalie">("all");
  const [podLightboxUrl, setPodLightboxUrl] = useState<string | null>(null);
  const [driverPositions, setDriverPositions] = useState<DriverPosition[]>([]);
  const [selectedDriverTrace, setSelectedDriverTrace] = useState<ExternalPathPoint[]>([]);
  const [vehicleFaults, setVehicleFaults] = useState<any[]>([]);
  const [faultAddresses, setFaultAddresses] = useState<Record<string, GeoResult>>({});

  useEffect(() => {
    fetch("/api/ufficio/reports")
      .then((res) => res.ok ? res.json() : null)
      .then((data) => data && setPayload(data))
      .catch((err) => console.error("Admin dashboard report error:", err));
  }, [deliveries.length]);

  const refreshFaults = () => {
    fetch("/api/guasti-veicolo")
      .then((res) => res.ok ? res.json() : [])
      .then((rows) => setVehicleFaults(Array.isArray(rows) ? rows : []))
      .catch(() => {});
  };

  useEffect(() => {
    refreshFaults();
    const interval = setInterval(refreshFaults, 15000);
    return () => clearInterval(interval);
  }, []);

  // Reverse-geocode fault positions whenever the fault list changes
  useEffect(() => {
    vehicleFaults.forEach((fault) => {
      const lat = Number(fault?.lat);
      const lng = Number(fault?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
      if (faultAddresses[key]) return; // already resolved
      reverseGeocode(lat, lng).then((result) => {
        setFaultAddresses((prev) => ({ ...prev, [key]: result }));
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicleFaults]);

  // Poll GPS positions every 15 s — best-effort, silent on error
  useEffect(() => {
    const fetchPositions = () =>
      fetch("/api/autisti/posizioni")
        .then((r) => r.ok ? r.json() : [])
        .then((data: DriverPosition[]) => setDriverPositions(data))
        .catch(() => {});
    fetchPositions();
    const interval = setInterval(fetchPositions, 15000);
    return () => clearInterval(interval);
  }, []);

  const report = payload || { consegne: deliveries, giri: [], rifornimenti: [], anomalie: [], autisti: [], veicoli: [], guasti: [] };
  const allDeliveries = report.consegne?.length ? report.consegne : deliveries;

  function legacyDriverIdFromName(name?: string | null): string | null {
    const normalized = String(name || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return normalized ? `driver-${normalized}` : null;
  }

  function driverAliases(autista: any): string[] {
    return [autista?.id, autista?.username, legacyDriverIdFromName(autista?.nome)].filter(Boolean) as string[];
  }

  // DDT operativi: solo consegne di oggi o collegate a giri aperti oggi
  const operativeDeliveries = allDeliveries.filter((d) => {
    if (isToday(d.created_at)) return true;
    // Also include deliveries linked to a giro that is active today
    const linkedGiro = (report.giri || []).find((g: any) => g.id === d.giro_id);
    if (linkedGiro && isGiroToday(linkedGiro)) return true;
    return false;
  });

  // CONTROLLO 1 — fonte unica nome autista: la tabella autisti (id → nome leggibile).
  // I valori tecnici non devono mai comparire in UI.
  const autistaNomeById = useMemo(() => {
    const m = new Map<string, string>();
    (report.autisti || []).forEach((a: any) => {
      if (a?.id) m.set(a.id, a.nome || "Autista");
    });
    return m;
  }, [report.autisti]);

  const TECH_ID = /^(driver[-_]|user[-_]|autista[-_]?\d|[a-f0-9]{8}-)/i;
  function resolveAutistaName(autistaId?: string | null, candidate?: string | null): string {
    const official = autistaId ? autistaNomeById.get(autistaId) : undefined;
    if (official) return official;
    if (candidate && !TECH_ID.test(candidate)) return candidate;
    return "Autista";
  }

  // Resolve a giro object into its human-readable operational name.
  // Priority: giro_principale + giro_secondario → nome → descrizione → fallback label (never UUID).
  function resolveGiroName(giro: any): string {
    if (!giro) return "Nessuno";
    const parts = [giro.giro_principale, giro.giro_secondario].filter(Boolean);
    if (parts.length) return parts.join(" / ");
    if (giro.nome && !TECH_ID.test(giro.nome)) return giro.nome;
    if (giro.descrizione && !TECH_ID.test(giro.descrizione)) return giro.descrizione;
    // Fallback: show date + autista, never raw UUID
    const date = giro.data_giro || (giro.created_at ? giro.created_at.slice(0, 10) : null);
    const label = date ? `Giro ${date}` : "Giro operativo";
    return label;
  }

  const query = adminSearch.trim().toLowerCase();
  const searchedDeliveries = operativeDeliveries.filter((d) => {
    if (!query) return true;
    const autistaLabel = resolveAutistaName(d.autista_id, d.autista_nome || d.nome_autista);
    return [d.dest_ragione_sociale, d.dest_via, d.dest_comune, d.mittente, d.doc_numero, autistaLabel, d.vettore]
      .some((value) => value?.toLowerCase().includes(query));
  });

  // CONTROLLO 4 — filtri rapidi di stato (client-side, no reload)
  function matchesStatus(d: ConsegnaRecord): boolean {
    switch (statusFilter) {
      case "da_fare": return !isClosed(d) && d.stato !== "anomalia";
      case "consegnati": return isClosed(d) && (d.esito || "consegnato") === "consegnato";
      case "parziali": return d.esito === "parziale";
      case "anomalie": return d.stato === "anomalia" || d.esito === "non_consegnato";
      default: return true;
    }
  }
  const filteredDeliveries = searchedDeliveries.filter(matchesStatus);

  // CONTROLLO 2 — statistiche operative calcolate sulla STESSA sorgente della tabella
  const opStats = {
    total: operativeDeliveries.length,
    consegnati: operativeDeliveries.filter((d) => isClosed(d) && (d.esito || "consegnato") === "consegnato" && d.tipo_stop !== "pickup").length,
    ritiri_effettuati: operativeDeliveries.filter((d) => isClosed(d) && (d.esito || "consegnato") === "consegnato" && d.tipo_stop === "pickup").length,
    parziali: operativeDeliveries.filter((d) => d.esito === "parziale").length,
    anomalie: operativeDeliveries.filter((d) => (d.stato === "anomalia" || d.esito === "non_consegnato") && d.tipo_stop !== "pickup").length,
    ritiri_mancati: operativeDeliveries.filter((d) => (d.stato === "anomalia" || d.esito === "non_consegnato") && d.tipo_stop === "pickup").length,
    daFare: operativeDeliveries.filter((d) => !isClosed(d) && d.stato !== "anomalia").length,
    colli: operativeDeliveries.reduce((sum, c) => sum + deliveredColli(c), 0),
  };

  const driverRows = useMemo(() => {
    const autisti = report.autisti || [];
    const rows = autisti.map((autista) => {
      const aliases = driverAliases(autista);
      const candidateGiri = report.giri.filter((g: any) => aliases.includes(g.autista_id));
      const activeGiro = candidateGiri.find((g: any) =>
        ["aperto", "in_corso"].includes(g.stato) &&
        isGiroToday(g) &&
        !g.ora_fine
      );
      const vehicle = report.veicoli?.find((v: any) => v.id === activeGiro?.veicolo_id);
      const assigned = allDeliveries.filter((d) => d.giro_id && d.giro_id === activeGiro?.id);
      const completed = assigned.filter(isClosed);
      const lastDelivery = completed
        .slice()
        .sort((a, b) => String(b.ora_consegna || b.data_ora_consegna || "").localeCompare(String(a.ora_consegna || a.data_ora_consegna || "")))[0];

      return {
        autista,
        aliases,
        activeGiro,
        vehicle,
        assigned,
        completed,
        remaining: assigned.length - completed.length,
        colli: completed.reduce((sum, c) => sum + deliveredColli(c), 0),
        lastUpdate: lastDelivery?.ora_consegna || lastDelivery?.data_ora_consegna || activeGiro?.ora_inizio || null,
      };
    });
    return rows;
  }, [allDeliveries, report.autisti, report.giri, report.veicoli]);

  // Auto-select first driver with an active giro when the dashboard loads
  useEffect(() => {
    if (selectedDriverId) return;
    const firstOnline = driverRows.find((row) => row.activeGiro);
    if (firstOnline) setSelectedDriverId(firstOnline.autista.id);
  }, [driverRows, selectedDriverId]);

  // Build external driver markers for the admin map (all active drivers with known GPS)
  const adminExternalMarkers = useMemo<ExternalMarker[]>(() => {
    const driverMarkers = driverPositions
      .filter((pos) => pos.lat != null && pos.lng != null)
      .map((pos) => {
        const row = driverRows.find((r) => r.aliases.includes(pos.autista_id));
        const status = driverStatus(pos);
        const color = status === "online" ? "#10b981" : status === "warning" ? "#f59e0b" : "#6b7280";
        const nome = resolveAutistaName(pos.autista_id, row?.autista?.nome);
        const initials = nome.split(" ").map((w: string) => w[0]).join("").substring(0, 2).toUpperCase();
        const secs = Math.round(secondsSince(pos.updated_at));
        const pingLabel = secs < 60 ? `${secs}s fa` : `${Math.round(secs / 60)}m fa`;
        const targa = row?.vehicle?.targa || row?.activeGiro?.targa || "N.D.";
        const nextStop = row?.activeGiro
          ? allDeliveries
              .filter((d) => d.giro_id === row.activeGiro?.id && d.stato !== "consegnata" && d.stato !== "anomalia" && d.stato !== "confermata")
              .sort((a, b) => (a.optimized_order ?? a.ordine_percorso ?? 999) - (b.optimized_order ?? b.ordine_percorso ?? 999))[0]
          : undefined;
        const eta = nextStop ? calcEta(pos, nextStop) : null;
        const isStuck = (pos.speed === 0 || pos.speed === null) && secs > 900;
        const popupHtml = `
          <div style="font-family:sans-serif;min-width:190px;padding:2px 0;">
            <p style="font-weight:900;font-size:13px;margin:0 0 5px;color:#111;">${nome}</p>
            <p style="font-size:10px;color:#64748b;margin:0 0 2px;">Targa: <b>${targa}</b></p>
            ${pos.speed != null ? `<p style="font-size:10px;color:#64748b;margin:0 0 2px;">Velocità: <b>${Math.round(pos.speed)} km/h</b></p>` : ""}
            <p style="font-size:10px;color:#64748b;margin:0 0 2px;">Ultimo ping: <b>${pingLabel}</b></p>
            ${isStuck ? `<p style="font-size:10px;color:#f59e0b;font-weight:900;margin:0 0 4px;">⚠️ Fermo da oltre 15 min</p>` : ""}
            ${eta ? `<p style="font-size:10px;color:#3b82f6;font-weight:900;margin:0 0 2px;">ETA prossima fermata: ${eta}</p>` : ""}
            ${nextStop ? `<p style="font-size:10px;color:#64748b;margin:0 0 2px;">📍 ${nextStop.dest_ragione_sociale || "N.D."}</p>` : ""}
          </div>`;
        return { lat: pos.lat, lng: pos.lng, label: initials, popupHtml, color };
      });
    const faultMarkers = vehicleFaults
      .filter((fault) => fault.stato !== "risolto" && Number.isFinite(Number(fault.lat)) && Number.isFinite(Number(fault.lng)))
      .map((fault) => ({
        lat: Number(fault.lat),
        lng: Number(fault.lng),
        label: "!",
        color: "#ef4444",
        popupHtml: `
          <div style="font-family:sans-serif;min-width:190px;">
            <p style="font-weight:900;font-size:13px;margin:0 0 5px;color:#111;">Guasto veicolo</p>
            <p style="font-size:10px;color:#64748b;margin:0 0 2px;">Targa: <b>${fault.veicoli?.targa || "N.D."}</b></p>
            <p style="font-size:10px;color:#64748b;margin:0 0 2px;">Urgenza: <b>${fault.urgenza}</b></p>
            <p style="font-size:10px;color:#64748b;margin:0;">${faultType(fault)}</p>
          </div>`,
      }));
    return [...driverMarkers, ...faultMarkers];
  }, [driverPositions, driverRows, allDeliveries, vehicleFaults]);

  async function assignSupport(faultId: string, autistaId: string) {
    await fetch(`/api/guasti-veicolo/${faultId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stato: "in_gestione" }),
    });
    refreshFaults();
  }

  async function suspendFault(faultId: string) {
    await fetch(`/api/guasti-veicolo/${faultId}/sospendi`, { method: "POST" });
    refreshFaults();
  }

  async function resolveFault(faultId: string) {
    await fetch(`/api/guasti-veicolo/${faultId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stato: "risolto" }),
    });
    refreshFaults();
  }

  const selectedDriver = driverRows.find((row) => row.autista.id === selectedDriverId) || null;
  const selectedDriverLatestGps = selectedDriver
    ? driverPositions.find((pos) => selectedDriver.aliases.includes(pos.autista_id))?.updated_at || null
    : null;
  const positionByDriver = useMemo(() => {
    const m = new Map<string, DriverPosition>();
    driverRows.forEach((row) => {
      const pos = driverPositions.find((p) => row.aliases.includes(p.autista_id));
      if (pos) m.set(row.autista.id, pos);
    });
    return m;
  }, [driverRows, driverPositions]);

  useEffect(() => {
    const autistaId = selectedDriver?.autista?.id;
    if (!autistaId) {
      setSelectedDriverTrace([]);
      return;
    }
    const giroId = selectedDriver?.activeGiro?.id;
    const url = `/api/autisti/${encodeURIComponent(autistaId)}/traccia${giroId ? `?giroId=${encodeURIComponent(giroId)}` : ""}`;
    fetch(url)
      .then((r) => r.ok ? r.json() : [])
      .then((rows) => {
        const points = Array.isArray(rows)
          ? rows.map((p: any) => ({ lat: Number(p.lat), lng: Number(p.lng), recorded_at: p.recorded_at })).filter((p: ExternalPathPoint) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
          : [];
        setSelectedDriverTrace(points);
      })
      .catch(() => setSelectedDriverTrace([]));
  }, [selectedDriver?.autista?.id, selectedDriver?.activeGiro?.id, selectedDriverLatestGps]);

  // --- KPI helpers (all filtered to today) ---
  const allGiriToday = (report.giri || []).filter(isGiroToday);

  // Giri aperti: stato IN ('aperto','in_corso'), data oggi, ora_fine IS NULL
  const openGiriList = allGiriToday.filter((g) => ["aperto", "in_corso"].includes(g.stato) && !g.ora_fine);
  const openGiri = openGiriList.length;

  // Giri chiusi oggi
  const closedGiriList = allGiriToday.filter((g) => g.stato === "chiuso");
  const closedGiri = closedGiriList.length;

  // Veicoli attivi: COUNT DISTINCT targa dei giri aperti oggi
  const activeVehicles = new Set(openGiriList.map((g) => g.targa).filter(Boolean)).size;

  // Autisti online: only real GPS heartbeat in driver_positions, not "giro aperto".
  const onlineDrivers = driverRows.filter((row) => driverStatus(positionByDriver.get(row.autista.id)) === "online").length;

  // Giri del giorno table rows
  const giroRows = allGiriToday.map((giro) => {
    const giroDeliveries = allDeliveries.filter((d) => d.giro_id === giro.id);
    const closed = giroDeliveries.filter(isClosed);
    return {
      giro,
      total: giroDeliveries.length,
      consegnati: closed.filter((d) => (d.esito || "consegnato") === "consegnato").length,
      mancati: closed.filter((d) => d.esito === "non_consegnato").length,
      parziali: closed.filter((d) => d.esito === "parziale").length,
      colli: closed.reduce((sum, c) => sum + deliveredColli(c), 0),
      kmPercorsi: giro.km_finali && giro.km_iniziali ? giro.km_finali - giro.km_iniziali : null,
    };
  });

  const statCards = [
    { label: "Autisti online", value: onlineDrivers, icon: User, tone: "text-emerald-300" },
    { label: "Giri aperti", value: openGiri, icon: Clock, tone: "text-yellow-300" },
    { label: "Giri chiusi oggi", value: closedGiri, icon: CheckCircle, tone: "text-emerald-300" },
    { label: "Veicoli attivi", value: activeVehicles, icon: Truck, tone: "text-blue-300" },
    { label: "DDT assegnati", value: opStats.total, icon: FileText, tone: "text-white" },
    { label: "DDT consegnati", value: opStats.consegnati, icon: CheckCircle, tone: "text-emerald-300" },
    { label: "Ritiri", value: opStats.ritiri_effettuati, icon: Package, tone: "text-blue-300" },
    { label: "Anomalie Consegna", value: opStats.anomalie, icon: AlertOctagon, tone: "text-rose-300" },
    { label: "Ritiri Mancati/Parz.", value: opStats.ritiri_mancati + opStats.parziali, icon: AlertOctagon, tone: "text-amber-300" },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6 text-left">
      {/* HEADER TABS */}
      <div className="flex items-center gap-2 mb-6 border-b border-slate-800 pb-4 no-print">
        <button
          onClick={() => setViewMode("live")}
          className={`px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
            viewMode === "live" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800"
          }`}
        >
          Live Operations
        </button>
        <button
          onClick={() => setViewMode("reports")}
          className={`px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
            viewMode === "reports" ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20" : "bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800"
          }`}
        >
          Report & Storico
        </button>
      </div>

      {viewMode === "reports" ? (
        <AdminReports payload={report} />
      ) : (
        <>
          {/* KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        {statCards.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="bg-slate-950 border border-slate-800 p-4 rounded-2xl">
            <Icon className={`w-4 h-4 mb-3 ${tone}`} />
            <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">{label}</span>
            <span className={`text-2xl font-black ${tone}`}>{value}</span>
          </div>
        ))}
      </div>

      <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-rose-400" />
          Guasti veicolo live
        </h3>
        {vehicleFaults.filter((fault) => fault.stato !== "risolto").length === 0 ? (
          <p className="text-xs text-slate-500 py-3">Nessun guasto aperto.</p>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {vehicleFaults.filter((fault) => fault.stato !== "risolto").map((fault) => (
              <div key={fault.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-black text-white">{fault.veicoli?.targa || fault.targa || "Veicolo N.D."} - {faultType(fault)}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{resolveAutistaName(fault.autista_id, fault.autisti?.nome)} • {new Date(fault.created_at).toLocaleString("it-IT")}</p>
                    {(() => {
                      const lat = Number(fault?.lat);
                      const lng = Number(fault?.lng);
                      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
                      if (!hasCoords) {
                        return (
                          <div className="mt-2 rounded-lg bg-slate-800/60 border border-slate-700/50 px-3 py-2">
                            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Posizione veicolo</p>
                            <p className="text-[11px] text-slate-500">GPS non disponibile</p>
                          </div>
                        );
                      }
                      const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
                      const geo = faultAddresses[key];
                      const coordsStr = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
                      return (
                        <div className="mt-2 rounded-lg bg-slate-800/60 border border-slate-700/50 px-3 py-2 space-y-1.5">
                          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">📍 Posizione veicolo</p>
                          {!geo ? (
                            // Loading state
                            <div className="space-y-1">
                              <div className="h-3 w-40 rounded bg-slate-700 animate-pulse" />
                              <div className="h-3 w-28 rounded bg-slate-700 animate-pulse" />
                            </div>
                          ) : geo.unresolved ? (
                            // Geocoding failed — show coords only
                            <div className="space-y-0.5">
                              <p className="text-[11px] text-slate-400 italic">Posizione GPS non risolta</p>
                              <p className="text-[11px] font-mono text-slate-400">🌐 {coordsStr}</p>
                            </div>
                          ) : (
                            // Full structured address
                            <div className="space-y-0.5">
                              {geo.streetLine && (
                                <p className="text-[12px] font-bold text-slate-100 leading-tight">{geo.streetLine}</p>
                              )}
                              {geo.corner && (
                                <p className="text-[11px] text-slate-400 italic">angolo {geo.corner}</p>
                              )}
                              {geo.neighborhood && (
                                <p className="text-[11px] text-slate-400">{geo.neighborhood}</p>
                              )}
                              {geo.cityLine && (
                                <p className="text-[12px] font-semibold text-slate-200 leading-tight">{geo.cityLine}</p>
                              )}
                              <p className="text-[10px] font-mono text-slate-500 pt-0.5">🌐 {coordsStr}</p>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {fault.descrizione && <p className="text-xs text-slate-300 mt-2">{fault.descrizione}</p>}
                  </div>
                  <span className={`px-2 py-1 rounded-full text-[10px] font-black uppercase ${
                    fault.urgenza === "grave" || fault.urgenza === "alta" ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300"
                  }`}>{fault.stato}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => suspendFault(fault.id)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-[10px] font-black">
                    Sospendi veicolo/giro
                  </button>
                  <button onClick={() => resolveFault(fault.id)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black">
                    Risolto
                  </button>
                </div>
                <div className="border-t border-slate-800 pt-3 space-y-2">
                  <p className="text-[10px] font-black uppercase text-slate-500">Autisti online vicini</p>
                  {(fault.autisti_vicini || []).length === 0 ? (
                    <p className="text-[11px] text-slate-500">Nessun autista online vicino con GPS reale.</p>
                  ) : (
                    (fault.autisti_vicini || []).map((near: any) => {
                      const driver = driverRows.find((row) => row.aliases.includes(near.autista_id));
                      return (
                        <div key={`${fault.id}-${near.autista_id}`} className="flex items-center justify-between gap-2 bg-slate-950 rounded-lg px-2 py-2">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-white truncate">{resolveAutistaName(near.autista_id, driver?.autista?.nome)}</p>
                            <p className="text-[10px] text-slate-500">{near.distanza_km.toFixed(1)} km • {near.targa || "Targa N.D."} • {near.giro_attivo && !TECH_ID.test(near.giro_attivo) ? near.giro_attivo : near.giro_attivo ? "Giro attivo" : "Nessun giro"}</p>
                          </div>
                          <button onClick={() => assignSupport(fault.id, near.autista_id)} className="px-2 py-1 rounded bg-blue-600 text-white text-[10px] font-black">
                            assegna supporto
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* AUTISTI LIVE */}
      <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Autisti Live
        </h3>
        {driverRows.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">Nessun autista configurato.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {driverRows.map((row) => {
              const pos = positionByDriver.get(row.autista.id);
              const status = driverStatus(pos);
              const secs = pos ? Math.round(secondsSince(pos.updated_at)) : null;
              const pingLabel = secs != null ? (secs < 60 ? `${secs}s fa` : `${Math.round(secs / 60)}m fa`) : null;
              const isStuck = pos != null && (pos.speed === 0 || pos.speed === null) && secs != null && secs > 900;
              const nextStop = row.activeGiro
                ? allDeliveries
                    .filter((d) => d.giro_id === row.activeGiro?.id && d.stato !== "consegnata" && d.stato !== "anomalia" && d.stato !== "confermata")
                    .sort((a, b) => (a.optimized_order ?? a.ordine_percorso ?? 999) - (b.optimized_order ?? b.ordine_percorso ?? 999))[0]
                : undefined;
              const eta = pos && nextStop ? calcEta(pos, nextStop) : null;
              // Compute absolute ETA clock time
              const etaClockLabel: string | null = (() => {
                if (!eta) return null;
                const mins = parseInt(eta, 10);
                if (isNaN(mins)) return null;
                const arrival = new Date(Date.now() + mins * 60000);
                return arrival.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
              })();
              const isOfflineWithGiro = !row.activeGiro && pos != null;
              const isNoGps = row.activeGiro && !pos;
              return (
                <div
                  key={row.autista.id}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2 cursor-pointer hover:border-slate-700 transition-colors"
                  onClick={() => setSelectedDriverId(row.autista.id)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-white text-sm truncate">{row.autista.nome}</span>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {isStuck && (
                        <span className="text-[8px] font-black px-1.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded uppercase">Fermo</span>
                      )}
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${status === "online" ? "bg-emerald-400 animate-pulse" : status === "warning" ? "bg-amber-400" : "bg-slate-600"}`} />
                      <span className={`text-[10px] font-black uppercase ${status === "online" ? "text-emerald-400" : status === "warning" ? "text-amber-400" : "text-slate-500"}`}>
                        {status}
                      </span>
                    </div>
                  </div>

                  {pos && (
                    <div className="text-[9px] text-slate-400 space-y-0.5">
                      <div className="flex justify-between">
                        <span>Ultimo ping</span>
                        <span className="font-bold text-slate-300">{pingLabel}</span>
                      </div>
                      {pos.speed != null && (
                        <div className="flex justify-between">
                          <span>Velocità</span>
                          <span className="font-bold text-slate-300">{Math.round(pos.speed)} km/h</span>
                        </div>
                      )}
                    </div>
                  )}

                  {isNoGps && (
                    <p className="text-[9px] text-slate-500">GPS non ancora disponibile</p>
                  )}
                  {isOfflineWithGiro && <p className="text-[9px] text-amber-400">GPS presente, nessun giro attivo</p>}
                  {!row.activeGiro && !pos && (
                    <p className="text-[9px] text-slate-500">Nessun giro attivo</p>
                  )}

                  {/* Prossima consegna block — replaces the old ambiguous ETA pill */}
                  {nextStop && (
                    <div className="rounded-lg bg-blue-500/8 border border-blue-500/20 px-2.5 py-2 space-y-1">
                      <p className="text-[9px] font-black uppercase tracking-wider text-blue-400">Prossima consegna</p>
                      <p className="text-[11px] font-black text-white truncate">{nextStop.dest_ragione_sociale || "N.D."}</p>
                      {(nextStop.dest_via || nextStop.dest_comune) && (
                        <p className="text-[9px] text-slate-400 truncate">
                          {[nextStop.dest_via, nextStop.dest_comune].filter(Boolean).join(", ")}
                        </p>
                      )}
                      {eta && (
                        <div className="flex items-center justify-between pt-0.5">
                          <span className="text-[9px] text-blue-300 font-bold">ETA</span>
                          <span className="text-[11px] font-black text-blue-300">
                            {eta}{etaClockLabel ? ` · ${etaClockLabel}` : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* DDT operativi + Mappa Admin — affiancati su xl, impilati sotto */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-orange-400" />
              DDT operativi
            </h3>
            <div className="relative md:w-80">
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
              <input
                value={adminSearch}
                onChange={(e) => onAdminSearchChange(e.target.value)}
                placeholder="Cerca cliente, autista, DDT..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>
          </div>

          {/* CONTROLLO 4 — filtri rapidi (client-side) */}
          <div className="flex flex-wrap items-center gap-2">
            {([
              ["all", `Tutti (${opStats.total})`],
              ["da_fare", `Da fare (${opStats.daFare})`],
              ["consegnati", `Consegnati (${opStats.consegnati})`],
              ["parziali", `Parziali (${opStats.parziali})`],
              ["anomalie", `Anomalie (${opStats.anomalie})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wide transition-all cursor-pointer border ${
                  statusFilter === key
                    ? "bg-orange-500 border-orange-500 text-white"
                    : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full min-w-[1100px] text-xs">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
                <tr>
                  {["Stato", "Cliente / destinazione", "Indirizzo", "Mittente", "DDT", "Autista", "Targa", "Giro", "Colli", "Bolla", "POD"].map((h) => (
                    <th key={h} className="px-3 py-3 text-left font-black">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {filteredDeliveries.map((d) => {
                  const giro = report.giri.find((g) => g.id === d.giro_id);
                  const vehicle = report.veicoli?.find((v) => v.id === giro?.veicolo_id);
                  const badge = statusBadge(d);
                  return (
                    <tr key={d.id} className="hover:bg-slate-900/70">
                      <td className="px-3 py-3"><span className={`border rounded-full px-2 py-1 font-black text-[10px] ${badge.className}`}>{badge.label}</span></td>
                      <td className="px-3 py-3 font-black text-white uppercase">{d.dest_ragione_sociale || "N.D."}</td>
                      <td className="px-3 py-3">{[d.dest_via, d.dest_cap, d.dest_comune, d.dest_provincia].filter(Boolean).join(" ") || "N.D."}</td>
                      <td className="px-3 py-3">{d.mittente || "N.D."}</td>
                      <td className="px-3 py-3 font-mono">{d.doc_numero || "N.D."}</td>
                      <td className="px-3 py-3 text-white font-bold">{resolveAutistaName(d.autista_id || giro?.autista_id, d.autista_nome || d.nome_autista)}</td>
                      <td className="px-3 py-3">{vehicle?.targa || giro?.targa || "N.D."}</td>
                      <td className="px-3 py-3">{d.giro_id ? resolveGiroName(report.giri.find((g: any) => g.id === d.giro_id)) : "Non assegnato"}</td>
                      <td className="px-3 py-3 font-black">{d.esito === "parziale" ? `${colliForSum(d.colli_consegnati)}/${safeColli(d.colli) ?? "—"}` : (safeColli(d.colli) ?? "Da verificare")}</td>
                      <td className="px-3 py-3">
                        {d.foto_bolla_url
                          ? <a href={d.foto_bolla_url} target="_blank" rel="noreferrer" className="text-[9px] font-black px-2 py-1 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30 hover:bg-orange-500/40 transition-colors">📄 Bolla</a>
                          : <span className="text-[9px] text-slate-600">—</span>}
                      </td>
                      <td className="px-3 py-3">
                        {d.foto_consegna_url ? (() => {
                          const isNonCons = d.esito === "non_consegnato";
                          const isParziale = d.esito === "parziale";
                          const cls = isNonCons
                            ? "bg-rose-500/20 text-rose-300 border-rose-500/30 hover:bg-rose-500/40"
                            : isParziale
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/30 hover:bg-amber-500/40"
                            : "bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/40";
                          const label = isNonCons ? "❌ Mancata" : isParziale ? "⚠️ Parziale" : "📷 Foto";
                          return (
                            <button
                              type="button"
                              onClick={() => setPodLightboxUrl(d.foto_consegna_url!)}
                              className={`text-[9px] font-black px-2 py-1 rounded border transition-colors cursor-pointer ${cls}`}
                            >
                              {label}
                            </button>
                          );
                        })() : <span className="text-[9px] text-slate-600">—</span>}
                      </td>
                    </tr>
                  );
                })}
                {filteredDeliveries.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-3 py-10 text-center text-slate-500 font-bold">
                      Nessun DDT reale caricato
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-4 space-y-3">
          <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            Mappa Admin
          </h3>
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
            {/* Selettore autista */}
            {driverRows.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center">Nessun autista disponibile.</div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {driverRows.map((row) => (
                  <button
                    key={row.autista.id}
                    onClick={() => setSelectedDriverId(row.autista.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer border flex items-center gap-1.5 ${
                      selectedDriverId === row.autista.id
                        ? "bg-emerald-500 border-emerald-500 text-white"
                        : "bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${driverStatus(positionByDriver.get(row.autista.id)) === "online" ? "bg-emerald-400" : "bg-slate-500"}`} />
                    {row.autista.nome}
                  </button>
                ))}
              </div>
            )}

            {/* Mappa operativa — 420px desktop; mostra stop del giro selezionato + marker GPS di tutti i driver */}
            {(() => {
              const giroId = selectedDriver?.activeGiro?.id ?? null;
              const deliveriesForGiro = giroId ? allDeliveries.filter((d) => d.giro_id === giroId) : [];
              return (
                <MapView
                  consegne={deliveriesForGiro}
                  giroId={giroId}
                  showDriver={false}
                  mapHeight="420px"
                  externalMarkers={adminExternalMarkers}
                  externalPath={selectedDriverTrace}
                />
              );
            })()}
          </div>
        </div>
      </section>

      <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-white uppercase tracking-wider">Giri del giorno</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs">
            <thead className="text-slate-400 uppercase text-[10px]">
              <tr>
                {["Autista", "Targa", "Giro", "Ora partenza", "Ora fine", "DDT totali", "Consegnati", "Mancati", "Parziali", "Colli consegnati", "Km percorsi", "Stato giro", "Report finale"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {giroRows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-3 py-8 text-center text-slate-500">Nessun giro operativo aperto o assegnato oggi.</td>
                </tr>
              ) : giroRows.map((row) => (
                <tr key={row.giro.id} className="hover:bg-slate-900 text-slate-300">
                  <td className="px-3 py-3 font-black text-white">{resolveAutistaName(row.giro.autista_id, row.giro.autista_nome)}</td>
                  <td className="px-3 py-3">{row.giro.targa || "N.D."}</td>
                  <td className="px-3 py-3 text-xs leading-tight">
                    {row.giro.giro_principale && row.giro.giro_principale !== "N.D." ? <div className="mb-1"><span className="text-slate-500 uppercase text-[9px] font-black">Mattina:</span><br/>{row.giro.giro_principale}</div> : null}
                    {row.giro.giro_secondario && row.giro.giro_secondario !== "N.D." ? <div><span className="text-slate-500 uppercase text-[9px] font-black">Pomeriggio:</span><br/>{row.giro.giro_secondario}</div> : null}
                    {(!row.giro.giro_principale || row.giro.giro_principale === "N.D.") && (!row.giro.giro_secondario || row.giro.giro_secondario === "N.D.") ? resolveGiroName(row.giro) : null}
                  </td>
                  <td className="px-3 py-3">{row.giro.ora_partenza ? new Date(row.giro.ora_partenza).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "N.D."}</td>
                  <td className="px-3 py-3">{row.giro.ora_fine ? new Date(row.giro.ora_fine).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                  <td className="px-3 py-3">{row.total}</td>
                  <td className="px-3 py-3 text-emerald-300">{row.consegnati}</td>
                  <td className="px-3 py-3 text-rose-300">{row.mancati}</td>
                  <td className="px-3 py-3 text-amber-300">{row.parziali}</td>
                  <td className="px-3 py-3">{row.colli}</td>
                  <td className="px-3 py-3">
                    {(() => {
                      const gps = row.kmPercorsi;
                      const map = row.giro.km_route ?? null; // km_route = estimated from routing if available
                      if (gps != null && map != null) {
                        const diff = gps - map;
                        return (
                          <span className="space-y-0.5 block">
                            <span className="block text-slate-300">{gps.toFixed(1)} km GPS</span>
                            <span className="block text-slate-500 text-[10px]">Stimati: {map.toFixed(1)} km</span>
                            <span className={`block text-[10px] font-bold ${diff > 0 ? "text-amber-300" : "text-emerald-300"}`}>
                              {diff > 0 ? "+" : ""}{diff.toFixed(1)} km
                            </span>
                          </span>
                        );
                      }
                      if (gps != null) return <span>{gps.toFixed(1)} km</span>;
                      return <span className="text-slate-500">N.D.</span>;
                    })()}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`text-[10px] font-black px-2 py-1 rounded-full ${
                      ["aperto", "in_corso"].includes(row.giro.stato)
                        ? "bg-orange-500/10 text-orange-300"
                        : "bg-emerald-500/10 text-emerald-300"
                    }`}>
                      {["aperto", "in_corso"].includes(row.giro.stato) ? "IN CORSO" : "COMPLETATO"}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {row.giro.report_json ? (
                      <details className="max-w-xs">
                        <summary className="text-emerald-300 font-black cursor-pointer">Report finale</summary>
                        <pre className="mt-2 bg-slate-900 border border-slate-800 rounded-xl p-2 text-[10px] text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
                          {JSON.stringify(row.giro.report_json, null, 2)}
                        </pre>
                      </details>
                    ) : row.giro.stato === "chiuso" ? (
                      <span className="text-amber-300 font-black">Da inviare</span>
                    ) : (
                      <span className="text-slate-500">In corso</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-white uppercase tracking-wider">Autisti e mezzi</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-xs">
            <thead className="text-slate-400 uppercase text-[10px]">
              <tr>
                {["Autista", "Targa", "Stato", "Giro attivo", "DDT assegnati", "Consegnati", "Rimanenti", "Colli", "Ultimo aggiornamento"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {driverRows.map((row) => (
                <tr key={row.autista.id} onClick={() => setSelectedDriverId(row.autista.id)} className="hover:bg-slate-900 cursor-pointer text-slate-300">
                  <td className="px-3 py-3 font-black text-white">{row.autista.nome}</td>
                  <td className="px-3 py-3">{row.vehicle?.targa || row.activeGiro?.targa || "N.D."}</td>
                  <td className="px-3 py-3">{driverStatus(positionByDriver.get(row.autista.id))}</td>
                  <td className="px-3 py-3 text-xs leading-tight">
                    {row.activeGiro ? (
                      <>
                        {row.activeGiro.giro_principale && row.activeGiro.giro_principale !== "N.D." ? <div className="mb-1"><span className="text-slate-500 uppercase text-[9px] font-black">Mattina:</span><br/>{row.activeGiro.giro_principale}</div> : null}
                        {row.activeGiro.giro_secondario && row.activeGiro.giro_secondario !== "N.D." ? <div><span className="text-slate-500 uppercase text-[9px] font-black">Pomeriggio:</span><br/>{row.activeGiro.giro_secondario}</div> : null}
                        {(!row.activeGiro.giro_principale || row.activeGiro.giro_principale === "N.D.") && (!row.activeGiro.giro_secondario || row.activeGiro.giro_secondario === "N.D.") ? resolveGiroName(row.activeGiro) : null}
                      </>
                    ) : "Nessuno"}
                  </td>
                  <td className="px-3 py-3">{row.assigned.length}</td>
                  <td className="px-3 py-3">{row.completed.length}</td>
                  <td className="px-3 py-3">{row.remaining}</td>
                  <td className="px-3 py-3">{row.colli}</td>
                  <td className="px-3 py-3">{positionByDriver.get(row.autista.id)?.updated_at ? new Date(positionByDriver.get(row.autista.id)!.updated_at).toLocaleString("it-IT") : "N.D."}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedDriver && (
        <section className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">Report giornata — {selectedDriver.autista.nome}</h3>
            <button onClick={() => setSelectedDriverId(null)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {[
              ["Data", selectedDriver.activeGiro?.data_giro || selectedDriver.activeGiro?.data || "N.D."],
              ["Targa", selectedDriver.vehicle?.targa || selectedDriver.activeGiro?.targa || "N.D."],
              ["Giro", (() => {
                const g = selectedDriver.activeGiro;
                if (!g) return "N.D.";
                const parts = [];
                if (g.giro_principale) parts.push(`Mattina: ${g.giro_principale}`);
                if (g.giro_secondario) parts.push(`Pomeriggio: ${g.giro_secondario}`);
                return parts.length ? parts.join(" / ") : resolveGiroName(g);
              })()],
              ["Ora inizio", selectedDriver.activeGiro?.ora_inizio ? new Date(selectedDriver.activeGiro.ora_inizio).toLocaleTimeString("it-IT") : "N.D."],
              ["Ora fine", selectedDriver.activeGiro?.ora_fine ? new Date(selectedDriver.activeGiro.ora_fine).toLocaleTimeString("it-IT") : "N.D."],
              ["Km iniziali", selectedDriver.activeGiro?.km_iniziali ?? "N.D."],
              ["Km finali", selectedDriver.activeGiro?.km_finali ?? "N.D."],
              ["Km GPS reali", (() => {
                const km_f = selectedDriver.activeGiro?.km_finali;
                const km_i = selectedDriver.activeGiro?.km_iniziali;
                if (km_f != null && km_i != null) {
                  const diff = km_f - km_i;
                  const est = selectedDriver.activeGiro?.km_route ?? null;
                  if (est != null) {
                    const delta = diff - est;
                    return `${diff} km (stimati ${est} km, Δ ${delta > 0 ? "+" : ""}${delta.toFixed(1)})`;
                  }
                  return `${diff} km`;
                }
                return "N.D.";
              })()],
              ["DDT assegnati", selectedDriver.assigned.length],
              ["Consegnati", selectedDriver.completed.filter((c) => (c.esito || "consegnato") === "consegnato").length],
              ["Non consegnati", selectedDriver.completed.filter((c) => c.esito === "non_consegnato").length],
              ["Parziali", selectedDriver.completed.filter((c) => c.esito === "parziale").length],
              ["Colli consegnati", selectedDriver.colli],
              ["Colli mancanti", selectedDriver.completed.reduce((sum, c) => sum + (c.colli_mancanti || 0), 0)],
              ["Anomalie", report.anomalie.filter((a) => selectedDriver.assigned.some((d) => d.id === a.consegna_id)).length],
              ["Fuori bordo", "N.D."],
              ["Foto POD", selectedDriver.completed.filter((c) => c.foto_consegna_url).length],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                <span className="text-[9px] uppercase font-bold text-slate-500 block">{label}</span>
                <span className="font-black text-white">{value}</span>
              </div>
            ))}
          </div>

          {/* Timeline consegne */}
          {selectedDriver.assigned.length > 0 && (
            <div className="border-t border-slate-800 pt-4 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Timeline consegne</p>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {selectedDriver.assigned
                  .slice()
                  .sort((a, b) => (a.optimized_order ?? a.ordine_percorso ?? 999) - (b.optimized_order ?? b.ordine_percorso ?? 999))
                  .map((d, idx) => {
                    const closed = isClosed(d);
                    const oraEffettiva = d.ora_consegna || d.data_ora_consegna || null;
                    const oraPrevista = (d as any).time_window_start || d.ora_prevista || d.scheduled_at || null;
                    const badge = statusBadge(d);
                    
                    const formatTime = (isoString: string | null) => {
                      if (!isoString) return "N.D.";
                      if (/^\d{2}:\d{2}/.test(isoString)) return isoString.slice(0, 5);
                      const parsed = new Date(isoString);
                      if (isNaN(parsed.getTime())) return isoString;
                      return parsed.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
                    };

                    const prevStr = formatTime(oraPrevista);
                    const effStr = closed ? formatTime(oraEffettiva) : "N.D.";

                    return (
                      <div key={d.id} className="flex items-start gap-3 bg-slate-900 rounded-lg px-3 py-2">
                        <span className="text-[10px] font-black text-slate-600 w-5 flex-shrink-0 pt-0.5">{idx + 1}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-black text-white truncate">{d.dest_ragione_sociale || "N.D."}</p>
                          {(d.dest_via || d.dest_comune) && (
                            <p className="text-[9px] text-slate-500 truncate">{[d.dest_via, d.dest_comune].filter(Boolean).join(", ")}</p>
                          )}
                          <div className="flex items-center gap-3 mt-1">
                            <span className="text-[9px] text-slate-400">
                              Prevista: <span className={`font-bold ${prevStr !== "N.D." ? "text-slate-300" : "text-slate-500"}`}>{prevStr}</span>
                            </span>
                            <span className="text-[9px] text-slate-400">
                              Effettiva: <span className={`font-bold ${effStr !== "N.D." ? "text-emerald-300" : "text-slate-500"}`}>{effStr}</span>
                            </span>
                          </div>
                        </div>
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border flex-shrink-0 ${badge.className}`}>
                          {badge.label.replace(/^[^\s]+\s/, "")}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="text-xs text-slate-500 border-t border-slate-800 pt-3">
            Report basato solo su dati presenti nel database. Campi mancanti indicati come N.D.
          </div>
        </section>
      )}

      {/* POD Lightbox */}
      {podLightboxUrl && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPodLightboxUrl(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPodLightboxUrl(null)}
              className="absolute top-3 right-3 z-10 bg-slate-900/80 text-white rounded-full p-1.5 hover:bg-rose-600 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={podLightboxUrl}
              alt="Foto POD"
              className="max-w-full max-h-[90vh] object-contain block"
            />
            <a
              href={podLightboxUrl}
              target="_blank"
              rel="noreferrer"
              className="absolute bottom-3 right-3 bg-slate-900/80 hover:bg-orange-500 text-white text-[11px] font-black px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="w-3 h-3" />
              Apri originale
            </a>
            <div className="absolute bottom-3 left-3">
              <span className="bg-slate-900/80 text-slate-300 text-[9px] font-black px-2 py-1 rounded uppercase flex items-center gap-1">
                <Camera className="w-2.5 h-2.5" />
                Proof of Delivery
              </span>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
