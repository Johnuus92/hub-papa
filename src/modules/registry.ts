import type { ComponentType } from "react";
import type { ModuleSize } from "@/lib/types";
import LinkRapidi from "./LinkRapidi";
import Promemoria from "./Promemoria";
import Calcolatrice from "./Calcolatrice";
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

export interface ModuleDef {
  title: string;
  description: string;
  icon: string;
  defaultSize: ModuleSize;
  Component: ComponentType;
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
    icon: "⭐",
    defaultSize: "grande",
    Component: LinkRapidi,
  },
  meteo: {
    title: "Meteo",
    description: "Tempo attuale e previsioni dei prossimi giorni",
    icon: "🌤️",
    defaultSize: "grande",
    Component: Meteo,
  },
  mercati: {
    title: "Mercati",
    description: "Borse aperte e chiuse e prezzi in scorrimento dei titoli che segui",
    icon: "📈",
    defaultSize: "grande",
    Component: Mercati,
  },
  squadre: {
    title: "Le mie squadre",
    description: "Ultimo risultato e prossima partita delle squadre con la stella",
    icon: "⚽",
    defaultSize: "grande",
    Component: Squadre,
  },
  notizie: {
    title: "Notizie per te",
    description: "Le notizie dei tuoi siti, tradotte e ordinate per interesse",
    icon: "📰",
    defaultSize: "grande",
    Component: UltimeNotizie,
  },
  novita: {
    title: "Video, podcast e radio",
    description: "Ultime uscite dei canali e podcast che segui e le tue radio in diretta",
    icon: "🎬",
    defaultSize: "grande",
    Component: Novita,
  },
  scadenze: {
    title: "Prossime scadenze",
    description: "Pagamenti, incassi, cedole e promemoria in arrivo",
    icon: "🔔",
    defaultSize: "piccolo",
    Component: Scadenze,
  },
  posta: {
    title: "Posta",
    description: "Ultimi messaggi Gmail e quanti sono da leggere",
    icon: "✉️",
    defaultSize: "piccolo",
    Component: Posta,
  },
  promemoria: {
    title: "Attività di oggi",
    description: "Cose da fare oggi e scadute, con inserimento veloce",
    icon: "✅",
    defaultSize: "piccolo",
    Component: Promemoria,
  },
  calcolatrice: {
    title: "Calcolatrice",
    description: "Calcoli veloci e percentuali",
    icon: "🧮",
    defaultSize: "piccolo",
    Component: Calcolatrice,
  },
  portafogli: {
    title: "I miei portafogli",
    description: "Valore, guadagno e variazione di oggi",
    icon: "💼",
    defaultSize: "piccolo",
    Component: Portafogli,
  },
  budget: {
    title: "Budget del mese",
    description: "Entrate, spese e saldo del mese in corso",
    icon: "💶",
    defaultSize: "piccolo",
    Component: BudgetMese,
  },
  note: {
    title: "Note",
    description: "Note fissate e modificate di recente",
    icon: "📝",
    defaultSize: "piccolo",
    Component: Note,
  },
  giochi: {
    title: "Giochi di oggi",
    description: "Parola del giorno, sudoku, cruciverba, foto e canzone, con i punti",
    icon: "🎲",
    defaultSize: "piccolo",
    Component: Giochi,
  },
};
