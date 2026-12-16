"use client";

import Parola from "@/components/games/Parola";
import Sudoku from "@/components/games/Sudoku";
import Cruciverba from "@/components/games/Cruciverba";
import DoveQuando from "@/components/games/DoveQuando";
import Canzone from "@/components/games/Canzone";
import type { Route } from "@m/nav/routes";
import Screen from "@m/ui/Screen";

const GAMES: Record<string, [string, () => React.ReactNode]> = {
  "/giochi/parola": ["Parola", () => <Parola />],
  "/giochi/sudoku": ["Sudoku", () => <Sudoku />],
  "/giochi/cruciverba": ["Cruciverba", () => <Cruciverba />],
  "/giochi/dove": ["Dove e quando", () => <DoveQuando />],
  "/giochi/foto": ["Dove e quando", () => <DoveQuando />],
  "/giochi/canzone": ["Canzone", () => <Canzone />],
};

/** Un gioco del giorno a tutta pagina. */
export default function Play({ route }: { route: Route }) {
  const [title, render] = GAMES[route.path] ?? GAMES["/giochi/parola"];
  return (
    <Screen title={title}>
      <div className="web-page reused game-m">{render()}</div>
    </Screen>
  );
}
