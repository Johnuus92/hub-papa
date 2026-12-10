/**
 * Foto principale di una voce di it.wikipedia, tramite l'API «classica» (api.php, stabile e aperta ai browser con origin=*).
 * Si chiede una miniatura di 1280 px: Wikimedia serve bene solo le misure standard, le altre le rallenta o le rifiuta.
 */
export function photoQueryUrl(wiki: string) {
  const q = new URLSearchParams({
    action: "query",
    prop: "pageimages",
    piprop: "thumbnail|original",
    pithumbsize: "1280",
    titles: wiki,
    redirects: "1",
    format: "json",
    formatversion: "2",
    origin: "*",
  });
  return `https://it.wikipedia.org/w/api.php?${q}`;
}

interface Img {
  source: string;
  width: number;
}
export interface PhotoQuery {
  query?: { pages?: { thumbnail?: Img; original?: Img }[] };
}

export function photoUrl(d: PhotoQuery): string | null {
  const p = d.query?.pages?.[0];
  if (p?.thumbnail?.source) return p.thumbnail.source;
  const o = p?.original;
  if (o?.source && o.width <= 2000 && !/\.(tiff?|svg)$/i.test(o.source)) return o.source;
  return null;
}
