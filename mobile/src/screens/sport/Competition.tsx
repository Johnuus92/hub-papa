"use client";

import { useMemo, useState } from "react";
import { compPage } from "@/lib/sportdata";
import { sofaCompMedia, sofaCompStats } from "@/lib/sportdata/sofa";
import type { CompPage, Highlight, PlayerStatRow } from "@/lib/sportdata/model";
import { linkable, playerHref, teamHref } from "@/lib/sportdata/links";
import { useHub } from "@/lib/store";
import { Crest } from "@/components/sport/MatchRow";
import { Tables } from "@/components/sport/StandingsTab";
import { Highlights } from "@/components/sport/MatchPage";
import { themeOf } from "@/components/sport/theme";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Empty, Loading, Row, Section, Segmented, SelectRow } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import { EvCell, FavButtons, SrcNote, useLoad } from "./shared";

type Tab = "classifica" | "partite" | "giocatori" | "video";

export default function Competition({ route }: { route: Route }) {
  const id = route.query.id ?? "";
  const nav = useNav();
  const { state } = useHub();
  const [season, setSeason] = useState<string | undefined>(undefined);
  const { data: c, err, reload } = useLoad<CompPage>(() => compPage(id, season), [id, season]);
  const [tab, setTab] = useState<Tab>("classifica");
  const [top, setTop] = useState("");
  const fav = useMemo(() => new Set((state.sport.favs ?? []).filter((f) => f.kind === "team").map((f) => f.id)), [state.sport.favs]);
  const title = c?.comp.name ?? "Competizione";
  if (err) return <Screen title={title}><Section><div className="row-wrap"><Empty title="Competizione non disponibile" text={err} /></div></Section></Screen>;
  if (!c) return <Screen title={title}><Loading text="Carico la competizione…" /></Screen>;
  const th = c.comp.colors && /^#[0-9a-f]{6}$/i.test(c.comp.colors.primary) ? { primary: c.comp.colors.primary, secondary: c.comp.colors.secondary || c.comp.colors.primary } : themeOf(id);
  const list = c.top.find((x) => x.key === top) ?? c.top[0];
  const tabs: { value: Tab; label: string }[] = [{ value: "classifica", label: "Classifica" }, { value: "partite", label: "Partite" }, { value: "giocatori", label: "Giocatori" }, ...(c.src === "s" ? [{ value: "video" as const, label: "Video" }] : [])];
  return (
    <Screen title={c.comp.name} right={<FavButtons f={{ id, kind: "comp", name: c.comp.name, logo: c.comp.logo, sport: c.comp.sport }} />} onRefresh={async () => reload()}>
      <div className="relative mx-4 mb-4 flex items-center gap-4 overflow-hidden rounded-2xl p-4 text-white" style={{ background: `radial-gradient(120% 140% at 0% 0%, ${th.primary} 0%, ${th.secondary} 60%, #0b0f19 100%)` }}>
        <span className="rounded-xl bg-white/95 p-1.5"><Crest src={c.comp.logo} name={c.comp.name} size={52} /></span>
        <div className="min-w-0 flex-1">
          <h1 className="t-title2 font-extrabold leading-tight">{c.comp.name}</h1>
          {c.comp.country && <p className="t-sub text-white/75">{c.comp.country}</p>}
        </div>
      </div>
      {c.seasons.length > 1 && (
        <Section><SelectRow label="Stagione" value={c.season ?? ""} options={c.seasons.slice(0, 15).map((s) => ({ value: s.id, label: s.name }))} onChange={setSeason} /></Section>
      )}
      <div className="px-4 pb-4"><Segmented value={tab} onChange={setTab} options={tabs} /></div>

      {tab === "classifica" && (c.tables.length ? <div className="reused sport-m px-3 pb-6"><Tables tables={c.tables} fav={fav} league={c.comp.id} /></div> : <Section><div className="row-wrap"><Empty title="Classifica non disponibile" /></div></Section>)}
      {tab === "partite" && (
        <>
          {c.next.length > 0 && <Section header="Prossime partite">{c.next.map((e) => <EvCell key={e.id} e={e} fav={fav} showDate />)}</Section>}
          {c.last.length > 0 && <Section header="Ultimi risultati">{c.last.map((e) => <EvCell key={e.id} e={e} fav={fav} showDate />)}</Section>}
          {!c.next.length && !c.last.length && <Section><div className="row-wrap"><Empty title="Nessuna partita disponibile" /></div></Section>}
        </>
      )}
      {tab === "giocatori" && (
        <>
          {c.top.length > 0 && (
            <>
              <div className="snap-x mb-3 gap-2 px-4">
                {c.top.map((x) => (
                  <button key={x.key} onClick={() => setTop(x.key)} className={`press whitespace-nowrap rounded-full px-3 py-1.5 t-sub font-medium ${list?.key === x.key ? "bg-tint text-white" : "bg-ios-cell"}`}>{x.label}</button>
                ))}
              </div>
              <Section>
                {list?.rows.map((r, i) => (
                  <Row key={r.player.id + i} leading={<span className="flex items-center gap-2"><span className="w-5 text-right t-foot text-ios-label2 tabular-nums">{i + 1}</span><Crest src={r.player.logo} name={r.player.name} size={32} /></span>}
                    title={r.player.name} subtitle={[r.team?.name, r.extra].filter(Boolean).join(" · ")}
                    value={<span className="t-headline tabular-nums text-ios-label">{r.value}</span>}
                    onPress={linkable(r.player.id) ? () => nav.push(playerHref(r.player.id)) : r.team ? () => nav.push(teamHref(r.team!.id)) : undefined} />
                ))}
              </Section>
            </>
          )}
          {c.src === "s" && c.season && c.comp.sport === "calcio" && <AllPlayers id={id} season={c.season} />}
          {!c.top.length && <Section><div className="row-wrap"><Empty title="Statistiche non disponibili" text={c.src === "e" ? "Le statistiche dei giocatori arrivano solo da Sofascore, che ora non risponde." : undefined} /></div></Section>}
        </>
      )}
      {tab === "video" && <CompVideos id={id} />}
      <SrcNote s={c.src} />
    </Screen>
  );
}

