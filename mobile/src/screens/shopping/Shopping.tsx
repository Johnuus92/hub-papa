"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Link2, MoreHorizontal, Plus, ShoppingCart, Trash2, Users } from "lucide-react";
import { useShopping } from "@/lib/shopping/useShopping";
import { REPARTI } from "@/lib/shopping/categorie";
import { personName, useProfiles } from "@/lib/people";
import PeoplePicker from "@/components/people/PeoplePicker";
import BringLink from "@/components/shopping/BringLink";
import { whatsappShare } from "@/components/games/GameShell";
import { shoppingText } from "@/lib/shopping/share";
import type { ShopItem, ShopList } from "@/lib/types";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import Sheet from "@m/ui/Sheet";
import { Empty, Loading, Section } from "@m/ui/kit";
import { actionSheet, confirm, contextMenu, prompt, SwipeRow, toast } from "@m/ui/overlays";
import { useLongPress } from "@m/ui/kit";
import { openExternal, share } from "@m/system/device";
import { useShoppingOpen } from "@/lib/shopping/news";

type Shop = ReturnType<typeof useShopping>;

/** Lista della spesa come Promemoria: reparti, cerchi da spuntare, «Nel carrello» in fondo. */
export default function Shopping({ route }: { route: Route }) {
  const shop = useShopping();
  useShoppingOpen();
  const [sel, setSel] = useState<string | null>(route.query.lista ?? null);
  const created = useRef(false);
  const list = shop.lists.find((l) => l.id === sel) ?? shop.lists[0] ?? null;
  useEffect(() => {
    if (shop.loading || shop.error || shop.lists.length || created.current) return;
    created.current = true;
    void shop.createList("Spesa").then((id) => id && setSel(id));
  }, [shop]);
  const newList = async () => {
    const t = await prompt({ title: "Nuova lista", message: "Per esempio Ferramenta, Farmacia, Festa.", placeholder: "Nome", ok: "Crea" });
    if (!t?.trim()) return;
    const id = await shop.createList(t);
    if (id) setSel(id);
  };
  return (
    <Screen title={list?.title ?? "Spesa"} large
      right={list ? <ListMenu list={list} shop={shop} onNew={newList} /> : undefined}
      header={shop.lists.length > 1 ? (
        <div className="snap-x -mx-4 gap-2 px-4">
          {shop.lists.map((l) => {
            const open = shop.items.filter((i) => i.list_id === l.id && !i.done).length;
            return (
              <button key={l.id} onClick={() => setSel(l.id)} className={`press flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 t-sub font-medium ${list?.id === l.id ? "bg-tint text-white" : "bg-ios-cell"}`}>
                {l.title}{open > 0 && <span className="opacity-75">{open}</span>}
              </button>
            );
          })}
          <button className="press flex items-center gap-1 whitespace-nowrap rounded-full bg-ios-cell px-3 py-1.5 t-sub text-tint" onClick={newList}><Plus size={15} /> Lista</button>
        </div>
      ) : undefined}
    >
      {shop.error && <p className="px-4 pb-3 t-sub text-ios-red">{shop.error}</p>}
      {list ? <ListView key={list.id} list={list} shop={shop} /> : shop.loading ? <Loading text="Carico le liste…" /> : <Section><div className="row-wrap"><Empty icon={ShoppingCart} title="Nessuna lista" /></div></Section>}
      <p className="px-8 pb-6 text-center t-foot text-ios-label2">{shop.cloud ? "Le liste condivise si aggiornano subito su tutti i dispositivi." : "Le liste restano su questo telefono. Con l'accesso Google si possono condividere."}</p>
    </Screen>
  );
}

function shareText(list: ShopList, todo: ShopItem[]) {
  return shoppingText(list.title, todo, `${location.origin}/spesa`);
}

function ListMenu({ list, shop, onNew }: { list: ShopList; shop: Shop; onNew: () => void }) {
  const [people, setPeople] = useState(false);
  const [bring, setBring] = useState(false);
  const mine = !shop.cloud || list.owner === shop.uid;
  const todo = shop.items.filter((i) => i.list_id === list.id && !i.done);
  const open = () => actionSheet({ title: list.title, actions: [
    { label: "Condividi la lista…", onPress: () => void share({ title: list.title, text: shareText(list, todo) }) },
    { label: "Manda su WhatsApp", onPress: () => openExternal(whatsappShare(shareText(list, todo))) },
    ...(shop.cloud && mine ? [{ label: "Chi può modificarla", icon: Users, onPress: () => setPeople(true) }] : []),
    ...(shop.cloud ? [{ label: shop.bring[list.id] ? "Bring (collegata)" : "Collega a Bring", icon: Link2, onPress: () => setBring(true) }] : []),
    ...(mine ? [{ label: "Rinomina", onPress: async () => { const t = (await prompt({ title: "Rinomina lista", value: list.title, ok: "Salva" }))?.trim(); if (t) shop.renameList(list.id, t); } }] : []),
    { label: "Nuova lista", icon: Plus, onPress: onNew },
    ...(mine ? [{ label: "Elimina lista", destructive: true, onPress: async () => { if (await confirm({ title: `Eliminare “${list.title}”?`, ok: "Elimina", destructive: true })) shop.deleteList(list.id); } }] : []),
  ] });
  return (
    <>
      <button className="tap p-2 text-tint" aria-label="Altre azioni" onClick={open}><MoreHorizontal size={24} /></button>
      <Sheet open={people} onClose={() => setPeople(false)} title="Condivisa con" detent="medium" right={<button className="font-semibold" onClick={() => setPeople(false)}>Fine</button>}>
        <div className="reused px-4 py-4"><p className="mb-3 t-sub text-ios-label2">Chi può vedere e modificare questa lista:</p><PeoplePicker value={list.members} onChange={(m) => shop.setMembers(list.id, m)} /></div>
      </Sheet>
      <Sheet open={bring} onClose={() => setBring(false)} title="Bring" left={<button onClick={() => setBring(false)}>Chiudi</button>}>
        <div className="reused px-4 py-4"><BringLink listId={list.id} shop={shop} onClose={() => setBring(false)} /></div>
      </Sheet>
    </>
  );
}

