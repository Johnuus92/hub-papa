"use client";

import YouTubeImport from "@/components/media/YouTubeImport";

import { Moon, Star, Sun } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
import { MODULES } from "@/modules/registry";
import Meteo from "@/modules/Meteo";
import SourceManager from "@/components/news/SourceManager";
import PresetToggles from "@/components/notifications/PresetToggles";
import type { ChannelInfo, PodcastResult } from "@/lib/feed-types";
import type { FontScale, HubState, RadioStation, Theme } from "@/lib/types";
import MenuSettings from "@/components/settings/MenuSettings";
import LinkRapidi from "@/modules/LinkRapidi";
import SportSettings from "@/components/sport/SportSettings";
import JobSettings from "@/components/job/JobSettings";
import { searchStations } from "@/lib/radio";

const MARKETS: [string, string][] = [
  ["INDEX:FTSEMIB", "FTSE MIB"], ["FOREXCOM:SPXUSD", "S&P 500"], ["FOREXCOM:NSXUSD", "Nasdaq 100"], ["FOREXCOM:DJI", "Dow Jones"],
  ["INDEX:DEU40", "DAX"], ["TVC:IT10Y", "BTP 10 anni"], ["TVC:DE10Y", "Bund 10 anni"], ["FX:EURUSD", "Euro/Dollaro"],
  ["TVC:GOLD", "Oro"], ["TVC:UKOIL", "Petrolio Brent"], ["BITSTAMP:BTCUSD", "Bitcoin"], ["MIL:ENI", "Eni"],
];

interface Step {
  id: string;
  title: string;
  href?: string; // se la sezione è nascosta dal menu, il passo si salta
  intro: string;
  body: ReactNode;
}