const ORDERS: { key: keyof PlayerStatRow; label: string; order: string; fmt?: (v: number) => string }[] = [
  { key: "rating", label: "Voto", order: "-rating", fmt: (v) => v.toFixed(2) },
  { key: "goals", label: "Gol", order: "-goals" },
  { key: "assists", label: "Assist", order: "-assists" },
  { key: "expectedGoals", label: "xG", order: "-expectedGoals", fmt: (v) => v.toFixed(2) },
  { key: "appearances", label: "Presenze", order: "-appearances" },
  { key: "minutesPlayed", label: "Minuti", order: "-minutesPlayed" },
];

function AllPlayers({ id, season }: { id: string; season: string }) {
  const nav = useNav();
  const [order, setOrder] = useState("-rating");
  const [page, setPage] = useState(0);
  const { data, err } = useLoad(() => sofaCompStats(id, season, order, page * 50), [id, season, order, page]);
  const col = ORDERS.find((o) => o.order === order)!;
  return (
    <>
      <Section header="Tutti i giocatori">
        <SelectRow label="Ordina per" value={order} options={ORDERS.map((o) => ({ value: o.order, label: o.label }))} onChange={(v) => { setOrder(v); setPage(0); }} />
      </Section>
      {err && <Section><div className="row-wrap t-sub text-ios-label2">{err}</div></Section>}
      {!data && !err && <Loading />}
      {data && (
        <Section footer={data.pages > 1 ? `Pagina ${page + 1} di ${data.pages}` : undefined}>
          {data.rows.map((r, i) => {
            const v = r[col.key] as number | undefined;
            return (
              <Row key={r.player.id + i} leading={<span className="flex items-center gap-2"><span className="w-6 text-right t-foot text-ios-label2 tabular-nums">{page * 50 + i + 1}</span><Crest src={r.player.logo} name={r.player.name} size={28} /></span>}
                title={r.player.name} subtitle={r.team?.name}
                value={<span className="t-headline tabular-nums text-ios-label">{typeof v === "number" ? (col.fmt ? col.fmt(v) : v) : "–"}</span>}
                onPress={() => nav.push(playerHref(r.player.id))} />
            );
          })}
          {data.pages > 1 && (
            <div className="row flex justify-between">
              <button className="btn-plain disabled:opacity-40" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Precedenti</button>
              <button className="btn-plain disabled:opacity-40" disabled={page + 1 >= data.pages} onClick={() => setPage(page + 1)}>Successivi ›</button>
            </div>
          )}
        </Section>
      )}
    </>
  );
}

function CompVideos({ id }: { id: string }) {
  const { data, err } = useLoad<Highlight[]>(() => sofaCompMedia(id), [id]);
  if (err) return <Section><div className="row-wrap"><Empty title="Video non disponibili" text={err} /></div></Section>;
  if (!data) return <Loading text="Carico i video…" />;
  if (!data.length) return <Section><div className="row-wrap"><Empty title="Nessun video" /></div></Section>;
  return <div className="reused sport-m px-3 pb-6"><Highlights list={data} title="Video e highlights" /></div>;
}
