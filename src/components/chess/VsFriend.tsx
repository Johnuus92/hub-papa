"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, Flag, Handshake, Send, Swords, Trash2, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { personName, useProfiles } from "@/lib/people";
import { usePresence } from "@/lib/presence";
import {
  accept, answerDraw, invite, isMyTurn, myColor, offerDraw, opponentOf, playMove, refuse, remove, replay, resign, resultText, turnOf,
  useOnlineGames, type OnlineGame,
} from "@/lib/chess/online";
import Board from "./Board";
import { CREDIT, Captured, MoveList, ReviewBar, lastOf, useReview } from "./Parts";

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "adesso";
  if (min < 60) return `${min} min fa`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h fa`;
  return new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}

export default function VsFriend({ open, setOpen }: { open: string | null; setOpen: (id: string | null) => void }) {
  const { session } = useHub();
  const uid = session?.user.id;
  const { profiles, enabled } = useProfiles();
  const presence = usePresence();
  const { games, error, loaded, setGames, reload } = useOnlineGames(uid);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [who, setWho] = useState("");
  const [color, setColor] = useState<"w" | "b" | "caso">("caso");
  const [, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  if (!supabase || !uid || !enabled)
    return (
      <div className="card max-w-2xl">
        <h2 className="text-[1.2em] font-bold">Gioca con un altro utente</h2>
        <p className="mt-2 text-muted">Per sfidare un familiare serve aver fatto l&apos;accesso all&apos;hub (con Google o con email). Intanto puoi giocare contro il computer.</p>
      </div>
    );

  const name = (id: string) => personName(profiles, id);
  const current = games.find((g) => g.id === open) ?? null;

  const run = async (f: () => Promise<OnlineGame | null | void>) => {
    setBusy(true);
    setMsg("");
    try {
      const g = await f();
      if (g) setGames((gs) => [g, ...gs.filter((x) => x.id !== g.id)]);
      return g;
    } catch (e) {
      setMsg(`Non riuscito: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const challenge = async () => {
    if (!who) return;
    const g = await run(() => invite(uid, who, color));
    if (g) {
      setWho("");
      setMsg(`Invito mandato a ${name(who)}. Riceverà un avviso.`);
    }
  };

  if (current) return <Match key={current.id} g={current} uid={uid} name={name} busy={busy} run={run} back={() => setOpen(null)} reload={reload} msg={msg} />;

  const invites = games.filter((g) => g.status === "invito" && g.created_by !== uid);
  const waiting = games.filter((g) => g.status === "invito" && g.created_by === uid);
  const live = games.filter((g) => g.status === "in-corso").sort((a, b) => Number(isMyTurn(b, uid)) - Number(isMyTurn(a, uid)));
  const past = games.filter((g) => g.status === "finita" || g.status === "rifiutata").slice(0, 12);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(320px,420px)_1fr]">
      <section className="card flex flex-col gap-3" data-tour="scacchi-sfida">
        <h2 className="flex items-center gap-2 text-[1.2em] font-bold"><Swords size={19} className="text-primary" /> Nuova sfida</h2>
        {profiles.length === 0 ? (
          <p className="text-muted">Non ci sono ancora altri utenti: compaiono qui dopo che hanno fatto il primo accesso all&apos;hub.</p>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-[0.9em] font-medium text-muted">
              Avversario
              <select className="input text-[1.05em] font-normal" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">Scegli…</option>
                {profiles.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}{presence.online.has(p.user_id) ? " · online" : ""}</option>)}
              </select>
            </label>
            <div className="flex flex-col gap-1">
              <span className="text-[0.9em] font-medium text-muted">Io gioco con</span>
              <div className="flex flex-wrap gap-2">
                {([["w", "Bianco"], ["b", "Nero"], ["caso", "A caso"]] as const).map(([v, l]) => (
                  <button key={v} className={`chip ${color === v ? "chip-active" : ""}`} onClick={() => setColor(v)}>{l}</button>
                ))}
              </div>
            </div>
            <button className="btn btn-primary self-start" disabled={!who || busy} onClick={challenge}><Send size={16} /> Manda l&apos;invito</button>
          </>
        )}
        {msg && <p className="text-[0.9em] text-muted">{msg}</p>}
        <p className="text-[0.85em] text-muted">Non serve essere collegati nello stesso momento: ognuno muove quando può e l&apos;altro riceve un avviso quando tocca a lui.</p>
      </section>

      <section className="flex flex-col gap-5">
        {error && <p className="card text-critical">{error}</p>}
        {!loaded && <p className="text-muted">Carico le partite…</p>}
        {invites.length > 0 && (
          <Group title="Inviti ricevuti">
            {invites.map((g) => (
              <Row key={g.id} g={g} uid={uid} name={name} label={`${name(g.created_by)} ti sfida · giochi col ${myColor(g, uid) === "w" ? "Bianco" : "Nero"}`}>
                <button className="btn btn-primary" disabled={busy} onClick={async () => (await run(() => accept(g))) && setOpen(g.id)}><Check size={16} /> Accetta</button>
                <button className="btn" disabled={busy} onClick={() => run(() => refuse(g))}><X size={16} /> No, grazie</button>
              </Row>
            ))}
          </Group>
        )}
        <Group title="Partite in corso" empty={loaded && !live.length && !waiting.length ? "Nessuna partita in corso. Manda una sfida!" : ""}>
          {live.map((g) => (
            <Row key={g.id} g={g} uid={uid} name={name} onOpen={() => setOpen(g.id)} label={`contro ${name(opponentOf(g, uid))} · mossa ${Math.floor(g.moves.length / 2) + 1}`}>
              {isMyTurn(g, uid) ? <span className="rounded-full bg-primary/15 px-3 py-1 text-[0.9em] font-semibold text-primary">Tocca a te</span> : <span className="text-[0.9em] text-muted">Tocca a {name(opponentOf(g, uid))}</span>}
            </Row>
          ))}
          {waiting.map((g) => (
            <Row key={g.id} g={g} uid={uid} name={name} label={`invito a ${name(opponentOf(g, uid))} · in attesa`}>
              <button className="btn" disabled={busy} onClick={() => run(() => remove(g).then(() => setGames((gs) => gs.filter((x) => x.id !== g.id))))}><X size={16} /> Ritira</button>
            </Row>
          ))}
        </Group>
        {past.length > 0 && (
          <Group title="Partite finite">
            {past.map((g) => (
              <Row key={g.id} g={g} uid={uid} name={name} onOpen={g.status === "finita" ? () => setOpen(g.id) : undefined} label={`contro ${name(opponentOf(g, uid))} · ${g.status === "rifiutata" ? "invito rifiutato" : resultText(g.result, g.reason, myColor(g, uid))}`}>
                <button className="btn-icon" aria-label="Elimina" disabled={busy} onClick={() => run(() => remove(g).then(() => setGames((gs) => gs.filter((x) => x.id !== g.id))))}><Trash2 size={15} /></button>
              </Row>
            ))}
          </Group>
        )}
      </section>
    </div>
  );
}

