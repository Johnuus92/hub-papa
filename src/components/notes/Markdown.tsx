"use client";

import type { ReactNode } from "react";

/** Testo in riga: **grassetto**, *corsivo*, link http. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/[^\s)]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("*")) out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    else out.push(<a key={k++} href={t} target="_blank" rel="noopener noreferrer" className="text-primary underline">{t}</a>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Mostra una nota in stile markdown semplice; le caselle si spuntano con un clic. */
export default function Markdown({ text, onToggle }: { text: string; onToggle?: (line: number) => void }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={`u${blocks.length}`} className="my-1 flex flex-col gap-1">{list}</ul>);
    list = [];
  };
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^\s*[-*]\s\[( |x|X)\]\s?(.*)$/))) {
      const done = m[1] !== " ";
      list.push(
        <li key={i} className="flex items-start gap-2">
          <button
            onClick={() => onToggle?.(i)}
            className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border-2 ${done ? "border-foreground bg-foreground text-background" : "border-muted"}`}
            aria-label={done ? "Segna da fare" : "Segna come fatto"}
          >
            {done && <span className="text-[0.65em]">✓</span>}
          </button>
          <span className={done ? "text-muted line-through" : ""}>{inline(m[2])}</span>
        </li>,
      );
      return;
    }
    if ((m = line.match(/^\s*[-*]\s(.*)$/))) {
      list.push(<li key={i} className="ml-5 list-disc">{inline(m[1])}</li>);
      return;
    }
    flush();
    if ((m = line.match(/^(#{1,3})\s(.*)$/))) {
      const size = m[1].length === 1 ? "text-[1.5em]" : m[1].length === 2 ? "text-[1.25em]" : "text-[1.1em]";
      blocks.push(<h3 key={i} className={`${size} mt-3 font-bold tracking-tight`}>{inline(m[2])}</h3>);
    } else if (line === "---") blocks.push(<hr key={i} className="my-3 border-dashed border-line" />);
    else if (line.startsWith("> ")) blocks.push(<blockquote key={i} className="border-l-4 border-line pl-3 text-muted">{inline(line.slice(2))}</blockquote>);
    else if (line.trim() === "") blocks.push(<div key={i} className="h-2" />);
    else blocks.push(<p key={i}>{inline(line)}</p>);
  });
  flush();
  return <div className="leading-relaxed">{blocks}</div>;
}
