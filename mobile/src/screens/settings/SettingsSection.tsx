"use client";

import { type ChangeEvent } from "react";
import { ArrowDown, ArrowUp, Download, Hand, MousePointerClick, MoveLeft, RefreshCw, Share, Upload } from "lucide-react";
import { useHub } from "@/lib/store";
import { MODULES } from "@/modules/registry";
import { HIDEABLE } from "@/lib/nav";
import type { FontScale, HubState, SearchEngine } from "@/lib/types";
import Meteo from "@/modules/Meteo";
import PresetToggles from "@/components/notifications/PresetToggles";
import SportSettings from "@/components/sport/SportSettings";
import SpotifySettings from "@/components/spotify/SpotifySettings";
import JobSettings from "@/components/job/JobSettings";
import DriveSync from "@/components/settings/DriveSync";
import { ChannelAdder, MarketPicker, PodcastAdder } from "@/components/Onboarding";
import { useGoogleStatus } from "@/lib/google-client";
import type { Route } from "@m/nav/routes";
import { DEFAULT_TABS, loadTabs, saveTabs, TAB_CANDIDATES } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Empty, Row, Section, SelectRow, ToggleRow } from "@m/ui/kit";
import { actionSheet, confirm, notice, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";
import { TABS_EVENT } from "@m/MobileApp";
import { SECTION_COLOR } from "@m/screens/More";
import { GROUPS } from "./Settings";
import PushSettings from "./PushSettings";
import { THEMES, themeId } from "@/lib/themes";
import { pickTheme, Swatch } from "@/components/settings/ThemePicker";
import { useState } from "react";

const label = (href: string) => (href === "/" ? "Oggi" : HIDEABLE.find((i) => i.href === href)?.label ?? href);

/** Una voce delle impostazioni, a schermata intera. */
export default function SettingsSection({ route }: { route: Route }) {
  const id = route.query.s ?? "profilo";
  const def = GROUPS.flatMap((g) => g.items).find((i) => i.id === id);
  return (
    <Screen title={def?.title ?? "Impostazioni"}>
      <Body id={id} />
    </Screen>
  );
}

function Body({ id }: { id: string }) {
  const { state, update } = useHub();
  const nav = useNav();
  const set = <K extends keyof HubState["settings"]>(k: K, v: HubState["settings"][K]) => update((s) => ({ ...s, settings: { ...s.settings, [k]: v } }));
  const web = (node: React.ReactNode, note?: string) => (
    <>
      {note && <p className="px-4 pb-3 t-sub text-ios-label2">{note}</p>}
      <div className="web-page reused flex flex-col gap-4 px-3 pb-6 [&>*]:rounded-xl [&>*]:bg-ios-cell [&>*]:p-3">{node}</div>
    </>
  );
  switch (id) {
    case "notifiche":
      return <PushSettings />;
    case "profilo":
      return (
        <>
          <Section header="Nome">
            <input className="row ios-field" value={state.settings.userName} onChange={(e) => set("userName", e.target.value)} placeholder="Come ti chiamo nel saluto? Es. Papà" />
          </Section>
          <Section header="Testo" footer="Ingrandisce il testo di tutta l'app.">
            <SelectRow label="Dimensione" value={state.settings.fontScale} options={[{ value: "normale", label: "Normale" }, { value: "grande", label: "Grande" }, { value: "molto-grande", label: "Molto grande" }]} onChange={(v) => set("fontScale", v as FontScale)} />
          </Section>
          <Section header="Tema" footer="Atmosphere è l'unico tema dinamico: segue alba, tramonto e meteo della città impostata nel Meteo.">
            {THEMES.map((t) => <Row key={t.id} leading={<Swatch t={t} size={40} />} title={t.dynamic ? `${t.label} · Dinamico` : t.label} subtitle={t.hint} trailing={themeId(state.settings.skin) === t.id ? <span className="text-tint" aria-label="selezionato">✓</span> : undefined} onPress={() => update(pickTheme(t.id))} />)}
          </Section>
          <Section header="Ricerca sul web">
            <SelectRow label="Motore di ricerca" value={state.settings.searchEngine} options={[{ value: "google", label: "Google" }, { value: "duckduckgo", label: "DuckDuckGo" }, { value: "bing", label: "Bing" }]} onChange={(v) => set("searchEngine", v as SearchEngine)} />
          </Section>
        </>
      );
    case "schede":
      return <TabsSettings />;
    case "menu": {
      const hidden = new Set(state.settings.hiddenNav ?? []);
      const toggle = (href: string, show: boolean) => update((s) => { const h = new Set(s.settings.hiddenNav ?? []); if (show) h.delete(href); else h.add(href); return { ...s, settings: { ...s.settings, hiddenNav: [...h] } }; });
      return (
        <Section footer="Le sezioni spente spariscono da «Altro» ma non vengono cancellate: si possono sempre ritrovare con la ricerca.">
          {HIDEABLE.map(({ href, label: l, Icon }) => (
            <ToggleRow key={href} icon={Icon} iconBg={SECTION_COLOR[href] ?? "#8e8e93"} title={l} subtitle={href === "/lavoro" && !state.job.enabled ? "Si attiva da «Lavoro»" : undefined} checked={!hidden.has(href)} onChange={(v) => toggle(href, v)} />
          ))}
        </Section>
      );
    }
    case "riquadri": {
      const move = (rid: string, dir: -1 | 1) => update((s) => { const l = [...s.layout]; const i = l.findIndex((x) => x.id === rid); const j = i + dir; if (j < 0 || j >= l.length) return s; [l[i], l[j]] = [l[j], l[i]]; return { ...s, layout: l }; });
      const patch = (rid: string, v: boolean) => update((s) => ({ ...s, layout: s.layout.map((l) => (l.id === rid ? { ...l, visible: v } : l)) }));
      const slots = state.layout.filter((s) => MODULES[s.id]);
      return (
        <Section footer="Accendi i riquadri da vedere in fondo a «Oggi». Tocca un riquadro per spostarlo su o giù.">
          {slots.map((slot, i) => {
            const m = MODULES[slot.id];
            return (
              <div key={slot.id} className="row gap-3">
                <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => actionSheet({ title: m.title, actions: [
                  ...(i > 0 ? [{ label: "Sposta su", icon: ArrowUp, onPress: () => move(slot.id, -1) }] : []),
                  ...(i < slots.length - 1 ? [{ label: "Sposta giù", icon: ArrowDown, onPress: () => move(slot.id, 1) }] : []),
                ] })}>
                  <span className="row-icon" style={{ background: "#32ade6" }}><m.icon size={17} color="white" /></span>
                  <span className="min-w-0"><span className="block">{m.title}</span><span className="block truncate t-sub text-ios-label2">{m.description}</span></span>
                </button>
                <button role="switch" aria-checked={slot.visible} aria-label={m.title} className="ios-switch" onClick={() => patch(slot.id, !slot.visible)} />
              </div>
            );
          })}
        </Section>
      );
    }
    case "configurazione":
      return (
        <Section footer="La configurazione guidata ti fa scegliere notizie, radio, squadre, mercati e scadenze, un passo alla volta.">
          <Row title={<span className="text-tint">{state.settings.onboardStep ? "Riprendi da dove eri" : "Apri la configurazione"}</span>} onPress={() => set("onboarded", false)} />
          {state.settings.onboardStep && <Row title={<span className="text-tint">Ricomincia da capo</span>} onPress={() => update((s) => ({ ...s, settings: { ...s.settings, onboarded: false, onboardStep: undefined } }))} />}
        </Section>
      );
    case "guida":
      return (
        <>
          <Section header="Gesti">
            <Row icon={MoveLeft} iconBg="#007aff" multiline title="Tornare indietro" subtitle="Trascina dal bordo sinistro dello schermo verso destra, oppure tocca la freccia in alto a sinistra." />
            <Row icon={Hand} iconBg="#34c759" multiline title="Scorrere su una riga" subtitle="Verso sinistra: elimina o nascondi. Verso destra: segna come fatto, fissa o metti tra i preferiti." />
            <Row icon={MousePointerClick} iconBg="#ff9500" multiline title="Tenere premuto" subtitle="Su un'attività, una partita, una nota o un articolo: compare il menu con tutte le azioni." />
            <Row icon={RefreshCw} iconBg="#5856d6" multiline title="Aggiornare" subtitle="Trascina la pagina verso il basso quando sei in cima." />
          </Section>
          <Section header="Barra in basso">
            <Row multiline title="Tocca due volte una scheda" subtitle="Torni all'inizio della sezione. «Altro» contiene tutte le altre sezioni." />
          </Section>
          <Section header="Musica e radio">
            <Row multiline title="Il lettore resta sempre in basso" subtitle="Tocca la barra del lettore per aprirlo a tutto schermo; continua anche a schermo bloccato." />
          </Section>
        </>
      );
    case "notizie":
      return (
        <>
          <Section>
            <SelectRow label="Aggiornamento automatico" value={String(state.settings.newsRefreshMin || 5)} options={[2, 5, 10, 15, 30].map((m) => ({ value: String(m), label: `ogni ${m} minuti` }))} onChange={(v) => set("newsRefreshMin", Number(v))} />
          </Section>
          <Section><Row title="Siti seguiti" icon={Upload} iconBg="#ff3b30" chevron onPress={() => nav.push("/notizie/fonti")} /></Section>
        </>
      );
    case "sport":
      return web(<SportSettings compact />);
    case "meteo":
      return web(<Meteo />);
    case "media":
      return web(<><ChannelAdder /><PodcastAdder /></>);
    case "spotify":
      return web(<SpotifySettings />);
    case "mercati":
      return web(<MarketPicker />);
    case "lavoro":
      return web(<JobSettings />);
    case "scadenze":
      return (
        <>
          <Section footer="Il calendario e gli avvisi riconoscono da soli le festività e segnalano i ponti.">
            <ToggleRow title="Festività italiane" checked={state.settings.holidays !== false} onChange={(v) => set("holidays", v)} />
            {state.settings.holidays !== false && (
              <SelectRow label="Avvisami" value={String(state.settings.holidayRemind ?? 1)} options={[["0", "il giorno stesso"], ["1", "il giorno prima"], ["2", "2 giorni prima"], ["3", "3 giorni prima"], ["7", "una settimana prima"]].map(([value, l]) => ({ value, label: l }))} onChange={(v) => set("holidayRemind", Number(v))} />
            )}
            {state.settings.holidays !== false && (
              <label className="row gap-3">
                <span className="flex-1">Santo patrono</span>
                <input type="date" className="ios-field w-40 text-right" value={state.job.patron ? `2026-${state.job.patron}` : ""} onChange={(e) => update((s) => ({ ...s, job: { ...s.job, patron: e.target.value ? e.target.value.slice(5) : "" } }))} />
              </label>
            )}
          </Section>
          {web(<PresetToggles />)}
        </>
      );
    case "collegamenti":
      return <GoogleInfo />;
    case "sincronizzazione":
      return web(<DriveSync />, "Drive e iCloud si collegano dal computer; qui puoi vedere lo stato e sincronizzare.");
    case "dati":
      return <Data />;
    default:
      return <Empty title="Voce non trovata" />;
  }
}