function Group({ title, empty, children }: { title: string; empty?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="px-1 text-[0.85em] font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {empty ? <p className="card text-muted">{empty}</p> : <div className="flex flex-col gap-2">{children}</div>}
    </div>
  );
}

function Row({ g, uid, label, onOpen, children }: { g: OnlineGame; uid: string; name: (id: string) => string; label: string; onOpen?: () => void; children?: React.ReactNode }) {
  const me = myColor(g, uid);
  return (
    <div className="card flex flex-wrap items-center gap-3 py-3">
      <span className={`h-4 w-4 shrink-0 rounded-full border border-line ${me === "w" ? "bg-white" : "bg-neutral-900"}`} title={me === "w" ? "Giochi col Bianco" : "Giochi col Nero"} />
      <button className="min-w-0 flex-1 text-left disabled:cursor-default" disabled={!onOpen} onClick={onOpen}>
        <div className="truncate font-medium">{label}</div>
        <div className="text-[0.85em] text-muted">{ago(g.updated_at)}</div>
      </button>
      {children}
      {onOpen && <button className="btn" onClick={onOpen}>Apri</button>}
    </div>
  );
}

function Match({ g, uid, name, busy, run, back, reload, msg }: {
  g: OnlineGame; uid: string; name: (id: string) => string; busy: boolean; msg: string;
  run: (f: () => Promise<OnlineGame | null | void>) => Promise<OnlineGame | null | void>; back: () => void; reload: () => Promise<void>;
}) {
  const me = myColor(g, uid);
  const opp = opponentOf(g, uid);
  const chess = useMemo(() => {
    const c = replay(g.moves);
    if (c.fen() !== g.fen) c.load(g.fen);
    return c;
  }, [g.moves, g.fen]);
  const mine = isMyTurn(g, uid);
  const r = useReview(g.moves);
  const [confirm, setConfirm] = useState(false);

  const move = async (m: { from: string; to: string; promotion?: string }) => {
    let san: string;
    try {
      san = chess.move(m).san;
      chess.undo();
    } catch {
      return;
    }
    const res = await run(() => playMove(g, san));
    if (res === null) await reload(); // l'altro aveva già mosso: si ricarica
  };

  const status =
    g.status === "finita"
      ? resultText(g.result, g.reason, me)
      : g.status === "invito"
        ? `In attesa che ${name(opp)} accetti`
        : mine
          ? chess.inCheck() ? "Scacco! Tocca a te" : "Tocca a te"
          : `Tocca a ${name(opp)}`;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,min(68vh,660px))_minmax(280px,1fr)]">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="font-semibold">{name(opp)} ({me === "w" ? "Nero" : "Bianco"})</span>
          <Captured chess={chess} color={me === "w" ? "b" : "w"} />
        </div>
        <Board fen={r.live ? g.fen : r.chess.fen()} orientation={me} movable={mine && !busy && r.live ? me : null} lastMove={lastOf(r.chess)} animate={r.animate} replayKey={r.replayKey} review={!r.live} onMove={move} />
        <p className="px-1 text-[0.75em] text-muted">{CREDIT}</p>
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="font-semibold">Tu ({me === "w" ? "Bianco" : "Nero"})</span>
          <Captured chess={chess} color={me} />
        </div>
      </div>

      <aside className="card flex flex-col gap-4">
        <button className="flex items-center gap-1 self-start text-[0.95em] text-muted hover:text-foreground" onClick={back}><ChevronLeft size={17} /> Tutte le partite</button>
        <div className={`rounded-xl px-4 py-3 text-[1.1em] font-semibold ${g.status === "finita" ? "bg-accent/15" : mine ? "bg-primary/15 text-primary" : "bg-hover"}`} aria-live="polite">
          {status}
          {g.status === "in-corso" && !mine && <span className="chess-think ml-2" aria-hidden><i /><i /><i /></span>}
        </div>

        {g.status === "in-corso" && g.draw_offer && g.draw_offer !== uid && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-accent/10 px-3 py-2">
            <span className="flex-1">{name(opp)} propone la patta.</span>
            <button className="btn btn-primary" disabled={busy} onClick={() => run(() => answerDraw(g, true))}>Accetta</button>
            <button className="btn" disabled={busy} onClick={() => run(() => answerDraw(g, false))}>Rifiuta</button>
          </div>
        )}
        {g.status === "in-corso" && g.draw_offer === uid && <p className="text-[0.9em] text-muted">Hai proposto la patta: aspetta la risposta.</p>}

        <ReviewBar r={r} total={g.moves.length} />
        <MoveList moves={g.moves} shown={r.shown} onPick={r.go} />
        {msg && <p className="text-[0.9em] text-critical">{msg}</p>}

        {g.status === "in-corso" && (
          <div className="flex flex-wrap gap-2">
            {!g.draw_offer && <button className="btn" disabled={busy} onClick={() => run(() => offerDraw(g, uid))}><Handshake size={16} /> Proponi patta</button>}
            {confirm ? (
              <>
                <button className="btn bg-critical/15 text-critical" disabled={busy} onClick={() => run(() => resign(g, uid))}>Sì, abbandono</button>
                <button className="btn" onClick={() => setConfirm(false)}>No</button>
              </>
            ) : (
              <button className="btn" onClick={() => setConfirm(true)}><Flag size={16} /> Abbandona</button>
            )}
          </div>
        )}
        <p className="text-[0.85em] text-muted">Muove il {turnOf(g.fen) === "w" ? "Bianco" : "Nero"}. Le mosse arrivano da sole, senza ricaricare la pagina.</p>
      </aside>
    </div>
  );
}
