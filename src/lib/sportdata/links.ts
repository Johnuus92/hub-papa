const q = (id: string) => encodeURIComponent(id);
export const matchHref = (id: string) => `/sport/partita?id=${q(id)}`;
export const teamHref = (id: string) => `/sport/squadra?id=${q(id)}`;
export const compHref = (id: string) => `/sport/competizione?id=${q(id)}`;
export const playerHref = (id: string) => `/sport/giocatore?id=${q(id)}`;
/** Un id è navigabile se ha la fonte davanti (s:… o e:…:…). */
export const linkable = (id?: string) => !!id && /^(s:\d+|e:[a-z0-9._]+:\d+)$/.test(id);

/** Link alla pagina di uno stadio. */
export function stadiumHref(v: { name: string; city?: string; capacity?: number; photo?: string; indoor?: boolean }, sport?: string) {
  const q = new URLSearchParams({ n: v.name });
  if (v.city) q.set("c", v.city);
  if (sport) q.set("s", sport);
  if (v.capacity) q.set("cap", String(v.capacity));
  if (v.photo) q.set("img", v.photo);
  if (v.indoor) q.set("in", "1");
  return `/sport/stadio?${q}`;
}
