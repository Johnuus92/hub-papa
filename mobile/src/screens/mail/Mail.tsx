"use client";

import Attachments, { type Attachment } from "@/components/mail/Attachments";
import { useEffect, useState } from "react";
import { Mail as MailIcon, Reply, SquarePen } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { timeAgo } from "@/lib/fetcher";
import { useGoogleStatus } from "@/lib/google-client";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { Empty, Loading, Row, SearchField, Section } from "@m/ui/kit";
import { openExternal } from "@m/system/device";

interface Item { id: string; from: string; subject: string; date: string; snippet: string; unread: boolean }
interface Full { id: string; from: string; to: string; subject: string; date: string; html: string | null; text: string | null; attachments: Attachment[] }
const sender = (from: string) => from.replace(/<.*>/, "").replace(/"/g, "").trim() || from;
const fmtDate = (raw: string) => { const d = new Date(raw); return Number.isNaN(d.getTime()) ? raw : d.toLocaleString("it-IT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }); };
const wrapHtml = (html: string) => {
  const head = `<base target="_blank"><meta name="referrer" content="no-referrer"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:where(body){font-family:-apple-system,system-ui,sans-serif;font-size:17px;margin:12px;color:#1a1d23;background:#fff;word-wrap:break-word}img{max-width:100%;height:auto}table{max-width:100%}</style>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : head + html;
};

/** Posta come l'app Mail: elenco con i non letti in evidenza, messaggio a tutto schermo, rispondi in Gmail. */
export default function Mail() {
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
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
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
    } catch (e) { setErr((e as Error).message); }
  }
  if (status && !status.connected)
    return (
      <Screen title="Posta" large>
        <Section footer="Collega Google dal computer, in Impostazioni › Google: da quel momento la posta compare anche qui sul telefono.">
          <div className="row-wrap"><Empty icon={MailIcon} title="Gmail non collegato" text="Per leggere la posta nell'hub serve collegare l'account Google una volta." /></div>
        </Section>
      </Screen>
    );
  return (
    <Screen title="Posta" large onRefresh={() => load()}
      right={<button className="tap p-2 text-tint" aria-label="Scrivi" onClick={() => openExternal("https://mail.google.com/mail/u/0/#inbox?compose=new")}><SquarePen size={23} /></button>}
      header={<SearchField value={q} onChange={(v) => { setQ(v); if (!v && query) { setQuery(""); void load("", ""); } }} placeholder="Cerca nella posta" onSubmit={() => { setQuery(q.trim()); void load("", q.trim()); }} />}>
      {unread > 0 && !query && <p className="px-4 pb-2 t-sub text-ios-label2">{unread} da leggere</p>}
      {err && <p className="px-4 pb-3 t-sub text-ios-red">{err}</p>}
      {!items ? <Loading /> : (
        <Section inset={false}>
          {items.map((m) => (
            <button key={m.id} className="row row-tap !items-start gap-2.5 text-left" onClick={() => read(m.id)}>
              <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${m.unread ? "bg-[#007aff]" : ""}`} aria-label={m.unread ? "non letto" : undefined} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex justify-between gap-2"><span className="truncate t-headline">{sender(m.from)}</span><span className="shrink-0 t-sub text-ios-label2">{timeAgo(m.date)}</span></span>
                <span className="truncate t-sub">{m.subject}</span>
                <span className="line-clamp-2 t-sub text-ios-label2">{m.snippet}</span>
              </span>
            </button>
          ))}
          {!items.length && <div className="row-wrap"><Empty title="Nessun messaggio" /></div>}
          {next && <Row title={<span className="text-tint">{loading ? "Carico…" : "Altri messaggi"}</span>} onPress={() => load(next)} />}
        </Section>
      )}
      <Sheet open={!!open} onClose={() => setOpen(null)} title="" right={<button className="font-semibold" onClick={() => setOpen(null)}>Fine</button>}
        left={open ? <button className="flex items-center gap-1" onClick={() => openExternal(`https://mail.google.com/mail/u/0/#inbox/${open.id}`)}><Reply size={18} /> Rispondi</button> : undefined}>
        {open && (
          <article className="flex min-h-full flex-col">
            <header className="border-b-[0.5px] border-ios-sep px-4 pb-3 pt-3">
              <p className="t-headline">{sender(open.from)}</p>
              <p className="t-sub text-ios-label2">A: {open.to}</p>
              <p className="mt-2 t-title3">{open.subject}</p>
              <p className="t-sub text-ios-label2">{fmtDate(open.date)}</p>
              {open.attachments.length > 0 && <div className="mt-2"><Attachments messageId={open.id} items={open.attachments} /></div>}
            </header>
            {open.html ? <iframe title="Contenuto del messaggio" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={wrapHtml(open.html)} className="min-h-[70vh] w-full flex-1 bg-white" /> : <pre className="whitespace-pre-wrap px-4 py-3 font-sans t-body">{open.text}</pre>}
          </article>
        )}
      </Sheet>
    </Screen>
  );
}