function TabsSettings() {
  const [tabs, setTabs] = useState<string[]>(() => loadTabs());
  const apply = (t: string[]) => { setTabs(t); saveTabs(t); window.dispatchEvent(new Event(TABS_EVENT)); };
  const choose = (i: number) => actionSheet({ title: `Posizione ${i + 1}`, actions: TAB_CANDIDATES.filter((c) => !tabs.includes(c) || c === tabs[i]).map((c) => ({ label: c === tabs[i] ? `✓ ${label(c)}` : label(c), onPress: () => apply(tabs.map((x, j) => (j === i ? c : x))) })) });
  return (
    <>
      <Section header="Le 4 schede" footer="Tocca una scheda per cambiarla. «Altro» resta sempre per ultima e contiene tutto il resto.">
        {tabs.map((t, i) => <Row key={i} title={label(t)} value={`Posizione ${i + 1}`} chevron onPress={() => choose(i)} />)}
      </Section>
      <Section><Row title={<span className="text-tint">Ripristina le schede iniziali</span>} onPress={() => apply(DEFAULT_TABS)} /></Section>
    </>
  );
}

function GoogleInfo() {
  const { status } = useGoogleStatus();
  return (
    <>
      <Section footer="Il collegamento a Google si fa una volta dal sito sul computer (Impostazioni › Account Google): vale subito anche qui.">
        <Row title="Stato" value={status == null ? "Controllo…" : status.connected ? "Collegato" : "Non collegato"} />
        {status?.connected && status.email && <Row title="Account" value={status.email} />}
      </Section>
    </>
  );
}

