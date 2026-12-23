"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useHub } from "@/lib/store";
import { MODULES } from "@/modules/registry";
import Meteo from "@/modules/Meteo";
import SourceManager from "@/components/news/SourceManager";
import PresetToggles from "@/components/notifications/PresetToggles";
import ConnectGoogle from "@/components/google/ConnectGoogle";
import SportSettings from "@/components/sport/SportSettings";
import AvatarPicker from "./AvatarPicker";
import { InstallStep } from "@/components/onboarding/Popular";
import GuideSettings from "./GuideSettings";
import {
  Bell, BriefcaseBusiness, Lightbulb, ChartCandlestick, ChevronRight, CloudSun, HardDrive, LayoutGrid, Link2, Music, Newspaper, PanelLeft,
  MessageCircle, RefreshCw, Search, SquarePlay, Trophy, UserRound, Wand2, BellRing, type LucideIcon } from "lucide-react";
import DriveSync from "./DriveSync";
import Versions from "./Versions";
import MenuSettings from "./MenuSettings";
import JobSettings from "@/components/job/JobSettings";
import SpotifySettings from "@/components/spotify/SpotifySettings";
import { ChannelAdder, MarketPicker, PodcastAdder } from "@/components/Onboarding";
import ThemePicker from "./ThemePicker";
import NotifySettings from "./NotifySettings";
import type { FontScale, HubState, SearchEngine } from "@/lib/types";

type SectionId =
  | "profilo" | "configurazione" | "guida" | "menu" | "riquadri" | "notizie" | "sport" | "meteo" | "media" | "spotify" | "chat" | "notifiche"
  | "mercati" | "lavoro" | "scadenze" | "collegamenti" | "sincronizzazione" | "dati";

interface SectionDef {
  id: SectionId;
  title: string;
  sub: string;
  Icon: LucideIcon;
  color: string; // colore del quadratino dell'icona, come nelle impostazioni del telefono
}

const GROUPS: { title: string; items: SectionDef[] }[] = [
  {
    title: "Generale",
    items: [
      { id: "profilo", title: "Profilo e aspetto", sub: "Foto, nome, testo, tema", Icon: UserRound, color: "#6366f1" },
      { id: "configurazione", title: "Configurazione guidata", sub: "Riprendi o ricomincia i primi passi", Icon: Wand2, color: "#8b5cf6" },
      { id: "guida", title: "Guida e suggerimenti", sub: "Rivedi i fumetti che spiegano l'hub", Icon: Lightbulb, color: "#eab308" },
      { id: "menu", title: "Menu e sezioni", sub: "Quali sezioni vedere nel menu", Icon: PanelLeft, color: "#64748b" },
      { id: "riquadri", title: "Pagina iniziale", sub: "Riquadri, ordine e larghezza", Icon: LayoutGrid, color: "#0ea5e9" },
      { id: "notifiche", title: "Notifiche", sub: "Avvisi del computer, suoni, prova", Icon: BellRing, color: "#ef4444" },
      { id: "chat", title: "Chat", sub: "Avviso e suono dei messaggi", Icon: MessageCircle, color: "#a78bfa" },
    ],
  },
  {
    title: "Informazione",
    items: [
      { id: "notizie", title: "Notizie", sub: "Siti seguiti e aggiornamento", Icon: Newspaper, color: "#ef4444" },
      { id: "sport", title: "Sport", sub: "Squadre, canali TV, avvisi", Icon: Trophy, color: "#22c55e" },
      { id: "meteo", title: "Meteo", sub: "La tua città", Icon: CloudSun, color: "#f59e0b" },
    ],
  },
  {
    title: "Multimedia",
    items: [
      { id: "media", title: "Video e podcast", sub: "Canali YouTube e podcast", Icon: SquarePlay, color: "#dc2626" },
      { id: "spotify", title: "Spotify", sub: "Ascolto dentro l'hub", Icon: Music, color: "#16a34a" },
    ],
  },
  {
    title: "Finanza e lavoro",
    items: [
      { id: "mercati", title: "Mercati", sub: "Titoli e indici da seguire", Icon: ChartCandlestick, color: "#0d9488" },
      { id: "lavoro", title: "Lavoro", sub: "Orario, ferie e permessi", Icon: BriefcaseBusiness, color: "#a16207" },
      { id: "scadenze", title: "Scadenze e festività", sub: "Fisco, ponti, santo patrono", Icon: Bell, color: "#f97316" },
    ],
  },
  {
    title: "Account e dati",
    items: [
      { id: "collegamenti", title: "Account Google", sub: "Gmail e Google Calendar", Icon: Link2, color: "#3b82f6" },
      { id: "sincronizzazione", title: "Sincronizzazione", sub: "Drive, iCloud, calendari", Icon: RefreshCw, color: "#06b6d4" },
      { id: "dati", title: "Dati e backup", sub: "Salvataggio, versioni precedenti, backup", Icon: HardDrive, color: "#475569" },
    ],
  },
];

