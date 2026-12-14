"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { MatchDetail, UsDetail } from "@/lib/sport";
import { minuteOfLabel } from "./util";

/**
 * Replay 3D: il campo visto di sbieco diventa un terreno. Le colline crescono dove la partita
 * si gioca in quel momento (tiri, drive, canestri) e verso la metà campo di chi spinge.
 * Il colore dice di quale squadra è la spinta. Quando si segna, una traiettoria luminosa
 * va dal punto dell'azione alla porta (o al canestro, o ai pali del field goal).
 */

type XY = [number, number];
interface Spot { t: number; home: boolean; X: number; Y: number; w: number }
interface Score { t: number; home: boolean; who: string; label: string; from: XY; to: XY; arc: number; h: number; a: number }
interface Scene {
  L: number;
  W: number;
  end: number; // durata in unità di tempo (minuti, drive o azioni)
  speed: number; // unità al secondo durante la riproduzione
  mo: number[]; // spinta per unità: + casa, − ospiti
  spots: Spot[];
  scores: Score[];
  life: number; // quanto resta visibile una collina o una traiettoria (in unità)
  word: string; // «GOL», «TOUCHDOWN», «CANESTRO»…
  clock: (t: number) => { big: string; small: string };
  marks: (d: Draw) => void; // linee del campo
}
interface Draw {
  line: (pts: XY[]) => void;
  seg: (a: XY, b: XY, n?: number) => XY[];
  raw: (pts: [number, number, number][]) => void; // punti con altezza propria (pali, canestri)
}

const EX = [0.9, 0.28];
const EY = [0.45, -0.5];

