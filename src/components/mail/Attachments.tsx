"use client";

import { useState } from "react";
import { Download, File, FileArchive, FileImage, FileSpreadsheet, FileText, Loader2, Paperclip, type LucideIcon } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";

export interface Attachment {
  name: string;
  mime: string;
  size: number;
  part: string;
}

/** Oltre questa misura l'hub non può passare il file (limite delle funzioni su Vercel): si apre in Gmail. */
const MAX = 4_200_000;

const iconOf = (a: Attachment): LucideIcon =>
  a.mime.startsWith("image/") ? FileImage : /pdf|word|text|document/.test(a.mime) ? FileText : /sheet|excel|csv/.test(a.mime) ? FileSpreadsheet : /zip|rar|7z|compressed/.test(a.mime) ? FileArchive : File;

export const fmtSize = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1000))} kB`);

/** Si aprono nel browser; gli altri file si scaricano. */
const viewable = (mime: string) => mime === "application/pdf" || mime.startsWith("image/") || mime === "text/plain";

/** Allegati di un messaggio: un clic apre PDF e immagini in una nuova scheda, gli altri file si scaricano. */
export default function Attachments({ messageId, items }: { messageId: string; items: Attachment[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (!items.length) return null;

  async function open(a: Attachment) {
    if (a.size > MAX) {
      window.open(`https://mail.google.com/mail/u/0/#inbox/${messageId}`, "_blank", "noopener");
      return;
    }
    setErr("");
    setBusy(a.part);
    // la finestra si apre subito (al clic), altrimenti il browser la blocca; il file arriva dopo
    const win = viewable(a.mime) ? window.open("", "_blank") : null;
    try {
      const r = await apiFetch(`/api/google/gmail/attachment?id=${encodeURIComponent(messageId)}&part=${encodeURIComponent(a.part)}`);
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Allegato non disponibile");
      const url = URL.createObjectURL(new Blob([await r.blob()], { type: a.mime }));
      if (win) win.location.href = url;
      else {
        const link = document.createElement("a");
        link.href = url;
        link.download = a.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      win?.close();
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-1.5" data-tour="allegati">
      <div className="flex items-center gap-1.5 text-[0.85em] text-muted">
        <Paperclip size={14} aria-hidden /> {items.length === 1 ? "1 allegato" : `${items.length} allegati`}
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map((a) => {
          const Icon = iconOf(a);
          const big = a.size > MAX;
          return (
            <li key={a.part}>
              <button
                type="button"
                onClick={() => void open(a)}
                disabled={busy === a.part}
                title={big ? "File grande: si apre in Gmail" : viewable(a.mime) ? "Apri" : "Scarica"}
                className="flex max-w-72 items-center gap-2 rounded-xl border border-line bg-field px-3 py-2 text-left hover:bg-hover disabled:opacity-60"
              >
                {busy === a.part ? <Loader2 size={18} className="shrink-0 animate-spin text-muted" aria-hidden /> : <Icon size={18} className="shrink-0 text-primary" aria-hidden />}
                <span className="min-w-0">
                  <span className="block truncate text-[0.9em] font-medium">{a.name}</span>
                  <span className="block text-[0.78em] text-muted">
                    {fmtSize(a.size)}
                    {big ? " · apri in Gmail" : ""}
                  </span>
                </span>
                {!viewable(a.mime) && !big && <Download size={14} className="shrink-0 text-muted" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
      {err && <p className="text-[0.85em] text-critical">{err}</p>}
    </div>
  );
}