/** Impostazioni come nei sistemi operativi: gruppi di voci con icona, che si aprono e chiudono con un clic. */
export default function SettingsPage() {
  const { state, update } = useHub();
  const [open, setOpen] = useState<SectionId | null>(null);
  const [q, setQ] = useState("");

  // un indirizzo come /impostazioni#riquadri apre direttamente quella voce
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1) as SectionId;
      if (GROUPS.some((g) => g.items.some((i) => i.id === h))) {
        setOpen(h);
        setTimeout(() => document.getElementById(h)?.scrollIntoView({ block: "start", behavior: "smooth" }), 50);
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const setSetting = <K extends keyof HubState["settings"]>(k: K, v: HubState["settings"][K]) =>
    update((s) => ({ ...s, settings: { ...s.settings, [k]: v } }));

  function move(id: string, dir: -1 | 1) {
    update((s) => {
      const layout = [...s.layout];
      const i = layout.findIndex((l) => l.id === id);
      const j = i + dir;
      if (j < 0 || j >= layout.length) return s;
      [layout[i], layout[j]] = [layout[j], layout[i]];
      return { ...s, layout };
    });
  }
  const patchSlot = (id: string, patch: Partial<HubState["layout"][number]>) =>
    update((s) => ({ ...s, layout: s.layout.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));

  const content = (id: SectionId): ReactNode => {
    switch (id) {
      case "profilo":
        return (
          <>
            <AvatarPicker />
            <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
              <span className="font-medium">L&apos;hub come app sul computer</span>
              <span className="text-[0.9em] text-muted">Icona sul desktop o nel Dock, finestra tutta sua, si apre da sola come le altre app.</span>
              <InstallStep />
            </div>
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[200px_1fr]">
              <label htmlFor="nome">Nome nel saluto</label>
              <input id="nome" className="input" value={state.settings.userName} onChange={(e) => setSetting("userName", e.target.value)} placeholder="Es. Papà" />
              <label htmlFor="testo">Dimensione testo</label>
              <select id="testo" className="input" value={state.settings.fontScale} onChange={(e) => setSetting("fontScale", e.target.value as FontScale)}>
                <option value="normale">Normale</option>
                <option value="grande">Grande</option>
                <option value="molto-grande">Molto grande</option>
              </select>
              <span>Tema</span>
              <div className="sm:col-span-1">
                <ThemePicker />
              </div>
              <label htmlFor="motore">Motore di ricerca</label>
              <select id="motore" className="input" value={state.settings.searchEngine} onChange={(e) => setSetting("searchEngine", e.target.value as SearchEngine)}>
                <option value="google">Google</option>
                <option value="duckduckgo">DuckDuckGo</option>
                <option value="bing">Bing</option>
              </select>
            </div>
          </>
        );
      case "configurazione":
        return (
          <>
            <p className="text-muted">
              La configurazione guidata ti fa scegliere sezioni, notizie, siti, radio, squadre, mercati, lavoro e pagina iniziale.
              {state.settings.onboardStep ? " L'ultima volta ti eri fermato a metà: puoi riprendere da lì." : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={() => setSetting("onboarded", false)}>
                {state.settings.onboardStep ? "Riprendi da dove eri" : "Apri la configurazione"}
              </button>
              {state.settings.onboardStep && (
                <button className="btn" onClick={() => update((s) => ({ ...s, settings: { ...s.settings, onboarded: false, onboardStep: undefined } }))}>Ricomincia da capo</button>
              )}
            </div>
          </>
        );
      case "guida":
        return <GuideSettings />;
      case "menu":
        return (
          <>
            <p className="text-muted">Togli dal menu le sezioni che non usi: non vengono cancellate e restano raggiungibili con Ctrl+K.</p>
            <MenuSettings />
          </>
        );
      case "riquadri":
        return (
          <ul className="flex flex-col gap-2">
            {state.layout.map((slot, i) => {
              const mod = MODULES[slot.id];
              if (!mod) return null;
              return (
                <li key={slot.id} className="flex items-center gap-2 rounded-lg border border-line p-2">
                  <label className="flex flex-1 items-center gap-2">
                    <input type="checkbox" className="h-5 w-5" checked={slot.visible} onChange={(e) => patchSlot(slot.id, { visible: e.target.checked })} />
                    <mod.icon size={18} className="text-primary" aria-hidden />
                    <span>
                      <span className="block font-medium">{mod.title}</span>
                      <span className="block text-[0.85em] text-muted">{mod.description}</span>
                    </span>
                  </label>
                  <select className="input w-auto py-1" value={slot.size} onChange={(e) => patchSlot(slot.id, { size: e.target.value as "piccolo" | "grande" })} aria-label={`Larghezza di ${mod.title}`}>
                    <option value="piccolo">Stretto</option>
                    <option value="grande">Largo</option>
                  </select>
                  <button className="btn-icon" onClick={() => move(slot.id, -1)} disabled={i === 0} aria-label={`Sposta ${mod.title} su`}>▲</button>
                  <button className="btn-icon" onClick={() => move(slot.id, 1)} disabled={i === state.layout.length - 1} aria-label={`Sposta ${mod.title} giù`}>▼</button>
                </li>
              );
            })}
          </ul>
        );
      case "notizie":
        return (
          <>
            <label className="flex flex-wrap items-center gap-3">
              <span>Aggiornamento automatico</span>
              <select className="input w-auto" value={state.settings.newsRefreshMin || 5} onChange={(e) => setSetting("newsRefreshMin", Number(e.target.value))}>
                {[2, 5, 10, 15, 30].map((m) => <option key={m} value={m}>ogni {m} minuti</option>)}
              </select>
            </label>
            <SourceManager />
          </>
        );
      case "chat":
        return (
          <>
            <p className="text-muted">Quando qualcuno ti scrive compare un avviso in alto: toccandolo si apre la conversazione. Con l&apos;hub in un&apos;altra scheda arriva la notifica del computer.</p>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4" checked={state.settings.chatSound !== false} onChange={(e) => setSetting("chatSound", e.target.checked)} />
              Suono quando arriva un messaggio
            </label>
            <button className="btn self-start" onClick={() => void import("@/lib/sound").then((m) => m.chime())}>Prova il suono</button>
          </>
        );
      case "notifiche":
        return <NotifySettings />;
      case "sport":
        return <SportSettings compact />;
      case "meteo":
        return <Meteo />;
      case "media":
        return (
          <>
            <ChannelAdder />
            <PodcastAdder />
            <div className="flex flex-wrap gap-2">
              <Link href="/video" className="btn">Apri Video</Link>
              <Link href="/ascolta" className="btn">Apri Audio</Link>
              <Link href="/radio" className="btn">Apri Radio</Link>
            </div>
          </>
        );
      case "spotify":
        return <SpotifySettings />;
      case "mercati":
        return <MarketPicker />;
      case "lavoro":
        return <JobSettings />;
      case "scadenze":
        return (
          <>
            <div className="flex flex-col gap-2 rounded-xl bg-hover/60 p-3">
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" className="h-5 w-5" checked={state.settings.holidays !== false} onChange={(e) => setSetting("holidays", e.target.checked)} />
                Festività italiane riconosciute da sole (calendario e avvisi)
              </label>
              {state.settings.holidays !== false && (
                <label className="flex flex-wrap items-center gap-2 pl-7 text-[0.95em]">
                  Avvisami
                  <select className="input w-auto py-1" value={state.settings.holidayRemind ?? 1} onChange={(e) => setSetting("holidayRemind", Number(e.target.value))}>
                    <option value={0}>il giorno stesso</option>
                    <option value={1}>il giorno prima</option>
                    <option value={2}>2 giorni prima</option>
                    <option value={3}>3 giorni prima</option>
                    <option value={7}>una settimana prima</option>
                  </select>
                  <span className="text-muted">Segnala anche i possibili ponti.</span>
                </label>
              )}
              {state.settings.holidays !== false && (
                <label className="flex flex-wrap items-center gap-2 pl-7 text-[0.95em]">
                  Santo patrono della tua città (facoltativo):
                  <input type="date" className="input w-44 py-1" aria-label="Santo patrono" value={state.job.patron ? `2026-${state.job.patron}` : ""} onChange={(e) => update((s) => ({ ...s, job: { ...s.job, patron: e.target.value ? e.target.value.slice(5) : "" } }))} />
                </label>
              )}
            </div>
            <PresetToggles />
          </>
        );
      case "collegamenti":
        return <ConnectGoogle what="la posta e il calendario" />;
      case "sincronizzazione":
        return <DriveSync />;
      case "dati":
        return (
          <>
            <Account />
            <Versions />
            <Backup />
          </>
        );
    }
  };

  const t = q.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !t || `${i.title} ${i.sub}`.toLowerCase().includes(t)) })).filter((g) => g.items.length);

  return (
    <div className="page">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="page-title mb-4">Impostazioni</h1>
        <label className="mb-6 flex items-center gap-2 rounded-xl bg-hover px-3 py-2">
          <Search size={16} className="text-muted" />
          <input className="flex-1 bg-transparent outline-none" placeholder="Cerca nelle impostazioni" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca nelle impostazioni" />
        </label>

        <div className="flex flex-col gap-6">
          {groups.map((g) => (
            <section key={g.title} aria-label={g.title}>
              <h2 className="mb-1.5 px-3 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{g.title}</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-background">
                {g.items.map((it) => {
                  const isOpen = open === it.id;
                  return (
                    <li key={it.id} id={it.id} data-tour={it.id === "guida" ? "guida" : undefined} className="scroll-mt-24">
                      <button
                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-hover ${isOpen ? "bg-hover" : ""}`}
                        onClick={() => {
                          setOpen(isOpen ? null : it.id);
                          history.replaceState(null, "", isOpen ? location.pathname : `#${it.id}`);
                        }}
                        aria-expanded={isOpen}
                        aria-controls={`c-${it.id}`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: it.color }}>
                          <it.Icon size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{it.title}</span>
                          <span className="block truncate text-[0.85em] text-muted">{it.sub}</span>
                        </span>
                        <ChevronRight size={18} className={`shrink-0 text-muted transition-transform ${isOpen ? "rotate-90" : ""}`} />
                      </button>
                      {isOpen && (
                        <div id={`c-${it.id}`} className="flex flex-col gap-4 border-t border-line px-4 py-4">
                          {content(it.id)}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {groups.length === 0 && <p className="text-muted">Nessuna impostazione trovata.</p>}
        </div>
      </div>
    </div>
  );
}

function Account() {
  const { session, cloudEnabled, syncStatus } = useHub();
  return (
    <div>
      <h3 className="mb-2 font-semibold">Salvataggio</h3>
      {cloudEnabled && session ? (
        <p>Accesso come <strong>{session.user.email}</strong>. I dati sono salvati nel tuo account ({syncStatus}).</p>
      ) : (
        <p className="text-muted">Le impostazioni sono salvate in questo browser.</p>
      )}
    </div>
  );
}

function Backup() {
  const { state, update } = useHub();
  const [msg, setMsg] = useState("");

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJson(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as HubState;
      if (data.version !== 1 || !Array.isArray(data.layout)) throw new Error();
      update(() => data);
      setMsg("Backup ripristinato.");
    } catch {
      setMsg("File non valido.");
    }
  }

  return (
    <div>
      <h3 className="mb-2 font-semibold">Backup</h3>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={exportJson}>Scarica backup</button>
        <label className="btn cursor-pointer">
          Ripristina backup
          <input type="file" accept="application/json" className="sr-only" onChange={importJson} />
        </label>
      </div>
      {msg && <p className="mt-2">{msg}</p>}
    </div>
  );
}
