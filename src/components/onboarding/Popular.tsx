"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BellRing, Check, Download, Loader2, MonitorDown, Radio as RadioIcon, Share } from "lucide-react";
import { useHub } from "@/lib/store";
import { NEWS_CATALOG, type CatalogFeed } from "@/lib/news-catalog";
import { useCatalog } from "@/components/news/NewsCatalog";
import { searchStations } from "@/lib/radio";
import { teamsOf } from "@/components/sport/useSport";
import type { RadioStation, SportTeam } from "@/lib/types";

/** Riquadro grande da toccare, con spunta: per scegliere al volo le cose più conosciute. */
export function Tile({ on, busy, onClick, logo, title, sub }: { on: boolean; busy?: boolean; onClick: () => void; logo?: ReactNode; title: string; sub?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`tile group relative flex items-center gap-3 rounded-2xl border p-3 text-left ${on ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-muted"}`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-background">{logo}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {sub && <span className="block truncate text-[0.82em] text-muted">{sub}</span>}
      </span>
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${on ? "border-primary bg-primary text-primary-fg" : "border-line"}`}>
        {busy ? <Loader2 size={14} className="animate-spin text-muted" /> : on && <Check size={14} strokeWidth={3} />}
      </span>
    </button>
  );
}

export function PopularHead({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-[0.8em] font-semibold uppercase tracking-[0.14em] text-muted">{children}</p>;
}

const Fav = ({ site }: { site: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`https://www.google.com/s2/favicons?domain=${new URL(site).hostname}&sz=64`} alt="" width={28} height={28} />
);

/** I siti di notizie più letti in Italia, più qualcuno di finanza. */
const TOP_NEWS = ["ANSA - Ultima ora", "Corriere della Sera", "la Repubblica", "Il Sole 24 Ore - Italia", "Sky TG24", "Rai News", "TGCom24", "Il Post"];
export function PopularNews() {
  const { isOn, toggle, busy } = useCatalog();
  const all = NEWS_CATALOG.flatMap((g) => g.feeds);
  const finance = NEWS_CATALOG.find((g) => /finanz|econom/i.test(g.label))?.feeds.slice(0, 4) ?? [];
  const list = [...TOP_NEWS.map((n) => all.find((c) => c.name === n)).filter((c): c is CatalogFeed => !!c), ...finance.filter((c) => !TOP_NEWS.includes(c.name))];
  return (
    <div>
      <PopularHead>I più conosciuti</PopularHead>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {list.map((c) => (
          <Tile key={c.feed} on={isOn(c)} busy={busy[c.feed]} onClick={() => void toggle(c)} logo={<Fav site={c.site} />} title={c.name} sub={c.en ? "In inglese, tradotto in italiano" : new URL(c.site).hostname.replace(/^www\./, "")} />
        ))}
      </div>
    </div>
  );
}

/** Le radio più ascoltate in Italia: si cercano per nome e si prende la versione più affidabile. */
const TOP_RADIOS = ["RTL 102.5", "Radio Deejay", "RDS", "Radio 105", "Rai Radio 1", "Rai Radio 2", "Rai Radio 3", "Radio 24", "Radio Italia", "Radio Capital", "Virgin Radio", "Radio Kiss Kiss", "Radio Monte Carlo", "m2o"];
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "");
let radioCache: RadioStation[] | null = null;
async function loadTopRadios(): Promise<RadioStation[]> {
  if (radioCache) return radioCache;
  const found = await Promise.all(
    TOP_RADIOS.map(async (name) => {
      const l = await searchStations({ name, limit: 8 }).catch(() => [] as RadioStation[]);
      const want = norm(name);
      return l.find((s) => norm(s.name) === want) ?? l.find((s) => s.country === "Italy" && norm(s.name).startsWith(want)) ?? l.find((s) => norm(s.name).includes(want)) ?? null;
    }),
  );
  const list = found.map((s, i) => (s ? { ...s, name: TOP_RADIOS[i] } : null)).filter((s): s is RadioStation => !!s);
  if (list.length) radioCache = list; // se l'archivio non risponde si riprova la volta dopo
  return list;
}
export function PopularRadios() {
  const { state, update } = useHub();
  const [list, setList] = useState<RadioStation[] | null>(radioCache);
  useEffect(() => {
    let alive = true;
    void loadTopRadios().then((l) => alive && setList(l));
    return () => {
      alive = false;
    };
  }, []);
  const favs = new Set(state.radio.favs.map((f) => norm(f.name)));
  const toggle = (s: RadioStation) =>
    update((st) => ({
      ...st,
      radio: { ...st.radio, favs: favs.has(norm(s.name)) ? st.radio.favs.filter((f) => norm(f.name) !== norm(s.name)) : [...st.radio.favs, s] },
    }));
  return (
    <div>
      <PopularHead>Le più ascoltate</PopularHead>
      {!list ? (
        <p className="flex items-center gap-2 text-muted"><Loader2 size={16} className="animate-spin" /> Carico le radio…</p>
      ) : !list.length ? (
        <p className="text-muted">L&apos;elenco delle radio adesso non risponde: puoi sceglierle dopo dalla sezione Radio, oppure premi Avanti.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {list.map((s) => (
            <Tile
              key={s.id}
              on={favs.has(norm(s.name))}
              onClick={() => toggle(s)}
              // eslint-disable-next-line @next/next/no-img-element
              logo={s.favicon ? <img src={s.favicon} alt="" width={32} height={32} className="object-contain" onError={(e) => (e.currentTarget.style.display = "none")} /> : <RadioIcon size={18} className="text-muted" />}
              title={s.name}
              sub="Si ascolta dentro l'hub"
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Le squadre più tifate di Serie A, con un tocco: finiscono in «Le mie squadre» e tra i preferiti. */
const TOP_TEAMS = ["Juventus", "Inter", "Milan", "Napoli", "Roma", "Lazio", "Atalanta", "Fiorentina", "Bologna", "Torino"];
export function PopularTeams() {
  const { state, update } = useHub();
  const [list, setList] = useState<{ id: string; name: string; logo?: string }[] | null>(null);
  useEffect(() => {
    let alive = true;
    teamsOf("ita.1")
      .then((l) => alive && setList(TOP_TEAMS.map((n) => l.find((t) => norm(t.name) === norm(n)) ?? l.find((t) => norm(t.name).startsWith(norm(n)))).filter((t): t is { id: string; name: string; logo?: string } => !!t)))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, []);
  const sport = state.sport;
  const has = (id: string) => sport.teams.some((t) => t.key === `soccer/ita.1/${id}`);
  const toggle = (t: { id: string; name: string; logo?: string }) =>
    update((s) => {
      const key = `soccer/ita.1/${t.id}`;
      const favId = `e:ita.1:${t.id}`;
      const on = s.sport.teams.some((x) => x.key === key);
      const team: SportTeam = { key, sport: "soccer", league: "ita.1", id: t.id, name: t.name, ...(t.logo ? { logo: t.logo } : {}) };
      return {
        ...s,
        sport: {
          ...s.sport,
          fetchedAt: 0,
          teams: on ? s.sport.teams.filter((x) => x.key !== key) : [...s.sport.teams, team],
          favs: on ? (s.sport.favs ?? []).filter((f) => f.id !== favId) : [...(s.sport.favs ?? []).filter((f) => f.id !== favId), { id: favId, kind: "team", name: t.name, sport: "calcio", ...(t.logo ? { logo: t.logo } : {}) }],
        },
      };
    });
  return (
    <div>
      <PopularHead>Le squadre più tifate</PopularHead>
      {!list ? (
        <p className="flex items-center gap-2 text-muted"><Loader2 size={16} className="animate-spin" /> Carico le squadre…</p>
      ) : list.length === 0 ? (
        <p className="text-muted">Elenco non disponibile ora: puoi scegliere qui sotto o più tardi dalla sezione Sport.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {list.map((t) => (
            // eslint-disable-next-line @next/next/no-img-element
            <Tile key={t.id} on={has(t.id)} onClick={() => toggle(t)} logo={t.logo ? <img src={t.logo} alt="" width={30} height={30} /> : undefined} title={t.name} />
          ))}
          <Tile
            on={sport.f1}
            onClick={() => update((s) => ({ ...s, sport: { ...s.sport, f1: !s.sport.f1, fetchedAt: 0 } }))}
            logo={<span className="text-[0.8em] font-black italic text-[#e10600]">F1</span>}
            title="Formula 1"
            sub="Gare e qualifiche"
          />
        </div>
      )}
    </div>
  );
}

/** Notifiche del browser: servono per scadenze, partite e nuove puntate quando l'hub è in un'altra scheda. */
export function NotifyStep() {
  const [perm, setPerm] = useState<NotificationPermission | "none">("default");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- stato del browser
    setPerm(typeof Notification === "undefined" ? "none" : Notification.permission);
  }, []);
  if (perm === "none") return <p className="text-muted">Questo browser non supporta le notifiche: gli avvisi compariranno comunque in alto nell&apos;hub.</p>;
  if (perm === "granted") return <p className="flex items-center gap-2 font-medium text-primary"><Check size={18} /> Notifiche attive. Perfetto!</p>;
  if (perm === "denied")
    return <p className="text-muted">Le notifiche sono bloccate. Per attivarle: clicca il lucchetto a sinistra dell&apos;indirizzo del sito, poi «Notifiche» › «Consenti».</p>;
  return (
    <div className="flex flex-col items-start gap-3">
      <button className="btn btn-primary text-[1.05em]" onClick={() => void Notification.requestPermission().then(setPerm)}>
        <BellRing size={18} /> Attiva le notifiche
      </button>
      <p className="text-[0.9em] text-muted">Il browser ti chiederà conferma in alto: premi «Consenti».</p>
    </div>
  );
}

type InstallEvt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvt | null = null;
const installSubs = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvt;
    installSubs.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installSubs.forEach((f) => f());
  });
}

/** Pulsante «Installa» nella barra in alto: compare solo quando il browser (Chrome, Edge) permette di installare l'hub. */
export function InstallButton() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const check = () => setReady(!!deferred && !window.matchMedia("(display-mode: standalone)").matches);
    check();
    installSubs.add(check);
    return () => {
      installSubs.delete(check);
    };
  }, []);
  if (!ready) return null;
  return (
    <button
      className="hub-pop flex h-9 items-center gap-1.5 rounded-full bg-frame-hover px-3 text-[0.85em] font-semibold text-frame-fg hover:bg-[var(--accent)] hover:text-white"
      onClick={async () => {
        await deferred?.prompt();
        const r = await deferred?.userChoice;
        if (r?.outcome === "accepted") setReady(false);
      }}
      title="Installa l'hub come app sul computer: icona sul desktop e finestra tutta sua"
    >
      <MonitorDown size={16} /> Installa app
    </button>
  );
}

