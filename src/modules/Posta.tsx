"use client";

import Link from "next/link";
import { useMultiJson, timeAgo } from "@/lib/fetcher";
import { useGoogleStatus } from "@/lib/google-client";

interface Resp { unread: number; messages: { id: string; from: string; subject: string; date: string; unread: boolean }[] }

export default function Posta() {
  const { status } = useGoogleStatus();
  const { results, loading, errors } = useMultiJson<Resp>(status?.connected ? [{ key: "m", url: "/api/google/gmail" }] : []);
  if (!status?.connected)
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-muted">Collega Gmail per vedere qui i nuovi messaggi.</p>
        <Link href="/posta" className="btn btn-primary">Collega la posta</Link>
      </div>
    );
  const d = results.m;
  return (
    <div className="flex flex-col gap-2">
      {errors.m && <p className="text-critical">{errors.m}</p>}
      {loading && !d && <p className="text-muted">Carico…</p>}
      {d && <p className="font-semibold">{d.unread} da leggere</p>}
      <ul className="flex flex-col divide-y divide-line">
        {d?.messages?.slice(0, 5).map((m) => (
          <li key={m.id} className="py-1.5">
            <div className={`truncate ${m.unread ? "font-semibold" : ""}`}>{m.subject}</div>
            <div className="truncate text-[0.85em] text-muted">{m.from.replace(/<.*>/, "").replace(/"/g, "")} · {timeAgo(m.date)}</div>
          </li>
        ))}
      </ul>
      <Link href="/posta" className="btn self-start">Apri la posta</Link>
    </div>
  );
}
