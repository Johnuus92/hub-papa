/**
 * Indirizzi e mappe gratuiti, senza chiavi:
 * - suggerimenti mentre si scrive: Photon (komoot), basato su OpenStreetMap;
 * - mappa: OpenStreetMap incorporata;
 * - «Apri in…»: link a Google Maps e Apple Mappe (navigazione dal telefono).
 */
export interface Place {
  label: string;
  lat: number;
  lon: number;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; postcode?: string; city?: string; county?: string; state?: string; country?: string; countrycode?: string };
}

function label(p: PhotonFeature["properties"]): string {
  const street = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ""}` : "";
  const first = p.name && p.name !== p.street ? p.name : "";
  const city = p.city ?? p.county ?? "";
  const parts = [first, street, [p.postcode, city].filter(Boolean).join(" "), p.countrycode && p.countrycode !== "IT" ? p.country : ""];
  return parts.filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(", ");
}

/** Cerca indirizzi e luoghi (preferenza per l'Italia). */
export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  if (q.trim().length < 3) return [];
  const qs = new URLSearchParams({ q, limit: "6", lat: "42.5", lon: "12.5" });
  const r = await fetch(`https://photon.komoot.io/api/?${qs}`, { signal });
  if (!r.ok) return [];
  const d = (await r.json()) as { features?: PhotonFeature[] };
  const out: Place[] = [];
  for (const f of d.features ?? []) {
    const l = label(f.properties);
    if (l && !out.some((x) => x.label === l)) out.push({ label: l, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] });
  }
  return out;
}

export const googleMapsUrl = (q: string, geo?: { lat: number; lon: number }) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(geo ? `${geo.lat},${geo.lon}` : q)}`;
export const appleMapsUrl = (q: string, geo?: { lat: number; lon: number }) =>
  geo ? `https://maps.apple.com/?ll=${geo.lat},${geo.lon}&q=${encodeURIComponent(q)}` : `https://maps.apple.com/?q=${encodeURIComponent(q)}`;
export function osmEmbedUrl(geo: { lat: number; lon: number }) {
  const d = 0.006;
  const bbox = [geo.lon - d * 1.6, geo.lat - d, geo.lon + d * 1.6, geo.lat + d].map((x) => x.toFixed(5)).join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${geo.lat.toFixed(5)},${geo.lon.toFixed(5)}`;
}
