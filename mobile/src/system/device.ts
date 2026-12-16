/** Informazioni sul telefono. */
export function isStandalone() {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Apre un sito esterno: nell'app installata si apre sopra, con «Fine» per tornare. */
export function openExternal(url: string) {
  window.open(url, "_blank", "noopener");
}

/** Condivisione nativa iOS (foglio Condividi), con ripiego sulla copia. */
export async function share(data: { title?: string; text?: string; url?: string }) {
  if (navigator.share) {
    try {
      await navigator.share(data);
      return true;
    } catch {
      return false;
    }
  }
  await navigator.clipboard?.writeText([data.text, data.url].filter(Boolean).join(" "));
  return false;
}
