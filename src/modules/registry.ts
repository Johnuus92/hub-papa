import type { ComponentType } from "react";
import { Bell, BriefcaseBusiness, ChartLine, CloudSun, Dices, Flame, ListChecks, Mail, Newspaper, NotebookPen, SquarePlay, Star, Trophy, Wallet, type LucideIcon } from "lucide-react";
import type { HubState, ModuleSize } from "@/lib/types";
import LinkRapidi from "./LinkRapidi";
import Promemoria from "./Promemoria";
import Note from "./Note";
import BudgetMese from "./BudgetMese";
import UltimeNotizie from "./UltimeNotizie";
import Novita from "./Novita";
import Mercati from "./Mercati";
import Portafogli from "./Portafogli";
import Meteo from "./Meteo";
import Scadenze from "./Scadenze";
import Posta from "./Posta";
import Giochi from "./Giochi";
import Squadre from "./Squadre";
import Abitudini from "./Abitudini";

export interface ModuleDef {
  title: string;
  description: string;
  icon: LucideIcon;
  defaultSize: ModuleSize;
  Component: ComponentType;
  /** Vuoto finché la persona non aggiunge qualcosa: in home si riduce a un invito «aggiungi». */
  isEmpty?: (s: HubState) => boolean;
}

/**
 * Registro dei moduli dell'hub.
 * Per aggiungere un modulo: crea il componente in src/modules e aggiungilo qui.
 * Comparirà automaticamente (nascosto) in "Personalizza".
 */
export const MODULES: Record<string, ModuleDef> = {
  link: {
    title: "Siti preferiti",
    description: "Link rapidi modificabili",
    icon: Star,
    defaultSize: "grande",
    Component: LinkRapidi,
    isEmpty: (s) => s.links.length === 0,
  },
  meteo: {
    title: "Meteo",
    description: "Tempo attuale e previsioni dei prossimi giorni",
    icon: CloudSun,
    defaultSize: "grande",
    Component: Meteo,
    isEmpty: (s) => !s.settings.weatherCity,
  },
  abitudini: {
    title: "Abitudini",
    description: "Le abitudini di oggi da spuntare, con i giorni di fila",
    icon: Flame,
    defaultSize: "piccolo",
    Component: Abitudini,
    isEmpty: (s) => !s.work.tasks.some((t) => t.habit && !t.archived),
  },
  mercati: {
    title: "Mercati",
    description: "Borse aperte e chiuse e prezzi in scorrimento dei titoli che segui",
    icon: ChartLine,
    defaultSize: "grande",
    Component: Mercati,
  },
  squadre: {
    title: "Le mie squadre",
    description: "Ultimo risultato e prossima partita delle squadre con la stella",
    icon: Trophy,
    defaultSize: "grande",
    Component: Squadre,
    isEmpty: (s) => !(s.sport.favs ?? []).some((f) => f.kind === "team") && s.sport.teams.length === 0,
  },
  notizie: {
    title: "Notizie per te",
    description: "Le notizie dei tuoi siti, tradotte e ordinate per interesse",
    icon: Newspaper,
    defaultSize: "grande",
    Component: UltimeNotizie,
    isEmpty: (s) => s.news.sources.length === 0,
  },
  novita: {
    title: "Video, podcast e radio",
    description: "Ultime uscite dei canali e podcast che segui e le tue radio in diretta",
    icon: SquarePlay,
    defaultSize: "grande",
    Component: Novita,
    isEmpty: (s) => s.media.channels.length + s.media.podcasts.length + s.media.spotify.length + s.radio.favs.length === 0,
  },
  scadenze: {
    title: "Prossime scadenze",
    description: "Pagamenti, incassi, cedole e promemoria in arrivo",
    icon: Bell,
    defaultSize: "piccolo",
    Component: Scadenze,
  },
  posta: {
    title: "Posta",
    description: "Ultimi messaggi Gmail e quanti sono da leggere",
    icon: Mail,
    defaultSize: "piccolo",
    Component: Posta,
  },
  promemoria: {
    title: "Attività di oggi",
    description: "Cose da fare oggi e scadute, con inserimento veloce",
    icon: ListChecks,
    defaultSize: "piccolo",
    Component: Promemoria,
  },
  portafogli: {
    title: "I miei portafogli",
    description: "Valore, guadagno e variazione di oggi",
    icon: BriefcaseBusiness,
    defaultSize: "piccolo",
    Component: Portafogli,
    isEmpty: (s) => s.portfolios.portfolios.length === 0,
  },
  budget: {
    title: "Budget del mese",
    description: "Entrate, spese e saldo del mese in corso",
    icon: Wallet,
    defaultSize: "piccolo",
    Component: BudgetMese,
    isEmpty: (s) => s.budget.transactions.length === 0,
  },
  note: {
    title: "Note",
    description: "Note fissate e modificate di recente",
    icon: NotebookPen,
    defaultSize: "piccolo",
    Component: Note,
    isEmpty: (s) => s.work.notes.length === 0,
  },
  giochi: {
    title: "Giochi di oggi",
    description: "Parola del giorno, sudoku, cruciverba, foto e canzone, con i punti",
    icon: Dices,
    defaultSize: "piccolo",
    Component: Giochi,
  },
};
