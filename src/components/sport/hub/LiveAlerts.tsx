"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { dayEvents } from "@/lib/sportdata";
import type { Ev } from "@/lib/sportdata/model";
import type { HubState } from "@/lib/types";
import { matchHref } from "@/lib/sportdata/links";
import { alertUser } from "@/lib/moments";

/**
 * Campanelle: mentre l'hub è aperto controlla ogni minuto le partite seguite
 * (singole partite, squadre, competizioni) e avvisa: 15 minuti prima, inizio, gol (calcio), risultato finale.
 */
export default function LiveAlerts() {
  const { state, update } = useHub();
  const router = useRouter();
  const ref = useRef(state);
  const seen = useRef(new Map<string, { state: Ev["state"]; score: string }>());
  useEffect(() => {
    ref.current = state;
  }, [state]);
  // si seguono: le campanelle e, se attivo (predefinito), le squadre preferite (stella e «Le mie squadre»)
  const watch = useMemo(() => watchList(state), [state]);
  const has = watch.ids.size > 0 || watch.names.size > 0;
  const nextRun = useRef(60_000);

  useEffect(() => {
    if (!has) return;
    let timer = 0;
    let stop = false;
    const run = async () => {
      const s = ref.current;
      const w = watchList(s);
      if (!w.sports.length) return;
      const rome = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
      const now = Date.now();
      // di notte servono anche le partite americane del «giorno prima» (orario di New York)
      const days = [rome(new Date(now)), ...(new Date(now).getHours() < 9 ? [rome(new Date(now - 86400000))] : [])];
      const lists = await Promise.all(w.sports.flatMap((sp) => days.map((d) => dayEvents(sp, d).then((r) => r.events).catch(() => [] as Ev[]))));
      const uniq = new Map<string, Ev>();
      for (const e of lists.flat()) uniq.set(e.id, e);
      const followed = [...uniq.values()].filter((e) => w.ids.has(e.id) || w.ids.has(e.home.id) || w.ids.has(e.away.id) || w.ids.has(e.comp.id) || w.names.has(fold(e.home.name)) || w.names.has(fold(e.away.name)));
      const notified = new Set(s.notifications.notified);
      const fresh: string[] = [];
      const done: string[] = [];
      const say = (key: string, title: string, body: string, e: Ev) => {
        if (notified.has(key)) return;
        fresh.push(key);
        alertUser({ kind: "sport", title, body, tag: key, href: matchHref(e.id), onClick: () => router.push(matchHref(e.id)) });
      };
      for (const e of followed) {
        const score = `${e.home.score ?? ""}-${e.away.score ?? ""}`;
        const prev = seen.current.get(e.id);
        const name = `${e.home.name} – ${e.away.name}`;
        const t = new Date(e.date).getTime();
        if (e.state === "pre" && t > now && t - now <= 15 * 60 * 1000) say(`spb-pre:${e.id}`, `Tra poco: ${name}`, `${e.comp.name} · alle ${e.status}`, e);
        if (prev) {
          if (prev.state === "pre" && e.state === "in") say(`spb-start:${e.id}`, `Iniziata: ${name}`, e.comp.name, e);
          // gol: solo se i gol sono aumentati rispetto al controllo precedente (lo 0-0 d'inizio non è un gol)
          const [ph, pa] = prev.score.split("-").map((x) => Number(x) || 0);
          const [h, a] = [Number(e.home.score) || 0, Number(e.away.score) || 0];
          if (e.state === "in" && e.sport === "calcio" && h + a > ph + pa) {
            const who = h > ph ? e.home.name : e.away.name;
            say(`spb-gol:${e.id}:${score}`, `Gol: ${who}!`, `${e.home.name} ${h} - ${a} ${e.away.name} · ${e.status}`, e);
          }
          if (prev.state !== "post" && e.state === "post") {
            say(`spb-end:${e.id}`, `${e.status}: ${e.home.name} ${e.home.score ?? ""} - ${e.away.score ?? ""} ${e.away.name}`, e.comp.name, e);
            done.push(e.id);
          }
        }
        seen.current.set(e.id, { state: e.state, score });
      }
      if (fresh.length || done.length)
        update((st) => ({
          ...st,
          notifications: { ...st.notifications, notified: [...st.notifications.notified, ...fresh].slice(-2000) },
          // la campanella di una singola partita si spegne a fine partita
          sport: { ...st.sport, bells: (st.sport.bells ?? []).filter((b) => !(b.kind === "match" && done.includes(b.id))) },
        }));
      // ritmo: ogni 20 secondi con una partita in corso o che sta per iniziare, altrimenti ogni minuto
      const hot = followed.some((e) => e.state === "in" || (e.state === "pre" && new Date(e.date).getTime() - now < 20 * 60 * 1000));
      nextRun.current = hot ? 20_000 : 60_000;
    };
    const loop = async () => {
      if (stop) return;
      await run().catch(() => {});
      if (!stop) timer = window.setTimeout(loop, nextRun.current);
    };
    timer = window.setTimeout(loop, 3000);
    // tornando sulla scheda si controlla subito (i browser rallentano i controlli in secondo piano)
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      void loop();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [has, update, router]);

  return null;
}

const fold = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const SPORT_OF: Record<string, string> = { soccer: "calcio", basketball: "basket", football: "football-americano", hockey: "hockey", baseball: "baseball" };

/** Cosa seguire: id (Sofascore o ESPN) e nomi delle squadre, per riconoscerle in qualunque fonte. */
function watchList(s: HubState) {
  const ids = new Set<string>();
  const names = new Set<string>();
  const sports = new Set<string>();
  for (const b of s.sport.bells ?? []) {
    ids.add(b.id);
    sports.add(b.sport);
  }
  if (s.sport.liveFavs !== false) {
    for (const f of s.sport.favs ?? [])
      if (f.kind === "team") {
        ids.add(f.id);
        names.add(fold(f.name));
        sports.add(f.sport);
      }
    for (const t of s.sport.teams ?? []) {
      names.add(fold(t.name));
      sports.add(SPORT_OF[t.sport] ?? "calcio");
    }
  }
  names.delete("");
  return { ids, names, sports: [...sports] };
}
