# Spotify Premium dentro l'hub

Con un account **Premium** l'hub diventa un dispositivo Spotify («Hub personale»): brani, playlist, album e podcast
si ascoltano **per intero** nel lettore dell'hub (play/pausa, avanti/indietro, posizione, volume), e nella pagina
*Podcast e audiolibri › Spotify* ci sono ricerca, playlist, podcast seguiti, album salvati e ascolti recenti.
Senza collegamento resta il lettore incorporato (anteprime da 30 s se nel browser non si è entrati su Spotify).

Tutto gratuito: serve solo registrare l'hub come «app» su Spotify, una volta.

## 1. Crea l'app su Spotify (5 minuti)

Regole di Spotify (2026): l'account che **crea** l'app deve essere **Premium**; in «modalità sviluppo» l'app
può essere usata da **massimo 5 account**, da aggiungere a mano.

1. Vai su <https://developer.spotify.com/dashboard> ed entra con l'account Premium (va bene quello di papà).
2. **Create app**:
   - *App name*: `Hub personale` — *App description*: `Hub di casa`
   - *Redirect URI*: quello mostrato in **Impostazioni › Spotify** dell'hub, cioè
     `https://<indirizzo-del-sito>/spotify/collegato` (premi «Copia» lì). Spotify accetta solo indirizzi `https`
     (o `http://127.0.0.1:…` per le prove sul PC).
   - *Which API/SDKs are you planning to use?*: spunta **Web API** e **Web Playback SDK**.
   - Accetta i termini → **Save**.
3. Nella pagina dell'app → **Settings** → copia il **Client ID** (non serve il *Client secret*).
4. **User Management** (o *Users and Access*): aggiungi nome ed **email dell'account Spotify** di ogni persona
   che userà Spotify nell'hub (massimo 5, compreso chi ha creato l'app se lo usa).

## 2. Inserisci il Client ID nell'hub

- **Per tutti (consigliato)**: su Vercel → progetto → *Settings › Environment Variables* →
  `NEXT_PUBLIC_SPOTIFY_CLIENT_ID` = il Client ID → *Redeploy*.
- **Per provare subito su un solo browser**: Impostazioni › Spotify › incolla il Client ID → *Salva*.

## 3. Collega

Impostazioni › Spotify › **Collega Spotify** (oppure dalla scheda Spotify in *Podcast e audiolibri*).
Si collega per browser/dispositivo. Spotify chiede di rifare l'accesso **ogni 6 mesi circa**: l'hub lo segnala
e basta premere di nuovo «Collega Spotify».

## Note
- Browser: Chrome, Edge, Firefox (Safari a volte non avvia il lettore: in quel caso resta il lettore incorporato).
- Il primo play può richiedere un clic sulla pagina (regola dei browser per l'audio).
- «Hub personale» compare anche tra i dispositivi nell'app Spotify del telefono: puoi comandare la musica
  che suona sul PC dal telefono.
- Ogni account ascolta la propria musica: due persone non possono usare lo stesso account Premium insieme.
