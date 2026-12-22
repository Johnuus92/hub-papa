"use client";

import { Calculator, FileText, Search, Settings, Timer, UserRound } from "lucide-react";
import Screen from "@m/ui/Screen";
import { Badge, BarButton, Row, Section } from "@m/ui/kit";
import { useHub } from "@/lib/store";
import { NAV, visibleNav } from "@/lib/nav";
import { useNav } from "@m/nav/Navigator";
import { useBadges } from "@m/system/badges";
import { hasNews } from "@/lib/tour";

/** Colori delle icone, come nell'app Impostazioni di iOS. */
export const SECTION_COLOR: Record<string, string> = {
  "/": "#ff9500",
  "/calendario": "#ff3b30",
  "/attivita": "#007aff",
  "/abitudini": "#ff9500",
  "/andamento": "#5856d6",
  "/salute": "#ff2d55",
  "/note": "#ffcc00",
  "/spesa": "#34c759",
  "/spedizioni": "#a2845e",
  "/notifiche": "#ff3b30",
  "/lavoro": "#30b0c7",
  "/borsa": "#5856d6",
  "/portafogli": "#007aff",
  "/budget": "#34c759",
  "/notizie": "#ff9500",
  "/sport": "#34c759",
  "/posta": "#007aff",
  "/video": "#ff3b30",
  "/ascolta": "#af52de",
  "/radio": "#ff2d55",
  "/giochi": "#5856d6",
  "/chat": "#34c759",
  "/pagine": "#8e8e93",
};

/** «Altro»: tutte le sezioni del menu dell'app web, raggruppate allo stesso modo. */
export default function More() {
  const { state, session } = useHub();
  const nav = useNav();
  const badges = useBadges();
  const groups = visibleNav(NAV, state);
  const name = (session?.user?.user_metadata?.full_name as string | undefined) || state.settings.userName || "Il mio profilo";
  const avatar = state.settings.avatar || (session?.user?.user_metadata?.avatar_url as string | undefined);

  return (
    <Screen title="Altro" large right={<BarButton icon={Search} label="Cerca o crea" onPress={() => nav.push("/cerca")} />}>
      <Section>
        <Row
          leading={
            avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="h-[58px] w-[58px] rounded-full object-cover" />
            ) : (
              <span className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-ios-gray text-white">
                <UserRound size={34} />
              </span>
            )
          }
          title={<span className="t-title3 font-normal">{name}</span>}
          subtitle={session?.user?.email ?? "Profilo, accesso e sincronizzazione"}
          chevron
          onPress={() => nav.push("/profilo")}
          className="!py-2.5"
        />
      </Section>

      {groups.map((g, gi) => (
        <Section key={gi} header={g.title}>
          {g.items.map(({ href, label, Icon, emoji, badge }) => (
            <Row
              key={href}
              leading={
                emoji ? (
                  <span className="row-icon bg-ios-fill text-lg">{emoji}</span>
                ) : (
                  <span className="row-icon" style={{ background: SECTION_COLOR[href.split("?")[0]] ?? "#8e8e93" }}>
                    <Icon size={18} strokeWidth={2.2} />
                  </span>
                )
              }
              title={label}
              trailing={
                <>
                  {hasNews(href, state) && <span className="h-2 w-2 rounded-full bg-ios-blue" aria-label="Novità" />}
                  {badge && <Badge n={badge === "chat" ? badges.chat : badge === "spesa" ? badges.spesa : badges.notifiche} />}
                </>
              }
              chevron
              onPress={() => nav.push(href)}
            />
          ))}
        </Section>
      ))}

      <Section header="Strumenti">
        <Row icon={Calculator} iconBg="#ff9500" title="Calcolatrice" chevron onPress={() => nav.push("/strumenti/calcolatrice")} />
        <Row icon={Timer} iconBg="#ff3b30" title="Timer e pomodoro" chevron onPress={() => nav.push("/strumenti/timer")} />
        <Row icon={FileText} iconBg="#8e8e93" title="Pagine personali" chevron onPress={() => nav.push("/pagine")} />
      </Section>
      <Section>
        <Row icon={Settings} iconBg="#8e8e93" title="Impostazioni" chevron onPress={() => nav.push("/impostazioni")} />
      </Section>
    </Screen>
  );
}