function Data() {
  const { state, update, session, cloudEnabled, syncStatus } = useHub();
  const exportJson = async () => {
    const name = `hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([JSON.stringify(state, null, 2)], name, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Backup dell'hub" }); return; } catch { /* annullato */ }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text()) as HubState;
      if (data.version !== 1 || !Array.isArray(data.layout)) throw new Error();
      if (!(await confirm({ title: "Ripristinare il backup?", message: "I dati attuali vengono sostituiti da quelli del file.", ok: "Ripristina", destructive: true }))) return;
      update(() => data);
      toast("Backup ripristinato");
    } catch { void notice("File non valido", "Scegli un file di backup dell'hub (.json)."); }
  };
  return (
    <>
      <Section header="Salvataggio">
        <Row multiline title={cloudEnabled && session ? "Nel tuo account" : "Solo su questo telefono"} subtitle={cloudEnabled && session ? `${session.user.email} · ${syncStatus}` : "Accedi con Google per avere gli stessi dati su telefono e computer."} />
      </Section>
      <Section header="Backup" footer="Il backup è un file con tutte le tue impostazioni e i tuoi dati: puoi salvarlo in File o mandarlo per email.">
        <Row icon={Share} iconBg="#007aff" title="Salva un backup" onPress={exportJson} />
        <label className="row row-tap gap-3">
          <span className="row-icon" style={{ background: "#ff9500" }}><Download size={17} color="white" /></span>
          <span className="flex-1">Ripristina da un backup</span>
          <input type="file" accept="application/json" className="sr-only" onChange={importJson} />
        </label>
      </Section>
    </>
  );
}
