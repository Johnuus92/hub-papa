import path from "node:path";
import type { NextConfig } from "next";

/**
 * App per iPhone dell'hub. È un progetto a sé (cartella mobile/, deploy separato su Vercel):
 * interfaccia propria, mentre dati (Supabase) e logica (../src/lib) sono quelli dell'app web,
 * così le funzioni restano identiche. Le API (/api/*) sono quelle dell'app web, raggiunte
 * passando dal server di questa app: niente CORS e nessuna modifica all'app web.
 */
const WEB = (process.env.HUB_WEB_URL || "https://hub-papa.vercel.app").replace(/\/$/, "");

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname, ".."),
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        { source: "/api/:path*", destination: `${WEB}/api/:path*` },
        { source: "/pieces/:path*", destination: `${WEB}/pieces/:path*` },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] }];
  },
};

export default nextConfig;
