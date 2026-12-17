"use client";

import { useState } from "react";
import { Check, Languages, Plus, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";
import { newId } from "@/lib/defaults";
import { getJson } from "@/lib/fetcher";
import { NEWS_CATALOG } from "@/lib/news-catalog";
import { useCatalog } from "@/components/news/NewsCatalog";
import Screen from "@m/ui/Screen";
import { Row, SearchField, Section, SelectRow, Spinnerless, Switch } from "@m/ui/kit";
import { SwipeRow, prompt, toast } from "@m/ui/overlays";

/** Le mie fonti: giornali scelti (traduzione sì/no), catalogo da spuntare, siti aggiunti a mano. */
export default function Sources() {
  const { state, update } = useHub();
  const { isOn, toggle, busy, failed } = useCatalog();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const needle = q.trim().toLowerCase();
  const groups = NEWS_CATALOG.map((g) => ({ ...g, feeds: g.feeds.filter((c) => !needle || c.name.toLowerCase().includes(needle) || c.site.includes(needle)) })).filter((g) => g.feeds.length);
  const patch = (id: string, p: Partial<(typeof state.news.sources)[number]>) => update((s) => ({ ...s, news: { ...s.news, sources: s.news.sources.map((x) => (x.id === id ? { ...x, ...p } : x)) } }));
  const remove = (id: string) => update((s) => ({ ...s, news: { ...s.news, sources: s.news.sources.filter((x) => x.id !== id) } }));

  async function addSite() {
    const url = (await prompt({ title: "Aggiungi un sito", message: "Basta l'indirizzo del sito: il feed lo trovo io.", placeholder: "es. ilsole24ore.com" }))?.trim();
    if (!url) return;
    setAdding(true);
    try {
      const d = await getJson<{ feedUrl: string; title: string; siteUrl: string }>(`/api/discover?url=${encodeURIComponent(url)}`);
      if (state.news.sources.some((s) => s.feedUrl === d.feedUrl)) toast("Questa fonte c'è già");
      else {
        update((s) => ({ ...s, news: { ...s.news, sources: [...s.news.sources, { id: newId(), title: d.title, feedUrl: d.feedUrl, siteUrl: d.siteUrl, translate: true }] } }));
        toast(`Aggiunta: ${d.title}`, Check);
      }
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setAdding(false);
    }
  }

  return (
    <Screen title="Le mie fonti" header={<SearchField value={q} onChange={setQ} placeholder="Cerca un giornale" />}>
      {!needle && (
        <>
          <Section header="Le tue fonti" footer="Scorri a sinistra per togliere una fonte. «Traduci» mette in italiano le notizie in altre lingue.">
            {state.news.sources.map((s) => (
              <SwipeRow key={s.id} right={[{ label: "Togli", color: "var(--ios-red)", icon: Trash2, onPress: () => remove(s.id) }]}>
                <div className="row">
                  <input className="ios-field min-w-0 flex-1" value={s.title} onChange={(e) => patch(s.id, { title: e.target.value })} aria-label="Nome fonte" />
                  <Languages size={17} className="shrink-0 text-ios-label2" aria-hidden />
                  <Switch checked={s.translate} onChange={(v) => patch(s.id, { translate: v })} label={`Traduci ${s.title}`} />
                </div>
              </SwipeRow>
            ))}
            <div className="row-wrap">
              <Row title={adding ? "Cerco il feed…" : "Aggiungi un altro sito"} tint icon={Plus} iconBg="var(--ios-tint)" onPress={() => void addSite()} disabled={adding} />
            </div>
          </Section>
          <Section>
            <SelectRow<string>
              label="Aggiorna da sole ogni"
              value={String(state.settings.newsRefreshMin || 5)}
              onChange={(v) => update((s) => ({ ...s, settings: { ...s.settings, newsRefreshMin: Number(v) } }))}
              options={[2, 5, 10, 15, 30].map((m) => ({ value: String(m), label: `${m} minuti` }))}
            />
          </Section>
        </>
      )}
      {groups.map((g) => (
        <Section key={g.id} header={g.label}>
          {g.feeds.map((c) => (
            <Row
              key={c.feed}
              title={c.name}
              subtitle={failed[c.feed] ? "Non risponde, riprova più tardi" : c.en ? `${c.site} · in inglese, tradotto` : c.site}
              onPress={() => void toggle(c)}
              trailing={busy[c.feed] ? <Spinnerless /> : isOn(c) ? <Check size={22} className="text-tint" strokeWidth={2.6} /> : null}
            />
          ))}
        </Section>
      ))}
    </Screen>
  );
}
