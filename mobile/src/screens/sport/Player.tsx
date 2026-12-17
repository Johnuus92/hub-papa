"use client";

import { useMemo, useState } from "react";
import { playerPage } from "@/lib/sportdata";
import type { PlayerPage } from "@/lib/sportdata/model";
import { teamHref } from "@/lib/sportdata/links";
import { Crest } from "@/components/sport/MatchRow";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Empty, Loading, Row, Section, SelectRow } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import { EvCell, SrcNote, useLoad } from "./shared";

export default function Player({ route }: { route: Route }) {
  const id = route.query.id ?? "";
  const nav = useNav();
  const [pick, setPick] = useState<{ comp: string; season: string } | undefined>(undefined);
  const { data: p, err, reload } = useLoad<PlayerPage>(() => playerPage(id, pick), [id, pick?.comp, pick?.season]);
  const teamId = p?.player.team?.id ?? "";
  const fav = useMemo(() => new Set(teamId ? [teamId] : []), [teamId]);
  const title = p?.player.name ?? "Giocatore";
  if (err) return <Screen title={title}><Section><div className="row-wrap"><Empty title="Giocatore non disponibile" text={err} /></div></Section></Screen>;
  if (!p) return <Screen title={title}><Loading text="Carico il giocatore…" /></Screen>;
  const pl = p.player;
  const facts = ([["Ruolo", pl.pos], ["Maglia", pl.number], ["Nazionalità", pl.country], ["Età", pl.age && `${pl.age} anni`], ["Altezza", pl.height && `${pl.height} cm`], ["Piede", pl.foot], ["Valore stimato", pl.value]] as [string, string | number | undefined][]).filter(([, v]) => v);
  return (
    <Screen title={pl.name} onRefresh={async () => reload()}>
      <div className="flex flex-col items-center gap-2 px-4 pb-4 pt-2 text-center">
        <Crest src={pl.logo} name={pl.name} size={96} />
        <h1 className="t-title1">{pl.name}</h1>
      </div>
      {pl.team && <Section><Row leading={<Crest src={pl.team.logo} name={pl.team.name} size={28} />} title={pl.team.name} chevron onPress={() => nav.push(teamHref(pl.team!.id))} /></Section>}
      {facts.length > 0 && <Section header="Profilo">{facts.map(([k, v]) => <Row key={k} title={k} value={String(v)} />)}</Section>}
      {p.seasons.length > 1 && (
        <Section>
          <SelectRow label="Stagione" value={pick ? `${pick.comp}|${pick.season}` : `${p.seasons[0].comp.id}|${p.seasons[0].season.id}`}
            options={p.seasons.slice(0, 40).map((s) => ({ value: `${s.comp.id}|${s.season.id}`, label: `${s.comp.name} ${s.season.name}` }))}
            onChange={(v) => { const [comp, season] = v.split("|"); setPick({ comp, season }); }} />
        </Section>
      )}
      <Section header={`Statistiche${p.statsOf ? ` · ${p.statsOf}` : ""}`}>
        {p.stats.map((s) => <Row key={s.label} title={s.label} value={<span className="font-semibold tabular-nums text-ios-label">{s.value}</span>} />)}
        {!p.stats.length && <div className="row-wrap t-sub text-ios-label2">Nessuna statistica per questa stagione.</div>}
      </Section>
      {p.last.length > 0 && <Section header="Ultime partite">{p.last.map((e) => <EvCell key={e.id} e={e} fav={fav} showDate showComp />)}</Section>}
      <SrcNote s={p.src} />
    </Screen>
  );
}
