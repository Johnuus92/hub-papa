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
