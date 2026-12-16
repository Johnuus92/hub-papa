"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Link2, Plus, Share2, ShoppingCart, Trash2, Users } from "lucide-react";
import BringLink from "./BringLink";
import { useShopping } from "@/lib/shopping/useShopping";
import { REPARTI } from "@/lib/shopping/categorie";
import { personName, useProfiles } from "@/lib/people";
import PeoplePicker from "@/components/people/PeoplePicker";
import { whatsappShare } from "@/components/games/GameShell";
import type { ShopItem, ShopList } from "@/lib/types";

export default function ShoppingPage() {
  const shop = useShopping();
  const params = useSearchParams();
  const [sel, setSel] = useState<string | null>(params.get("lista"));
  const created = useRef(false);
  const list = shop.lists.find((l) => l.id === sel) ?? shop.lists[0] ?? null;

  // alla prima visita crea la lista «Spesa»
  useEffect(() => {
    if (shop.loading || shop.error || shop.lists.length || created.current) return;
    created.current = true;
    void shop.createList("Spesa").then((id) => id && setSel(id));
  }, [shop]);

  const newList = async () => {
    const t = prompt("Nome della nuova lista (es. Ferramenta, Farmacia, Festa)");
    if (!t?.trim()) return;
    const id = await shop.createList(t);
    if (id) setSel(id);
  };

  return (
    <div className="page flex flex-col gap-5">
      <header>
        <h1 className="page-title">Lista della spesa</h1>
        <p className="text-muted">{shop.cloud ? "Condividi una lista con chi fa la spesa con te: le modifiche si vedono subito su tutti i computer." : "Le liste restano su questo computer. Con l'accesso Google attivo si possono condividere."}</p>
      </header>
      {shop.error && <p className="text-critical">{shop.error}</p>}
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="card flex flex-col gap-1 self-start p-3">
          {shop.lists.map((l) => {
            const open = shop.items.filter((i) => i.list_id === l.id && !i.done).length;
            return (
              <button key={l.id} onClick={() => setSel(l.id)} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-left ${list?.id === l.id ? "bg-background shadow-sm" : "hover:bg-hover"}`}>
                <ShoppingCart size={18} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate font-medium">{l.title}</span>
                {(l.members.length > 0 || (shop.cloud && l.owner !== shop.uid)) && <Users size={14} className="text-muted" aria-label="Condivisa" />}
                {open > 0 && <span className="rounded-full bg-hover px-2 text-[0.8em] tabular-nums">{open}</span>}
              </button>
            );
          })}
          <button className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-primary hover:bg-hover" onClick={newList}><Plus size={16} /> Nuova lista</button>
        </aside>
        {list ? <ListView key={list.id} list={list} shop={shop} /> : <section className="card text-muted">{shop.loading ? "Carico le liste…" : "Nessuna lista."}</section>}
      </div>
    </div>
  );
}

function ListView({ list, shop }: { list: ShopList; shop: ReturnType<typeof useShopping> }) {
  const { profiles } = useProfiles(true);
  const [text, setText] = useState("");
  const [sharing, setSharing] = useState(false);
  const [bringOpen, setBringOpen] = useState(false);
  const bringName = shop.bring[list.id];
  const input = useRef<HTMLInputElement>(null);
  const mine = !shop.cloud || list.owner === shop.uid;
  const items = shop.items.filter((i) => i.list_id === list.id);
  const todo = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const shared = shop.cloud && (list.members.length > 0 || !mine);

  const groups = byCategory(todo);

  const onList = new Set(todo.map((i) => i.text.toLowerCase()));
  const suggestions = shop.frequent.filter(([t]) => !onList.has(t)).slice(0, 14);

  const add = (e: FormEvent) => {
    e.preventDefault();
    // più articoli insieme, separati da virgola: «latte, 6 uova, pane»
    for (const part of text.split(/[,;\n]/)) if (part.trim()) shop.addItem(list.id, part);
    setText("");
    input.current?.focus();
  };

  const shareText = `🛒 ${list.title}\n` + groups.map(([cat, its]) => `\n${cat}:\n` + its.map((i) => `• ${i.text}${i.qty ? ` (${i.qty})` : ""}`).join("\n")).join("\n");

  return (
    <section className="card flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="min-w-0 flex-1 bg-transparent text-[1.5em] font-bold tracking-tight outline-none"
          defaultValue={list.title}
          onBlur={(e) => e.target.value.trim() && e.target.value !== list.title && shop.renameList(list.id, e.target.value.trim())}
          aria-label="Nome della lista"
          disabled={!mine}
        />
        {shop.cloud && mine && <button className="btn" onClick={() => setSharing((s) => !s)}><Users size={16} /> Condividi</button>}
        {shop.cloud && (
          <button className={`btn ${bringName ? "bg-primary/15 text-primary" : ""}`} onClick={() => setBringOpen((o) => !o)} data-tour="spesa-bring" title={bringName ? `Collegata a Bring: ${bringName}` : "Collega a Bring"}>
            <Link2 size={16} /> {bringName ? "Bring" : "Collega a Bring"}
          </button>
        )}
        <a className={`btn ${todo.length ? "" : "pointer-events-none opacity-50"}`} href={whatsappShare(shareText)} target="_blank" rel="noreferrer"><Share2 size={16} /> WhatsApp</a>
        {mine && <button className="btn-icon" onClick={() => confirm(`Eliminare la lista «${list.title}»?`) && shop.deleteList(list.id)} aria-label="Elimina lista"><Trash2 size={16} /></button>}
      </div>

      {shared && !sharing && (
        <p className="text-[0.9em] text-muted">
          {mine ? `Condivisa con ${list.members.map((id) => personName(profiles, id)).join(", ")}` : `Lista di ${personName(profiles, list.owner)}, condivisa con te`}
        </p>
      )}
      {sharing && (
        <div className="rounded-xl bg-background p-3">
          <p className="mb-2 text-[0.9em]">Chi può vedere e modificare questa lista:</p>
          <PeoplePicker value={list.members} onChange={(m) => shop.setMembers(list.id, m)} />
        </div>
      )}

      {bringOpen && <BringLink listId={list.id} shop={shop} onClose={() => setBringOpen(false)} />}

      <form onSubmit={add} className="flex gap-2">
        <input ref={input} className="input flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="Aggiungi… es. «latte, 6 uova, 2 kg patate»" aria-label="Nuovo articolo" />
        <button className="btn btn-primary"><Plus size={16} /> Aggiungi</button>
      </form>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[0.85em] text-muted">Compri spesso:</span>
          {suggestions.map(([t]) => <button key={t} className="chip py-0.5 text-[0.9em]" onClick={() => shop.addItem(list.id, t)}>+ {t}</button>)}
        </div>
      )}

      {todo.length === 0 ? (
        <p className="py-6 text-center text-muted">{done.length ? "Tutto nel carrello!" : "La lista è vuota."}</p>
      ) : (
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 2xl:grid-cols-3">
          {groups.map(([cat, its]) => (
            <div key={cat}>
              <h3 className="mb-1 text-[0.8em] font-semibold uppercase tracking-wide text-muted">{cat}</h3>
              <ul className="flex flex-col">
                {its.map((it) => <Item key={it.id} it={it} shop={shop} showWho={shared} />)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <div className="border-t border-line pt-3">
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-[0.85em] font-semibold text-muted">Nel carrello ({done.length})</h3>
            <button className="text-[0.85em] text-muted hover:text-foreground hover:underline" onClick={() => shop.clearDone(list.id)}>Togli dalla lista</button>
          </div>
          <ul className="flex flex-wrap gap-x-4">
            {done.map((it) => <Item key={it.id} it={it} shop={shop} showWho={false} />)}
          </ul>
        </div>
      )}
    </section>
  );
}

function byCategory(todo: ShopItem[]) {
  const m = new Map<string, ShopItem[]>();
  for (const it of todo) m.set(it.category, [...(m.get(it.category) ?? []), it]);
  return [...m.entries()].sort((a, b) => REPARTI.indexOf(a[0] as never) - REPARTI.indexOf(b[0] as never));
}

function Item({ it, shop, showWho }: { it: ShopItem; shop: ReturnType<typeof useShopping>; showWho: boolean }) {
  return (
    <li className="group flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-hover">
      <button
        onClick={() => shop.toggleItem(it)}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${it.done ? "border-primary bg-primary text-primary-fg" : "border-muted"}`}
        aria-label={it.done ? `Rimetti in lista: ${it.text}` : `Preso: ${it.text}`}
      >
        {it.done && <Check size={13} strokeWidth={3} />}
      </button>
      <span className={`min-w-0 flex-1 ${it.done ? "text-muted line-through" : ""}`}>
        {it.text}
        {it.qty && <span className="ml-1.5 rounded-full bg-background px-2 text-[0.85em] text-muted">{it.qty}</span>}
        {showWho && it.added_by && <span className="ml-2 text-[0.78em] text-muted">· {it.added_by}</span>}
      </span>
      {!it.done && (
        <select className="hidden rounded-lg bg-background px-1 py-0.5 text-[0.8em] group-hover:block" value={it.category} onChange={(e) => shop.editItem(it, { category: e.target.value })} aria-label="Reparto">
          {REPARTI.map((r) => <option key={r}>{r}</option>)}
        </select>
      )}
      <button className="hidden text-muted hover:text-critical group-hover:block" onClick={() => shop.removeItem(it.id)} aria-label={`Togli ${it.text}`}><Trash2 size={14} /></button>
    </li>
  );
}
