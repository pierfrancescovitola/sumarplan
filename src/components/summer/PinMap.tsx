"use client";
/**
 * Mappa OpenStreetMap (Leaflet) con un punto per attività. Leaflet usa `window`, quindi viene
 * importato solo nel browser. Cerchi al posto delle icone di default (evita il problema delle immagini).
 */
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";

export type Pin = { id: number; lat: number; lng: number; label: string };

const REYKJAVIK: [number, number] = [64.12, -21.86];

export function PinMap({ pins, home, active, onSelect }: { pins: Pin[]; home: { lat: number; lng: number } | null; active: number | null; onSelect: (id: number) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dead = false;
    import("leaflet").then((mod) => {
      if (dead || !el.current || map.current) return;
      const L = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as typeof Leaflet);
      lib.current = L;
      map.current = L.map(el.current, { scrollWheelZoom: false }).setView(REYKJAVIK, 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "&copy; OpenStreetMap contributors" }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      setReady(true);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Ridisegna i punti (anche quando cambia quello evidenziato).
  useEffect(() => {
    const L = lib.current;
    if (!ready || !L || !layer.current) return;
    layer.current.clearLayers();
    if (home) {
      L.circleMarker([home.lat, home.lng], { radius: 7, color: "#92400e", fillColor: "#e9bd73", fillOpacity: 1, weight: 2 }).bindTooltip("Home area").addTo(layer.current);
    }
    for (const p of pins) {
      const on = p.id === active;
      L.circleMarker([p.lat, p.lng], { radius: on ? 10 : 7, color: "#ffffff", weight: 2, fillColor: on ? "#1b3c45" : "#2f8290", fillOpacity: on ? 1 : 0.85 })
        .bindTooltip(p.label, { permanent: on, direction: "top", offset: [0, -8] })
        .on("click", () => onSelect(p.id))
        .addTo(layer.current);
    }
  }, [ready, pins, home, active, onSelect]);

  // Inquadra tutti i punti quando cambia l'insieme (non quando cambia l'evidenziato).
  const boundsKey = pins.map((p) => p.id).join(",");
  useEffect(() => {
    const L = lib.current;
    if (!ready || !L || !map.current) return;
    map.current.invalidateSize(); // il contenitore può aver cambiato dimensione dopo il primo render
    const pts: [number, number][] = pins.map((p) => [p.lat, p.lng]);
    if (home) pts.push([home.lat, home.lng]);
    if (pts.length > 1) map.current.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 13 });
    else if (pts.length === 1) map.current.setView(pts[0], 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, boundsKey, home?.lat, home?.lng]);

  return <div ref={el} className="h-full min-h-72 w-full overflow-hidden rounded-2xl ring-1 ring-slate-200" aria-label="Map of suggested activities" />;
}