/** Configurazione guidata al primo accesso. Si può saltare in ogni momento e riprendere da Impostazioni. */
export default function Onboarding({ onClose }: { onClose: () => void }) {
  const { state, update } = useHub();
  const ref = useRef<HTMLDivElement>(null);
  const setSetting = <K extends keyof HubState["settings"]>(k: K, v: HubState["settings"][K]) =>
    update((s) => ({ ...s, settings: { ...s.settings, [k]: v } }));

  const all: Step[] = [
    {
      id: "benvenuto",
      title: "Benvenuto",
      intro: "Ciao! In pochi passi prepariamo l'hub come piace a te. Ogni passo è facoltativo: puoi andare avanti senza compilare nulla e cambiare tutto dopo da «Impostazioni».",
      body: (
        <div className="grid grid-cols-[auto_1fr] items-center gap-3">
          <label htmlFor="ob-nome">Come ti chiami?</label>
          <input id="ob-nome" className="input" value={state.settings.userName} onChange={(e) => setSetting("userName", e.target.value)} placeholder="Es. Mario" />
          <label htmlFor="ob-testo">Dimensione testo</label>
          <div id="ob-testo" className="flex flex-wrap gap-2">
            {(["normale", "grande", "molto-grande"] as FontScale[]).map((f) => (
              <button key={f} className={`chip ${state.settings.fontScale === f ? "chip-active" : ""}`} onClick={() => setSetting("fontScale", f)}>
                {f === "normale" ? "Normale" : f === "grande" ? "Grande" : "Molto grande"}
              </button>
            ))}
          </div>
          <span>Tema</span>
          <div className="flex gap-2">
            {(["chiaro", "scuro"] as Theme[]).map((t) => (
              <button key={t} className={`chip ${state.settings.theme === t ? "chip-active" : ""}`} onClick={() => setSetting("theme", t)}>
                {t === "chiaro" ? <><Sun size={15} /> Chiaro</> : <><Moon size={15} /> Scuro</>}
              </button>
            ))}
          </div>
        </div>
      ),
    },
    { id: "sezioni", title: "Le tue sezioni", intro: "Tieni solo le sezioni che ti interessano: le altre spariscono dal menu (e i passi successivi che le riguardano vengono saltati). Puoi riaccenderle quando vuoi.", body: <MenuSettings /> },
    { id: "meteo", title: "Meteo", intro: "Scegli la tua città per vedere il meteo nella pagina iniziale.", body: <Meteo /> },
    { id: "notizie", title: "Notizie", href: "/notizie", intro: "Spunta i siti di notizie che ti interessano: li aggiungo io. Se ne manca uno puoi scriverne l'indirizzo sotto. Le notizie in inglese vengono tradotte in italiano e si leggono direttamente qui.", body: <SourceManager catalogOpen /> },
    { id: "siti", title: "Siti preferiti", intro: "Tocca i siti che apri più spesso: avrai i collegamenti in pagina iniziale. Se non ne scegli nessuno, il riquadro resta nascosto.", body: <LinkRapidi /> },
    {
      id: "video",
      title: "Video e podcast",
      href: "/video",
      intro: "Aggiungi i canali YouTube e i podcast che segui: ti avviserò quando escono nuove puntate. Spotify e gli audiolibri si aggiungono dalla sezione «Podcast e audiolibri».",
      body: (
        <>
          <ChannelAdder />
          <PodcastAdder />
        </>
      ),
    },
    { id: "radio", title: "Radio", href: "/radio", intro: "Metti la stella alle radio che ascolti: le trovi in pagina iniziale con il programma in onda.", body: <RadioPicker /> },
    { id: "sport", title: "Sport", href: "/sport", intro: "Scegli le tue squadre: vedrai risultati e prossime partite in pagina iniziale e nel riassunto del giorno.", body: <SportSettings /> },
    { id: "mercati", title: "Mercati", href: "/borsa", intro: "Quali mercati vuoi tenere d'occhio? Li vedi scorrere in pagina iniziale e li trovi nella sezione Borsa.", body: <MarketPicker /> },
    { id: "lavoro", title: "Lavoro", intro: "Se vuoi, imposta il tuo orario di lavoro: turni, ferie e permessi finiscono in calendario e nel riassunto del giorno. Se non ti serve, vai avanti.", body: <JobSettings /> },
    { id: "scadenze", title: "Scadenze", href: "/notifiche", intro: "Ti avviso io delle scadenze di fisco più comuni. Togli la spunta a quelle che non ti riguardano (per esempio l'IMU, se hai solo la prima casa).", body: <PresetToggles /> },
    {
      id: "home",
      title: "Pagina iniziale",
      intro: "Scegli i riquadri da mostrare nella pagina iniziale. Quelli ancora vuoti restano piccoli in fondo finché non aggiungi qualcosa.",
      body: (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {state.layout.map((slot) => {
            const mod = MODULES[slot.id];
            if (!mod) return null;
            return (
              <li key={slot.id}>
                <label className="flex h-full items-start gap-2 rounded-lg border border-line p-2">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5"
                    checked={slot.visible}
                    onChange={(e) => update((s) => ({ ...s, layout: s.layout.map((l) => (l.id === slot.id ? { ...l, visible: e.target.checked } : l)) }))}
                  />
                  <span>
                    <span className="flex items-center gap-1.5 font-medium"><mod.icon size={16} className="text-primary" aria-hidden /> {mod.title}</span>
                    <span className="block text-[0.85em] text-muted">{mod.description}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      ),
    },
    {
      id: "fatto",
      title: "Fatto",
      intro: `Tutto pronto${state.settings.userName ? `, ${state.settings.userName}` : ""}! Ecco cosa puoi fare adesso:`,
      body: (
        <>
          <ul className="list-disc space-y-1 pl-6">
            <li><strong>Portafogli</strong> e <strong>Budget</strong>: inserisci titoli, spese ed entrate.</li>
            <li><strong>Notifiche</strong> (la campanella): scadenze, cedole e nuove puntate.</li>
            <li><strong>Calendario</strong> e <strong>Posta</strong>: collega Google o iCloud da «Impostazioni».</li>
            <li><strong>Ctrl+K</strong>: cerca o crea qualsiasi cosa scrivendo, per esempio «dentista domani alle 10».</li>
          </ul>
          <p className="text-muted">Puoi riprendere questa configurazione quando vuoi da «Impostazioni › Configurazione guidata».</p>
        </>
      ),
    },
  ];
  const hidden = new Set(state.settings.hiddenNav ?? []);
  const steps = all.filter((x) => !x.href || !hidden.has(x.href));
  const saved = steps.findIndex((x) => x.id === state.settings.onboardStep);
  const [step, setStepState] = useState(saved > 0 ? saved : 0);
  const cur = steps[Math.min(step, steps.length - 1)];
  const setStep = (i: number) => {
    setStepState(i);
    setSetting("onboardStep", steps[i].id);
  };

  useEffect(() => {
    ref.current?.focus();
  }, [step]);

  const finish = () => {
    update((s) => ({ ...s, settings: { ...s.settings, onboarded: true, onboardStep: cur.id === "fatto" ? undefined : cur.id } }));
    onClose();
  };
  const idx = steps.indexOf(cur);
  const last = idx === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ob-title"
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-background shadow-2xl outline-none"
        onKeyDown={(e) => e.key === "Escape" && finish()}
      >
        <header className="flex items-center gap-3 border-b border-line px-6 py-4">
          <div className="flex-1">
            <p className="text-[0.85em] text-muted">Configurazione guidata · passo {idx + 1} di {steps.length}</p>
            <h2 id="ob-title" className="text-[1.4em] font-semibold">{cur.title}</h2>
          </div>
          {!last && <button className="btn" onClick={finish}>Continua dopo</button>}
        </header>
        <div className="h-1 bg-line" aria-hidden>
          <div className="h-1 bg-primary transition-all" style={{ width: `${((idx + 1) / steps.length) * 100}%` }} />
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <Section intro={cur.intro}>{cur.body}</Section>
        </div>

        <footer className="flex items-center gap-2 border-t border-line px-6 py-4">
          {idx > 0 && <button className="btn" onClick={() => setStep(idx - 1)}>← Indietro</button>}
          <div className="flex-1" />
          {last ? (
            <button className="btn btn-primary" onClick={finish}>Inizia a usare l&apos;hub</button>
          ) : (
            <button className="btn btn-primary" onClick={() => setStep(idx + 1)}>{idx === 0 ? "Cominciamo →" : "Avanti →"}</button>
          )}
        </footer>
      </div>
    </div>
  );
}

/** Radio italiane più ascoltate da mettere tra le preferite, più la ricerca per nome. */
function RadioPicker() {
  const { state, update } = useHub();
  const [list, setList] = useState<RadioStation[] | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    searchStations({ country: "IT", limit: 40 })
      .then((l) => alive && setList(l.slice(0, 24)))
      .catch(() => alive && setErr("Non riesco a caricare l'elenco delle radio: puoi farlo dopo dalla sezione Radio."));
    return () => {
      alive = false;
    };
  }, []);
  const search = async (e: FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    try {
      setList((await searchStations({ name: q.trim(), limit: 30 })).slice(0, 24));
    } catch {
      setErr("Ricerca non riuscita, riprova.");
    }
  };
  const favs = new Set(state.radio.favs.map((f) => f.id));
  const toggle = (s: RadioStation) =>
    update((st) => ({ ...st, radio: { ...st.radio, favs: favs.has(s.id) ? st.radio.favs.filter((f) => f.id !== s.id) : [...st.radio.favs, s] } }));
  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={search} className="flex gap-2">
        <input className="input flex-1" placeholder="Cerca una radio per nome" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca radio" />
        <button className="btn">Cerca</button>
      </form>
      {err && <p className="text-muted">{err}</p>}
      {!list && !err && <p className="text-muted">Carico le radio…</p>}
      <div className="flex flex-wrap gap-2">
        {list?.map((s) => (
          <button key={s.id} className={`chip ${favs.has(s.id) ? "chip-active" : ""}`} aria-pressed={favs.has(s.id)} onClick={() => toggle(s)}>
            <Star size={14} className={favs.has(s.id) ? "fill-amber-400 text-amber-500" : "text-muted"} /> {s.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({ intro, children }: { intro: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <p>{intro}</p>
      {children}
    </div>
  );
}

export function ChannelAdder() {
  const { state, update } = useHub();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const c = await getJson<ChannelInfo>(`/api/youtube/resolve?q=${encodeURIComponent(q.trim())}`);
      if (state.media.channels.some((x) => x.channelId === c.channelId)) setMsg("Questo canale c'è già.");
      else {
        update((s) => ({ ...s, media: { ...s.media, channels: [...s.media.channels, { id: newId(), ...c }] } }));
        setMsg(`Aggiunto: ${c.title}`);
        setQ("");
      }
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold">Canali YouTube</h3>
      <YouTubeImport compact />
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input className="input min-w-56 flex-1" placeholder="Link del canale o @nome" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Canale YouTube" />
        <button className="btn btn-primary" disabled={busy}>{busy ? "Cerco…" : "Aggiungi"}</button>
      </form>
      {msg && <p role="status" className="text-[0.9em]">{msg}</p>}
      {state.media.channels.length > 0 && (
        <p className="text-[0.9em] text-muted">
          Segui {state.media.channels.length} canali: {state.media.channels.slice(0, 12).map((c) => c.title).join(", ")}
          {state.media.channels.length > 12 ? "…" : ""}
        </p>
      )}
    </div>
  );
}

export function PodcastAdder() {
  const { state, update } = useHub();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PodcastResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function search(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      setResults((await getJson<PodcastResult[]>(`/api/podcasts/search?q=${encodeURIComponent(q.trim())}`)).slice(0, 5));
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const followed = new Set(state.media.podcasts.map((p) => p.feedUrl));

  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold">Podcast</h3>
      <form onSubmit={search} className="flex flex-wrap gap-2">
        <input className="input min-w-56 flex-1" placeholder="Cerca un podcast per nome" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca podcast" />
        <button className="btn btn-primary" disabled={busy}>{busy ? "Cerco…" : "Cerca"}</button>
      </form>
      {msg && <p role="status" className="text-[0.9em]">{msg}</p>}
      {results && (
        <ul className="flex flex-col gap-1">
          {results.length === 0 && <li className="text-muted">Nessun risultato.</li>}
          {results.map((r) => (
            <li key={r.feedUrl} className="flex items-center gap-3 rounded-lg border border-line p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.artwork && <img src={r.artwork} alt="" width={36} height={36} className="rounded-md" />}
              <span className="min-w-0 flex-1 truncate">{r.title} <span className="text-muted">· {r.author}</span></span>
              <button
                className="btn py-1"
                disabled={followed.has(r.feedUrl)}
                onClick={() => update((s) => ({ ...s, media: { ...s.media, podcasts: [...s.media.podcasts, { id: newId(), ...r }] } }))}
              >
                {followed.has(r.feedUrl) ? "Seguito" : "Segui"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MarketPicker() {
  const { state, update } = useHub();
  const list = state.markets.watchlist;
  const toggle = (symbol: string, label: string) =>
    update((s) => {
      const w = s.markets.watchlist;
      const has = w.some((x) => x.symbol === symbol);
      return {
        ...s,
        markets: { ...s.markets, watchlist: has ? w.filter((x) => x.symbol !== symbol) : [...w, { id: newId(), symbol, label }] },
      };
    });
  return (
    <div className="flex flex-wrap gap-2">
      {MARKETS.map(([sym, label]) => {
        const on = list.some((x) => x.symbol === sym);
        return (
          <button key={sym} className={`chip ${on ? "chip-active" : ""}`} aria-pressed={on} onClick={() => toggle(sym, label)}>
            {on ? "✓ " : ""}{label}
          </button>
        );
      })}
    </div>
  );
}
