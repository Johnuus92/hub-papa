"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useHub } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { newId } from "@/lib/defaults";
import { displayName } from "@/lib/games/useGame";
import type { ShopItem, ShopList } from "@/lib/types";
import { guessCategory, parseItem } from "./categorie";

export interface Shopping {
  cloud: boolean;
  loading: boolean;
  error: string;
  uid: string;
  lists: ShopList[];
  items: ShopItem[];
  frequent: [string, number][];
  createList: (title: string) => Promise<string | null>;
  renameList: (id: string, title: string) => void;
  deleteList: (id: string) => void;
  setMembers: (id: string, members: string[]) => void;
  addItem: (listId: string, raw: string) => void;
  toggleItem: (it: ShopItem) => void;
  editItem: (it: ShopItem, patch: Partial<Pick<ShopItem, "text" | "qty" | "category">>) => void;
  removeItem: (id: string) => void;
  clearDone: (listId: string) => void;
}

const nowIso = () => new Date().toISOString();

/**
 * Liste della spesa. Con l'accesso Google attivo vivono su Supabase (condivisibili, in tempo reale);
 * altrimenti restano nello stato dell'hub, solo su questo computer.
 */
export function useShopping(): Shopping {
  const { state, update, session } = useHub();
  const uid = session?.user.id ?? "";
  const cloud = !!supabase && !!uid;
  const me = displayName(state, session?.user.user_metadata);
  const [lists, setLists] = useState<ShopList[]>([]);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(cloud);
  const [error, setError] = useState("");

  // --- cloud: caricamento e tempo reale
  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    let alive = true;
    const load = async () => {
      const l = await client.from("hub_lists").select("*").order("created_at");
      if (!alive) return;
      if (l.error) {
        setError("Liste non disponibili: esegui di nuovo supabase/schema.sql per creare le tabelle della spesa.");
        setLoading(false);
        return;
      }
      const ids = (l.data ?? []).map((x: ShopList) => x.id);
      const it = ids.length ? await client.from("hub_list_items").select("*").in("list_id", ids).order("created_at") : { data: [] };
      if (!alive) return;
      setLists((l.data ?? []) as ShopList[]);
      setItems((it.data ?? []) as ShopItem[]);
      setLoading(false);
    };
    void load();
    const ch = client
      .channel(`spesa-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "hub_list_items" }, (p) => {
        if (p.eventType === "DELETE") setItems((xs) => xs.filter((x) => x.id !== (p.old as { id: string }).id));
        else {
          const row = p.new as ShopItem;
          setItems((xs) => (xs.some((x) => x.id === row.id) ? xs.map((x) => (x.id === row.id ? row : x)) : [...xs, row]));
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "hub_lists" }, () => void load())
      .subscribe();
    return () => {
      alive = false;
      void client.removeChannel(ch);
    };
  }, [uid]);

  // --- locale
  const local = state.shopping;
  const setLocal = useCallback((fn: (l: ShopList[], i: ShopItem[]) => { lists?: ShopList[]; items?: ShopItem[] }) =>
    update((s) => {
      const r = fn(s.shopping.lists, s.shopping.items);
      return { ...s, shopping: { ...s.shopping, lists: r.lists ?? s.shopping.lists, items: r.items ?? s.shopping.items } };
    }), [update]);

  const remember = useCallback((text: string) =>
    update((s) => {
      const k = text.trim().toLowerCase();
      const f = { ...s.shopping.frequent, [k]: (s.shopping.frequent[k] ?? 0) + 1 };
      const top = Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 80);
      return { ...s, shopping: { ...s.shopping, frequent: Object.fromEntries(top) } };
    }), [update]);

  const fail = (e: { message: string } | null) => e && setError(e.message);

  const api: Omit<Shopping, "cloud" | "loading" | "error" | "uid" | "lists" | "items" | "frequent"> = {
    async createList(title) {
      const t = title.trim() || "Spesa";
      if (cloud) {
        const { data, error } = await supabase!.from("hub_lists").insert({ owner: uid, title: t, members: [] }).select().single();
        if (error) return fail(error), null;
        setLists((l) => [...l, data as ShopList]);
        return (data as ShopList).id;
      }
      const id = newId();
      setLocal((l) => ({ lists: [...l, { id, title: t, owner: "io", members: [], created_at: nowIso() }] }));
      return id;
    },
    renameList(id, title) {
      if (cloud) void supabase!.from("hub_lists").update({ title }).eq("id", id).then(({ error }) => fail(error));
      setLists((l) => l.map((x) => (x.id === id ? { ...x, title } : x)));
      if (!cloud) setLocal((l) => ({ lists: l.map((x) => (x.id === id ? { ...x, title } : x)) }));
    },
    deleteList(id) {
      if (cloud) void supabase!.from("hub_lists").delete().eq("id", id).then(({ error }) => fail(error));
      setLists((l) => l.filter((x) => x.id !== id));
      setItems((i) => i.filter((x) => x.list_id !== id));
      if (!cloud) setLocal((l, i) => ({ lists: l.filter((x) => x.id !== id), items: i.filter((x) => x.list_id !== id) }));
    },
    setMembers(id, members) {
      if (!cloud) return;
      void supabase!.from("hub_lists").update({ members }).eq("id", id).then(({ error }) => fail(error));
      setLists((l) => l.map((x) => (x.id === id ? { ...x, members } : x)));
    },
    addItem(listId, raw) {
      const { text, qty } = parseItem(raw);
      if (!text) return;
      remember(text);
      const row: ShopItem = { id: crypto.randomUUID(), list_id: listId, text, qty, category: guessCategory(text), done: false, added_by: me, created_at: nowIso() };
      setItems((i) => [...i, row]);
      if (cloud) void supabase!.from("hub_list_items").insert(row).then(({ error }) => fail(error));
      else setLocal((_, i) => ({ items: [...i, row] }));
    },
    toggleItem(it) {
      const done = !it.done;
      setItems((i) => i.map((x) => (x.id === it.id ? { ...x, done } : x)));
      if (cloud) void supabase!.from("hub_list_items").update({ done }).eq("id", it.id).then(({ error }) => fail(error));
      else setLocal((_, i) => ({ items: i.map((x) => (x.id === it.id ? { ...x, done } : x)) }));
    },
    editItem(it, patch) {
      setItems((i) => i.map((x) => (x.id === it.id ? { ...x, ...patch } : x)));
      if (cloud) void supabase!.from("hub_list_items").update(patch).eq("id", it.id).then(({ error }) => fail(error));
      else setLocal((_, i) => ({ items: i.map((x) => (x.id === it.id ? { ...x, ...patch } : x)) }));
    },
    removeItem(id) {
      setItems((i) => i.filter((x) => x.id !== id));
      if (cloud) void supabase!.from("hub_list_items").delete().eq("id", id).then(({ error }) => fail(error));
      else setLocal((_, i) => ({ items: i.filter((x) => x.id !== id) }));
    },
    clearDone(listId) {
      setItems((i) => i.filter((x) => !(x.list_id === listId && x.done)));
      if (cloud) void supabase!.from("hub_list_items").delete().eq("list_id", listId).eq("done", true).then(({ error }) => fail(error));
      else setLocal((_, i) => ({ items: i.filter((x) => !(x.list_id === listId && x.done)) }));
    },
  };

  const frequent = useMemo(() => Object.entries(state.shopping.frequent).sort((a, b) => b[1] - a[1]), [state.shopping.frequent]);

  return {
    cloud,
    loading: cloud && loading,
    error,
    uid,
    lists: cloud ? lists : local.lists,
    items: cloud ? items : local.items,
    frequent,
    ...api,
  };
}
