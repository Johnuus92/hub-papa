"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useHub } from "@/lib/store";
import { GAME_IDS, GAMES, gameDay } from "@/lib/games/daily";

/** Riquadro: i giochi di oggi, con quelli già fatti spuntati. */
export default function Giochi() {
  const { state } = useHub();
  const [today, setToday] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- giorno locale
    setToday(gameDay());
  }, []);
  const done = GAME_IDS.filter((g) => state.games.results[`${g}:${today}`]);
  const points = done.reduce((a, g) => a + state.games.results[`${g}:${today}`].points, 0);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted">{done.length === GAME_IDS.length ? `Tutti fatti! ${points} punti oggi.` : `${done.length} di ${GAME_IDS.length} giocati oggi${done.length ? ` · ${points} punti` : ""}.`}</p>
      <ul className="flex flex-col gap-0.5">
        {GAME_IDS.map((g) => {
          const r = state.games.results[`${g}:${today}`];
          return (
            <li key={g}>
              <Link href={`/giochi/${g}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-hover">
                {(() => { const I = GAMES[g].icon; return <I size={18} className="text-primary" aria-hidden />; })()}
                <span className="flex-1">{GAMES[g].title}</span>
                {r ? <span className="font-semibold text-primary">✓ {r.points}</span> : <span className="text-[0.85em] text-muted">Gioca</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/giochi#classifica" className="btn self-start">Classifica della settimana</Link>
    </div>
  );
}
