/**
 * Testi delle istruzioni della sezione Salute, uguali su sito e app iPhone.
 * Scritti per chi non ha mai usato Comandi o installato un'app fuori dal Play Store.
 */

export const APPLE_INTRO =
  "Apple non lascia leggere Salute ai siti. Lo fa un Comando Rapido sull'iPhone: legge gli ultimi 7 giorni e li manda all'hub. Parte da solo ogni volta che apri la Salute dell'hub sull'iPhone.";

/** Con il comando già pronto (link iCloud): 4 passi. */
export const APPLE_STEPS_READY = [
  "Sull'iPhone tocca «Aggiungi il comando» qui sotto e poi «Aggiungi comando».",
  "Quando chiede il codice, incolla il tuo codice personale (tocca «Copia codice» qui sotto).",
  "Impostazioni › App › Comandi › Avanzate: attiva «Consenti condivisione di grandi quantità di dati» (in inglese «Allow Sharing Large Amounts of Data»).",
  "Apri l'app Comandi e tocca una volta «Hub Salute»: alla domanda «Consentire l'accesso a Salute?» scegli «Attiva tutto» e poi «Consenti». Se chiede di inviare i dati all'hub, scegli «Consenti sempre».",
  "Fatto. Da qui in poi, quando apri la Salute dell'hub sull'iPhone, il comando parte da solo (al massimo ogni 2 ore): si apre un attimo l'app Comandi, poi torna all'hub toccando «◀» in alto a sinistra.",
];

export const APPLE_NOTE =
  "Facoltativo, per avere i dati aggiornati anche senza aprire l'hub: Comandi › Automazione › «+» › App › scegli un'app che apri ogni giorno (es. WhatsApp) › «Viene aperta» › «Esegui subito» › «Hub Salute».";

export const ANDROID_INTRO =
  "Su Android i dati di Google Fit, Samsung Health, Fitbit e degli orologi finiscono in Health Connect. La piccola app «Hub Salute» li legge e li manda all'hub ogni poche ore.";

export const ANDROID_STEPS = [
  "Sul telefono Android tocca «Scarica l'app» qui sotto. Se chiede, consenti a Chrome di installare app («Origini sconosciute») e tocca «Installa».",
  "Apri «Hub Salute», incolla il tuo codice personale (tocca «Copia codice» qui sotto) e premi «Collega».",
  "Premi «Consenti accesso a Health Connect», tocca «Consenti tutto» e poi «Consenti».",
  "Fatto: l'app manda i dati da sola ogni 3 ore, anche chiusa. Il bottone «Invia adesso» serve solo se vuoi vederli subito.",
];

export const WHOOP_INTRO = "Recupero, sforzo, sonno e allenamenti dal tuo Whoop, aggiornati da soli.";
export const WHOOP_STEPS = ["Premi «Collega Whoop».", "Accedi con l'email e la password di Whoop e premi «Allow» (consenti).", "Torni qui da solo: i dati dell'ultimo mese compaiono in pochi secondi."];

export const GARMIN_INTRO = "Passi, sonno, Body Battery, stress, HRV, peso e allenamenti dal tuo Garmin, con la chiave personale gratuita di Garmin Connect.";
export const GARMIN_KEY_URL = "https://connect.garmin.com/app/settings/personalApiToken";
export const GARMIN_STEPS = [
  "Premi «Apri Garmin Connect» e accedi con il tuo account Garmin.",
  "Nella pagina «Personal API» premi il pulsante per creare una nuova chiave (Create / Crea) e copiala.",
  "Torna qui, incolla la chiave nella casella e premi «Collega Garmin».",
];

export const PRIVACY_NOTE =
  "I dati di salute sono solo tuoi: ogni persona della famiglia vede soltanto i propri. Le chiavi di Whoop e Garmin sono salvate cifrate e puoi scollegare tutto quando vuoi.";

export const NOT_MEDICAL = "Sono numeri dei tuoi dispositivi, utili per vedere come vai nel tempo: non sostituiscono il parere del medico.";

/**
 * Come si prepara il Comando Rapido (una volta sola, poi si condivide il link iCloud a tutta la famiglia).
 * L'ordine dei campi nella riga deve restare: Tipo|Data di inizio|Data di fine|Valore|Unità.
 */
export const APPLE_BUILD_STEPS = [
  "Apri Comandi › «+» (nuovo comando) e chiamalo esattamente «Hub Salute» (l'hub lo lancia con questo nome).",
  "Aggiungi l'azione «Testo» e scrivici CODICE. Sotto aggiungi «Imposta variabile» con nome Codice.",
  "Aggiungi «Trova campioni di Salute»: Tipo = Passi, «Data di inizio» è negli ultimi 7 giorni, Raggruppa per = Giorno. Sotto aggiungi «Aggiungi a variabile» con nome Campioni.",
  "Ripeti il passo 3 per ognuno di questi tipi (tieni premuta la coppia di azioni › Duplica, poi cambia il Tipo): {TIPI}. Attenzione: nel blocco copiato tocca «Campioni» accanto a «Trova campioni» e scegli «Cancella», così cerca in Salute e non nella variabile. Raggruppa per = Giorno per i tipi «(per giorno)» e Minuto per tutti gli altri (con Giorno l'iPhone sommerebbe le misure, es. battito 290). Metti solo i tipi che hai davvero in Salute: se un tipo non ha nessun dato il comando si ferma con «No samples found». Per esempio Energia alimentare, Proteine, Carboidrati e Grassi totali solo se registri i pasti con un'app come Yazio.",
  "Battito del giorno, senza mandare ogni misura: aggiungi «Trova campioni di Salute» con Tipo = Frequenza cardiaca, «Data di inizio» è oggi, Raggruppa per = Minuto (senza «Aggiungi a variabile»). Sotto tre azioni «Calcola statistiche» sui campioni: Media, Minimo, Massimo. Poi un «Testo» con tre righe: «Heart Rate Average|Data attuale|Data attuale|Media|count/min», e così «Heart Rate Minimum» e «Heart Rate Maximum» (Data attuale in ISO 8601 con ora). Questo testo va aggiunto in fondo al testo combinato prima dell'invio.",
  "Aggiungi «Ripeti con ogni elemento» in Campioni. Dentro, aggiungi «Testo» e componi: Elemento della ripetizione › Tipo, poi |, Data di inizio, |, Data di fine, |, Valore, |, Unità. Per le due date tocca la variabile › Formato data › ISO 8601 e attiva «Includi ora».",
  "Dopo «Fine ripetizione» aggiungi «Combina testo» (Risultati della ripetizione) con «A capo».",
  "Aggiungi «Ottieni contenuti dell'URL»: URL {URL}, Metodo POST, Intestazioni › aggiungi X-Hub-Codice = variabile Codice, Corpo della richiesta = File › Testo combinato.",
  "Aggiungi «Mostra notifica» con Contenuti dell'URL, così vedi l'esito.",
  "Nelle impostazioni del comando (i) › «Configura domande di importazione» › aggiungi la domanda sul testo CODICE: «Incolla il codice personale dalla pagina Salute dell'hub».",
  "Prova il comando con il tuo codice: nella pagina Salute compare «Ultimo invio». Poi Condividi › «Copia link iCloud» e metti il link nella variabile NEXT_PUBLIC_SALUTE_COMANDO_URL su Vercel (sito e app iPhone).",
];
