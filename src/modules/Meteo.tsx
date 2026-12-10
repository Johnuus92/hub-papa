"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useHub } from "@/lib/store";

// Codici meteo WMO → descrizione e icona
const WMO: Record<number, [string, string]> = {
  0: ["Sereno", "☀️"], 1: ["Prevalentemente sereno", "🌤️"], 2: ["Parzialmente nuvoloso", "⛅"], 3: ["Coperto", "☁️"],
  45: ["Nebbia", "🌫️"], 48: ["Nebbia con brina", "🌫️"],
  51: ["Pioviggine leggera", "🌦️"], 53: ["Pioviggine", "🌦️"], 55: ["Pioviggine intensa", "🌧️"],
  56: ["Pioviggine gelata", "🌧️"], 57: ["Pioviggine gelata", "🌧️"],
  61: ["Pioggia debole", "🌦️"], 63: ["Pioggia", "🌧️"], 65: ["Pioggia forte", "🌧️"],
  66: ["Pioggia gelata", "🌧️"], 67: ["Pioggia gelata", "🌧️"],
  71: ["Neve debole", "🌨️"], 73: ["Neve", "🌨️"], 75: ["Neve forte", "❄️"], 77: ["Nevischio", "🌨️"],
  80: ["Rovesci", "🌦️"], 81: ["Rovesci", "🌧️"], 82: ["Rovesci forti", "⛈️"],
  85: ["Rovesci di neve", "🌨️"], 86: ["Rovesci di neve", "❄️"],
  95: ["Temporale", "⛈️"], 96: ["Temporale con grandine", "⛈️"], 99: ["Temporale con grandine", "⛈️"],
};
const wmo = (c: number) => WMO[c] ?? ["", "🌡️"];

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
        <span className="text-[3em] leading-none" aria-hidden>{icon}</span>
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
              <div className="text-[1.5em]" aria-hidden>{ic}</div>
              <div className="tabular-nums"><strong>{Math.round(data.daily.temperature_2m_max[i])}°</strong> <span className="text-muted">{Math.round(data.daily.temperature_2m_min[i])}°</span></div>
              <div className="text-[0.75em] text-muted">💧 {data.daily.precipitation_probability_max[i] ?? 0}%</div>
              <span className="sr-only">{d}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
