import "server-only";

const KEY = process.env.DEEPL_API_KEY;
const ENDPOINT = KEY?.endsWith(":fx") ? "https://api-free.deepl.com/v2/translate" : "https://api.deepl.com/v2/translate";

const cache = new Map<string, string>();

export const translationAvailable = () => !!KEY;

/** Traduce in italiano; i testi già in italiano tornano invariati. */
export async function translateToItalian(texts: string[]): Promise<string[]> {
  if (!KEY) return texts;
  const todo = [...new Set(texts.filter((t) => t && !cache.has(t)))];
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `DeepL-Auth-Key ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: batch, target_lang: "IT" }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Servizio di traduzione: errore ${res.status}`);
    const data = (await res.json()) as { translations: { text: string; detected_source_language: string }[] };
    data.translations.forEach((t, j) => cache.set(batch[j], t.detected_source_language === "IT" ? batch[j] : t.text));
  }
  if (cache.size > 5000) {
    for (const k of [...cache.keys()].slice(0, 1000)) cache.delete(k);
  }
  return texts.map((t) => cache.get(t) ?? t);
}
