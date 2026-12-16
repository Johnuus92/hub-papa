"use client";

import { useMemo, useState } from "react";
import { MapPin, UserRound } from "lucide-react";
import { teamPage, compPage } from "@/lib/sportdata";
import type { TeamPage, CompPage } from "@/lib/sportdata/model";
import { compHref, playerHref, stadiumHref } from "@/lib/sportdata/links";
import { sofaTeamMissing } from "@/lib/sofascore";
import { MissingList } from "@/components/sport/match/Missing";
import { Crest } from "@/components/sport/MatchRow";
import { Tables } from "@/components/sport/StandingsTab";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Empty, Loading, Row, Section, Segmented } from "@m/ui/kit";
import { useNav } from "@m/nav/Navigator";
import { EvCell, FavButtons, SrcNote, useLoad } from "./shared";

const POS: Record<string, string> = { G: "Portieri", D: "Difensori", M: "Centrocampisti", F: "Attaccanti" };

export default function Team({ route }: { route: Route }) {
  const id = route.query.id ?? "";
  const nav = useNav();
  const { data: t, err, reload } = useLoad<TeamPage>(() => teamPage(id), [id]);
  const [tab, setTab] = useState<"partite" | "rosa" | "classifica">("partite");
  const fav = useMemo(() => new Set([id]), [id]);
  const title = t?.team.name ?? "Squadra";
  if (err) return <Screen title={title}><Section><div className="row-wrap"><Empty title="Squadra non disponibile" text={err} /></div></Section></Screen>;
  if (!t) return <Screen title={title}><Loading text="Carico la squadra…" /></Screen>;
  const groups = new Map<string, TeamPage["players"]>();
  for (const p of t.players) { const g = POS[p.pos ?? ""] ?? "Rosa"; groups.set(g, [...(groups.get(g) ?? []), p]); }
  const mainComp = t.comps[0];
  const f = { id, kind: "team" as const, name: t.team.name, logo: t.team.logo, sport: t.team.sport };
  return (
    <Screen title={t.team.name} right={<FavButtons f={f} />} onRefresh={async () => reload()}>
      <div className="flex flex-col items-center gap-2 px-4 pb-4 pt-2 text-center">
        <Crest src={t.team.logo} name={t.team.name} size={84} />
        <h1 className="t-title1">{t.team.name}</h1>
        <p className="t-sub text-ios-label2">{[t.team.country, t.team.manager && `Allenatore: ${t.team.manager}`].filter(Boolean).join(" · ")}</p>
      </div>
      {t.comps.length > 0 && (
        <div className="snap-x mb-4 gap-2 px-4">
          {t.comps.slice(0, 8).map((c) => (
            <button key={c.id} onClick={() => nav.push(compHref(c.id))} className="press flex items-center gap-1.5 whitespace-nowrap rounded-full bg-ios-cell px-3 py-1.5 t-sub">
              <Crest src={c.logo} name={c.name} size={16} /> {c.name}
            </button>
          ))}
        </div>
      )}
      {t.team.venue && (
        <Section><Row icon={MapPin} iconBg="#34c759" title="Stadio" value={t.team.venue} chevron onPress={() => nav.push(stadiumHref({ name: t.team.venue! }, t.team.sport))} /></Section>
      )}
      <div className="px-4 pb-4">
        <Segmented value={tab} onChange={setTab} options={[{ value: "partite", label: "Partite" }, { value: "rosa", label: "Rosa" }, ...(mainComp ? [{ value: "classifica" as const, label: "Classifica" }] : [])]} />
      </div>
      {tab === "partite" && (
        <>
          {t.src === "s" && t.next[0] && <TeamMissing team={id} next={t.next[0].id} />}
          {t.next.length > 0 && <Section header="Prossime partite">{t.next.map((e) => <EvCell key={e.id} e={e} fav={fav} showDate showComp />)}</Section>}
          {t.last.length > 0 && <Section header="Ultimi risultati">{t.last.map((e) => <EvCell key={e.id} e={e} fav={fav} showDate showComp />)}</Section>}
          {!t.next.length && !t.last.length && <Section><div className="row-wrap"><Empty title="Nessuna partita disponibile" /></div></Section>}
        </>
      )}
      {tab === "rosa" && (
        <>
          {!t.players.length && <Section><div className="row-wrap"><Empty icon={UserRound} title="Rosa non disponibile" /></div></Section>}
          {[...groups.entries()].map(([g, list]) => (
            <Section key={g} header={g}>
              {list.map((p) => (
                <Row key={p.id || p.name} leading={<Crest src={p.photo} name={p.name} size={36} />} title={p.name}
                  subtitle={[p.number && `n. ${p.number}`, p.country, p.age && `${p.age} anni`].filter(Boolean).join(" · ")}
                  chevron={p.id.startsWith("s:")} onPress={p.id.startsWith("s:") ? () => nav.push(playerHref(p.id)) : undefined} />
              ))}
            </Section>
          ))}
        </>
      )}
      {tab === "classifica" && mainComp && <CompTables id={mainComp.id} fav={fav} />}
      <SrcNote s={t.src} />
    </Screen>
  );
}

function TeamMissing({ team, next }: { team: string; next: string }) {
  const { data, err } = useLoad(() => sofaTeamMissing(team, next), [team, next]);
  if (err || !data?.length) return null;
  return <Section header="Indisponibili per la prossima"><div className="reused row-wrap py-2"><MissingList list={data} /></div></Section>;
}

function CompTables({ id, fav }: { id: string; fav: Set<string> }) {
  const { data, err } = useLoad<CompPage>(() => compPage(id), [id]);
  if (err) return <Section><div className="row-wrap"><Empty title="Classifica non disponibile" text={err} /></div></Section>;
  if (!data) return <Loading text="Carico la classifica…" />;
  if (!data.tables.length) return <Section><div className="row-wrap"><Empty title="Classifica non disponibile" /></div></Section>;
  const mine = data.tables.filter((x) => x.rows.some((r) => fav.has(r.team.id)));
  return <div className="reused sport-m px-3 pb-6"><Tables tables={mine.length ? mine : data.tables} fav={fav} /></div>;
}
