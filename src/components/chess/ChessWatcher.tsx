"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { alertUser } from "@/lib/moments";
import { personName, useProfiles } from "@/lib/people";
import { isMyTurn, myColor, opponentOf, resultText, type OnlineGame } from "@/lib/chess/online";

/** Avvisa di inviti a scacchi, del proprio turno e della fine di una partita con un altro utente. */
export default function ChessWatcher() {
  const { session } = useHub();
  const uid = session?.user.id;
  const router = useRouter();
  const pathname = usePathname();
  const { profiles } = useProfiles();
  // il gestore del canale legge sempre i valori aggiornati senza riaprire il canale
  const ctx = useRef({ profiles, pathname });
  useEffect(() => {
    ctx.current = { profiles, pathname };
  }, [profiles, pathname]);

  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const tell = (g: OnlineGame, title: string, body: string) => {
      // se la partita è già aperta sullo schermo basta la scacchiera
      if (ctx.current.pathname === "/giochi/scacchi" && new URLSearchParams(location.search).get("partita") === g.id && document.hasFocus()) return;
      const href = `/giochi/scacchi?partita=${g.id}`;
      alertUser({ kind: "scacchi", title, body, href, tag: `sc:${g.id}:${g.moves.length}:${g.status}`, onClick: () => router.push(href) });
    };
    const ch = client
      .channel(`scacchi-avvisi-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chess_games" }, (p) => {
        if (p.eventType === "DELETE") return;
        const g = p.new as OnlineGame;
        if (g.white !== uid && g.black !== uid) return;
        const who = personName(ctx.current.profiles, opponentOf(g, uid));
        const me = myColor(g, uid);
        if (p.eventType === "INSERT") {
          if (g.created_by !== uid) tell(g, `${who} ti sfida a scacchi`, `Giocheresti col ${me === "w" ? "Bianco" : "Nero"}. Apri per accettare.`);
          return;
        }
        if (g.status === "in-corso" && g.created_by === uid && g.moves.length === 0 && !g.draw_offer) {
          tell(g, `${who} ha accettato la sfida`, me === "w" ? "Muovi tu per primo." : "Inizia il Bianco.");
          return;
        }
        if (g.status === "rifiutata" && g.created_by === uid) return tell(g, `${who} non può giocare ora`, "Ha rifiutato l'invito a scacchi.");
        if (g.status === "finita") {
          const last = g.moves.length % 2 === 1 ? "w" : "b"; // chi ha fatto l'ultima mossa
          const iResigned = g.reason === "abbandono" && g.result === (me === "w" ? "0-1" : "1-0");
          const iMated = g.reason !== "abbandono" && g.reason !== "patta d'accordo" && last === me;
          if (!iResigned && !iMated) tell(g, `Scacchi con ${who}`, resultText(g.result, g.reason, me));
          return;
        }
        if (g.status === "in-corso" && g.draw_offer && g.draw_offer !== uid) return tell(g, `${who} propone la patta`, "Apri la partita per rispondere.");
        if (isMyTurn(g, uid) && g.moves.length > 0) tell(g, `Tocca a te contro ${who}`, `Ha giocato ${g.moves[g.moves.length - 1]}.`);
      })
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [uid, router]);

  return null;
}
