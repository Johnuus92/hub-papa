"use client";

import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Snowflake, Sun, Thermometer, type LucideIcon } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";

// Codici meteo WMO → descrizione e icona
const WMO: Record<number, [string, LucideIcon]> = {
  0: ["Sereno", Sun], 1: ["Prevalentemente sereno", CloudSun], 2: ["Parzialmente nuvoloso", CloudSun], 3: ["Coperto", Cloud],
  45: ["Nebbia", CloudFog], 48: ["Nebbia con brina", CloudFog],
  51: ["Pioviggine leggera", CloudDrizzle], 53: ["Pioviggine", CloudDrizzle], 55: ["Pioviggine intensa", CloudRain],
  56: ["Pioviggine gelata", CloudRain], 57: ["Pioviggine gelata", CloudRain],
  61: ["Pioggia debole", CloudDrizzle], 63: ["Pioggia", CloudRain], 65: ["Pioggia forte", CloudRain],
  66: ["Pioggia gelata", CloudRain], 67: ["Pioggia gelata", CloudRain],
  71: ["Neve debole", CloudSnow], 73: ["Neve", CloudSnow], 75: ["Neve forte", Snowflake], 77: ["Nevischio", CloudSnow],
  80: ["Rovesci", CloudDrizzle], 81: ["Rovesci", CloudRain], 82: ["Rovesci forti", CloudLightning],
  85: ["Rovesci di neve", CloudSnow], 86: ["Rovesci di neve", Snowflake],
  95: ["Temporale", CloudLightning], 96: ["Temporale con grandine", CloudLightning], 99: ["Temporale con grandine", CloudLightning],
};
const wmo = (c: number) => WMO[c] ?? ["", Thermometer];

interface Forecast {
  current: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; wind_speed_10m: number; weather_code: number };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: number[] };
}
interface Place { name: string; latitude: number; longitude: number; admin1?: string; country?: string }

/** Meteo gratuito da Open-Meteo (nessuna chiave). */
export default function Meteo() {
  const { state, update } = useHub();
  const city = state.settings.weatherCity;
  const [data, setData] = useState<Forecast | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!city) return;
    let cancelled = false;
    const load = () =>
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=6`,
      )
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Errore ${r.status}`))))
        .then((d: Forecast) => !cancelled && (setData(d), setErr("")))
        .catch((e: Error) => !cancelled && setErr(e.message));
    load();
    const t = setInterval(load, 30 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [city]);

  async function search(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=6&language=it&format=json`);
      const d = (await r.json()) as { results?: Place[] };
      setPlaces(d.results ?? []);
    } catch {
      setPlaces([]);
    }
  }

  function choose(p: Place) {
    update((s) => ({ ...s, settings: { ...s.settings, weatherCity: { name: p.name, lat: p.latitude, lon: p.longitude } } }));
    setPlaces(null);
    setQ("");
    setEditing(false);
  }

  if (!city || editing)
    return (
      <div className="flex flex-col gap-2">
        <form onSubmit={search} className="flex gap-2">
          <input className="input flex-1" placeholder="Scrivi la tua città, es. Bologna" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Città per il meteo" />
          <button className="btn btn-primary">Cerca</button>
          {city && <button type="button" className="btn" onClick={() => setEditing(false)}>Annulla</button>}
        </form>
        {places && (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {places.length === 0 && <li className="p-2 text-muted">Nessuna città trovata.</li>}
            {places.map((p) => (
              <li key={`${p.latitude},${p.longitude}`}>
                <button className="w-full p-2 text-left hover:bg-hover" onClick={() => choose(p)}>
                  {p.name} <span className="text-muted">{[p.admin1, p.country].filter(Boolean).join(", ")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );

  if (err) return <p className="text-muted">Meteo non disponibile ({err}).</p>;
  if (!data) return <p className="text-muted">Carico il meteo di {city.name}…</p>;

  const [desc, icon] = wmo(data.current.weather_code);
  const day = (iso: string, i: number) => (i === 0 ? "Oggi" : new Date(iso + "T12:00").toLocaleDateString("it-IT", { weekday: "short" }));

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-4">
        {(() => { const I = icon; return <I size={52} strokeWidth={1.5} className="text-accent" aria-hidden />; })()}
        <div>
          <div className="text-[2em] font-semibold leading-none tabular-nums">{Math.round(data.current.temperature_2m)}°</div>
          <div>{desc} · {city.name}</div>
          <div className="text-[0.85em] text-muted">
            Percepita {Math.round(data.current.apparent_temperature)}° · Umidità {data.current.relative_humidity_2m}% · Vento {Math.round(data.current.wind_speed_10m)} km/h
          </div>
          <button className="text-[0.85em] text-muted underline" onClick={() => setEditing(true)}>Cambia città</button>
        </div>
      </div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {data.daily.time.map((t, i) => {
          const [d, ic] = wmo(data.daily.weather_code[i]);
          return (
            <li key={t} className="rounded-lg border border-line px-2 py-2 text-center" title={d}>
              <div className="text-[0.85em] capitalize text-muted">{day(t, i)}</div>
              <div className="my-1 flex justify-center text-muted" aria-hidden>{(() => { const I = ic; return <I size={26} strokeWidth={1.6} />; })()}</div>
              <div className="tabular-nums"><strong>{Math.round(data.daily.temperature_2m_max[i])}°</strong> <span className="text-muted">{Math.round(data.daily.temperature_2m_min[i])}°</span></div>
              <div className="flex items-center justify-center gap-0.5 text-[0.75em] text-muted"><Droplets size={11} /> {data.daily.precipitation_probability_max[i] ?? 0}%</div>
              <span className="sr-only">{d}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