function rgb(h: string): [number, number, number] {
  const n = parseInt(h.replace("#", ""), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const circle = (cx: number, cy: number, r: number, a0 = 0, a1 = Math.PI * 2, n = 40): XY[] =>
  Array.from({ length: n + 1 }, (_, k) => [cx + r * Math.cos(a0 + ((a1 - a0) * k) / n), cy + r * Math.sin(a0 + ((a1 - a0) * k) / n)] as XY);

/* ---------- calcio ---------- */
function soccerScene(m: MatchDetail): Scene {
  const L = 105, W = 68;
  const shots = m.shots.map((s, i) => {
    const has = s.x !== undefined && s.y !== undefined;
    const x = has ? s.x! : 0.86;
    const y = has ? s.y! : 0.35 + ((i * 37) % 30) / 100;
    return { t: s.minute, home: s.side === "home", X: s.side === "home" ? x * L : (1 - x) * L, Y: s.side === "home" ? y * W : (1 - y) * W, w: s.kind === "gol" ? 2.4 : 0.6 + (s.xg ?? 0.08) * 4, gol: s.kind === "gol" };
  });
  let h = 0, a = 0;
  const scores: Score[] = m.events
    .filter((e) => e.side && (e.kind === "gol" || e.kind === "rigore" || e.kind === "autogol"))
    .map((e) => {
      const t = minuteOfLabel(e.minute);
      const home = e.kind === "autogol" ? e.side === "away" : e.side === "home";
      if (home) h++;
      else a++;
      // il tiro del gol, se c'è; altrimenti il dischetto del rigore
      const sh = shots.filter((s) => s.gol && s.home === home).sort((p, q) => Math.abs(p.t - t) - Math.abs(q.t - t))[0];
      const from: XY = sh && Math.abs(sh.t - t) <= 2 ? [sh.X, sh.Y] : [home ? L - 11 : 11, W / 2];
      const to: XY = [home ? L : 0, W / 2 + (((t * 7) % 5) - 2.5) * 0.8];
      return { t, home, who: e.player ?? "", label: e.minute, from, to, arc: e.kind === "rigore" ? 0.6 : 1.4, h, a };
    });
  const end = Math.max(m.momentum.length - 1, ...m.shots.map((s) => s.minute), 1);
  return {
    L, W, end, speed: 2, mo: m.momentum, life: 9, word: "GOL", scores,
    spots: shots.map(({ t, home, X, Y, w }) => ({ t, home, X, Y, w })),
    clock: (t) => {
      const mn = Math.floor(t);
      return { big: `${mn}'`, small: mn < 45 ? "1° tempo" : mn < 46 ? "Intervallo" : mn <= 95 ? "2° tempo" : "Supplementari" };
    },
    marks: ({ line, seg, raw }) => {
      line([...seg([0, 0], [L, 0]), ...seg([L, 0], [L, W]), ...seg([L, W], [0, W]), ...seg([0, W], [0, 0])]);
      line(seg([L / 2, 0], [L / 2, W]));
      line(circle(L / 2, W / 2, 9.15, 0, Math.PI * 2, 48));
      for (const side of [0, 1]) {
        const x0 = side ? L : 0;
        const d = side ? -1 : 1;
        line([...seg([x0, 13.85], [x0 + 16.5 * d, 13.85], 10), ...seg([x0 + 16.5 * d, 13.85], [x0 + 16.5 * d, 54.15], 20), ...seg([x0 + 16.5 * d, 54.15], [x0, 54.15], 10)]);
        line([...seg([x0, 24.85], [x0 + 5.5 * d, 24.85], 4), ...seg([x0 + 5.5 * d, 24.85], [x0 + 5.5 * d, 43.15], 10), ...seg([x0 + 5.5 * d, 43.15], [x0, 43.15], 4)]);
        // porta
        raw([[x0, W / 2 - 3.66, 0], [x0, W / 2 - 3.66, 0.6], [x0, W / 2 + 3.66, 0.6], [x0, W / 2 + 3.66, 0]]);
      }
    },
  };
}

/* ---------- football americano: un'unità = un drive ---------- */
function footballScene(m: MatchDetail, us: UsDetail): Scene | null {
  const drives = (us.drives ?? []).filter((d) => d.side);
  if (drives.length < 3) return null;
  const L = 120, W = 53.3;
  const X = (home: boolean, yard: number) => (home ? 10 + yard : 110 - yard);
  const pts = (r: string) => (/touchdown|td/i.test(r) ? 7 : /field goal|fg|calcio/i.test(r) ? 3 : /safety/i.test(r) ? 2 : 0);
  const scoringPlays = us.plays.filter((p) => p.scoring);
  const scored = drives.map((d, i) => ({ d, i })).filter((x) => x.d.score);
  let h = 0, a = 0;
  const scores: Score[] = scored.map(({ d, i }, k) => {
    const home = d.side === "home";
    const p = pts(d.result) || 3;
    const play = scoringPlays.length === scored.length ? scoringPlays[k] : undefined;
    if (play) {
      h = play.home;
      a = play.away;
    } else if (home) h += p;
    else a += p;
    const fg = p === 3;
    const start = d.endYard ?? d.startYard ?? 50;
    return {
      t: i + 0.55,
      home,
      who: play?.text.replace(/\s*\(.*$/, "").slice(0, 70) || m[d.side!].name,
      label: `${d.period}° quarto`,
      from: [X(home, fg ? Math.min(start, 93) : Math.max(0, start - 25)), W / 2 + ((i * 13) % 11) - 5],
      to: fg ? [home ? 120 : 0, W / 2] : [home ? 115 : 5, W / 2 + ((i * 7) % 9) - 4],
      arc: fg ? 3.2 : 1.4,
      h,
      a,
    };
  });
  return {
    L, W, end: drives.length, speed: 0.9, life: 2.5, word: "",
    mo: drives.map((d) => (d.side === "home" ? 1 : -1) * Math.min(1, Math.max(0.08, d.yards / 75) * 0.7 + (pts(d.result) / 7) * 0.45)),
    spots: drives.map((d, i) => ({ t: i + 0.5, home: d.side === "home", X: X(d.side === "home", d.endYard ?? d.startYard ?? 50), Y: W / 2, w: 0.5 + Math.max(0, d.yards) / 45 })),
    scores,
    clock: (t) => {
      const d = drives[Math.min(drives.length - 1, Math.floor(t))];
      return { big: `${d.period}° Q`, small: `Drive ${Math.min(drives.length, Math.floor(t) + 1)} di ${drives.length}` };
    },
    marks: ({ line, seg, raw }) => {
      line([...seg([0, 0], [L, 0]), ...seg([L, 0], [L, W]), ...seg([L, W], [0, W]), ...seg([0, W], [0, 0])]);
      for (let x = 10; x <= 110; x += 10) line(seg([x, 0], [x, W], 12));
      for (const x0 of [0, 120]) {
        // pali a «Y»
        raw([[x0, W / 2, 0], [x0, W / 2, 2.2]]);
        raw([[x0, W / 2 - 3, 2.2], [x0, W / 2 + 3, 2.2]]);
        raw([[x0, W / 2 - 3, 2.2], [x0, W / 2 - 3, 4]]);
        raw([[x0, W / 2 + 3, 2.2], [x0, W / 2 + 3, 4]]);
      }
    },
  };
}

/* ---------- basket, hockey e altri: un'unità = un'azione della cronaca ---------- */
function playsScene(m: MatchDetail, us: UsDetail): Scene | null {
  const plays = us.plays;
  const scoring = plays.map((p, i) => ({ p, i })).filter((x) => x.p.scoring && x.p.side);
  if (scoring.length < 2) return null;
  const sport = m.sport ?? "";
  const geo = sport === "basket" ? { L: 28, W: 15, hoop: 1.575 } : sport === "hockey" ? { L: 61, W: 26, hoop: 3.4 } : { L: 100, W: 60, hoop: 6 };
  const { L, W } = geo;
  const n = plays.length;
  // spinta dalla probabilità di vittoria di ESPN, ricampionata sulle azioni
  const wp = us.winProb;
  const mo = Array.from({ length: n }, (_, i) => {
    if (wp.length > 1) return (wp[Math.min(wp.length - 1, Math.round((i / Math.max(1, n - 1)) * (wp.length - 1)))].p - 0.5) * 2;
    const p = plays[i];
    return Math.max(-1, Math.min(1, (p.home - p.away) / 12));
  });
  const scores: Score[] = scoring.map(({ p, i }, k) => {
    const home = p.side === "home";
    const three = (p.points ?? 0) >= 3 || /three|3-pt|tripla/i.test(p.text);
    const ang = ((k * 47) % 140) - 70;
    const dist = sport === "basket" ? (three ? 7.4 : 2.5 + (k % 4)) : 6 + (k % 9);
    const hx = home ? L - geo.hoop : geo.hoop;
    const fx = hx + (home ? -1 : 1) * dist * Math.cos((ang * Math.PI) / 180);
    const fy = W / 2 + dist * Math.sin((ang * Math.PI) / 180);
    return { t: i + 0.5, home, who: p.text.replace(/\s*\(.*$/, "").slice(0, 70), label: `${p.period}° ${us.periodName.toLowerCase()} · ${p.clock}`, from: [Math.max(0.5, Math.min(L - 0.5, fx)), Math.max(0.5, Math.min(W - 0.5, fy))], to: [hx, W / 2], arc: sport === "basket" ? (three ? 1.5 : 1.1) : 0.4, h: p.home, a: p.away };
  });
  return {
    L, W, end: n, speed: Math.max(4, n / 45), life: Math.max(6, n / 25), word: sport === "basket" ? "CANESTRO" : sport === "hockey" ? "GOL" : "PUNTO",
    mo,
    spots: scores.map((s) => ({ t: s.t, home: s.home, X: s.from[0], Y: s.from[1], w: sport === "basket" ? 1.1 : 1.8 })),
    scores,
    clock: (t) => {
      const p = plays[Math.min(n - 1, Math.floor(t))];
      return { big: `${p.period}°`, small: `${us.periodName} · ${p.clock}` };
    },
    marks: ({ line, seg, raw }) => {
      line([...seg([0, 0], [L, 0]), ...seg([L, 0], [L, W]), ...seg([L, W], [0, W]), ...seg([0, W], [0, 0])]);
      line(seg([L / 2, 0], [L / 2, W]));
      if (sport === "basket") {
        line(circle(L / 2, W / 2, 1.8));
        for (const side of [0, 1]) {
          const x0 = side ? L : 0, d = side ? -1 : 1, hx = x0 + d * geo.hoop;
          line([...seg([x0, W / 2 - 2.45], [x0 + 5.8 * d, W / 2 - 2.45], 6), ...seg([x0 + 5.8 * d, W / 2 - 2.45], [x0 + 5.8 * d, W / 2 + 2.45], 6), ...seg([x0 + 5.8 * d, W / 2 + 2.45], [x0, W / 2 + 2.45], 6)]);
          line(circle(hx, W / 2, 6.75, side ? Math.PI / 2 + 0.22 : -Math.PI / 2 + 0.22, side ? (3 * Math.PI) / 2 - 0.22 : Math.PI / 2 - 0.22));
          raw([[x0, W / 2, 0], [x0, W / 2, 1.5]]);
          raw(circle(hx, W / 2, 0.35, 0, Math.PI * 2, 16).map(([x, y]) => [x, y, 1.1]));
        }
      } else if (sport === "hockey") {
        line(circle(L / 2, W / 2, 4.5));
        for (const f of [0.375, 0.625]) line(seg([L * f, 0], [L * f, W]));
        for (const f of [0.055, 0.945]) line(seg([L * f, 0], [L * f, W]));
      }
    },
  };
}

export function sceneFor(m: MatchDetail, us?: UsDetail): Scene | null {
  if (!us) return m.momentum.length > 1 || m.shots.length ? soccerScene(m) : null;
  if (m.sport === "football-americano") return footballScene(m, us);
  return playsScene(m, us);
}

export default function Replay3D({ m, us, colors }: { m: MatchDetail; us?: UsDetail; colors: { home: string; away: string } }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(800);
  const sc = useMemo(() => sceneFor(m, us), [m, us]);
  const end = sc?.end ?? 1;
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !sc) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      setT((x) => {
        const n = x + dt * sc.speed;
        if (n >= end) {
          setPlaying(false);
          return end;
        }
        return n;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, end, sc]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !sc) return;
    const { L, W } = sc;
    const NX = 48;
    const NY = Math.max(16, Math.round((NX * W) / L));
    const h = Math.round(w * 0.52);
    const dpr = window.devicePixelRatio || 1;
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.height = `${h}px`;
    const ctx = cv.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.5, w * 0.7);
    g.addColorStop(0, "#3a3a42");
    g.addColorStop(1, "#07070a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const mo = (() => {
      const i = Math.floor(t);
      const a = sc.mo[i] ?? sc.mo[sc.mo.length - 1] ?? 0;
      const b = sc.mo[i + 1] ?? a;
      return a + (b - a) * (t - i);
    })();
    const sig = L * 0.067;
    const hh = new Float32Array((NX + 1) * (NY + 1));
    const ha = new Float32Array((NX + 1) * (NY + 1));
    for (let j = 0; j <= NY; j++)
      for (let i = 0; i <= NX; i++) {
        const X = (i / NX) * L;
        const Y = (j / NY) * W;
        let vh = 0;
        let va = 0;
        for (const s of sc.spots) {
          const age = t - s.t;
          if (age < 0 || age > sc.life) continue;
          const v = s.w * Math.exp(-age / (sc.life * 0.31)) * Math.exp(-((X - s.X) ** 2 + (Y - s.Y) ** 2) / (2 * sig * sig));
          if (s.home) vh += v;
          else va += v;
        }
        const cx = mo > 0 ? L * 0.7 : L * 0.3;
        const p = Math.abs(mo) * 1.3 * Math.exp(-((X - cx) ** 2) / (2 * (L * 0.16) ** 2) - ((Y - W / 2) ** 2) / (2 * (W * 0.3) ** 2));
        if (mo > 0) vh += p;
        else va += p;
        hh[j * (NX + 1) + i] = vh;
        ha[j * (NX + 1) + i] = va;
      }

    // scala: il campo occupa circa i tre quarti della larghezza, qualunque sia lo sport
    const s = (w * 0.78) / (L * 0.9 + W * 0.45 + 2);
    const cx = w / 2;
    const cy = h * 0.55;
    const hs = h * 0.11;
    const P = (X: number, Y: number, z: number): [number, number] => [cx + ((X - L / 2) * EX[0] + (Y - W / 2) * EY[0]) * s, cy + ((X - L / 2) * EX[1] + (Y - W / 2) * EY[1]) * s - z * hs];
    const H = (i: number, j: number) => hh[j * (NX + 1) + i] + ha[j * (NX + 1) + i];
    const hc = rgb(colors.home);
    const ac = rgb(colors.away);

    const quads: [number, number, number][] = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) quads.push([i, j, P(((i + 0.5) / NX) * L, ((j + 0.5) / NY) * W, 0)[1]]);
    quads.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of quads) {
      const X0 = (i / NX) * L;
      const X1 = ((i + 1) / NX) * L;
      const Y0 = (j / NY) * W;
      const Y1 = ((j + 1) / NY) * W;
      const z00 = H(i, j);
      const z10 = H(i + 1, j);
      const z11 = H(i + 1, j + 1);
      const z01 = H(i, j + 1);
      const zm = (z00 + z10 + z11 + z01) / 4;
      const dom = hh[j * (NX + 1) + i] - ha[j * (NX + 1) + i];
      const tint = Math.min(1, zm * 1.3) * Math.min(1, Math.abs(dom) / (zm + 0.001));
      const col = dom >= 0 ? hc : ac;
      const light = 0.78 + Math.max(-0.3, Math.min(0.3, (z10 - z00 + z11 - z01) * 0.9 - (z01 - z00) * 0.5));
      const base = 214;
      const r = Math.round((base + (col[0] - base) * tint) * light);
      const gg = Math.round((base + (col[1] - base) * tint) * light);
      const b = Math.round((base + 6 + (col[2] - base - 6) * tint) * light);
      ctx.beginPath();
      ctx.moveTo(...P(X0, Y0, z00));
      ctx.lineTo(...P(X1, Y0, z10));
      ctx.lineTo(...P(X1, Y1, z11));
      ctx.lineTo(...P(X0, Y1, z01));
      ctx.closePath();
      ctx.fillStyle = `rgb(${r},${gg},${b})`;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.10)";
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }

    const zAt = (X: number, Y: number) => {
      const i = Math.min(NX, Math.max(0, Math.round((X / L) * NX)));
      const j = Math.min(NY, Math.max(0, Math.round((Y / W) * NY)));
      return H(i, j);
    };
    const draw: Draw = {
      line: (pts) => {
        ctx.beginPath();
        pts.forEach(([X, Y], k) => {
          const p = P(X, Y, zAt(X, Y));
          if (k) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        });
        ctx.stroke();
      },
      seg: (a, b, n = 30) => Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] as XY),
      raw: (pts) => {
        ctx.beginPath();
        pts.forEach(([X, Y, z], k) => {
          const p = P(X, Y, z);
          if (k) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        });
        ctx.stroke();
      },
    };
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 1.4;
    sc.marks(draw);

    // traiettorie dei punti segnati: un arco luminoso dal punto dell'azione all'obiettivo
    const fly = sc.life * 0.16;
    for (const g2 of sc.scores) {
      const age = t - g2.t;
      if (age < 0 || age > sc.life * 0.55) continue;
      const k = Math.min(1, age / fly);
      const fade = age <= fly ? 1 : Math.max(0, 1 - (age - fly) / (sc.life * 0.55 - fly));
      const col = rgb(g2.home ? colors.home : colors.away);
      const z0 = zAt(g2.from[0], g2.from[1]);
      const zEnd = sc.word === "CANESTRO" ? 1.1 : 0.3;
      const pt = (u: number) => {
        const X = g2.from[0] + (g2.to[0] - g2.from[0]) * u;
        const Y = g2.from[1] + (g2.to[1] - g2.from[1]) * u;
        return P(X, Y, z0 * (1 - u) + zEnd * u + 4 * g2.arc * u * (1 - u));
      };
      ctx.save();
      ctx.lineCap = "round";
      for (const [lw, alpha] of [[9, 0.18], [4, 0.55], [1.8, 1]] as const) {
        ctx.beginPath();
        for (let q = 0; q <= 40; q++) {
          const u = (q / 40) * k;
          const p = pt(u);
          if (q) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        }
        ctx.strokeStyle = alpha === 1 ? `rgba(255,255,255,${fade})` : `rgba(${col[0]},${col[1]},${col[2]},${alpha * fade})`;
        ctx.lineWidth = lw;
        ctx.setLineDash(alpha === 1 ? [] : []);
        ctx.stroke();
      }
      const head = pt(k);
      ctx.beginPath();
      ctx.arc(head[0], head[1], 4.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${fade})`;
      ctx.fill();
      if (k >= 1) {
        // onda all'arrivo
        const r = 6 + (age - fly) * (40 / Math.max(0.5, sc.life * 0.4));
        ctx.beginPath();
        ctx.arc(head[0], head[1], r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.8 * fade})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [t, w, sc, colors]);

  if (!sc) return <p className="rounded-xl bg-hover p-4 text-muted">Non ci sono ancora abbastanza dati per il replay 3D.</p>;
  const last = [...sc.scores].reverse().find((g) => g.t <= t);
  const recent = last && t - last.t < sc.life * 0.45 ? last : null;
  const clock = sc.clock(Math.max(0, Math.min(t, end - 0.001)));
  const word = sc.word || (recent && recent.arc > 3 ? "FIELD GOAL" : "TOUCHDOWN");
  return (
    <div ref={wrap} className="relative overflow-hidden rounded-xl bg-black text-white">
      <canvas ref={canvas} className="block w-full" role="img" aria-label="Replay 3D della partita" />
      <div className="absolute left-3 top-3 flex items-stretch overflow-hidden rounded-xl text-[0.85em] font-bold uppercase shadow-lg">
        <span className="flex items-center px-3 py-1.5" style={{ background: colors.home }}>{m.home.name}</span>
        <span className="flex items-center bg-neutral-900 px-3 text-[1.4em] tabular-nums">{last?.h ?? 0} – {last?.a ?? 0}</span>
        <span className="flex items-center px-3 py-1.5" style={{ background: colors.away }}>{m.away.name}</span>
      </div>
      <div className="absolute right-4 top-3 text-right">
        <div className="text-[2.2em] font-black leading-none tabular-nums">{clock.big}</div>
        <div className="text-[0.72em] font-bold uppercase tracking-wider text-white/70">{clock.small}</div>
      </div>
      {recent && (
        <div className="absolute left-1/2 top-14 max-w-[60%] -translate-x-1/2 rounded-xl border-l-4 bg-neutral-900/90 px-4 py-2 shadow-lg sm:top-3" style={{ borderColor: recent.home ? colors.home : colors.away }}>
          <div className="text-[0.95em] font-black tracking-wide text-green-400">{word}</div>
          {recent.who && <div className="truncate font-bold">{recent.who}</div>}
          <div className="text-[0.78em] text-white/70">{recent.home ? m.home.name : m.away.name} · {recent.label}</div>
        </div>
      )}
      <div className="absolute inset-x-3 bottom-3 flex items-center gap-3">
        <button className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25" onClick={() => (t >= end ? (setT(0), setPlaying(true)) : setPlaying(!playing))} aria-label={playing ? "Pausa" : "Riproduci"}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <input type="range" min={0} max={end} step={0.05} value={t} onChange={(e) => (setPlaying(false), setT(Number(e.target.value)))} className="w-full accent-sky-300" aria-label="Momento della partita" />
      </div>
    </div>
  );
}
