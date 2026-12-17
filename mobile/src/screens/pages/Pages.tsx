"use client";

import { useEffect, useState } from "react";
import { FileText, Sparkles, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { apiFetch } from "@/lib/apiFetch";
import { block, guessTemplate, newPage, TEMPLATES } from "@/lib/pages";
import type { CustomPage } from "@/lib/types";
import Screen from "@m/ui/Screen";
import { Empty, Row, Section } from "@m/ui/kit";
import { SwipeRow, toast } from "@m/ui/overlays";
import { useNav } from "@m/nav/Navigator";

/** Le mie pagine (stile Notion): descrivi cosa ti serve o parti da un modello. */
export default function Pages() {
  const { state, update } = useHub();
  const nav = useNav();
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => {
    fetch("/api/ai/giornata").then((r) => r.json()).then((d: { available?: boolean }) => setAi(!!d.available)).catch(() => setAi(false));
  }, []);
  const save = (p: CustomPage) => update((s) => ({ ...s, pages: { list: s.pages.list.some((x) => x.id === p.id) ? s.pages.list : [...s.pages.list, p] } }));
  const open = (p: CustomPage) => { save(p); nav.push(`/pagine?id=${p.id}`); };
  const create = async () => {
    const q = ask.trim();
    if (!q) return;
    setBusy(true);
    try {
      if (ai) {
        const r = await apiFetch("/api/ai/pagina", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: q }) });
        const d = (await r.json()) as { page?: Pick<CustomPage, "title" | "icon" | "blocks">; error?: string };
        if (d.page) { setAsk(""); return open(newPage(d.page)); }
      }
      const t = guessTemplate(q);
      setAsk("");
      if (t) return open(newPage(t.make()));
      open(newPage({ title: q.charAt(0).toUpperCase() + q.slice(1, 60), blocks: [block("testo"), block("tabella")] }));
    } finally { setBusy(false); }
  };
  const list = [...state.pages.list].sort((a, b) => b.updatedAt - a.updatedAt);
  const remove = (id: string) => { update((s) => ({ ...s, pages: { list: s.pages.list.filter((x) => x.id !== id) } })); toast("Pagina eliminata", Trash2); };
  return (
    <Screen title="Le mie pagine" large>
      <Section header="Descrivi cosa ti serve" footer={ai ? "L'IA gratuita prepara la pagina con le colonne giuste; poi la modifichi come vuoi." : "Scelgo il modello più vicino alla richiesta."}>
        <form className="row gap-3" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <Sparkles size={20} className="shrink-0 text-[#af52de]" />
          <input className="ios-field flex-1" enterKeyHint="go" placeholder="Es. la pressione ogni mattina" value={ask} onChange={(e) => setAsk(e.target.value)} />
          {ask.trim() && <button className="font-semibold text-tint" disabled={busy}>{busy ? "Creo…" : "Crea"}</button>}
        </form>
      </Section>
      <Section header="Pagine" footer={list.length ? "Scorri a sinistra per eliminare una pagina." : undefined}>
        {list.map((p) => (
          <SwipeRow key={p.id} right={[{ label: "Elimina", color: "var(--ios-red)", icon: Trash2, onPress: () => remove(p.id) }]}>
            <Row leading={<span className="w-8 text-center text-2xl">{p.icon}</span>} title={p.title || "Senza titolo"} subtitle={`${p.blocks.length} blocchi${p.inMenu ? " · nel menu" : ""}`} chevron onPress={() => nav.push(`/pagine?id=${p.id}`)} />
          </SwipeRow>
        ))}
        {!list.length && <div className="row-wrap"><Empty icon={FileText} title="Nessuna pagina" text="Un diario, una raccolta, una tabella di spese: crea quello che ti serve." /></div>}
      </Section>
      <Section header="Parti da un modello">
        <Row leading={<span className="w-8 text-center text-2xl">📄</span>} title="Pagina vuota" chevron onPress={() => open(newPage({ title: "", blocks: [block("testo")] }))} />
        {TEMPLATES.map((t) => { const m = t.make(); return <Row key={t.key} leading={<span className="w-8 text-center text-2xl">{m.icon}</span>} title={t.key} chevron onPress={() => open(newPage(t.make()))} />; })}
      </Section>
    </Screen>
  );
}
