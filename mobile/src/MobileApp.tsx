"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { LayoutGrid } from "lucide-react";
import { HubProvider, useHub } from "@/lib/store";
import { PlayerProvider } from "@/lib/player";
import { NAV } from "@/lib/nav";
import { bumpUsage } from "@/lib/usage";
import { NavigatorProvider, useNav } from "@m/nav/Navigator";
import Stack from "@m/nav/Stack";
import { loadTabs, sectionOf } from "@m/nav/routes";
import { renderScreen } from "@m/screens/registry";
import { OverlayHost } from "@m/ui/overlays";
import { Badge } from "@m/ui/kit";
import Login from "@m/screens/Login";
import Watchers from "@m/system/Watchers";
import MiniPlayer from "@m/system/MiniPlayer";
import Banner from "@m/system/Banner";
import Welcome from "@m/system/Welcome";
import { useBadges } from "@m/system/badges";
import { applySkin } from "@/lib/themes";
import { registerSW, silenceLocalNotifications } from "@m/system/push";

const FONT = { normale: "17px", grande: "19px", "molto-grande": "21px" } as const;
const ALL_ITEMS = NAV.flatMap((g) => g.items);

silenceLocalNotifications();

export default function MobileApp() {
  return (
    <HubProvider>
      <PlayerProvider>
        <Suspense fallback={null}>
          <Root />
        </Suspense>
      </PlayerProvider>
    </HubProvider>
  );
}

/** Le schede scelte possono cambiare da Impostazioni: evento per avvisare la barra. */
export const TABS_EVENT = "hub-m:schede";

function Root() {
  const { state, authStatus, ready } = useHub();
  const [tabs, setTabs] = useState<string[]>(["/", "/calendario", "/attivita", "/notizie"]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferenza salvata su questo telefono
    setTabs(loadTabs());
    const on = () => setTabs(loadTabs());
    window.addEventListener(TABS_EVENT, on);
    return () => window.removeEventListener(TABS_EVENT, on);
  }, []);

  // tema e dimensione del testo: le stesse impostazioni dell'app web
  useEffect(() => {
    const root = document.documentElement;
    // tema a colori: si applica il colore principale (sui temi scuri quello d'accento, che regge il testo bianco)
    applySkin(root, state.settings.skin, state.settings.theme, (s) => ({ "--ios-tint": s.mode === "chiaro" ? s.vars.primary : s.vars.accent }));
    root.style.fontSize = FONT[state.settings.fontScale] ?? FONT.normale;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", state.settings.theme === "scuro" ? "#000000" : "#f2f2f7");
  }, [state.settings.theme, state.settings.skin, state.settings.fontScale]);

  // service worker: serve alle notifiche push (anche ad app chiusa)
  useEffect(() => registerSW(), []);

  if (authStatus === "verifica") return <Splash />;
  if (authStatus === "ospite") return <Login />;
  if (!ready) return <Splash />;

  return (
    <NavigatorProvider tabs={tabs}>
      <Shell tabs={tabs} />
      <Watchers />
      <MiniPlayer />
      <Banner />
      <OverlayHost />
      {!state.settings.onboarded && <Welcome />}
    </NavigatorProvider>
  );
}

function Splash() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-ios-bg">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={84} height={84} className="rounded-[20px] anim-fade" />
    </div>
  );
}

function Shell({ tabs }: { tabs: string[] }) {
  const nav = useNav();
  const { update, ready } = useHub();
  const all = [...tabs, "/altro"];
  const top = nav.state.stacks[nav.state.tab]?.at(-1);

  // impara quali sezioni si usano di più (per il riassunto di Oggi), come l'app web
  useEffect(() => {
    if (!ready || !top) return;
    const sec = sectionOf(top.path).slice(1) || "oggi";
    if (sec === "altro") return;
    update((s) => ({ ...s, usage: bumpUsage(s.usage, sec) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta per schermata
  }, [top?.key]);

  return (
    <div id="app" className="fixed inset-0 overflow-hidden bg-ios-bg">
      {all.map((t) =>
        nav.state.stacks[t] && (t === nav.state.tab || visited.has(t)) ? (
          <Stack key={t} tab={t} routes={nav.state.stacks[t]} active={t === nav.state.tab} render={renderScreen} />
        ) : null,
      )}
      <TabBar tabs={tabs} />
      <Visit tab={nav.state.tab} />
    </div>
  );
}

// le schede già aperte restano montate (scorrimento e stato conservati)
const visited = new Set<string>();
function Visit({ tab }: { tab: string }) {
  visited.add(tab);
  return null;
}

function TabBar({ tabs }: { tabs: string[] }) {
  const nav = useNav();
  const badges = useBadges();
  const press = useCallback(
    (t: string) => {
      if (nav.state.tab === t) {
        // toccare la scheda attiva: torna alla prima schermata, poi in cima
        const stack = nav.state.stacks[t];
        if (stack.length > 1) nav.popToRoot(t);
        else nav.scrollTop(stack[0].key);
      } else nav.switchTab(t);
    },
    [nav],
  );
  const items = [
    ...tabs.map((t) => {
      const it = ALL_ITEMS.find((i) => i.href === t);
      return { id: t, label: it?.label === "Lista della spesa" ? "Spesa" : it?.label === "Giochi del giorno" ? "Giochi" : (it?.label ?? t), Icon: it?.Icon ?? LayoutGrid, badge: t === "/notifiche" ? badges.notifiche : t === "/chat" ? badges.chat : t === "/spesa" ? badges.spesa : 0 };
    }),
    { id: "/altro", label: "Altro", Icon: LayoutGrid, badge: badges.altro },
  ];
  return (
    <nav className="tabbar flex" aria-label="Sezioni principali">
      {items.map(({ id, label, Icon, badge }) => {
        const on = nav.state.tab === id;
        return (
          <button key={id} onClick={() => press(id)} className={`relative flex flex-1 flex-col items-center pt-[7px] ${on ? "text-tint" : "text-ios-gray"}`} aria-current={on ? "page" : undefined}>
            <Icon size={25} strokeWidth={on ? 2.3 : 1.9} />
            <span className="mt-[3px] text-[10px] font-medium leading-none tracking-normal">{label}</span>
            {badge > 0 && (
              <span className="absolute left-1/2 top-[3px] ml-[6px]">
                <Badge n={badge} />
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
