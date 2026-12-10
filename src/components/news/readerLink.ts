/** Indirizzo del lettore interno per un articolo. */
export const readerHref = (url: string, sourceId?: string) =>
  `/notizie/leggi?url=${encodeURIComponent(url)}${sourceId ? `&s=${encodeURIComponent(sourceId)}` : ""}`;
