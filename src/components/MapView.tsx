import { useEffect, useMemo, useRef, useState } from "react";
import type { ConsegnaRecord } from "../types";
import { buildGeocodeUrls } from "../lib/geocode";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

export interface ExternalMarker {
  lat: number;
  lng: number;
  label: string;       // short text displayed inside the marker circle
  popupHtml: string;   // raw HTML for the Leaflet popup
  color?: string;      // fill color, defaults to blue
}

export interface ExternalPathPoint {
  lat: number;
  lng: number;
  recorded_at?: string;
}

interface MapViewProps {
  consegne: ConsegnaRecord[];
  giroId?: string | null;
  autistaId?: string | null;
  // Phone map shows the live driver GPS; admin has no driver GPS so it passes false.
  showDriver?: boolean;
  // CSS height for the map container (driver default stays compact; admin passes "420px")
  mapHeight?: string;
  // External driver markers from DB polling (admin only, separate from stop markers)
  externalMarkers?: ExternalMarker[];
  // External real GPS trace from DB polling/history (admin only)
  externalPath?: ExternalPathPoint[];
  // When set, center the map on this stop and show a "Apri in Google Maps" button
  focusStop?: { lat: number | null; lng: number | null; address: string; label: string } | null;
}

// Marker color by stato/esito — spec:
// consegnata=verde, parziale=arancione, anomalia/non consegnato=rosso, da fare=blu scuro
function markerColor(c: ConsegnaRecord): string {
  if (c.esito === "parziale") return "#f59e0b";                              // arancione
  if (c.stato === "anomalia" || c.esito === "non_consegnato") return "#ef4444"; // rosso
  if (c.stato === "consegnata" || c.esito === "consegnato") return "#10b981"; // verde
  return "#1e3a8a";                                                          // blu scuro = da fare
}

function statoLabel(c: ConsegnaRecord): string {
  if (c.esito === "non_consegnato") return "NON CONS.";
  if (c.esito === "parziale") return "PARZIALE";
  if (c.stato === "anomalia") return "ANOMALIA";
  if (c.stato === "consegnata" || c.esito === "consegnato") return "CONSEGNATA";
  if (c.stato === "in_corso") return "IN CORSO";
  return "DA FARE";
}

function makeIcon(num: number, color: string): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:12px;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);font-family:sans-serif;">${num}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -18],
  });
}

function makeExternalIcon(label: string, color: string): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;border-radius:50%;width:38px;height:38px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:9px;border:3px solid #fff;box-shadow:0 2px 14px rgba(0,0,0,.55);font-family:sans-serif;text-align:center;line-height:1.1;padding:2px;">${label}</div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -22],
  });
}

function driverIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="width:16px;height:16px;background:#3b82f6;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 5px rgba(59,130,246,.25);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function fullAddress(c: ConsegnaRecord): string {
  return [c.dest_via, c.dest_cap, c.dest_comune, c.dest_provincia].filter(Boolean).join(", ");
}

