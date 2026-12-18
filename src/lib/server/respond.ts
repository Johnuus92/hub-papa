import "server-only";

import { Unauthorized } from "./auth";

export function fail(err: unknown, status = 400) {
  if (err instanceof Unauthorized) return Response.json({ error: err.message }, { status: 401 });
  if (err instanceof Error && err.name === "NotLinked") return Response.json({ error: err.message, notLinked: true }, { status: 409 });
  if (err instanceof Error && err.name === "GoogleBusy")
    return Response.json({ error: err.message, busy: true }, { status: 429, headers: { "Retry-After": String((err as { retryAfter?: number }).retryAfter ?? 60) } });
  const msg = err instanceof Error ? err.message : "Errore imprevisto";
  return Response.json({ error: msg }, { status });
}

export function param(req: Request, name: string, max = 2000): string {
  const v = new URL(req.url).searchParams.get(name)?.trim() ?? "";
  if (!v) throw new Error(`Parametro mancante: ${name}`);
  if (v.length > max) throw new Error(`Parametro troppo lungo: ${name}`);
  return v;
}
