"use client";

import { useEffect, useState } from "react";

interface Exchange {
  name: string;
  tz: string;
  open: [number, number];
  close: [number, number];
}

// Orari della sessione continua (festività non considerate)
const EXCHANGES: Exchange[] = [
  { name: "Milano", tz: "Europe/Rome", open: [9, 0], close: [17, 30] },
  { name: "Francoforte", tz: "Europe/Berlin", open: [9, 0], close: [17, 30] },
  { name: "Londra", tz: "Europe/London", open: [8, 0], close: [16, 30] },
  { name: "New York", tz: "America/New_York", open: [9, 30], close: [16, 0] },
  { name: "Tokyo", tz: "Asia/Tokyo", open: [9, 0], close: [15, 30] },
];

function partsIn(tz: string, d: Date) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return {
    weekday: get("weekday"),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
    time: `${get("hour")}:${get("minute")}`,
  };
}

function isOpen(ex: Exchange, d: Date) {
  const p = partsIn(ex.tz, d);
  if (p.weekday === "Sat" || p.weekday === "Sun") return false;
  return (
    p.minutes >= ex.open[0] * 60 + ex.open[1] &&
    p.minutes < ex.close[0] * 60 + ex.close[1]
  );
}

export default function Orologio() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ora corrente solo lato client
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  if (!now) return <div className="h-24" />;

  const date = now.toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const time = now.toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div>
        <div className="text-[2.5em] font-semibold leading-none tabular-nums">{time}</div>
        <div className="mt-1 capitalize text-muted">{date}</div>
      </div>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
        {EXCHANGES.map((ex) => {
          const open = isOpen(ex, now);
          return (
            <li key={ex.name} className="flex items-center gap-2">
              <span
                className={`inline-block h-3 w-3 rounded-full ${open ? "bg-green-600" : "bg-gray-400"}`}
                aria-hidden
              />
              <span className="font-medium">{ex.name}</span>
              <span className="text-muted tabular-nums">{partsIn(ex.tz, now).time}</span>
              <span className="sr-only">{open ? "aperta" : "chiusa"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
