"use client";

import { useEffect, useRef, useState } from "react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { addDaysIso, weekStart } from "@/lib/games/daily";
import { loadTeamSummary } from "@/lib/sportdata/teamSummary";
import type { Ev } from "@/lib/sportdata/model";
import { tvFor } from "@/lib/sport";

export interface SportNote {
  squadra: string;
  avversario: string;
  in_casa: boolean;
  partita: string; // «Inter - Milan»
  quando: "oggi" | "in corso" | "concluso";
  giorno: "oggi" | "ieri";
  ora: string; // HH:MM
  sera?: boolean; // dalle 18 in poi
  risultato?: string; // «2-1» (casa-ospiti)
  punti?: [number, number]; // squadra, avversario
  esito?: "vinta" | "persa" | "pareggio";
  tv?: string;
}
export interface GamesWinner {
  settimana: string; // «7-13 dic»
  vincitore: string;
  punti: number;
  tu?: number; // posizione dell'utente
  partecipanti: number;
}
export interface DayContext {
  sport: SportNote[];
  giochi: GamesWinner | null;
  ready: boolean;
}

const fmtShort = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "short" });

function sportNote(e: Ev, team: { id: string; name: string }, day: string, tv: (comp: string) => string): SportNote | null {
  const d = new Date(e.date);
  const local = d.toLocaleDateString("en-CA");
  const yesterday = new Date(new Date(day + "T12:00:00").getTime() - 86400000).toLocaleDateString("en-CA");
  if (local !== day && local !== yesterday) return null; // solo partite di ieri e di oggi
  const norm = (x: string) => x.toLowerCase();
  const word = norm(team.name).split(" ").pop() ?? "";
  const isMe = (x: Ev["home"]) => x.id === team.id || norm(x.name) === norm(team.name) || (!!word && norm(x.name).includes(word));
  const home = isMe(e.home);
  const mine = home ? e.home : e.away;
  const opp = home ? e.away : e.home;
  const base = {
    squadra: team.name,
    avversario: opp.name,
    in_casa: home,
    partita: `${e.home.name} - ${e.away.name}`,
    giorno: local === day ? ("oggi" as const) : ("ieri" as const),
    ora: d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }),
    ...(d.getHours() >= 18 ? { sera: true } : {}),
  };
  const score = mine.score != null && opp.score != null && mine.score !== "" ? ([Number(mine.score), Number(opp.score)] as [number, number]) : null;
  if (e.state === "pre") {
    if (local !== day) return null;
    const ch = tv(e.comp.id);
    return { ...base, quando: "oggi", ...(ch ? { tv: ch } : {}) };
  }
  if (e.state === "in") return { ...base, quando: "in corso", ...(score ? { risultato: `${e.home.score}-${e.away.score}`, punti: score } : {}) };
  return {
    ...base,
    quando: "concluso",
    ...(score ? { risultato: `${e.home.score}-${e.away.score}`, punti: score, esito: score[0] > score[1] ? "vinta" : score[0] < score[1] ? "persa" : "pareggio" } : {}),
  };
}

/**
 * Cose dal resto dell'hub da mettere nel riassunto del giorno: partite delle squadre con la stella
 * (concluse da poco o in programma oggi) e, il lunedì, il vincitore della settimana dei giochi.
 */
export function useDayContext(day: string, isToday: boolean): DayContext {
  const { state } = useHub();
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const teams = (state.sport.favs ?? []).filter((f) => f.kind === "team");
  const teamKey = teams.map((t) => `${t.id}|${t.name}`).join(",");
  const [sport, setSport] = useState<{ key: string; list: SportNote[] } | null>(null);
  const [giochi, setGiochi] = useState<{ key: string; w: GamesWinner | null } | null>(null);
  const monday = !!day && new Date(day + "T12:00:00").getDay() === 1;
  const results = state.games.results;

  useEffect(() => {
    if (!isToday || !teamKey) return;
    let dead = false;
    const list = teamKey.split(",").map((s) => {
      const [id, ...n] = s.split("|");
      return { id, name: n.join("|") };
    });
    Promise.all(list.map((t) => loadTeamSummary(t.id).then((r) => [r.last, r.next].filter((e): e is Ev => !!e).map((e) => sportNote(e, t, day, (comp) => tvFor(stateRef.current, comp.replace(/^e:/, ""))))).catch(() => [])))
      .then((all) => !dead && setSport({ key: `${day}${teamKey}`, list: all.flat().filter((x): x is SportNote => !!x) }))
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [day, isToday, teamKey]);

  // il lunedì: chi ha vinto la settimana appena finita
  useEffect(() => {
    if (!isToday || !monday) return;
    let dead = false;
    const from = weekStart(addDaysIso(day, -7));
    const to = addDaysIso(from, 6);
    const label = `${fmtShort(from)} - ${fmtShort(to)}`;
    const local = Object.values(results).filter((r) => r.day >= from && r.day <= to);
    const finish = (rows: { user_id: string; name: string; points: number }[], me: string) => {
      const by = new Map<string, { name: string; total: number }>();
      for (const r of rows) {
        const e = by.get(r.user_id) ?? { name: r.name, total: 0 };
        e.total += r.points;
        by.set(r.user_id, e);
      }
      const rank = [...by.entries()].sort((a, b) => b[1].total - a[1].total);
      const pos = rank.findIndex(([id]) => id === me);
      const w = rank.length ? { settimana: label, vincitore: rank[0][1].name, punti: rank[0][1].total, partecipanti: rank.length, ...(pos >= 0 ? { tu: pos + 1 } : {}) } : null;
      if (!dead) setGiochi({ key: day, w });
    };
    const mine = (me: string, name: string) => local.map((r) => ({ user_id: me, name, points: r.points }));
    if (!supabase) {
      finish(mine("io", "Tu"), "io");
      return;
    }
    void supabase.auth.getSession().then(async ({ data }) => {
      const me = data.session?.user.id ?? "io";
      const res = data.session ? await supabase!.from("game_scores").select("user_id,name,points").gte("day", from).lte("day", to) : { data: null };
      const rows = ((res.data ?? []) as { user_id: string; name: string; points: number }[]).filter((r) => r.user_id !== me);
      finish([...rows, ...mine(me, "Tu")], me);
    });
    return () => {
      dead = true;
    };
  }, [day, isToday, monday, results]);

  const sportReady = !isToday || !teamKey || sport?.key === `${day}${teamKey}`;
  const giochiReady = !isToday || !monday || giochi?.key === day;
  return {
    sport: sport?.key === `${day}${teamKey}` ? sport.list : [],
    giochi: monday && giochi?.key === day ? giochi.w : null,
    ready: sportReady && giochiReady,
  };
}
