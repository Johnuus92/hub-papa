"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

/**
 * Editor delle note a righe, come nelle app di note: si vede già il risultato (punti, numeri, caselle, titoli)
 * mentre si scrive. Il testo resta salvato in markdown semplice, compatibile con le note già esistenti.
 * - Invio su un punto elenco crea il punto successivo; Invio su un punto vuoto esce dall'elenco.
 * - Scrivere «- », «* », «1. », «[] », «# » all'inizio cambia il tipo di riga.
 * - Tab / Maiusc+Tab rientrano gli elenchi; Backspace all'inizio toglie il punto o unisce alla riga sopra.
 */
export type BlockType = "p" | "h1" | "h2" | "h3" | "ul" | "ol" | "todo" | "quote" | "hr";
export interface Block {
  type: BlockType;
  text: string;
  done?: boolean;
  indent: number;
}

export function parse(body: string): Block[] {
  const out = body.split("\n").map((raw): Block => {
    const ind = Math.min(4, Math.floor((raw.match(/^\s*/)?.[0].length ?? 0) / 2));
    const l = raw.trim();
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^[-*]\s\[( |x|X)\]\s?(.*)$/))) return { type: "todo", text: m[2], done: m[1] !== " ", indent: ind };
    if ((m = l.match(/^[-*•]\s(.*)$/))) return { type: "ul", text: m[1], indent: ind };
    if ((m = l.match(/^\d+[.)]\s(.*)$/))) return { type: "ol", text: m[1], indent: ind };
    if ((m = l.match(/^(#{1,3})\s(.*)$/))) return { type: (["h1", "h2", "h3"] as const)[m[1].length - 1], text: m[2], indent: 0 };
    if ((m = l.match(/^>\s?(.*)$/))) return { type: "quote", text: m[1], indent: 0 };
    if (l === "---") return { type: "hr", text: "", indent: 0 };
    return { type: "p", text: raw.trimEnd().replace(/^\s+/, ""), indent: 0 };
  });
  return out.length ? out : [{ type: "p", text: "", indent: 0 }];
}

export function serialize(blocks: Block[]): string {
  const counters: number[] = [];
  return blocks
    .map((b) => {
      const pad = "  ".repeat(b.indent);
      if (b.type !== "ol") counters.length = b.type === "ul" || b.type === "todo" ? Math.min(counters.length, b.indent) : 0;
      switch (b.type) {
        case "ul":
          return `${pad}- ${b.text}`;
        case "todo":
          return `${pad}- [${b.done ? "x" : " "}] ${b.text}`;
        case "ol": {
          counters.length = b.indent + 1;
          counters[b.indent] = (counters[b.indent] ?? 0) + 1;
          return `${pad}${counters[b.indent]}. ${b.text}`;
        }
        case "h1":
          return `# ${b.text}`;
        case "h2":
          return `## ${b.text}`;
        case "h3":
          return `### ${b.text}`;
        case "quote":
          return `> ${b.text}`;
        case "hr":
          return "---";
        default:
          return b.text;
      }
    })
    .join("\n");
}

const LIST = new Set<BlockType>(["ul", "ol", "todo"]);

/** Numeri degli elenchi numerati, ricominciando dopo ogni interruzione. */
function numbers(blocks: Block[]) {
  const out: number[] = [];
  let c: number[] = [];
  blocks.forEach((b, i) => {
    if (b.type === "ol") {
      c = c.slice(0, b.indent + 1);
      c[b.indent] = (c[b.indent] ?? 0) + 1;
      out[i] = c[b.indent];
    } else if (LIST.has(b.type)) c = c.slice(0, b.indent);
    else c = [];
  });
  return out;
}

export default function BlockEditor({ value, onChange, focusRef }: { value: string; onChange: (v: string) => void; focusRef?: React.MutableRefObject<((t: BlockType) => void) | null> }) {
  const [blocks, setBlocks] = useState<Block[]>(() => parse(value));
  const [lastValue, setLastValue] = useState(value);
  const refs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const focus = useRef<{ i: number; pos: number } | null>(null);
  const current = useRef(0);

  // valore cambiato da fuori (altra scheda, sincronizzazione): si rilegge
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== serialize(blocks)) setBlocks(parse(value));
  }

  const commit = (next: Block[], f?: { i: number; pos: number }) => {
    setBlocks(next);
    const s = serialize(next);
    setLastValue(s);
    onChange(s);
    if (f) focus.current = f;
  };

  useLayoutEffect(() => {
    // altezza automatica delle righe
    for (const el of refs.current) {
      if (!el) continue;
      el.style.height = "0px";
      el.style.height = `${el.scrollHeight}px`;
    }
    const f = focus.current;
    if (f) {
      focus.current = null;
      const el = refs.current[f.i];
      if (el) {
        el.focus();
        const p = Math.min(f.pos, el.value.length);
        el.setSelectionRange(p, p);
      }
    }
  });

  // pulsanti della barra: cambiano il tipo della riga su cui si sta scrivendo
  useEffect(() => {
    if (!focusRef) return;
    focusRef.current = (t: BlockType) => {
      const i = current.current;
      const b = blocks[i];
      if (!b) return;
      const next = blocks.slice();
      next[i] = { ...b, type: b.type === t ? "p" : t, ...(t === "todo" ? { done: false } : {}), indent: LIST.has(t) ? b.indent : 0 };
      commit(next, { i, pos: refs.current[i]?.selectionStart ?? b.text.length });
    };
  });

  const nums = numbers(blocks);

  const setText = (i: number, text: string) => {
    const b = blocks[i];
    let nb: Block = { ...b, text };
    // scorciatoie markdown all'inizio della riga
    if (b.type === "p" || b.type === "ul") {
      let m: RegExpMatchArray | null;
      if (b.type === "p" && (m = text.match(/^[-*•]\s([\s\S]*)$/))) nb = { type: "ul", text: m[1], indent: 0 };
      else if (b.type === "p" && (m = text.match(/^\d+[.)]\s([\s\S]*)$/))) nb = { type: "ol", text: m[1], indent: 0 };
      else if ((m = text.match(/^\[\s?\]\s([\s\S]*)$/))) nb = { type: "todo", text: m[1], done: false, indent: b.indent };
      else if (b.type === "p" && (m = text.match(/^(#{1,3})\s([\s\S]*)$/))) nb = { type: (["h1", "h2", "h3"] as const)[m[1].length - 1], text: m[2], indent: 0 };
      else if (b.type === "p" && (m = text.match(/^>\s([\s\S]*)$/))) nb = { type: "quote", text: m[1], indent: 0 };
      else if (b.type === "p" && text === "---") nb = { type: "hr", text: "", indent: 0 };
    }
    const next = blocks.slice();
    next[i] = nb;
    // incollato testo su più righe: diventa più righe
    if (nb.text.includes("\n")) {
      const parts = parse(nb.text);
      parts[0] = { ...parts[0], type: parts[0].type === "p" ? nb.type : parts[0].type, indent: nb.indent };
      next.splice(i, 1, ...parts);
      return commit(next, { i: i + parts.length - 1, pos: parts[parts.length - 1].text.length });
    }
    commit(next, nb !== next[i] ? undefined : nb.type !== b.type ? { i, pos: nb.text.length } : undefined);
  };

  const onKey = (i: number, e: KeyboardEvent<HTMLTextAreaElement>) => {
    const b = blocks[i];
    const el = e.currentTarget;
    const at = el.selectionStart;
    const atStart = at === 0 && el.selectionEnd === 0;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const next = blocks.slice();
      if (LIST.has(b.type) && b.text === "") {
        // punto vuoto: si esce dall'elenco (o si risale di un livello)
        next[i] = b.indent > 0 ? { ...b, indent: b.indent - 1 } : { type: "p", text: "", indent: 0 };
        return commit(next, { i, pos: 0 });
      }
      const before = b.text.slice(0, at);
      const after = b.text.slice(el.selectionEnd);
      next[i] = { ...b, text: before };
      const type: BlockType = LIST.has(b.type) || b.type === "quote" ? b.type : "p";
      next.splice(i + 1, 0, { type, text: after, indent: LIST.has(type) ? b.indent : 0, ...(type === "todo" ? { done: false } : {}) });
      return commit(next, { i: i + 1, pos: 0 });
    }
    if (e.key === "Backspace" && atStart) {
      const next = blocks.slice();
      if (b.type !== "p") {
        e.preventDefault();
        next[i] = LIST.has(b.type) && b.indent > 0 ? { ...b, indent: b.indent - 1 } : { type: "p", text: b.text, indent: 0 };
        return commit(next, { i, pos: 0 });
      }
      if (i > 0) {
        e.preventDefault();
        const prev = next[i - 1];
        if (prev.type === "hr") {
          next.splice(i - 1, 1);
          return commit(next, { i: i - 1, pos: 0 });
        }
        next[i - 1] = { ...prev, text: prev.text + b.text };
        next.splice(i, 1);
        return commit(next, { i: i - 1, pos: prev.text.length });
      }
    }
    if (e.key === "Tab" && LIST.has(b.type)) {
      e.preventDefault();
      const next = blocks.slice();
      const max = i > 0 && LIST.has(blocks[i - 1].type) ? blocks[i - 1].indent + 1 : 0;
      next[i] = { ...b, indent: e.shiftKey ? Math.max(0, b.indent - 1) : Math.min(max, b.indent + 1, 4) };
      return commit(next, { i, pos: at });
    }
    if (e.key === "ArrowUp" && at === 0 && i > 0) {
      e.preventDefault();
      focus.current = { i: i - 1, pos: blocks[i - 1].text.length };
      setBlocks(blocks.slice());
    }
    if (e.key === "ArrowDown" && at === b.text.length && i < blocks.length - 1) {
      e.preventDefault();
      focus.current = { i: i + 1, pos: 0 };
      setBlocks(blocks.slice());
    }
  };

  const toggle = (i: number) => {
    const next = blocks.slice();
    next[i] = { ...next[i], done: !next[i].done };
    commit(next);
  };

  return (
    <div className="flex flex-col gap-0.5 leading-relaxed" onClick={(e) => e.target === e.currentTarget && refs.current[blocks.length - 1]?.focus()}>
      {blocks.map((b, i) => {
        if (b.type === "hr")
          return (
            <button key={i} className="group py-2" onClick={() => commit(blocks.filter((_, k) => k !== i))} title="Togli la linea">
              <hr className="border-dashed border-line group-hover:border-critical" />
            </button>
          );
        const cls =
          b.type === "h1" ? "text-[1.5em] font-bold tracking-tight mt-3" : b.type === "h2" ? "text-[1.25em] font-bold tracking-tight mt-2" : b.type === "h3" ? "text-[1.1em] font-semibold mt-1" : b.type === "quote" ? "italic text-muted" : b.type === "todo" && b.done ? "text-muted line-through" : "";
        return (
          <div key={i} className={`flex items-start gap-2 ${b.type === "quote" ? "border-l-4 border-line pl-3" : ""}`} style={{ paddingLeft: b.indent ? `${b.indent * 1.5}rem` : undefined }}>
            {b.type === "ul" && <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />}
            {b.type === "ol" && <span className="min-w-[1.4em] shrink-0 text-right font-semibold tabular-nums text-primary" aria-hidden>{nums[i]}.</span>}
            {b.type === "todo" && (
              <button
                onClick={() => toggle(i)}
                className={`mt-[0.3em] flex h-[1.1em] w-[1.1em] shrink-0 items-center justify-center rounded-md border-2 ${b.done ? "border-primary bg-primary text-primary-fg" : "border-muted hover:border-primary"}`}
                aria-label={b.done ? "Segna da fare" : "Segna come fatto"}
              >
                {b.done && <span className="text-[0.7em] leading-none">✓</span>}
              </button>
            )}
            <textarea
              ref={(el) => {
                refs.current[i] = el;
              }}
              rows={1}
              value={b.text}
              onChange={(e) => setText(i, e.target.value)}
              onKeyDown={(e) => onKey(i, e)}
              onFocus={() => (current.current = i)}
              placeholder={i === 0 && blocks.length === 1 ? "Scrivi qui… («- » per un elenco, «1. » numerato, «[] » casella, «# » titolo)" : b.type === "p" ? "" : b.type.startsWith("h") ? "Titolo" : "…"}
              className={`min-w-0 flex-1 resize-none overflow-hidden bg-transparent outline-none placeholder:text-muted/70 ${cls}`}
              aria-label={`Riga ${i + 1}`}
            />
          </div>
        );
      })}
    </div>
  );
}
