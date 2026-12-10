# IA gratuita per «La tua giornata»

La pagina **Oggi** scrive ogni mattina un breve riassunto della giornata.
Senza configurare nulla l'hub lo compone da solo con regole semplici.
Se vuoi che lo scriva un'intelligenza artificiale, puoi usare **Groq**, che ha un piano gratuito senza carta di credito.

## Attivazione (5 minuti)

1. Vai su https://console.groq.com e accedi (anche con Google).
2. Apri **API Keys › Create API Key**, dai un nome (es. "hub") e copia la chiave (inizia con `gsk_`).
3. Su Vercel: progetto **hub-papa › Settings › Environment Variables** e aggiungi
   - `GROQ_API_KEY` = la chiave copiata
4. **Deployments › ⋯ › Redeploy** sull'ultima versione.

Fatto: nella pagina Oggi compare «Riassunto scritto dall'IA» e il pulsante ↻ per rifarlo.

## Quanto si usa

- Il riassunto viene chiesto **una volta al giorno** in automatico; poi solo quando premi ↻.
- Il piano gratuito di Groq (modello `openai/gpt-oss-120b`) permette circa 1.000 richieste al giorno: ne usiamo poche.
- Si può cambiare modello con la variabile facoltativa `GROQ_MODEL` (es. `llama-3.3-70b-versatile`).

## Privacy

All'IA vengono mandati solo i titoli e gli orari degli impegni del giorno scelto, le attività e quelle in ritardo.
Niente posta, conti, portafogli o budget.
