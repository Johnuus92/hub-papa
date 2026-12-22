"use client";

import Attachments, { type Attachment } from "@/components/mail/Attachments";
import { PenLine } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { timeAgo } from "@/lib/fetcher";
import { useGoogleStatus } from "@/lib/google-client";
import ConnectGoogle from "@/components/google/ConnectGoogle";

interface Item { id: string; from: string; subject: string; date: string; snippet: string; unread: boolean }
interface Full { id: string; from: string; to: string; subject: string; date: string; html: string | null; text: string | null; attachments: Attachment[] }

const sender = (from: string) => from.replace(/<.*>/, "").replace(/"/g, "").trim() || from;

export default function MailPage() {
  const { status } = useGoogleStatus();
  const [items, setItems] = useState<Item[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Full | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function load(page = "", search = query) {
    setLoading(true);
    setErr("");
    try {
      const r = await apiFetch(`/api/google/gmail?${new URLSearchParams({ ...(search ? { q: search } : {}), ...(page ? { pageToken: page } : {}) })}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setItems((prev) => (page && prev ? [...prev, ...d.messages] : d.messages));
      setUnread(d.unread);
      setNext(d.nextPageToken);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!status?.connected) return;
    const t = setTimeout(() => load(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carica al collegamento
  }, [status?.connected]);

  async function read(id: string) {
    setErr("");
    try {
      const r = await apiFetch(`/api/google/gmail/message?id=${id}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setOpen(d);
      setItems((list) => list?.map((m) => (m.id === id ? { ...m, unread: false } : m)) ?? null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  function search(e: FormEvent) {
    e.preventDefault();
    setQuery(q.trim());
    load("", q.trim());
  }

  return (
    <div className="page flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Posta{status?.connected && unread > 0 ? ` · ${unread} da leggere` : ""}</h1>
        {status?.connected && (
          <div className="flex gap-2">
            <a className="btn" href="https://mail.google.com/mail/u/0/#inbox?compose=new" target="_blank" rel="noopener noreferrer"><PenLine size={16} /> Scrivi</a>
            <button className="btn" onClick={() => load()} disabled={loading}>{loading ? "Aggiorno…" : "Aggiorna"}</button>
          </div>
        )}
      </header>

      {!status?.connected ? (
        <section className="card"><ConnectGoogle what="la tua posta Gmail" /></section>
      ) : (
        <>
          <form onSubmit={search} className="flex gap-2">
            <input type="search" className="input flex-1" placeholder="Cerca nella posta (mittente, oggetto, parole…)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca nella posta" />
            <button className="btn btn-primary">Cerca</button>
          </form>
          {err && <p className="text-critical">{err}</p>}
          <div className="grid gap-4 lg:grid-cols-[minmax(320px,420px)_1fr]">
            <section className="card p-0">
              {!items ? <p className="p-4 text-muted">Carico…</p> : items.length === 0 ? <p className="p-4 text-muted">Nessun messaggio.</p> : (
                <ul className="flex flex-col divide-y divide-line">
                  {items.map((m) => (
                    <li key={m.id}>
                      <button className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-hover ${open?.id === m.id ? "bg-hover" : ""}`} onClick={() => read(m.id)}>
                        <span className="flex justify-between gap-2">
                          <span className={`truncate ${m.unread ? "font-bold" : ""}`}>{m.unread && <span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" aria-label="non letto" />}{sender(m.from)}</span>
                          <span className="shrink-0 text-[0.8em] text-muted">{timeAgo(m.date)}</span>
                        </span>
                        <span className={`truncate ${m.unread ? "font-semibold" : ""}`}>{m.subject}</span>
                        <span className="line-clamp-1 text-[0.85em] text-muted">{m.snippet}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {next && <button className="btn m-3" onClick={() => load(next)} disabled={loading}>Altri messaggi</button>}
            </section>
            <section className="card min-h-96">
              {!open ? <p className="text-muted">Scegli un messaggio da leggere.</p> : (
                <article className="flex h-full flex-col gap-3">
                  <header>
                    <h2 className="text-[1.3em] font-semibold">{open.subject}</h2>
                    <div className="text-[0.9em] text-muted">Da: {open.from}</div>
                    <div className="text-[0.9em] text-muted">{fmtDate(open.date)}</div>
                    {open.attachments.length > 0 && <div className="mt-2"><Attachments messageId={open.id} items={open.attachments} /></div>}
                    <div className="mt-2 flex gap-2">
                      <a className="btn py-1" href={`https://mail.google.com/mail/u/0/#inbox/${open.id}`} target="_blank" rel="noopener noreferrer">Rispondi in Gmail</a>
                    </div>
                  </header>
                  {open.html ? (
                    <iframe
                      title="Contenuto del messaggio"
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      srcDoc={wrapHtml(open.html)}
                      className="min-h-[60vh] w-full flex-1 rounded-lg border border-line bg-white"
                    />
                  ) : (
                    <pre className="whitespace-pre-wrap font-sans">{open.text}</pre>
                  )}
                </article>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function fmtDate(raw: string) {
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * Prepara l'HTML dell'email per il riquadro isolato: stili minimi a bassa priorità
 * (non toccano il modello originale), link in una nuova scheda.
 */
function wrapHtml(html: string) {
  const head = `<base target="_blank"><meta name="referrer" content="no-referrer"><meta charset="utf-8"><style>:where(body){font-family:system-ui,sans-serif;font-size:16px;margin:8px;color:#1a1d23;background:#fff}</style>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : head + html;
}