function numericValue(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function routeOrder(c: ConsegnaRecord): number | null {
  const row = c as ConsegnaRecord & { stop_order?: unknown };
  return numericValue(row.stop_order) ?? numericValue(c.optimized_order) ?? numericValue(c.ordine_percorso);
}

function routeFallback(c: ConsegnaRecord): string {
  return c.created_at || c.doc_numero || c.id;
}

function navUrl(c: ConsegnaRecord, coords: { lat: number; lng: number } | null): string {
  if (coords) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress(c))}`;
}

function popupHtml(c: ConsegnaRecord, num: number, coords: { lat: number; lng: number } | null): string {
  const color = markerColor(c);
  const label = statoLabel(c);
  const addr = [c.dest_via, c.dest_cap, c.dest_comune].filter(Boolean).join(", ");
  return `
    <div style="font-family:sans-serif;min-width:200px;max-width:240px;padding:4px 0;">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
        <div style="background:${color};color:#fff;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:11px;flex-shrink:0;">${num}</div>
        <span style="font-size:11px;font-weight:900;text-transform:uppercase;color:#111;line-height:1.2;">${c.dest_ragione_sociale || "N.D."}</span>
      </div>
      <p style="font-size:11px;color:#64748b;margin:0 0 2px;">${addr || "—"}</p>
      ${c.doc_numero ? `<p style="font-size:10px;color:#94a3b8;margin:0 0 2px;">DDT: ${c.doc_numero}</p>` : ""}
      <p style="font-size:10px;color:#94a3b8;margin:0 0 6px;">Colli: ${c.colli ?? "—"}</p>
      <span style="font-size:10px;font-weight:800;background:${color};color:#fff;padding:2px 7px;border-radius:999px;text-transform:uppercase;">${label}</span>
      <br/><a href="${navUrl(c, coords)}" target="_blank" rel="noreferrer"
        style="display:inline-block;margin-top:8px;background:#f97316;color:#fff;border-radius:8px;padding:5px 12px;font-size:11px;font-weight:900;text-decoration:none;text-transform:uppercase;">
        ▶ Naviga
      </a>
    </div>`;
}

// Sort exactly like the Operativo itinerary so marker numbers match the list
function routeSort(list: ConsegnaRecord[]): ConsegnaRecord[] {
  return [...list].sort((a, b) => {
    const orderA = routeOrder(a);
    const orderB = routeOrder(b);
    if (orderA != null && orderB != null && orderA !== orderB) return orderA - orderB;
    if (orderA != null && orderB == null) return -1;
    if (orderA == null && orderB != null) return 1;
    return routeFallback(a).localeCompare(routeFallback(b));
  });
}

interface DriverPositionRow {
  autista_id?: string | null;
  giro_id?: string | null;
  lat: number | string | null;
  lng: number | string | null;
  updated_at?: string | null;
}

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    legs?: Array<{
      distance?: number;
      duration?: number;
    }>;
    geometry?: {
      type?: string;
      coordinates?: Array<[number, number]>;
    };
  }>;
}

interface StopEta {
  stopId: string;
  etaAt: Date | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
}

interface RouteMetrics {
  totalDistanceMeters: number | null;
  totalDurationSeconds: number | null;
  stopEtas: StopEta[];
}

function formatDistance(meters: number | null): string {
  if (meters == null || !Number.isFinite(meters)) return "N.D.";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds)) return "N.D.";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatEtaTime(date: Date | null): string {
  if (!date) return "N.D.";
  return date.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

export function MapView({ consegne, giroId, autistaId, showDriver = true, mapHeight = "330px", externalMarkers, externalPath, focusStop }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);
  const polylineRef = useRef<L.Polyline | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const externalMarkersRef = useRef<L.Marker[]>([]);
  const externalPathRef = useRef<L.Polyline | null>(null);
  const focusMarkerRef = useRef<L.Marker | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const fitSigRef = useRef<string>("");

  // Client-side geocoding fallback for stops the backend left without coordinates.
  const [geoCache, setGeoCache] = useState<Record<string, { lat: number; lng: number }>>({});
  const [geocodingCount, setGeocodingCount] = useState(0);
  const [driverPos, setDriverPos] = useState<{ lat: number; lng: number } | null>(null);
  const [lastKnownDriverPos, setLastKnownDriverPos] = useState<{ lat: number; lng: number; updated_at?: string | null } | null>(null);
  const [routeWarning, setRouteWarning] = useState<string | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const geocodingInFlight = useRef<Set<string>>(new Set());
  const repairTriggered = useRef(false);
  const hasMapContent = consegne.length > 0 || Boolean(showDriver && giroId) || (externalMarkers?.length ?? 0) > 0 || (externalPath?.length ?? 0) > 0;
  const orderedConsegne = useMemo(() => routeSort(consegne), [consegne]);
  const etaByStopId = useMemo(() => {
    return new Map((routeMetrics?.stopEtas || []).map((eta) => [eta.stopId, eta]));
  }, [routeMetrics]);
  const effectiveDriverPos = driverPos ?? lastKnownDriverPos;

  // Effective coords: DB coords first, else client-geocoded cache
  const coordsOf = (c: ConsegnaRecord): { lat: number; lng: number } | null => {
    const dbLat = numericValue(c.dest_lat);
    const dbLng = numericValue(c.dest_lng);
    if (dbLat != null && dbLng != null) return { lat: dbLat, lng: dbLng };
    const g = geoCache[c.id];
    return g ? { lat: g.lat, lng: g.lng } : null;
  };

  const routeSignature = useMemo(() => {
    const parts: string[] = [];
    if (effectiveDriverPos) {
      // Round GPS enough to ignore normal jitter; route recalculates after meaningful movement.
      parts.push(`driver:${effectiveDriverPos.lat.toFixed(4)},${effectiveDriverPos.lng.toFixed(4)}`);
    }
    orderedConsegne.forEach((c, idx) => {
      const coords = coordsOf(c);
      parts.push(`${idx + 1}:${c.id}:${coords ? `${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}` : "no-coords"}`);
    });
    return parts.join("|");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderedConsegne, geoCache, effectiveDriverPos?.lat, effectiveDriverPos?.lng]);

  // 1) Init map once
  useEffect(() => {
    if (!hasMapContent || !containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: [45.464, 9.188], zoom: 11 });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [hasMapContent]);

  // 2) Watch driver GPS
  useEffect(() => {
    if (!showDriver || !navigator.geolocation) return;
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => setDriverPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
    return () => {
      if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current);
    };
  }, []);

  // 2b) Last known driver GPS from driver_positions. This keeps the driver marker
  // visible while the browser GPS watcher warms up, using only real stored data.
  useEffect(() => {
    if (!showDriver || !giroId) return;
    let cancelled = false;

    const loadLastKnownPosition = () => {
      fetch("/api/autisti/posizioni")
        .then((res) => (res.ok ? res.json() : []))
        .then((rows: DriverPositionRow[]) => {
          if (cancelled || !Array.isArray(rows)) return;
          const match = rows.find((row) => {
            const sameGiro = !row.giro_id || row.giro_id === giroId;
            const sameDriver = !autistaId || !row.autista_id || row.autista_id === autistaId;
            return sameGiro && sameDriver;
          });
          const lat = numericValue(match?.lat);
          const lng = numericValue(match?.lng);
          if (lat != null && lng != null) {
            setLastKnownDriverPos({ lat, lng, updated_at: match?.updated_at ?? null });
          }
        })
        .catch(() => {});
    };

    loadLastKnownPosition();
    const interval = window.setInterval(loadLastKnownPosition, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [showDriver, giroId, autistaId]);

  // 3) Client-side geocode any stop missing coordinates (sequential, rate-limited for Nominatim)
  useEffect(() => {
    const missing = consegne.filter(
      (c) =>
        (c.dest_lat == null || c.dest_lng == null) &&
        !geoCache[c.id] &&
        !geocodingInFlight.current.has(c.id) &&
        fullAddress(c).trim().length > 0
    );
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach((c) => geocodingInFlight.current.add(c.id));
    setGeocodingCount((n) => n + missing.length);

    (async () => {
      for (const c of missing) {
        if (cancelled) break;
        const addrStr = fullAddress(c);
        const urls = buildGeocodeUrls(c);
        let found: { lat: number; lng: number } | null = null;
        try {
          for (let attempt = 0; attempt < urls.length && !cancelled && !found; attempt++) {
            const res = await fetch(urls[attempt], { headers: { Accept: "application/json" } });
            if (res.ok) {
              const data = (await res.json()) as Array<{ lat: string; lon: string }>;
              const first = data[0];
              if (first) {
                found = { lat: Number(first.lat), lng: Number(first.lon) };
              }
            }
            // Respect Nominatim ~1 req/sec usage policy between attempts
            if (!found && attempt < urls.length - 1) await new Promise((r) => setTimeout(r, 1100));
          }
          if (found && !cancelled) {
            setGeoCache((prev) => ({ ...prev, [c.id]: found! }));
          } else if (!found) {
            console.warn(`[geocode] FALLITO dopo ${urls.length} tentativi per "${addrStr}" (cliente: ${c.dest_ragione_sociale})`);
          }
        } catch (e) {
          console.warn(`[geocode] errore rete per "${addrStr}":`, e);
        } finally {
          geocodingInFlight.current.delete(c.id);
          if (!cancelled) setGeocodingCount((n) => Math.max(0, n - 1));
        }
        // Pause before next stop to stay within rate limit
        await new Promise((r) => setTimeout(r, 1100));
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consegne]);

  // 3b) Trigger server-side geocoding repair for failed stops (once per giro load)
  useEffect(() => {
    if (!giroId || repairTriggered.current) return;
    const hasFailed = consegne.some((c) => (c.geocoding_status === "failed" || c.geocoding_status === "pending") && c.dest_lat == null);
    if (!hasFailed) return;
    repairTriggered.current = true;
    fetch(`/api/giri/${giroId}/repair-geocoding`, { method: "POST" }).catch(() => {});
  }, [consegne, giroId]);

  // 4) Draw markers + polyline + fit (re-runs when data, geocode cache, or driver pos change)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const abortController = new AbortController();
    let cancelled = false;

    // Clear previous markers + polyline
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }
    setRouteWarning(null);
    setRouteMetrics(null);

    const routePoints: L.LatLng[] = [];
    if (effectiveDriverPos) routePoints.push(L.latLng(effectiveDriverPos.lat, effectiveDriverPos.lng));
    const routedStops: ConsegnaRecord[] = [];

    orderedConsegne.forEach((c, idx) => {
      const coords = coordsOf(c);
      if (!coords) return;
      const num = idx + 1;
      const marker = L.marker([coords.lat, coords.lng], { icon: makeIcon(num, markerColor(c)) })
        .addTo(map)
        .bindPopup(popupHtml(c, num, coords), { maxWidth: 260 });
      markersRef.current.push(marker);
      routePoints.push(L.latLng(coords.lat, coords.lng));
      routedStops.push(c);
    });

    // Polyline connecting driver → stop1 → stop2 → ...
    const drawRoute = (points: L.LatLng[], isFallback = false) => {
      if (cancelled || points.length < 2) return;
      if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
      polylineRef.current = L.polyline(points, {
        color: "#2563eb",
        weight: 5,
        opacity: 0.85,
      }).addTo(map);

      const boundsPoints = [...points, ...routePoints];
      const sig = boundsPoints.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
      if (sig !== fitSigRef.current) {
        fitSigRef.current = sig;
        try {
          map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45], maxZoom: 15 });
        } catch {
          /* noop */
        }
      }

      setRouteWarning(isFallback ? "Percorso stradale non disponibile, visualizzata linea approssimativa" : null);
    };

    const loadRoadRoute = async () => {
      if (routePoints.length < 2) return;
      try {
        const coords = routePoints.map((p) => `${p.lng},${p.lat}`).join(";");
        const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;
        const res = await fetch(url, { signal: abortController.signal, headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
        const data = (await res.json()) as OsrmRouteResponse;
        const route = data.routes?.[0];
        const geometry = route?.geometry?.coordinates;
        if (data.code !== "Ok" || !Array.isArray(geometry) || geometry.length < 2) {
          throw new Error(data.code || "OSRM route missing");
        }
        const roadPoints = geometry
          .map(([lng, lat]) => L.latLng(lat, lng))
          .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (roadPoints.length < 2) throw new Error("OSRM geometry invalid");
        if (cancelled) return;
        const legs = Array.isArray(route?.legs) ? route.legs : [];
        const hasDriverStart = Boolean(effectiveDriverPos);
        const stopEtas = routedStops.map((stop, stopIndex) => {
          const legEndIndex = hasDriverStart ? stopIndex : stopIndex - 1;
          if (legEndIndex < 0) {
            return { stopId: stop.id, etaAt: null, durationSeconds: null, distanceMeters: null };
          }
          const usedLegs = legs.slice(0, legEndIndex + 1);
          if (usedLegs.length !== legEndIndex + 1) {
            return { stopId: stop.id, etaAt: null, durationSeconds: null, distanceMeters: null };
          }
          const durationSeconds = usedLegs.reduce<number | null>((sum, leg) => {
            const duration = numericValue(leg.duration);
            return sum == null || duration == null ? null : sum + duration;
          }, 0);
          const distanceMeters = usedLegs.reduce<number | null>((sum, leg) => {
            const distance = numericValue(leg.distance);
            return sum == null || distance == null ? null : sum + distance;
          }, 0);
          const etaAt = durationSeconds != null ? new Date(Date.now() + durationSeconds * 1000) : null;
          return { stopId: stop.id, etaAt, durationSeconds, distanceMeters };
        });
        setRouteMetrics({
          totalDistanceMeters: numericValue(route?.distance),
          totalDurationSeconds: numericValue(route?.duration),
          stopEtas,
        });
        drawRoute(roadPoints);
      } catch {
        if (!abortController.signal.aborted) {
          setRouteMetrics(null);
          drawRoute(routePoints, true);
        }
      }
    };

    if (routePoints.length >= 2) {
      void loadRoadRoute();
    }

    return () => {
      cancelled = true;
      abortController.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSignature]);

  // 4b) Move the driver marker independently from route rendering, so GPS jitter
  // does not redraw stops, timeline, or OSRM route.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (effectiveDriverPos) {
      if (!driverMarkerRef.current) {
        driverMarkerRef.current = L.marker([effectiveDriverPos.lat, effectiveDriverPos.lng], {
          icon: driverIcon(),
          zIndexOffset: 1000,
        }).addTo(map);
      } else {
        driverMarkerRef.current.setLatLng([effectiveDriverPos.lat, effectiveDriverPos.lng]);
      }
    } else if (driverMarkerRef.current) {
      driverMarkerRef.current.remove();
      driverMarkerRef.current = null;
    }
  }, [effectiveDriverPos]);

  // 5) External driver markers (admin fleet view — positions from DB polling, managed separately)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    externalMarkersRef.current.forEach((m) => m.remove());
    externalMarkersRef.current = [];
    if (!externalMarkers || externalMarkers.length === 0) return;

    const latLngs: L.LatLng[] = [];
    externalMarkers.forEach((em) => {
      const marker = L.marker([em.lat, em.lng], {
        icon: makeExternalIcon(em.label, em.color || "#3b82f6"),
        zIndexOffset: 2000,
      })
        .addTo(map)
        .bindPopup(em.popupHtml, { maxWidth: 290 });
      externalMarkersRef.current.push(marker);
      latLngs.push(L.latLng(em.lat, em.lng));
    });

    // Fit to driver positions only when there are no delivery stops to centre on
    if (consegne.length === 0 && latLngs.length > 0) {
      try {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [50, 50], maxZoom: 13 });
      } catch { /* noop */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalMarkers]);

  // 6) External GPS path (admin live trace)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (externalPathRef.current) {
      externalPathRef.current.remove();
      externalPathRef.current = null;
    }
    const points = (externalPath || []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (points.length < 2) return;
    const latLngs = points.map((p) => L.latLng(p.lat, p.lng));
    externalPathRef.current = L.polyline(latLngs, {
      color: "#2563eb",
      weight: 4,
      opacity: 0.75,
    }).addTo(map);
    if (consegne.length === 0 && (!externalMarkers || externalMarkers.length === 0)) {
      try {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [50, 50], maxZoom: 15 });
      } catch { /* noop */ }
    }
  }, [externalPath, consegne.length, externalMarkers]);

  // 7) Pan + highlight marker when focusStop changes
  useEffect(() => {
    const map = mapRef.current;
    if (focusMarkerRef.current) {
      focusMarkerRef.current.remove();
      focusMarkerRef.current = null;
    }
    if (!map || !focusStop || focusStop.lat == null || focusStop.lng == null) return;
    const { lat, lng, label } = focusStop;
    const icon = L.divIcon({
      className: "",
      html: `<div style="background:#f97316;color:#fff;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:16px;border:3px solid #fff;box-shadow:0 0 0 6px rgba(249,115,22,.35),0 4px 12px rgba(0,0,0,.4);font-family:sans-serif;">▶</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -22],
    });
    const marker = L.marker([lat, lng], { icon })
      .addTo(map)
      .bindPopup(`<div style="font-family:sans-serif;font-size:12px;font-weight:900;">${label}</div>`, { maxWidth: 200 });
    focusMarkerRef.current = marker;
    map.flyTo([lat, lng], 15, { animate: true, duration: 0.8 });
    marker.openPopup();
  }, [focusStop]);

  if (!hasMapContent) {
    return (
      <div className="bg-white border border-slate-200 rounded-[2rem] p-10 text-center text-slate-400 text-xs font-bold">
        Nessuna posizione GPS reale ricevuta
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Diagnostic counter: visible during geocoding and for 3s after */}
      {(() => {
        const total = consegne.length;
        const geocoded = consegne.filter((c) => c.dest_lat != null && c.dest_lng != null).length;
        const clientGeocoded = Object.keys(geoCache).length;
        const pending = geocodingCount;
        const failed = total - geocoded - clientGeocoded - pending;
        const rendered = geocoded + clientGeocoded;
        if (pending > 0 || rendered < total) {
          return (
            <div className="flex items-center gap-2 px-1 text-[10px] font-black uppercase tracking-wider text-amber-500">
              {pending > 0 && <span className="w-2 h-2 border-2 border-amber-500 border-t-transparent rounded-full animate-spin inline-block" />}
              <span>
                [{pending > 0 ? "geocoding" : "map"}] total={total} geocoded={rendered} pending={pending}{failed > 0 ? ` failed=${failed}` : ""}
              </span>
            </div>
          );
        }
        return null;
      })()}

      {routeWarning && (
        <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl text-[11px] font-bold text-amber-700">
          {routeWarning}
        </div>
      )}

      {focusStop && (
        <div className="bg-orange-50 border-2 border-orange-400 rounded-2xl p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[9px] font-black uppercase text-orange-500 tracking-wider">📍 Navigazione verso</p>
            <p className="text-xs font-black text-slate-900 truncate mt-0.5">{focusStop.label}</p>
            {focusStop.address && (
              <p className="text-[11px] text-slate-500 truncate">{focusStop.address}</p>
            )}
          </div>
          {(focusStop.lat != null && focusStop.lng != null) ? (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${focusStop.lat},${focusStop.lng}`}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white font-black text-[10px] rounded-xl uppercase whitespace-nowrap"
            >
              Apri in Maps
            </a>
          ) : focusStop.address ? (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(focusStop.address)}`}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white font-black text-[10px] rounded-xl uppercase whitespace-nowrap"
            >
              Apri in Maps
            </a>
          ) : null}
        </div>
      )}

      <div
        ref={containerRef}
        style={{ height: mapHeight, borderRadius: "1.5rem", overflow: "hidden", border: "1px solid #e2e8f0" }}
      />

      <div className="flex items-center gap-4 px-1 flex-wrap">
        {[
          { color: "#10b981", label: "Consegnata" },
          { color: "#f59e0b", label: "Parziale" },
          { color: "#ef4444", label: "Anomalia" },
          { color: "#1e3a8a", label: "Da fare" },
          { color: "#3b82f6", label: "Posizione autista" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div style={{ background: color, width: 10, height: 10, borderRadius: "50%" }} />
            <span className="text-[10px] font-bold text-slate-500">{label}</span>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100">
          <div className="px-4 py-3">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Km stimati</p>
            <p className="text-lg font-black text-slate-900">{formatDistance(routeMetrics?.totalDistanceMeters ?? null)}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Durata stimata</p>
            <p className="text-lg font-black text-slate-900">{formatDuration(routeMetrics?.totalDurationSeconds ?? null)}</p>
          </div>
        </div>
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500">Timeline giro</h3>
          <span className="text-[10px] font-bold text-slate-400">OSRM strada</span>
        </div>
        <div className="divide-y divide-slate-100">
          {orderedConsegne.map((c, idx) => {
            const eta = etaByStopId.get(c.id);
            const hasCoords = Boolean(coordsOf(c));
            return (
              <div key={c.id} className="px-4 py-3 flex items-start gap-3">
                <div className="flex flex-col items-center shrink-0">
                  <div
                    className="w-7 h-7 rounded-full text-white text-[11px] font-black flex items-center justify-center"
                    style={{ background: markerColor(c) }}
                  >
                    {idx + 1}
                  </div>
                  {idx < orderedConsegne.length - 1 && <div className="w-px h-7 bg-slate-200 mt-1" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-800 truncate">{c.dest_ragione_sociale || "Destinatario N.D."}</p>
                      <p className="text-[10px] font-bold text-slate-400 truncate">{c.doc_numero ? `DDT ${c.doc_numero}` : "DDT N.D."}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-black text-blue-700">{hasCoords ? formatEtaTime(eta?.etaAt ?? null) : "N.D."}</p>
                      <p className="text-[10px] font-bold text-slate-400">{hasCoords ? formatDuration(eta?.durationSeconds ?? null) : "N.D."}</p>
                    </div>
                  </div>
                  <div className="mt-1 flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-500">Distanza cumulata: {hasCoords ? formatDistance(eta?.distanceMeters ?? null) : "N.D."}</span>
                  </div>
                </div>
              </div>
            );
          })}
          {orderedConsegne.length === 0 && (
            <div className="px-4 py-5 text-xs font-bold text-slate-400 text-center">Timeline non disponibile</div>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500">Itinerario</h3>
          {effectiveDriverPos ? (
            <span className="text-[10px] font-bold text-blue-600">Posizione autista attiva</span>
          ) : showDriver ? (
            <span className="text-[10px] font-bold text-amber-600">Posizione autista non ancora disponibile</span>
          ) : null}
        </div>
        <div className="divide-y divide-slate-100">
          {orderedConsegne.map((c, idx) => {
            const coords = coordsOf(c);
            return (
              <div key={c.id} className="px-4 py-3 flex items-start gap-3">
                <div
                  className="w-7 h-7 rounded-full text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: markerColor(c) }}
                >
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-slate-800 truncate">{c.dest_ragione_sociale || "Destinatario N.D."}</p>
                  <p className="text-[11px] font-semibold text-slate-500 leading-snug">{fullAddress(c) || "Indirizzo N.D."}</p>
                  <div className="mt-1 flex items-center gap-2 flex-wrap">
                    {c.doc_numero && <span className="text-[10px] font-bold text-slate-400">DDT {c.doc_numero}</span>}
                    {coords ? (
                      <span className="text-[10px] font-bold text-emerald-600">coordinate presenti</span>
                    ) : (
                      <span className="text-[10px] font-bold text-amber-600">indirizzo senza coordinate</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {orderedConsegne.length === 0 && (
            <div className="px-4 py-5 text-xs font-bold text-slate-400 text-center">Nessuno stop assegnato al giro attivo</div>
          )}
        </div>
      </div>
    </div>
  );
}
