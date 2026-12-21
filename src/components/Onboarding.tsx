"use client";

import YouTubeImport from "@/components/media/YouTubeImport";

import { BellRing, BriefcaseBusiness, CalendarClock, ChartCandlestick, ChevronDown, CloudSun, Hand, LayoutGrid, Mail, MonitorDown, Moon, Newspaper, PartyPopper, Radio as RadioIcon, SquarePlay, Star, Sun, Trophy, type LucideIcon } from "lucide-react";
import { InstallStep, NotifyStep, PopularNews, PopularRadios, PopularTeams } from "@/components/onboarding/Popular";
import ConnectGoogle from "@/components/google/ConnectGoogle";
import { startTour } from "@/components/tour/Tour";
import { tipsFor } from "@/lib/tour";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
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
  Icon: LucideIcon;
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
      Icon: Hand,
      title: "Benvenuto nel tuo hub",
      intro: "Questo è il tuo spazio personale: notizie, mercati, calendario, sport, radio e molto altro, tutto in un posto solo. Ti accompagno io: bastano pochi minuti e ogni passo si può saltare.",
      body: (
        <div className="grid grid-cols-[auto_1fr] items-center gap-3">
          <label htmlFor="ob-nome">Come ti chiami?</label>
          <input id="ob-nome" className="input" value={state.settings.userName} onChange={(e) => setSetting("userName", e.target.value)} placeholder="Es. Mario" />
          <label htmlFor="ob-testo">Grandezza del testo</label>
          <div id="ob-testo" className="flex flex-wrap gap-2">
            {(["normale", "grande", "molto-grande"] as FontScale[]).map((f) => (
              <button key={f} className={`chip ${state.settings.fontScale === f ? "chip-active" : ""}`} onClick={() => setSetting("fontScale", f)}>
                {f === "normale" ? "Normale" : f === "grande" ? "Grande (consigliato)" : "Molto grande"}
              </button>
            ))}
          </div>
          <span>Colori</span>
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
    {
      id: "installa",
      Icon: MonitorDown,
      title: "Tienilo a portata di mano",
      intro: "Puoi installare l'hub come un'app: avrà la sua icona e si aprirà nella sua finestra, senza cercarlo ogni volta nel browser.",
      body: <InstallStep />,
    },
    {
      id: "notifiche",
      Icon: BellRing,
      title: "Avvisi",
      intro: "Con le notifiche ti avviso delle scadenze, dei gol delle tue squadre e delle nuove puntate anche quando stai guardando un'altra pagina.",
      body: <NotifyStep />,
    },
    {
      id: "google",
      Icon: Mail,
      title: "Posta e calendario",
      intro: "Collegando il tuo account Google vedi qui la posta di Gmail e gli appuntamenti di Google Calendar. Google ti mostrerà alcune schermate: le spiego qui sotto.",
      body: (
        <div className="flex flex-col gap-3">
          <ConnectGoogle what="posta e calendario" />
          <details className="rounded-xl bg-surface p-3 text-[0.92em]">
            <summary className="cursor-pointer font-medium">Cosa compare dopo aver premuto il pulsante</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-6">
              <li>Scegli il tuo account Google.</li>
              <li>Se vedi «Google non ha verificato questa app»: è normale, l&apos;hub è fatto in famiglia. Clicca <b>Avanzate</b> e poi <b>Vai a Hub</b>.</li>
              <li>Spunta tutte le caselle e premi <b>Continua</b>: tornerai qui da solo.</li>
            </ol>
          </details>
        </div>
      ),
    },
    { id: "meteo", Icon: CloudSun, title: "Meteo", intro: "Scrivi la tua città per vedere il meteo nella pagina iniziale.", body: <Meteo /> },
    {
      id: "notizie",
      Icon: Newspaper,
      title: "Notizie",
      href: "/notizie",
      intro: "Tocca i giornali che leggi: le loro notizie arrivano qui da sole e si leggono senza uscire dall'hub. Quelle in inglese le traduco io.",
      body: (
        <>
          <PopularNews />
          <More label="Altri siti di notizie (oltre 140)"><SourceManager catalogOpen /></More>
        </>
      ),
    },
    {
      id: "radio",
      Icon: RadioIcon,
      title: "Radio",
      href: "/radio",
      intro: "Tocca le radio che ascolti: le trovi nella pagina iniziale con il programma in onda, e si sentono mentre navighi.",
      body: (
        <>
          <PopularRadios />
          <More label="Cerca un'altra radio"><RadioPicker /></More>
        </>
      ),
    },
    {
      id: "sport",
      Icon: Trophy,
      title: "Sport",
      href: "/sport",
      intro: "Tocca le tue squadre: vedrai risultati e prossime partite in pagina iniziale e riceverai un avviso a ogni gol.",
      body: (
        <>
          <PopularTeams />
          <More label="Altre squadre e campionati (anche basket e NFL)"><SportSettings compact /></More>
        </>
      ),
    },
    {
      id: "video",
      Icon: SquarePlay,
      title: "Video",
      href: "/video",
      intro: "Se usi YouTube, con un clic importo i canali a cui sei iscritto: vedrai qui i loro nuovi video.",
      body: (
        <>
          <YouTubeImport />
          <More label="Aggiungi canali o podcast a mano">
            <ChannelAdder />
            <PodcastAdder />
          </More>
        </>
      ),
    },
    { id: "mercati", Icon: ChartCandlestick, title: "Mercati", href: "/borsa", intro: "Quali mercati vuoi tenere d'occhio? I più seguiti sono già in cima: tocca per aggiungerli o toglierli.", body: <MarketPicker /> },
    { id: "siti", Icon: Star, title: "Siti preferiti", intro: "Tocca i siti che apri più spesso (per esempio la tua banca): avrai i collegamenti nella pagina iniziale.", body: <LinkRapidi /> },
    { id: "scadenze", Icon: CalendarClock, title: "Scadenze", href: "/notifiche", intro: "Ti ricordo io le scadenze più comuni (tasse, bollo…). Togli la spunta a quelle che non ti riguardano, oppure vai avanti: si cambiano quando vuoi.", body: <PresetToggles /> },
    {
      id: "lavoro",
      Icon: BriefcaseBusiness,
      title: "Lavoro",
      intro: "Se lavori puoi segnare orari, turni, ferie e permessi: finiscono nel calendario. Se non ti serve, vai pure avanti.",
      body: <More label="Sì, voglio impostare il lavoro"><JobSettings /></More>,
    },
    {
      id: "sezioni",
      Icon: LayoutGrid,
      title: "Le tue sezioni",
      intro: "Il menu a sinistra va già bene così. Se qualche sezione non ti interessa puoi nasconderla: si riaccende quando vuoi da Impostazioni.",
      body: <More label="Scegli le sezioni da mostrare"><MenuSettings /></More>,
    },
    {
      id: "fatto",
      Icon: PartyPopper,
      title: "Tutto pronto!",
      intro: `Ottimo lavoro${state.settings.userName ? `, ${state.settings.userName}` : ""}! L'hub è pronto. Ti va un giro veloce? Ti mostro con dei fumetti dove sono le cose principali (dura un minuto).`,
      body: (
        <ul className="grid gap-2 text-[0.95em] sm:grid-cols-2">
          <li className="rounded-xl bg-surface p-3"><b>Ctrl+K</b>: scrivi per cercare o creare, es. «dentista domani alle 10».</li>
          <li className="rounded-xl bg-surface p-3">Ogni sezione, la prima volta che la apri, ti spiega cosa puoi fare.</li>
          <li className="rounded-xl bg-surface p-3">Tutto si cambia da <b>Impostazioni</b>, in basso a sinistra.</li>
          <li className="rounded-xl bg-surface p-3">Il giro guidato si rifà da <b>Impostazioni › Guida</b>.</li>
        </ul>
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

  const finish = (tour = false) => {
    // «No grazie» all'ultimo passo: niente giro di benvenuto (i fumetti delle singole sezioni restano)
    const skipWelcome = !tour && cur.id === "fatto" ? tipsFor("benvenuto", state, true).map((t) => t.id) : [];
    update((s) => ({
      ...s,
      settings: {
        ...s.settings,
        onboarded: true,
        onboardStep: cur.id === "fatto" ? undefined : cur.id,
        tourSince: s.settings.tourSince ?? new Date().toISOString().slice(0, 10),
        tourSeen: skipWelcome.length ? [...new Set([...(s.settings.tourSeen ?? []), ...skipWelcome])] : s.settings.tourSeen,
      },
    }));
    onClose();
    if (tour) setTimeout(() => startTour("benvenuto"), 400);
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
        className="hub-pop flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-background shadow-2xl outline-none"
        onKeyDown={(e) => e.key === "Escape" && finish()}
      >
        <header className="ob-head relative flex items-center gap-4 overflow-hidden px-6 py-5">
          <span key={cur.id} className="ob-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary"><cur.Icon size={24} /></span>
          <div className="relative flex-1">
            <p className="text-[0.85em] text-muted">Passo {idx + 1} di {steps.length}</p>
            <h2 id="ob-title" className="text-[1.45em] font-semibold leading-tight">{cur.title}</h2>
          </div>
          {!last && <button className="btn relative" onClick={() => finish()}>Continua dopo</button>}
        </header>
        <div className="flex gap-1 px-6" aria-hidden>
          {steps.map((x, i) => (
            <span key={x.id} className="h-1 flex-1 rounded-full transition-colors duration-500" style={{ background: i <= idx ? "var(--primary)" : "var(--line)" }} />
          ))}
        </div>

        <div key={cur.id} className="ob-body flex-1 overflow-y-auto px-6 py-5">
          <Section intro={cur.intro}>{cur.body}</Section>
        </div>

        <footer className="flex items-center gap-2 border-t border-line px-6 py-4">
          {idx > 0 && <button className="btn" onClick={() => setStep(idx - 1)}>← Indietro</button>}
          <div className="flex-1" />
          {last ? (
            <>
              <button className="btn" onClick={() => finish()}>No grazie, inizio subito</button>
              <button className="btn btn-primary" onClick={() => finish(true)}>Fammi fare il giro</button>
            </>
          ) : (
            <>
              {idx > 0 && <button className="btn" onClick={() => setStep(idx + 1)}>Salta</button>}
              <button className="btn btn-primary" onClick={() => setStep(idx + 1)}>{idx === 0 ? "Cominciamo →" : "Avanti →"}</button>
            </>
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

/** Scelte in più, chiuse: chi va di fretta le salta. */
function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="ob-more group mt-4 rounded-2xl border border-line">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium">
        <ChevronDown size={18} className="transition-transform duration-300 group-open:rotate-180" /> {label}
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-4">{children}</div>
    </details>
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
