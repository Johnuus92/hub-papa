"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Copy, Download, Dumbbell, ExternalLink, HeartPulse, KeyRound, Link2, RefreshCw, Smartphone, Unlink, Watch } from "lucide-react";
import { timeAgo } from "@/lib/fetcher";
import { addDays, APPLE_SHORTCUT_TYPES, dayOf, fmt, GROUPS, HEADLINE, METRIC, METRICS, SOURCES, usual, type HealthSource } from "@/lib/health";
import * as G from "@/lib/health-guide";
import { HealthChart, Sparkline } from "@/components/health/HealthChart";
import { runAppleShortcut, useAppleAutoRun } from "@/components/health/appleRun";
import { ANDROID_APK_URL, connectGarmin, connectWhoop, disconnect, ingestUrl, SHORTCUT_URL, useHealth } from "@/components/health/useHealth";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { BarButton, Row, Section, Segmented } from "@m/ui/kit";
import { confirm, prompt, toast } from "@m/ui/overlays";
import { openExternal } from "@m/system/device";

type H = ReturnType<typeof useHealth>;
const SPANS = [
  { value: "7", label: "7 giorni" },
  { value: "30", label: "30 giorni" },
  { value: "90", label: "3 mesi" },
];

/** Salute sull'iPhone: le misure di oggi, l'andamento e i dispositivi collegati. */
export default function Health() {
  const h = useHealth();
  useAppleAutoRun(h);
  const [today, setToday] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [span, setSpan] = useState("30");
  const [devices, setDevices] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data locale
    setToday(dayOf(new Date()));
  }, []);
  const latest = useMemo(() => {
    const out = new Map<string, { day: string; value: number; source: HealthSource }>();
    for (const [metric, days] of h.best) {
      const last = [...days.keys()].sort().pop();
      if (last) out.set(metric, { day: last, ...days.get(last)! });
    }
    return out;
  }, [h.best]);

  if (!today) return <Screen title="Salute" large><div /></Screen>;
  const hasData = latest.size > 0;
  const tiles = HEADLINE.filter((id) => latest.has(id) && Date.parse(today) - Date.parse(latest.get(id)!.day) <= 3 * 86400000);
  const cur = sel ? METRIC[sel] : null;
  const when = (d: string) => (d === today ? "oggi" : d === addDays(today, -1) ? "ieri" : new Date(`${d}T12:00:00`).toLocaleDateString("it-IT", { weekday: "long" }));

  return (
    <Screen title="Salute" large onRefresh={() => h.sync(true)} right={hasData ? <BarButton icon={Watch} label="Dispositivi" onPress={() => setDevices(true)} /> : undefined}>
      {h.missingTables && <p className="px-4 pb-3 t-sub text-ios-red">Il database non ha ancora le tabelle della Salute (supabase/salute.sql).</p>}
      {h.error && <p className="px-4 pb-3 t-sub text-ios-red">{h.error}</p>}
      {h.syncing && <p className="px-4 pb-2 t-foot text-ios-label2">Aggiorno da Whoop e Garmin…</p>}

      {!hasData && !h.missingTables && (
        <>
          <div className="mx-4 mb-4 flex flex-col items-center gap-2 rounded-2xl bg-ios-cell px-5 py-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "#ff2d55" }}><HeartPulse size={30} color="white" /></span>
            <p className="t-title3">Collega il tuo dispositivo</p>
            <p className="t-sub text-ios-label2">Scegli qui sotto quello che usi (anche più di uno). Bastano un paio di minuti, una volta sola: poi i dati arrivano da soli.</p>
          </div>
          <Sources h={h} />
        </>
      )}

      {hasData && (
        <>
          <div className="grid grid-cols-2 gap-3 px-4 pb-4">
            {tiles.map((id) => {
              const l = latest.get(id)!;
              const avg = usual(h.best.get(id), l.day);
              const diff = avg ? (l.value - avg) / Math.abs(avg) : null;
              const better = METRIC[id].better;
              const good = diff == null || Math.abs(diff) < 0.05 || !better ? null : (diff > 0) === (better === "up");
              return (
                <button key={id} className="press flex flex-col gap-0.5 rounded-2xl bg-ios-cell p-3 text-left" onClick={() => setSel(id)}>
                  <span className="flex items-center justify-between gap-1 t-foot text-ios-label2">
                    <span className="truncate">{METRIC[id].label}</span>
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SOURCES[l.source].color }} aria-label={SOURCES[l.source].short} />
                  </span>
                  <span className="t-title2 font-bold">{fmt(id, l.value)}</span>
                  <span className="t-cap text-ios-label2">
                    {when(l.day)}
                    {diff != null && Math.abs(diff) >= 0.05 && <span className={good == null ? "" : good ? " text-ios-green" : " text-ios-red"}> · {diff > 0 ? "▲" : "▼"} {Math.round(Math.abs(diff) * 100)}%</span>}
                  </span>
                  <Sparkline days={h.best.get(id)} today={today} color={SOURCES[l.source].color} />
                </button>
              );
            })}
          </div>
          <p className="px-6 pb-4 t-foot text-ios-label2">Le percentuali confrontano con la media delle ultime due settimane. Tocca una misura per vedere l&apos;andamento.</p>

          {GROUPS.map((g) => {
            const items = METRICS.filter((x) => x.group === g.id && latest.has(x.id));
            if (!items.length) return null;
            return (
              <Section key={g.id} header={`${g.emoji} ${g.label}`}>
                {items.map((x) => {
                  const l = latest.get(x.id)!;
                  return <Row key={x.id} title={x.label} subtitle={`${SOURCES[l.source].short} · ${when(l.day)}`} value={fmt(x.id, l.value)} chevron onPress={() => setSel(x.id)} />;
                })}
              </Section>
            );
          })}

          {h.workouts.length > 0 && (
            <Section header="Allenamenti recenti">
              {h.workouts.slice(0, 10).map((w) => {
                const meta = (w.meta ?? {}) as { sport?: string; kcal?: number; km?: number };
                return (
                  <Row key={`${w.source}${w.k}`} icon={Dumbbell} iconBg={SOURCES[w.source].color} title={<span className="capitalize">{(meta.sport ?? "Allenamento").replace(/_/g, " ")}</span>}
                    subtitle={[new Date(w.at ?? `${w.day}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" }), meta.km && `${meta.km.toLocaleString("it-IT")} km`, meta.kcal && `${meta.kcal} kcal`].filter(Boolean).join(" · ")}
                    value={w.value != null ? `${w.value} min` : undefined} />
                );
              })}
            </Section>
          )}
          <p className="px-8 pb-8 text-center t-foot text-ios-label2">{G.NOT_MEDICAL}</p>
        </>
      )}

      <Sheet open={!!cur} onClose={() => setSel(null)} title={cur?.label ?? ""} right={<button className="font-semibold" onClick={() => setSel(null)}>Fine</button>}>
        {cur && sel && (
          <div className="flex flex-col gap-3 p-4">
            <Segmented value={span} options={SPANS} onChange={setSpan} />
            <div className="rounded-2xl bg-ios-cell p-3"><HealthChart metric={sel} days={h.best.get(sel)} today={today} span={Number(span)} height={200} /></div>
            {cur.hint && <p className="t-sub text-ios-label2">{cur.hint}</p>}
            <p className="t-foot text-ios-label2">La riga tratteggiata è la media del periodo. I colori indicano il dispositivo: {[...new Set([...(h.best.get(sel)?.values() ?? [])].map((v) => v.source))].map((s) => SOURCES[s].short).join(", ")}.</p>
          </div>
        )}
      </Sheet>
      <Sheet open={devices} onClose={() => setDevices(false)} title="Dispositivi" right={<button className="font-semibold" onClick={() => setDevices(false)}>Fine</button>}>
        <div className="pt-4"><Sources h={h} /></div>
      </Sheet>
    </Screen>
  );
}

/** Le quattro fonti: stato e passi per collegarle. */
function Sources({ h }: { h: H }) {
  const whoop = h.links.find((l) => l.provider === "whoop");
  const garmin = h.links.find((l) => l.provider === "garmin");
  const r = h.phone?.last_report;
  const steps = (items: string[]) => items.map((s, i) => <Row key={s} multiline title={<span className="t-sub">{`${i + 1}. ${s}`}</span>} />);
  const copyCode = async () => {
    let code = h.code;
    if (!code) {
      if (h.phone && !(await confirm({ title: "Creare un nuovo codice?", message: "Quello vecchio smette di funzionare e va incollato di nuovo sugli altri telefoni.", ok: "Crea" }))) return;
      try {
        code = await h.newCode();
      } catch (e) {
        return toast(e instanceof Error ? e.message : "Errore");
      }
    }
    await navigator.clipboard.writeText(code);
    toast("Codice copiato", Copy);
  };
  const codeRow = <Row icon={KeyRound} iconBg="#8e8e93" title={h.code ? "Copia codice personale" : "Crea e copia il codice personale"} value={h.code ? <span className="font-mono">{h.code.slice(0, 6)}…</span> : undefined} onPress={() => void copyCode()} />;
  return (
    <>
      <Section header="iPhone · Apple Salute" footer={`${G.APPLE_NOTE}${r?.source === "apple" && h.phone?.last_used ? ` Ultimo invio ${timeAgo(h.phone.last_used)}: ${r.saved ?? 0} valori.` : ""}${r?.source === "apple" && r.unknown?.length ? ` Tipi non riconosciuti: ${r.unknown.join(", ")}.` : ""}`}>
        <Row multiline title={<span className="t-sub text-ios-label2">{G.APPLE_INTRO}</span>} />
        {codeRow}
        {SHORTCUT_URL ? (
          <>
            {steps(G.APPLE_STEPS_READY)}
            <Row icon={Link2} iconBg="#ff2d55" title="Aggiungi il comando" tint chevron onPress={() => openExternal(SHORTCUT_URL)} />
          </>
        ) : (
          steps(G.APPLE_BUILD_STEPS.map((s) => s.replace("{TIPI}", APPLE_SHORTCUT_TYPES.slice(1).map((t) => t.it + (t.group === "Ora" ? " (per ora)" : t.group === "Giorno" ? " (per giorno)" : "")).join(", ")).replace("{URL}", ingestUrl())))
        )}
        <Row icon={Activity} iconBg="#5856d6" title="Esegui ora il comando" chevron onPress={runAppleShortcut} />
      </Section>

      <Section header="Android · Health Connect" footer={`L'app è nostra, gratuita e senza pubblicità: non è sul Play Store, per questo Android chiede il permesso di installarla.${r?.source === "android" && h.phone?.last_used ? ` Ultimo invio ${timeAgo(h.phone.last_used)}: ${r.saved ?? 0} valori.` : ""}`}>
        <Row multiline title={<span className="t-sub text-ios-label2">{G.ANDROID_INTRO}</span>} />
        {codeRow}
        {steps(G.ANDROID_STEPS)}
        <Row icon={Download} iconBg="#34a853" title="Link dell'app Android" subtitle="Da aprire sul telefono Android" chevron onPress={async () => { await navigator.clipboard.writeText(ANDROID_APK_URL); toast("Link copiato: mandalo al telefono Android", Copy); }} />
      </Section>

      <Section header="Whoop" footer={whoop?.connected && whoop.error ? `⚠ ${whoop.error}` : G.WHOOP_INTRO}>
        {whoop?.connected ? (
          <>
            <Row icon={Smartphone} iconBg={SOURCES.whoop.color} title={`Collegato${whoop.label ? ` (${whoop.label})` : ""}`} subtitle={whoop.syncedAt ? `Letto ${timeAgo(whoop.syncedAt)}` : "In attesa del primo aggiornamento"} />
            <DisconnectRow h={h} provider="whoop" />
          </>
        ) : !h.ready.whoop ? (
          <Row multiline title={<span className="t-sub text-ios-label2">Whoop sarà disponibile appena configurato sul server.</span>} />
        ) : (
          <>
            {steps(G.WHOOP_STEPS)}
            <Row icon={Link2} iconBg={SOURCES.whoop.color} title="Collega Whoop" tint chevron onPress={async () => { try { openExternal(await connectWhoop()); } catch (e) { toast(e instanceof Error ? e.message : "Errore"); } }} />
          </>
        )}
      </Section>

      <Section header="Garmin" footer={garmin?.connected && garmin.error ? `⚠ ${garmin.error}` : G.GARMIN_INTRO}>
        {garmin?.connected ? (
          <>
            <Row icon={Watch} iconBg={SOURCES.garmin.color} title={`Collegato${garmin.label ? ` (${garmin.label})` : ""}`} subtitle={garmin.syncedAt ? `Letto ${timeAgo(garmin.syncedAt)}` : "In attesa del primo aggiornamento"} />
            <DisconnectRow h={h} provider="garmin" />
          </>
        ) : (
          <>
            {steps(G.GARMIN_STEPS)}
            <Row icon={ExternalLink} iconBg={SOURCES.garmin.color} title="Apri Garmin Connect" chevron onPress={() => openExternal(G.GARMIN_KEY_URL)} />
            <Row
              icon={KeyRound}
              iconBg={SOURCES.garmin.color}
              title="Incolla la chiave e collega"
              tint
              onPress={async () => {
                const key = await prompt({ title: "Chiave Garmin", message: "Incolla la chiave creata in Garmin Connect.", placeholder: "Chiave personale", ok: "Collega" });
                if (!key) return;
                toast("Controllo e leggo l'ultimo mese…", RefreshCw);
                try {
                  await connectGarmin(key);
                  await Promise.all([h.reloadLinks(), h.reload()]);
                  toast("Garmin collegato", Watch);
                } catch (e) {
                  toast(e instanceof Error ? e.message : "Errore");
                }
              }}
            />
          </>
        )}
      </Section>
      <p className="px-8 pb-8 text-center t-foot text-ios-label2">{G.PRIVACY_NOTE}</p>
    </>
  );
}

function DisconnectRow({ h, provider }: { h: H; provider: "whoop" | "garmin" }) {
  const name = provider === "whoop" ? "Whoop" : "Garmin";
  return (
    <Row
      icon={Unlink}
      iconBg="#ff3b30"
      title={`Scollega ${name}`}
      destructive
      onPress={async () => {
        if (!(await confirm({ title: `Scollegare ${name}?`, message: "L'hub smette di leggere i nuovi dati.", ok: "Scollega", destructive: true }))) return;
        const drop = await confirm({ title: "Cancellare anche i dati già salvati?", message: `I dati di ${name} già letti restano nell'hub se scegli «Tienili».`, ok: "Cancella", cancel: "Tienili", destructive: true });
        await disconnect(provider, drop);
        await Promise.all([h.reloadLinks(), h.reload()]);
      }}
    />
  );
}
