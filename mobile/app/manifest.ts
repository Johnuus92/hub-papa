import type { MetadataRoute } from "next";

/** Rende l'app installabile sull'iPhone (Safari › Condividi › Aggiungi alla schermata Home). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Hub personale",
    short_name: "Hub",
    description: "Agenda, notizie, finanza, sport e media in un posto solo",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f2f7",
    theme_color: "#f2f2f7",
    lang: "it",
    icons: [
      { src: "/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
