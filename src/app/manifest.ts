import type { MetadataRoute } from "next";

/** Rende l'hub installabile come app (Safari › Aggiungi al Dock, Chrome/Edge › Installa). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Hub personale",
    short_name: "Hub",
    description: "Finanza, notizie, sport, media e strumenti in un posto solo",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#131315",
    theme_color: "#131315",
    lang: "it",
    // una finestra sola: se l'hub è già aperto, i collegamenti lo riusano
    launch_handler: { client_mode: ["focus-existing", "auto"] },
    // tasto destro sull'icona (barra delle applicazioni / Dock): scorciatoie
    shortcuts: [
      { name: "Oggi", url: "/", icons: [{ src: "/app-192.png", sizes: "192x192" }] },
      { name: "Calendario", url: "/calendario", icons: [{ src: "/app-192.png", sizes: "192x192" }] },
      { name: "Attività", url: "/attivita", icons: [{ src: "/app-192.png", sizes: "192x192" }] },
      { name: "Notizie", url: "/notizie", icons: [{ src: "/app-192.png", sizes: "192x192" }] },
      { name: "Sport", url: "/sport", icons: [{ src: "/app-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
