"use client";

import { useEffect, useRef, useState } from "react";
import { PartyPopper } from "lucide-react";
import { useHub } from "@/lib/store";
import { todayLoad } from "@/lib/effort";
import { todayIso } from "@/lib/work";

const COLORS = ["#f2655c", "#f5a524", "#3fcf8e", "#5aa9f5", "#a78bfa", "#ffffff"];

/** Quando l'ultima attività di oggi viene completata: coriandoli e un messaggio che svanisce. */
export default function Celebration() {
  const { state } = useHub();
  const { open, done } = todayLoad(state.work.tasks);
  const prev = useRef<number | null>(null);
  const [show, setShow] = useState(0);

  useEffect(() => {
    const was = prev.current;
    prev.current = open.length;
    const key = `hub:festa:${todayIso()}`;
    if (was !== null && was > 0 && open.length === 0 && done.length > 0 && !sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      setShow(Date.now());
    }
  }, [open.length, done.length]);

  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(0), 3600);
    return () => clearTimeout(t);
  }, [show]);

  if (!show) return null;
  return <Party key={show} count={done.length} />;
}

function Party({ count }: { count: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = (c.width = innerWidth * dpr);
    const H = (c.height = innerHeight * dpr);
    const ctx = c.getContext("2d")!;
    // due getti dal centro, verso l'alto, che poi ricadono ondeggiando
    const bits = Array.from({ length: 160 }, (_, i) => {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const v = (9 + Math.random() * 9) * dpr;
      return {
        x: W / 2 + (i % 2 ? 1 : -1) * 40 * dpr,
        y: H * 0.55,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: (3 + Math.random() * 4) * dpr,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.3,
        color: COLORS[i % COLORS.length],
        round: Math.random() < 0.3,
      };
    });
    let raf = 0;
    const t0 = performance.now();
    const draw = (t: number) => {
      const k = (t - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.max(0, Math.min(1, 3.3 - k));
      for (const b of bits) {
        b.vy += 0.32 * dpr;
        b.vx *= 0.985;
        b.vy *= 0.985;
        b.x += b.vx + Math.sin(k * 4 + b.rot) * 0.6 * dpr;
        b.y += b.vy;
        b.rot += b.vr;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        if (b.round) {
          ctx.beginPath();
          ctx.arc(0, 0, b.r * 0.6, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-b.r, -b.r * 0.4, b.r * 2, b.r * 0.8);
        ctx.restore();
      }
      if (k < 3.4) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center" role="status">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />
      <div className="party-card relative flex items-center gap-3 rounded-full bg-[#050506] px-6 py-4 text-white shadow-[var(--shadow-popover)]">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3fcf8e]/20 text-[#3fcf8e]">
          <PartyPopper size={20} />
        </span>
        <span>
          <span className="block font-semibold">Giornata completata!</span>
          <span className="block text-[0.85em] text-white/60">{count === 1 ? "1 attività fatta" : `${count} attività fatte`} · ottimo lavoro</span>
        </span>
      </div>
    </div>
  );
}
