/**
 * General home areas (PRIV-1: we store an area, never an address). Coordinates are approximate
 * area centroids, used only to estimate travel time.
 */
export const AREAS = {
  "rvk-101": { label: "Reykjavík 101 – Miðborg", municipality: "Reykjavík", lat: 64.1466, lng: -21.9426 },
  "rvk-103-108": { label: "Reykjavík 103/108 – Háaleiti, Bústaðir", municipality: "Reykjavík", lat: 64.1305, lng: -21.8771 },
  "rvk-104-105": { label: "Reykjavík 104/105 – Laugardalur, Hlíðar", municipality: "Reykjavík", lat: 64.1418, lng: -21.8853 },
  "rvk-107": { label: "Reykjavík 107 – Vesturbær", municipality: "Reykjavík", lat: 64.1467, lng: -21.9655 },
  "rvk-109-111": { label: "Reykjavík 109/111 – Breiðholt", municipality: "Reykjavík", lat: 64.1033, lng: -21.8366 },
  "rvk-110": { label: "Reykjavík 110 – Árbær", municipality: "Reykjavík", lat: 64.1178, lng: -21.7913 },
  "rvk-112": { label: "Reykjavík 112 – Grafarvogur", municipality: "Reykjavík", lat: 64.1366, lng: -21.7909 },
  "rvk-113": { label: "Reykjavík 113 – Grafarholt, Úlfarsárdalur", municipality: "Reykjavík", lat: 64.1257, lng: -21.7576 },
  kopavogur: { label: "Kópavogur", municipality: "Kópavogur", lat: 64.1123, lng: -21.9087 },
  gardabaer: { label: "Garðabær", municipality: "Garðabær", lat: 64.0886, lng: -21.9225 },
  hafnarfjordur: { label: "Hafnarfjörður", municipality: "Hafnarfjörður", lat: 64.0671, lng: -21.9377 },
  mosfellsbaer: { label: "Mosfellsbær", municipality: "Mosfellsbær", lat: 64.1667, lng: -21.7 },
  seltjarnarnes: { label: "Seltjarnarnes", municipality: "Seltjarnarnes", lat: 64.1531, lng: -22.0028 },
  akureyri: { label: "Akureyri", municipality: "Akureyri", lat: 65.6835, lng: -18.0878 },
  alftanes: { label: "Álftanes (Garðabær)", municipality: "Garðabær", lat: 64.1043, lng: -22.0028 },
  dalabyggd: { label: "Dalabyggð – Búðardalur", municipality: "Dalabyggð", lat: 65.1077, lng: -21.7656 },
  hunabyggd: { label: "Húnabyggð – Blönduós", municipality: "Húnabyggð", lat: 65.6603, lng: -20.2873 },
} as const;

export type AreaKey = keyof typeof AREAS;
export const AREA_KEYS = Object.keys(AREAS) as AreaKey[];

export function isArea(x: unknown): x is AreaKey {
  return typeof x === "string" && x in AREAS;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * Rough door-to-door travel estimate in the capital area (car / parent drop-off):
 * 1.35 × straight-line distance at 30 km/h average, plus 5 min overhead.
 */
export function travelMinutes(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const km = haversineKm(a, b) * 1.35;
  return Math.round(5 + (km / 30) * 60);
}
