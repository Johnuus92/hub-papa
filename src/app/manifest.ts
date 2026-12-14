import type { MetadataRoute } from "next";

/** Rende l'hub installabile come app (Safari › Aggiungi al Dock, Chrome/Edge › Installa). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hub personale",
    short_name: "Hub",
    description: "Finanza, notizie, sport, media e strumenti in un posto solo",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#131315",
    theme_color: "#131315",
    lang: "it",
    icons: [
      { src: "/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