function ListView({ list, shop }: { list: ShopList; shop: Shop }) {
  const { profiles } = useProfiles(true);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const mine = !shop.cloud || list.owner === shop.uid;
  const items = shop.items.filter((i) => i.list_id === list.id);
  const todo = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const shared = shop.cloud && (list.members.length > 0 || !mine);
  const onList = new Set(todo.map((i) => i.text.toLowerCase()));
  const suggestions = shop.frequent.filter(([t]) => !onList.has(t)).slice(0, 14);
  const add = () => {
    for (const part of text.split(/[,;\n]/)) if (part.trim()) shop.addItem(list.id, part);
    setText("");
    input.current?.focus();
  };
  return (
    <>
      {shared && <p className="px-4 pb-3 t-sub text-ios-label2"><Users size={13} className="mr-1 inline" />{mine ? `Condivisa con ${list.members.map((id) => personName(profiles, id)).join(", ")}` : `Lista di ${personName(profiles, list.owner)}, condivisa con te`}</p>}
      <Section footer="Più cose insieme? Separale con la virgola: «latte, 6 uova, 2 kg patate».">
        <form className="row gap-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <Plus size={22} className="shrink-0 text-tint" />
          <input ref={input} className="ios-field flex-1" enterKeyHint="done" value={text} onChange={(e) => setText(e.target.value)} placeholder="Aggiungi alla lista" aria-label="Nuovo articolo" />
          {text.trim() && <button className="font-semibold text-tint">Aggiungi</button>}
        </form>
      </Section>
      {suggestions.length > 0 && (
        <>
          <p className="px-8 pb-1.5 t-foot uppercase text-ios-label2">Compri spesso</p>
          <div className="snap-x mb-6 gap-1.5 px-4">
            {suggestions.map(([t]) => <button key={t} className="press whitespace-nowrap rounded-full bg-ios-cell px-3 py-1.5 t-sub" onClick={() => { shop.addItem(list.id, t); toast(`Aggiunto: ${t}`); }}>+ {t}</button>)}
          </div>
        </>
      )}
      {todo.length === 0 && <Section><div className="row-wrap"><Empty icon={ShoppingCart} title={done.length ? "Tutto nel carrello!" : "La lista è vuota"} /></div></Section>}
      {byCategory(todo).map(([cat, its]) => (
        <Section key={cat} header={cat}>{its.map((it) => <Item key={it.id} it={it} shop={shop} who={shared ? it.added_by : null} />)}</Section>
      ))}
      {done.length > 0 && (
        <Section header={
          <span className="flex w-full items-center justify-between normal-case">
            <span className="uppercase">Nel carrello ({done.length})</span>
            <button className="text-tint" onClick={() => shop.clearDone(list.id)}>Togli dalla lista</button>
          </span>
        }>
          {done.map((it) => <Item key={it.id} it={it} shop={shop} who={null} />)}
        </Section>
      )}
    </>
  );
}

function byCategory(todo: ShopItem[]) {
  const m = new Map<string, ShopItem[]>();
  for (const it of todo) m.set(it.category, [...(m.get(it.category) ?? []), it]);
  return [...m.entries()].sort((a, b) => REPARTI.indexOf(a[0] as never) - REPARTI.indexOf(b[0] as never));
}

function Item({ it, shop, who }: { it: ShopItem; shop: Shop; who: string | null | undefined }) {
  const ref = useRef<HTMLDivElement>(null);
  const reparto = () => actionSheet({ title: `Reparto di “${it.text}”`, actions: REPARTI.map((r) => ({ label: r === it.category ? `✓ ${r}` : r, onPress: () => shop.editItem(it, { category: r }) })) });
  const qty = async () => { const v = await prompt({ title: "Quantità", value: it.qty, placeholder: "es. 2 kg", ok: "Salva" }); if (v != null) shop.editItem(it, { qty: v.trim() }); };
  const lp = useLongPress(() => contextMenu(ref.current, [
    { label: "Cambia reparto", onPress: reparto },
    { label: "Quantità", onPress: qty },
    { label: "Togli dalla lista", icon: Trash2, destructive: true, onPress: () => shop.removeItem(it.id) },
  ]));
  return (
    <SwipeRow right={[{ label: "Togli", color: "var(--ios-red)", icon: Trash2, onPress: () => shop.removeItem(it.id) }]}>
      <div ref={ref} className="row gap-3" {...lp.handlers}>
        <button onClick={lp.wrap(() => shop.toggleItem(it))} aria-label={it.done ? `Rimetti in lista: ${it.text}` : `Preso: ${it.text}`}
          className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${it.done ? "border-tint bg-tint text-white" : "border-ios-gray"}`}>
          {it.done && <Check size={14} strokeWidth={3} />}
        </button>
        <span className={`min-w-0 flex-1 ${it.done ? "text-ios-label2 line-through" : ""}`} onClick={lp.wrap(() => shop.toggleItem(it))}>
          {it.text}
          {it.qty && <span className="ml-1.5 rounded-full bg-ios-fill px-2 t-foot text-ios-label2">{it.qty}</span>}
          {who && <span className="ml-2 t-cap text-ios-label2">· {who}</span>}
        </span>
      </div>
    </SwipeRow>
  );
}
