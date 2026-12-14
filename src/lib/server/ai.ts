import "server-only";

/**
 * IA gratuita facoltativa: Groq (piano free, nessuna carta richiesta).
 * Chiave da console.groq.com, variabile GROQ_API_KEY. Senza chiave l'hub usa un riassunto a regole.
 */
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

export const aiAvailable = () => !!process.env.GROQ_API_KEY;

export async function chat(system: string, user: string, maxTokens = 400, json = false): Promise<string> {
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.4,
      max_tokens: maxTokens,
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
