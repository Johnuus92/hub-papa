/** Reparti del supermercato, nell'ordine in cui di solito si incontrano. */
export const REPARTI = ["Frutta e verdura", "Pane e forno", "Carne e pesce", "Latticini e uova", "Dispensa", "Surgelati", "Bevande", "Casa e pulizia", "Igiene e salute", "Animali", "Altro"] as const;

const WORDS: [string, string[]][] = [
  ["Frutta e verdura", ["mel", "pera", "pere", "banan", "aranc", "limon", "mandarin", "uva", "fragol", "kiwi", "pesc", "albicocc", "ciliegi", "anguri", "melone", "ananas", "insalat", "lattug", "rucol", "pomodor", "patat", "cipoll", "aglio", "carot", "zucchin", "melanzan", "peperon", "spinac", "broccol", "cavol", "finocch", "sedano", "funghi", "basilico", "prezzemol", "frutta", "verdur", "avocado", "zucca", "carciof", "asparag", "fagiolin", "piselli freschi"]],
  ["Pane e forno", ["pane", "panin", "focacc", "grissin", "crackers", "fette biscottate", "pizza", "piadin", "cornett", "brioche", "torta", "biscott", "pan carr", "taralli"]],
  ["Carne e pesce", ["carne", "pollo", "tacchin", "manzo", "vitell", "maial", "salsicc", "macinat", "bistecc", "hamburger", "prosciutt", "salam", "mortadell", "bresaol", "speck", "wurstel", "pesce", "salmon", "tonno fresco", "merluzz", "orata", "branzin", "gamber", "cozze", "vongol", "calamar", "polpo", "affettat"]],
  ["Latticini e uova", ["latte", "yogurt", "burro", "formagg", "mozzarell", "parmigian", "grana", "ricott", "stracchin", "gorgonzol", "pecorin", "mascarpon", "panna", "uova", "uovo", "scamorz", "provola", "fontina", "philadelphia", "kefir"]],
  ["Dispensa", ["pasta", "spaghett", "penne", "fusill", "riso", "farina", "zucchero", "sale", "olio", "aceto", "passata", "pelati", "sugo", "pesto", "tonno", "legumi", "fagioli", "ceci", "lenticch", "piselli", "mais", "caffè", "caffe", "tè", "the ", "camomill", "miele", "marmellat", "nutella", "cereali", "muesli", "fette", "lievito", "spezie", "pepe", "origano", "dado", "brodo", "maionese", "ketchup", "senape", "cioccolat", "caramell", "patatine", "noci", "mandorl", "olive", "capperi", "sottoli", "scatolett"]],
  ["Surgelati", ["surgelat", "gelato", "bastoncin", "minestrone surgelato", "piselli surgelati", "spinaci surgelati", "sofficin", "pizza surgelata"]],
  ["Bevande", ["acqua", "vino", "birra", "succo", "aranciata", "coca", "bibit", "spumant", "prosecco", "liquor", "amaro", "tonica", "gassosa", "the freddo", "tè freddo"]],
  ["Casa e pulizia", ["detersiv", "ammorbident", "candeggin", "sgrassator", "spugn", "carta igienica", "scottex", "carta cucina", "tovagliol", "sacchett", "sacchi", "pellicol", "alluminio", "pile", "lampadin", "brillantant", "pastiglie lavastoviglie", "anticalcare", "deodorante ambiente", "piatti di carta", "bicchieri"]],
  ["Igiene e salute", ["shampoo", "balsamo", "bagnoschiuma", "sapone", "dentifric", "spazzolin", "deodorant", "rasoi", "schiuma da barba", "crema", "cotton", "assorbent", "fazzolett", "cerott", "medicin", "aspirin", "tachipirin", "vitamin", "collutorio", "pannolin"]],
  ["Animali", ["crocchett", "cibo per gatti", "cibo per cani", "lettiera", "scatolette gatto", "scatolette cane"]],
];

/** Indovina il reparto dal nome dell'articolo. */
export function guessCategory(text: string): string {
  const t = " " + text.toLowerCase() + " ";
  // prima le frasi più lunghe (es. "tonno fresco" prima di "tonno")
  let best: { cat: string; len: number } | null = null;
  for (const [cat, words] of WORDS)
    for (const w of words) if (t.includes(w) && (!best || w.length > best.len)) best = { cat, len: w.length };
  return best?.cat ?? "Altro";
}

/** «2 kg patate», «latte x3», «6 uova» → quantità e nome. */
export function parseItem(raw: string): { text: string; qty: string } {
  const s = raw.trim().replace(/\s+/g, " ");
  let m = s.match(/^(\d+(?:[.,]\d+)?\s*(?:kg|g|gr|hg|l|lt|litri|ml|pz|pezzi|confezioni|conf|bottiglie|pacchi|scatole|vasetti)?)\s+(?:di\s+)?(.+)$/i);
  if (m) return { qty: m[1].replace(/\s+/g, " "), text: m[2] };
  m = s.match(/^(.+?)\s*(?:x\s*(\d+)|(\d+(?:[.,]\d+)?\s*(?:kg|g|gr|hg|l|lt|ml|pz)))$/i);
  if (m) return { text: m[1], qty: m[2] ?? m[3] };
  return { text: s, qty: "" };
}
