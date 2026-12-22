"use client";

import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";
import { Loading } from "@m/ui/kit";

type S = LazyExoticComponent<ComponentType<{ route: Route }>>;

/** Schermate dell'app: stesso indirizzo dell'app web, interfaccia propria per iPhone. Caricate solo quando servono. */
const SCREENS: Record<string, S> = {
  "/": lazy(() => import("./today/Today")),
  "/altro": lazy(() => import("./More")),
  "/cerca": lazy(() => import("./search/QuickSearch")),
  "/calendario": lazy(() => import("./calendar/Calendar")),
  "/calendario/evento": lazy(() => import("./calendar/EventDetail")),
  "/attivita": lazy(() => import("./tasks/Tasks")),
  "/attivita/dettaglio": lazy(() => import("./tasks/TaskDetail")),
  "/abitudini": lazy(() => import("./habits/Habits")),
  "/andamento": lazy(() => import("./insights/Insights")),
  "/salute": lazy(() => import("./health/Health")),
  "/note": lazy(() => import("./notes/Notes")),
  "/note/nota": lazy(() => import("./notes/NoteEditor")),
  "/spesa": lazy(() => import("./shopping/Shopping")),
  "/spedizioni": lazy(() => import("./parcels/Parcels")),
  "/notifiche": lazy(() => import("./notifications/Notifications")),
  "/lavoro": lazy(() => import("./job/Job")),
  "/borsa": lazy(() => import("./markets/Markets")),
  "/borsa/titolo": lazy(() => import("./markets/Symbol")),
  "/portafogli": lazy(() => import("./portfolio/Portfolios")),
  "/portafogli/titolo": lazy(() => import("./portfolio/AssetDetail")),
  "/budget": lazy(() => import("./budget/Budget")),
  "/notizie": lazy(() => import("./news/News")),
  "/notizie/leggi": lazy(() => import("./news/Reader")),
  "/notizie/fonti": lazy(() => import("./news/Sources")),
  "/sport": lazy(() => import("./sport/Sport")),
  "/sport/partita": lazy(() => import("./sport/Match")),
  "/sport/squadra": lazy(() => import("./sport/Team")),
  "/sport/competizione": lazy(() => import("./sport/Competition")),
  "/sport/giocatore": lazy(() => import("./sport/Player")),
  "/sport/stadio": lazy(() => import("./sport/Stadium")),
  "/sport/impostazioni": lazy(() => import("./sport/Settings")),
  "/posta": lazy(() => import("./mail/Mail")),
  "/video": lazy(() => import("./media/Videos")),
  "/media": lazy(() => import("./media/Videos")),
  "/ascolta": lazy(() => import("./media/Listen")),
  "/radio": lazy(() => import("./radio/Radio")),
  "/giochi": lazy(() => import("./games/Games")),
  "/giochi/parola": lazy(() => import("./games/Play")),
  "/giochi/sudoku": lazy(() => import("./games/Play")),
  "/giochi/cruciverba": lazy(() => import("./games/Play")),
  "/giochi/dove": lazy(() => import("./games/Play")),
  "/giochi/foto": lazy(() => import("./games/Play")),
  "/giochi/canzone": lazy(() => import("./games/Play")),
  "/giochi/scacchi": lazy(() => import("./games/Chess")),
  "/chat": lazy(() => import("./chat/Chat")),
  "/chat/stanza": lazy(() => import("./chat/Room")),
  "/pagine": lazy(() => import("./pages/Pages")),
  "/pagine/pagina": lazy(() => import("./pages/PageDoc")),
  "/strumenti/calcolatrice": lazy(() => import("./tools/Calculator")),
  "/strumenti/timer": lazy(() => import("./tools/Timer")),
  "/impostazioni": lazy(() => import("./settings/Settings")),
  "/impostazioni/sezione": lazy(() => import("./settings/SettingsSection")),
  "/profilo": lazy(() => import("./settings/Profile")),
};

/** Indirizzi dell'app web che aprono un dettaglio con un parametro (es. /attivita?id=…). */
function resolve(r: Route): string {
  const q = r.query;
  if (r.path === "/calendario" && q.evento) return "/calendario/evento";
  if (r.path === "/attivita" && q.id) return "/attivita/dettaglio";
  if (r.path === "/note" && q.id) return "/note/nota";
  if (r.path === "/sport" && q.vista === "impostazioni") return "/sport/impostazioni";
  if (r.path === "/pagine" && q.id) return "/pagine/pagina";
  return r.path;
}

export function renderScreen(route: Route) {
  const S = SCREENS[resolve(route)];
  if (!S) return <Missing route={route} />;
  return (
    <Suspense fallback={<Placeholder />}>
      <S route={route} />
    </Suspense>
  );
}

function Placeholder() {
  return (
    <Screen title="">
      <Loading text="" />
    </Screen>
  );
}

function Missing({ route }: { route: Route }) {
  return (
    <Screen title="Non disponibile">
      <div className="px-8 py-16 text-center text-ios-label2">
        Questa pagina ({route.path}) per ora si apre solo dal computer.
      </div>
    </Screen>
  );
}
