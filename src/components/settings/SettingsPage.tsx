"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useHub } from "@/lib/store";
import { MODULES } from "@/modules/registry";
import Meteo from "@/modules/Meteo";
import SourceManager from "@/components/news/SourceManager";
import PresetToggles from "@/components/notifications/PresetToggles";
import ConnectGoogle from "@/components/google/ConnectGoogle";
import DriveSync from "./DriveSync";
import MenuSettings from "./MenuSettings";
import JobSettings from "@/components/job/JobSettings";
import SpotifySettings from "@/components/spotify/SpotifySettings";
import { ChannelAdder, MarketPicker, PodcastAdder } from "@/components/Onboarding";
import type { FontScale, HubState, SearchEngine, Theme } from "@/lib/types";

const SECTIONS = [
  ["profilo", "Profilo e aspetto"],
  ["menu", "Menu e sezioni"],
  ["lavoro", "Lavoro"],
  ["riquadri", "Pagina iniziale"],
  ["notizie", "Notizie"],
  ["media", "Video e podcast"],
  ["mercati", "Mercati"],
  ["meteo", "Meteo"],
  ["scadenze", "Scadenze e festività"],
  ["collegamenti", "Account Google"],
  ["spotify", "Spotify"],
  ["sincronizzazione", "Sincronizzazione"],
  ["dati", "Dati e backup"],
] as const;

