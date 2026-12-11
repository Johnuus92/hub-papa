"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { MatchDetail } from "@/lib/sport";
import { minuteOfLabel } from "./util";

/**
 * Replay 3D: il campo visto di sbieco diventa un terreno. Le colline crescono dove la partita
 * si gioca in quel momento: tiri (più alti se più pericolosi, cioè con xG maggiore) e la pressione
 * del momentum verso la metà campo avversaria. Il colore dice di quale squadra è la spinta.
 */
const NX = 48;
const NY = 32;
const L = 105;
const Wd = 68;
// direzioni dello schermo per la lunghezza (X) e la larghezza (Y) del campo
const EX = [0.9, 0.28];
const EY = [0.45, -0.5];

function rgb(h: string): [number, number, number] {
  const n = parseInt(h.replace("#", ""), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export default function Replay3D({ m, colors }: { m: MatchDetail; colors: { home: string; away: string } }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(800);
  const end = Math.max(m.momentum.length - 1, ...m.shots.map((s) => s.minute), 1);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // riproduzione: circa 2 minuti di partita al secondo
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((x) => {
        const n = x + dt * 2;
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
  }, [playing, end]);

  // tiri in coordinate del campo (casa attacca verso destra)
  const shots = useMemo(
    () =>
      m.shots.map((s, i) => {
        const has = s.x !== undefined && s.y !== undefined;
        const x = has ? s.x! : 0.86;
        const y = has ? s.y! : 0.35 + ((i * 37) % 30) / 100;
        return { min: s.minute, home: s.side === "home", X: s.side === "home" ? x * L : (1 - x) * L, Y: s.side === "home" ? y * Wd : (1 - y) * Wd, w: s.kind === "gol" ? 2.4 : 0.6 + (s.xg ?? 0.08) * 4 };
      }),
    [m.shots],
  );
  const goals = useMemo(
    () =>
      m.events
        .filter((e) => e.side && (e.kind === "gol" || e.kind === "rigore" || e.kind === "autogol"))
        .map((e) => ({ min: minuteOfLabel(e.minute), home: e.kind === "autogol" ? e.side === "away" : e.side === "home", who: e.player ?? "", label: e.minute })),
    [m.events],
  );

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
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

    // altezza del terreno: due campi separati, uno per squadra
    const mo = (() => {
      const i = Math.floor(t);
      const a = m.momentum[i] ?? 0;
      const b = m.momentum[i + 1] ?? a;
      return a + (b - a) * (t - i);
    })();
    const hh = new Float32Array((NX + 1) * (NY + 1));
    const ha = new Float32Array((NX + 1) * (NY + 1));
    for (let j = 0; j <= NY; j++)
      for (let i = 0; i <= NX; i++) {
        const X = (i / NX) * L;
        const Y = (j / NY) * Wd;
        let vh = 0;
        let va = 0;
        for (const s of shots) {
          const age = t - s.min;
          if (age < 0 || age > 9) continue;
          const v = s.w * Math.exp(-age / 2.8) * Math.exp(-((X - s.X) ** 2 + (Y - s.Y) ** 2) / (2 * 7 * 7));
          if (s.home) vh += v;
          else va += v;
        }
        const cx = mo > 0 ? L * 0.7 : L * 0.3;
        const p = Math.abs(mo) * 1.3 * Math.exp(-((X - cx) ** 2) / (2 * 17 * 17) - ((Y - Wd / 2) ** 2) / (2 * 20 * 20));
        if (mo > 0) vh += p;
        else va += p;
        hh[j * (NX + 1) + i] = vh;
        ha[j * (NX + 1) + i] = va;
      }

    const s = (w * 0.78) / 125;
    const cx = w / 2;
    const cy = h * 0.55;
    const hs = h * 0.11;
    const P = (X: number, Y: number, z: number): [number, number] => [cx + ((X - L / 2) * EX[0] + (Y - Wd / 2) * EY[0]) * s, cy + ((X - L / 2) * EX[1] + (Y - Wd / 2) * EY[1]) * s - z * hs];
    const H = (i: number, j: number) => hh[j * (NX + 1) + i] + ha[j * (NX + 1) + i];
    const hc = rgb(colors.home);
    const ac = rgb(colors.away);

    // quadrati dal più lontano al più vicino
    const quads: [number, number, number][] = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) quads.push([i, j, P(((i + 0.5) / NX) * L, ((j + 0.5) / NY) * Wd, 0)[1]]);
    quads.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of quads) {
      const X0 = (i / NX) * L;
      const X1 = ((i + 1) / NX) * L;
      const Y0 = (j / NY) * Wd;
      const Y1 = ((j + 1) / NY) * Wd;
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

    // linee del campo, appoggiate sul terreno
    const zAt = (X: number, Y: number) => {
      const i = Math.min(NX, Math.max(0, Math.round((X / L) * NX)));
      const j = Math.min(NY, Math.max(0, Math.round((Y / Wd) * NY)));
      return H(i, j);
    };
    const line = (pts: [number, number][]) => {
      ctx.beginPath();
      pts.forEach(([X, Y], k) => {
        const p = P(X, Y, zAt(X, Y));
        if (k) ctx.lineTo(...p);
        else ctx.moveTo(...p);
      });
      ctx.stroke();
    };
    const seg = (a: [number, number], b: [number, number], n = 30) => Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] as [number, number]);
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 1.4;
    line([...seg([0, 0], [L, 0]), ...seg([L, 0], [L, Wd]), ...seg([L, Wd], [0, Wd]), ...seg([0, Wd], [0, 0])]);
    line(seg([L / 2, 0], [L / 2, Wd]));
    line(Array.from({ length: 49 }, (_, k) => [L / 2 + 9.15 * Math.cos((k / 48) * Math.PI * 2), Wd / 2 + 9.15 * Math.sin((k / 48) * Math.PI * 2)] as [number, number]));
    for (const side of [0, 1]) {
      const x0 = side ? L : 0;
      const d = side ? -1 : 1;
      line([...seg([x0, 13.85], [x0 + 16.5 * d, 13.85], 10), ...seg([x0 + 16.5 * d, 13.85], [x0 + 16.5 * d, 54.15], 20), ...seg([x0 + 16.5 * d, 54.15], [x0, 54.15], 10)]);
      line([...seg([x0, 24.85], [x0 + 5.5 * d, 24.85], 4), ...seg([x0 + 5.5 * d, 24.85], [x0 + 5.5 * d, 43.15], 10), ...seg([x0 + 5.5 * d, 43.15], [x0, 43.15], 4)]);
    }
  }, [t, w, shots, colors, m.momentum]);

  const score = (home: boolean) => goals.filter((g) => g.min <= t && g.home === home).length;
  const recent = [...goals].reverse().find((g) => g.min <= t && t - g.min < 4);
  const minute = Math.floor(t);
  return (
    <div ref={wrap} className="relative overflow-hidden rounded-xl bg-black text-white">
      <canvas ref={canvas} className="block w-full" role="img" aria-label="Replay 3D della partita" />
      <div className="absolute left-3 top-3 flex items-stretch overflow-hidden rounded-xl text-[0.85em] font-bold uppercase shadow-lg">
        <span className="flex items-center px-3 py-1.5" style={{ background: colors.home }}>{m.home.name}</span>
        <span className="flex items-center bg-neutral-900 px-3 text-[1.4em] tabular-nums">{score(true)} – {score(false)}</span>
        <span className="flex items-center px-3 py-1.5" style={{ background: colors.away }}>{m.away.name}</span>
      </div>
      <div className="absolute right-4 top-3 text-right">
        <div className="text-[2.2em] font-black leading-none tabular-nums">{minute}&apos;</div>
        <div className="text-[0.72em] font-bold uppercase tracking-wider text-white/70">{minute < 45 ? "1° tempo" : minute < 46 ? "Intervallo" : minute <= 95 ? "2° tempo" : "Supplementari"}</div>
      </div>
      {recent && (
        <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-xl border-l-4 bg-neutral-900/90 px-4 py-2 shadow-lg" style={{ borderColor: recent.home ? colors.home : colors.away }}>
          <div className="text-[0.95em] font-black text-green-400">⚽ GOL</div>
          <div className="font-bold">{recent.who}</div>
          <div className="text-[0.78em] text-white/70">{recent.home ? m.home.name : m.away.name} · {recent.label}</div>
        </div>
      )}
      <div className="absolute inset-x-3 bottom-3 flex items-center gap-3">
        <button className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25" onClick={() => (t >= end ? (setT(0), setPlaying(true)) : setPlaying(!playing))} aria-label={playing ? "Pausa" : "Riproduci"}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <input type="range" min={0} max={end} step={0.1} value={t} onChange={(e) => (setPlaying(false), setT(Number(e.target.value)))} className="w-full accent-sky-300" aria-label="Minuto della partita" />
      </div>
    </div>
  );
}
