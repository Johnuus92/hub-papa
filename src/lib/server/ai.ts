import "server-only";

/**
 * IA gratuita facoltativa: Groq (piano free, nessuna carta richiesta).
 * Chiave da console.groq.com, variabile GROQ_API_KEY. Senza chiave l'hub usa un riassunto a regole.
 */
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

export const aiAvailable = () => !!process.env.GROQ_API_KEY;

export async function chat(system: string, user: string, maxTokens = 400, json = false): Promise<string> {
  const text = await ask(system, user, maxTokens, json);
  if (text) return text;
  // i modelli che «ragionano» (gpt-oss) possono finire i token prima di scrivere: si riprova con più spazio
  return ask(system, user, maxTokens * 3, json);
}

async function ask(system: string, user: string, maxTokens: number, json: boolean): Promise<string> {
  const reasoning = /gpt-oss/i.test(MODEL);
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.4,
      // il ragionamento conta nei token: si tiene basso e si lascia margine alla risposta
      max_tokens: reasoning ? maxTokens + 1200 : maxTokens,
      ...(reasoning ? { reasoning_effort: "low", include_reasoning: false } : {}),
      ...(json ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (r.status === 429) throw new Error("Limite gratuito dell'IA raggiunto per ora, riprova più tardi.");
  if (!r.ok) throw new Error(`IA non disponibile (${r.status})`);
  const d = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  return (d.choices?.[0]?.message?.content ?? "").trim();
}

/** Modello che vede le immagini (gratuito su Groq). */
const VISION_MODEL = process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b";

export interface ClueScore {
  voto: number; // 0-10: quanti indizi utili per capire luogo ed epoca
  rivela: boolean; // nella foto c'è scritto l'anno o il nome del luogo in modo evidente
  titolo?: string; // titolo breve in italiano (se richiesto)
}

/**
 * Dà un voto agli indizi di una foto storica per il gioco «Dove e quando»:
 * auto, insegne, vestiti, architettura, monumenti, paesaggio. Bassi i ritratti, i primi piani, gli interni anonimi.
 */
export async function scoreClues(imageUrl: string, title: string): Promise<ClueScore | null> {
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: VISION_MODEL,
      temperature: 0.2,
      max_tokens: 300,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text:
                "Sei il curatore di un gioco in cui si guarda una foto storica e si indovina DOVE e IN CHE ANNO è stata scattata. " +
                `Didascalia d'archivio (il giocatore NON la vede): «${title.slice(0, 300)}». ` +
                "Valuta la foto e rispondi solo in JSON: " +
                '{"voto": 0-10, "rivela": true/false, "titolo": "titolo breve in italiano, max 12 parole"}. ' +
                "voto alto (7-10) se ci sono indizi visibili e interessanti per capire luogo ed epoca: strade, edifici e architettura tipica, monumenti noti, veicoli, insegne, vestiti, eventi riconoscibili, paesaggio caratteristico; meglio se è un momento storico noto. " +
                "voto basso (0-3) per ritratti posati, primi piani, interni anonimi, documenti, foto sfocate o quasi vuote, campi o mari senza riferimenti. " +
                "rivela = true se nella foto si legge chiaramente l'anno o il nome della città.",
            },
            { type: "image_url", image_url: { url: imageUrl } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) return null;
  const d = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  try {
    const j = JSON.parse(d.choices?.[0]?.message?.content ?? "{}") as Partial<ClueScore>;
    const voto = Number(j.voto);
    if (!Number.isFinite(voto)) return null;
    return { voto: Math.max(0, Math.min(10, voto)), rivela: !!j.rivela, ...(typeof j.titolo === "string" && j.titolo.trim() ? { titolo: j.titolo.trim().slice(0, 120) } : {}) };
  } catch {
    return null;
  }
}
