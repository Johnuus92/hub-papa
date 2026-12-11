const q = (id: string) => encodeURIComponent(id);
export const matchHref = (id: string) => `/sport/partita?id=${q(id)}`;
export const teamHref = (id: string) => `/sport/squadra?id=${q(id)}`;
export const compHref = (id: string) => `/sport/competizione?id=${q(id)}`;
export const playerHref = (id: string) => `/sport/giocatore?id=${q(id)}`;
/** Un id è navigabile se ha la fonte davanti (s:… o e:…:…). */
export const linkable = (id?: string) => !!id && /^(s:\d+|e:[a-z0-9._]+:\d+)$/.test(id);
