"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BellRing, CalendarClock, ChartCandlestick, Check, CloudSun, Hand, Newspaper, PartyPopper, Radio as RadioIcon, Share, SquarePlus, Trophy, type LucideIcon } from "lucide-react";
import { useHub } from "@/lib/store";
import type { FontScale, HubState, Theme } from "@/lib/types";
import { PopularNews, PopularRadios, PopularTeams } from "@/components/onboarding/Popular";
import { MarketPicker } from "@/components/Onboarding";
import PresetToggles from "@/components/notifications/PresetToggles";
import Meteo from "@/modules/Meteo";
import { Section, Segmented } from "@m/ui/kit";
import { isStandalone } from "@m/system/device";

interface Step {
  id: string;
  Icon: LucideIcon;
  color: string;
  title: string;
  text: string;
  href?: string;
  body?: ReactNode;
}

/**
 * Configurazione al primo avvio, in stile «Impostazione dell'iPhone»: una pagina per volta,
 * pulsante grande in basso, ogni passo si salta. Salva nelle stesse impostazioni dell'app web,
 * quindi chi l'ha già fatta sul computer non la rivede.
 */
export default function Welcome() {
  const { state, update } = useHub();
  const set = <K extends keyof HubState["settings"]>(k: K, v: HubState["settings"][K]) => update((s) => ({ ...s, settings: { ...s.settings, [k]: v } }));
  const [standalone, setStandalone] = useState(true);
  const [perm, setPerm] = useState<NotificationPermission | "none">("none");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- stato del telefono
    setStandalone(isStandalone());
    setPerm(typeof Notification === "undefined" ? "none" : Notification.permission);
  }, []);

  const all: Step[] = [
    {
      id: "benvenuto",
      Icon: Hand,
      color: "#16a34a",
      title: "Benvenuto nel tuo Hub",
      text: "Notizie, mercati, calendario, sport e radio in un posto solo. Bastano un paio di minuti e ogni passo si può saltare.",
      body: (
        <>
          <Section header="Come ti chiami?">
            <input className="row ios-field" value={state.settings.userName} onChange={(e) => set("userName", e.target.value)} placeholder="Es. Mario" aria-label="Nome" />
          </Section>
          <Section header="Grandezza del testo">
            <div className="p-2">
              <Segmented<FontScale>
                value={state.settings.fontScale}
                onChange={(v) => set("fontScale", v)}
                options={[
                  { value: "normale", label: "Normale" },
                  { value: "grande", label: "Grande" },
                  { value: "molto-grande", label: "Molto grande" },
                ]}
              />
            </div>
          </Section>
          <Section header="Aspetto">
            <div className="p-2">
              <Segmented<Theme>
                value={state.settings.theme}
                onChange={(v) => set("theme", v)}
                options={[
                  { value: "chiaro", label: "Chiaro" },
                  { value: "scuro", label: "Scuro" },
                ]}
              />
            </div>
          </Section>
        </>
      ),
    },
    {
      id: "installa",
      Icon: SquarePlus,
      color: "#007aff",
      title: "Mettila nella schermata Home",
      text: standalone ? "Fatto: l'Hub è già tra le tue app." : "Così l'Hub ha la sua icona e si apre a tutto schermo, come le altre app.",
      body: standalone ? (
        <Done text="L'Hub è installato." />
      ) : (
        <div className="m-card p-4">
          <ol className="flex flex-col gap-4 t-callout">
            <li className="flex items-center gap-3">
              <Num n={1} /> <span>Tocca il pulsante Condividi <Share size={18} className="inline text-ios-blue" /> in basso in Safari.</span>
            </li>
            <li className="flex items-center gap-3">
              <Num n={2} /> <span>Scorri e tocca <b>Aggiungi alla schermata Home</b> <SquarePlus size={18} className="inline" />.</span>
            </li>
            <li className="flex items-center gap-3">
              <Num n={3} /> <span>Tocca <b>Aggiungi</b> in alto a destra. Poi apri l&apos;Hub dall&apos;icona verde.</span>
            </li>
          </ol>
        </div>
      ),
    },
    {
      id: "notifiche",
      Icon: BellRing,
      color: "#ff3b30",
      title: "Avvisi",
      text: "Scadenze, gol delle tue squadre e nuove puntate: ti avviso io.",
      body:
        perm === "granted" ? (
          <Done text="Notifiche attive." />
        ) : perm === "none" ? (
          <p className="px-8 text-center t-callout text-ios-label2">{standalone ? "Questo iPhone non permette le notifiche alle app web: gli avvisi compaiono comunque in alto mentre usi l'Hub." : "Le notifiche si attivano dopo aver messo l'Hub nella schermata Home. Intanto gli avvisi compaiono in alto mentre lo usi."}</p>
        ) : perm === "denied" ? (
          <p className="px-8 text-center t-callout text-ios-label2">Le notifiche sono spente. Si accendono da Impostazioni dell&apos;iPhone › Notifiche › Hub.</p>
        ) : (
          <div className="px-4">
            <button className="btn-filled w-full" onClick={() => void Notification.requestPermission().then(setPerm)}>
              <BellRing size={20} /> Attiva le notifiche
            </button>
            <p className="mt-2 text-center t-foot text-ios-label2">L&apos;iPhone ti chiederà conferma: tocca «Consenti».</p>
          </div>
        ),
    },
    { id: "meteo", Icon: CloudSun, color: "#30b0c7", title: "Meteo", text: "Scrivi la tua città per avere il meteo in «Oggi».", body: <Reused><Meteo /></Reused> },
    { id: "notizie", Icon: Newspaper, color: "#ff9500", title: "Notizie", href: "/notizie", text: "Tocca i giornali che leggi. Quelli in inglese li traduco io.", body: <Reused><PopularNews /></Reused> },
    { id: "radio", Icon: RadioIcon, color: "#af52de", title: "Radio", href: "/radio", text: "Tocca le radio che ascolti: le trovi in «Oggi» e si sentono anche a schermo spento.", body: <Reused><PopularRadios /></Reused> },
    { id: "sport", Icon: Trophy, color: "#34c759", title: "Sport", href: "/sport", text: "Tocca le tue squadre: risultati, prossime partite e un avviso a ogni gol.", body: <Reused><PopularTeams /></Reused> },
    { id: "mercati", Icon: ChartCandlestick, color: "#5856d6", title: "Mercati", href: "/borsa", text: "Quali mercati vuoi tenere d'occhio?", body: <Reused><MarketPicker /></Reused> },
    { id: "scadenze", Icon: CalendarClock, color: "#ff2d55", title: "Scadenze", href: "/notifiche", text: "Ti ricordo le scadenze più comuni. Togli quelle che non ti riguardano.", body: <Reused><PresetToggles /></Reused> },
    { id: "fatto", Icon: PartyPopper, color: "#16a34a", title: "Tutto pronto!", text: `Ottimo${state.settings.userName ? `, ${state.settings.userName}` : ""}! Ecco come si usa:`, body: <Tips /> },
  ];
  const hidden = new Set(state.settings.hiddenNav ?? []);
  const steps = all.filter((x) => !x.href || !hidden.has(x.href));
  const saved = steps.findIndex((x) => x.id === state.settings.onboardStep);
  const [i, setI] = useState(saved > 0 ? saved : 0);
  const cur = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;
  const go = (n: number) => {
    setI(n);
    set("onboardStep", steps[n].id);
  };
  const finish = () =>
    update((s) => ({ ...s, settings: { ...s.settings, onboarded: true, onboardStep: undefined, tourSince: s.settings.tourSince ?? new Date().toISOString().slice(0, 10) } }));

  return (
    <div className="fixed inset-0 z-[450] flex flex-col bg-ios-bg">
      <div className="flex items-center justify-between px-4" style={{ paddingTop: "calc(var(--safe-top) + 6px)" }}>
        {i > 0 ? (
          <button className="btn-plain h-11" onClick={() => go(i - 1)}>
            Indietro
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-1.5" aria-label={`Passo ${i + 1} di ${steps.length}`}>
          {steps.map((s, k) => (
            <span key={s.id} className="h-[7px] w-[7px] rounded-full transition-colors" style={{ background: k === i ? "var(--ios-label)" : "var(--ios-label3)" }} />
          ))}
        </div>
        {!last ? (
          <button className="btn-plain h-11" onClick={finish}>
            Più tardi
          </button>
        ) : (
          <span className="w-16" />
        )}
      </div>
      <div key={cur.id} className="anim-fade min-h-0 flex-1 overflow-y-auto pb-6">
        <div className="flex flex-col items-center px-8 pb-6 pt-6 text-center">
          <span className="flex h-[72px] w-[72px] items-center justify-center rounded-[18px] text-white shadow-md" style={{ background: cur.color }}>
            <cur.Icon size={38} />
          </span>
          <h1 className="mt-5 t-title1">{cur.title}</h1>
          <p className="mt-2 t-callout text-ios-label2">{cur.text}</p>
        </div>
        {cur.body}
      </div>
      <div className="flex flex-col gap-2 px-6 pt-3" style={{ paddingBottom: "calc(var(--safe-bottom) + 16px)" }}>
        <button className="btn-filled w-full" onClick={() => (last ? finish() : go(i + 1))}>
          {last ? "Inizia" : i === 0 ? "Cominciamo" : "Continua"}
        </button>
        {!last && i > 0 && (
          <button className="btn-plain h-10" onClick={() => go(i + 1)}>
            Salta questo passo
          </button>
        )}
      </div>
    </div>
  );
}

function Num({ n }: { n: number }) {
  return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ios-fill font-semibold">{n}</span>;
}
function Done({ text }: { text: string }) {
  return (
    <p className="flex items-center justify-center gap-2 t-headline text-tint">
      <Check size={22} /> {text}
    </p>
  );
}
/** Pezzi della configurazione dell'app web (scelte popolari a riquadri), in una scheda. */
function Reused({ children }: { children: ReactNode }) {
  return <div className="reused mx-4 rounded-2xl bg-ios-cell p-3">{children}</div>;
}
function Tips() {
  const tips = [
    ["In basso", "le sezioni principali; «Altro» le contiene tutte."],
    ["Trascina dal bordo sinistro", "per tornare indietro, come nelle altre app."],
    ["Tieni premuto", "su un elemento per vedere cosa puoi farci."],
    ["Tira giù la pagina", "per aggiornarla."],
    ["La lente in alto", "cerca o crea qualsiasi cosa, es. «dentista domani alle 10»."],
  ];
  return (
    <Section>
      {tips.map(([a, b]) => (
        <div key={a} className="row">
          <span className="t-callout">
            <b>{a}</b> {b}
          </span>
        </div>
      ))}
    </Section>
  );
}