/** Impostazioni dell'hub, organizzate in sezioni con indice laterale. */
export default function SettingsPage() {
  const { state, update } = useHub();
  const [active, setActive] = useState<string>("profilo");

  // evidenzia nell'indice la sezione visibile
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive(vis.target.id);
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    SECTIONS.forEach(([id]) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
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

  return (
    <div className="page">
      <h1 className="page-title mb-6">Impostazioni</h1>
      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Sezioni delle impostazioni" className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className={`block whitespace-nowrap rounded-lg px-3 py-2 ${active === id ? "bg-primary/10 font-semibold text-primary" : "hover:bg-hover"}`}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex max-w-4xl flex-col gap-6">
          <Section id="profilo" title="Profilo e aspetto">
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[200px_1fr]">
              <label htmlFor="nome">Nome nel saluto</label>
              <input id="nome" className="input" value={state.settings.userName} onChange={(e) => setSetting("userName", e.target.value)} placeholder="Es. Papà" />
              <label htmlFor="testo">Dimensione testo</label>
              <select id="testo" className="input" value={state.settings.fontScale} onChange={(e) => setSetting("fontScale", e.target.value as FontScale)}>
                <option value="normale">Normale</option>
                <option value="grande">Grande</option>
                <option value="molto-grande">Molto grande</option>
              </select>
              <label htmlFor="tema">Tema</label>
              <select id="tema" className="input" value={state.settings.theme} onChange={(e) => setSetting("theme", e.target.value as Theme)}>
                <option value="chiaro">Chiaro</option>
                <option value="scuro">Scuro</option>
              </select>
              <label htmlFor="motore">Motore di ricerca</label>
              <select id="motore" className="input" value={state.settings.searchEngine} onChange={(e) => setSetting("searchEngine", e.target.value as SearchEngine)}>
                <option value="google">Google</option>
                <option value="duckduckgo">DuckDuckGo</option>
                <option value="bing">Bing</option>
              </select>
            </div>
          </Section>

          <Section id="menu" title="Menu e sezioni" intro="Togli dal menu le sezioni che non usi: non vengono cancellate e restano raggiungibili con Ctrl+K.">
            <MenuSettings />
          </Section>

          <Section id="lavoro" title="Lavoro" intro="Orario di lavoro nel calendario, ferie, permessi e festività. Chi non ne ha bisogno lo lascia spento.">
            <JobSettings />
          </Section>

          <Section id="riquadri" title="Pagina iniziale" intro="Scegli quali riquadri mostrare, in che ordine e quanto larghi.">
            <ul className="flex flex-col gap-2">
              {state.layout.map((slot, i) => {
                const mod = MODULES[slot.id];
                if (!mod) return null;
                return (
                  <li key={slot.id} className="flex items-center gap-2 rounded-lg border border-line p-2">
                    <label className="flex flex-1 items-center gap-2">
                      <input type="checkbox" className="h-5 w-5" checked={slot.visible} onChange={(e) => patchSlot(slot.id, { visible: e.target.checked })} />
                      <span aria-hidden>{mod.icon}</span>
                      <span>
                        <span className="block font-medium">{mod.title}</span>
                        <span className="block text-[0.85em] text-muted">{mod.description}</span>
                      </span>
                    </label>
                    <select
                      className="input w-auto py-1"
                      value={slot.size}
                      onChange={(e) => patchSlot(slot.id, { size: e.target.value as "piccolo" | "grande" })}
                      aria-label={`Larghezza di ${mod.title}`}
                    >
                      <option value="piccolo">Stretto</option>
                      <option value="grande">Largo</option>
                    </select>
                    <button className="btn-icon" onClick={() => move(slot.id, -1)} disabled={i === 0} aria-label={`Sposta ${mod.title} su`}>▲</button>
                    <button className="btn-icon" onClick={() => move(slot.id, 1)} disabled={i === state.layout.length - 1} aria-label={`Sposta ${mod.title} giù`}>▼</button>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section id="notizie" title="Notizie" intro="I siti da cui prendere le notizie e ogni quanto aggiornarle.">
            <label className="flex flex-wrap items-center gap-3">
              <span>Aggiornamento automatico</span>
              <select
                className="input w-auto"
                value={state.settings.newsRefreshMin || 5}
                onChange={(e) => setSetting("newsRefreshMin", Number(e.target.value))}
              >
                {[2, 5, 10, 15, 30].map((m) => <option key={m} value={m}>ogni {m} minuti</option>)}
              </select>
            </label>
            <SourceManager />
          </Section>

          <Section id="media" title="Video e podcast" intro="Canali e podcast che segui. Spotify e audiolibri si gestiscono nella sezione Podcast e audiolibri.">
            <ChannelAdder />
            <PodcastAdder />
            <div className="flex flex-wrap gap-2">
              <Link href="/video" className="btn">Apri Video</Link>
              <Link href="/ascolta" className="btn">Apri Podcast e audiolibri</Link>
            </div>
          </Section>

          <Section id="mercati" title="Mercati" intro="I mercati da tenere d'occhio nella sezione Borsa.">
            <MarketPicker />
          </Section>

          <Section id="meteo" title="Meteo">
            <Meteo />
          </Section>

          <Section id="scadenze" title="Scadenze e festività" intro="Tieni attive solo quelle che ti riguardano: le altre non compaiono né negli avvisi né nel calendario.">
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
          </Section>

          <Section id="collegamenti" title="Account Google" intro="Collega Gmail e Google Calendar per vederli nell'hub.">
            <ConnectGoogle what="la posta e il calendario" />
          </Section>

          <Section id="spotify" title="Spotify Premium" intro="Ascolto completo di Spotify dentro l'hub.">
            <SpotifySettings />
          </Section>

          <Section id="sincronizzazione" title="Sincronizzazione" intro="Dove finiscono calendario, attività, note e lista della spesa, oltre all'hub.">
            <DriveSync />
          </Section>

          <Section id="dati" title="Dati e backup">
            <Account />
            <Backup />
            <div>
              <h3 className="mb-2 font-semibold">Configurazione guidata</h3>
              <button className="btn" onClick={() => setSetting("onboarded", false)}>Rifai la configurazione guidata</button>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} className="card flex scroll-mt-24 flex-col gap-4" aria-labelledby={`h-${id}`}>
      <div>
        <h2 id={`h-${id}`} className="text-[1.25em] font-semibold">{title}</h2>
        {intro && <p className="text-muted">{intro}</p>}
      </div>
      {children}
    </section>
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