/** Installare l'hub come app (icona nel Dock o sul desktop): un pulsante dove il browser lo permette, altrimenti due passi. */
export function InstallStep() {
  const [env, setEnv] = useState<"pronta" | "installata" | "safari" | "altro">("altro");
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    const safari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
    const check = () => setEnv(standalone ? "installata" : deferred ? "pronta" : safari ? "safari" : "altro");
    check();
    // il browser può offrire l'installazione qualche secondo dopo
    installSubs.add(check);
    return () => {
      installSubs.delete(check);
    };
  }, []);
  if (env === "installata") return <p className="flex items-center gap-2 font-medium text-primary"><Check size={18} /> L&apos;hub è già installato come app.</p>;
  if (env === "pronta")
    return (
      <button
        className="btn btn-primary text-[1.05em]"
        onClick={async () => {
          await deferred?.prompt();
          const r = await deferred?.userChoice;
          if (r?.outcome === "accepted") setEnv("installata");
        }}
      >
        <MonitorDown size={18} /> Installa l&apos;hub come app
      </button>
    );
  if (env === "safari")
    return (
      <ol className="list-decimal space-y-1 pl-6">
        <li>In alto nel menu di Safari clicca <b>File</b> (oppure il pulsante <Share size={14} className="inline" /> Condividi).</li>
        <li>Scegli <b>Aggiungi al Dock</b> e poi <b>Aggiungi</b>.</li>
        <li>Da ora trovi l&apos;hub nel Dock, come le altre app.</li>
      </ol>
    );
  return (
    <ol className="list-decimal space-y-1 pl-6">
      <li>In Chrome o Edge guarda in fondo alla barra dell&apos;indirizzo: c&apos;è l&apos;icona <Download size={14} className="inline" /> «Installa».</li>
      <li>Cliccala e conferma con <b>Installa</b>.</li>
      <li>L&apos;hub si aprirà nella sua finestra, con l&apos;icona sul desktop.</li>
    </ol>
  );
}
