"use client";

import { useSyncExternalStore } from "react";

/**
 * Spotify per intero dentro l'hub (serve Spotify Premium):
 * - accesso con PKCE direttamente dal browser (nessun segreto sul server);
 * - riproduzione con il «Web Playback SDK» ufficiale: l'hub diventa un dispositivo Spotify («Hub personale»);
 * - comandi e ricerca con la Web API.
 * L'app va registrata (gratis) su developer.spotify.com: vedi docs/spotify.md.
 */
const TOKEN_KEY = "hub:spotify:token";
const VERIFIER_KEY = "hub:spotify:verifier";
const CLIENT_KEY = "hub:spotify:client";
const SCOPES = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
  "user-read-recently-played",
  "user-library-read",
  "user-follow-read",
  "playlist-read-private",
  "playlist-read-collaborative",
].join(" ");

interface Token {
  access: string;
  refresh: string;
  exp: number;
}

export const redirectUri = () => `${window.location.origin}/spotify/collegato`;

/** Client ID: dalla variabile NEXT_PUBLIC_SPOTIFY_CLIENT_ID, oppure inserito a mano nelle impostazioni. */
export function clientId(): string {
  return process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || (typeof window !== "undefined" ? localStorage.getItem(CLIENT_KEY) ?? "" : "");
}
export function setClientId(id: string) {
  if (id.trim()) localStorage.setItem(CLIENT_KEY, id.trim());
  else localStorage.removeItem(CLIENT_KEY);
  emit();
}

function b64url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  arr.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Porta alla pagina di consenso di Spotify; si torna su /spotify/collegato. */
export async function connectSpotify(returnTo = window.location.pathname) {
  const id = clientId();
  if (!id) throw new Error("Manca il Client ID dell'app Spotify (vedi Impostazioni › Spotify)");
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem(VERIFIER_KEY, JSON.stringify({ verifier, state, returnTo }));
  const qs = new URLSearchParams({
    client_id: id,
    response_type: "code",
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: challenge,
    scope: SCOPES,
    state,
    show_dialog: "true", // mostra sempre chi è collegato, con «Non sei tu?» per cambiare account
  });
  window.location.href = `https://accounts.spotify.com/authorize?${qs}`;
}

async function tokenRequest(body: Record<string, string>): Promise<Token> {
  const r = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId(), ...body }),
  });
  const d = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!r.ok || !d.access_token) throw new Error(d.error_description ?? d.error ?? "Accesso a Spotify non riuscito");
  return { access: d.access_token, refresh: d.refresh_token ?? body.refresh_token ?? "", exp: Date.now() + ((d.expires_in ?? 3600) - 60) * 1000 };
}

/** Completa l'accesso (pagina /spotify/collegato). Restituisce la pagina da cui si era partiti. */
export async function finishSpotifyLogin(params: URLSearchParams): Promise<string> {
  const saved = JSON.parse(sessionStorage.getItem(VERIFIER_KEY) ?? "null") as { verifier: string; state: string; returnTo: string } | null;
  if (params.get("error")) throw new Error(params.get("error") === "access_denied" ? "Accesso annullato" : `Spotify: ${params.get("error")}`);
  if (!saved || saved.state !== params.get("state")) throw new Error("Richiesta scaduta: riprova a collegare Spotify");
  const t = await tokenRequest({ grant_type: "authorization_code", code: params.get("code") ?? "", redirect_uri: redirectUri(), code_verifier: saved.verifier });
  localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
  sessionStorage.removeItem(VERIFIER_KEY);
  emit();
  return saved.returnTo || "/ascolta";
}

export function disconnectSpotify() {
  localStorage.removeItem(TOKEN_KEY);
  setLive({ track: null, ready: false, deviceId: null, error: "" });
  emit();
}

/** Account sbagliato: esce da Spotify in questo browser (finestrella) e poi rifà il collegamento, così si sceglie l'account. */
export function switchSpotifyAccount(returnTo = window.location.pathname + window.location.search) {
  disconnectSpotify();
  const w = window.open("https://accounts.spotify.com/logout", "spotify-logout", "width=480,height=640");
  setTimeout(() => {
    try {
      w?.close();
    } catch {
      /* finestra già chiusa */
    }
    void connectSpotify(returnTo);
  }, 2500);
}

/** Nome dell'account collegato (per mostrare con chi si è dentro). */
export async function spotifyMe(): Promise<{ name: string; email: string; product: string } | null> {
  try {
    const d = await sp<{ display_name?: string; email?: string; product?: string; id: string }>("/me");
    return { name: d.display_name || d.id, email: d.email ?? "", product: d.product ?? "" };
  } catch {
    return null;
  }
}

let refreshing: Promise<Token> | null = null;
/** Token valido (si rinnova da solo). Null se non collegato o se Spotify chiede di rifare l'accesso. */
export async function accessToken(): Promise<string | null> {
  const raw = localStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  const t = JSON.parse(raw) as Token;
  if (t.exp > Date.now()) return t.access;
  try {
    refreshing ??= tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh }).finally(() => (refreshing = null));
    const n = await refreshing;
    localStorage.setItem(TOKEN_KEY, JSON.stringify(n));
    return n.access;
  } catch {
    // il rinnovo scade dopo qualche mese: bisogna ricollegarsi
    disconnectSpotify();
    return null;
  }
}

/** Chiamata alla Web API di Spotify. */
export async function sp<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  if (!token) throw new Error("Spotify non collegato");
  const r = await fetch(`https://api.spotify.com/v1${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (r.status === 204 || r.status === 202) return undefined as T;
  const d = (await r.json().catch(() => ({}))) as { error?: { message?: string; reason?: string } };
  if (!r.ok) {
    const reason = d.error?.reason === "PREMIUM_REQUIRED" ? "Serve un account Spotify Premium" : d.error?.message;
    throw new Error(reason ?? `Spotify ${r.status}`);
  }
  return d as T;
}

/* --------------------------- stato condiviso --------------------------- */

export interface SpotifyTrack {
  uri: string;
  name: string;
  artists: string;
  album: string;
  image: string | null;
}
export interface SpotifyLive {
  connected: boolean;
  configured: boolean;
  ready: boolean; // il lettore dell'hub è pronto
  deviceId: string | null;
  paused: boolean;
  position: number; // ms, al momento `at`
  at: number;
  duration: number;
  track: SpotifyTrack | null;
  error: string;
  volume: number;
}

let live: SpotifyLive = { connected: false, configured: false, ready: false, deviceId: null, paused: true, position: 0, at: 0, duration: 0, track: null, error: "", volume: 0.8 };
const subs = new Set<() => void>();
function emit() {
  live = { ...live, connected: typeof window !== "undefined" && !!localStorage.getItem(TOKEN_KEY), configured: !!clientId() };
  subs.forEach((f) => f());
}
export function setLive(p: Partial<SpotifyLive>) {
  live = { ...live, ...p };
  subs.forEach((f) => f());
}
const SERVER: SpotifyLive = live;
let inited = false;
function getLive() {
  if (!inited && typeof window !== "undefined") {
    inited = true;
    live = { ...live, connected: !!localStorage.getItem(TOKEN_KEY), configured: !!clientId() };
  }
  return live;
}
export function useSpotify(): SpotifyLive {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    getLive,
    () => SERVER,
  );
}

/* ----------------------------- comandi ----------------------------- */

export interface Controls {
  toggle: () => Promise<void>;
  next: () => Promise<void>;
  prev: () => Promise<void>;
  seek: (ms: number) => Promise<void>;
  volume: (v: number) => Promise<void>;
  activate: () => void;
}
export const controls: { current: Controls | null } = { current: null };

/** Brani «Mi piace» caricati dalla libreria: si riproducono in fila partendo da quello scelto. */
export const liked: { uris: string[] } = { uris: [] };

/* ----------------------------- riprendi ----------------------------- */

const LAST_KEY = "hub:spotify-last";
export interface LastPlayed {
  context: string | null; // playlist/album da cui veniva il brano
  uri: string;
  pos: number;
  name: string;
  artists: string;
  at: number;
}
/** Ultimo brano ascoltato nell'hub (salvato dal lettore a ogni cambio). */
export function saveLast(l: LastPlayed) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(l));
  } catch {
    /* spazio pieno: pazienza */
  }
}
export function lastPlayed(): LastPlayed | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) ?? "null") as LastPlayed | null;
  } catch {
    return null;
  }
}

/**
 * Riprende la musica nel lettore dell'hub:
 * 1) se Spotify sta suonando (o è in pausa) su un altro dispositivo, la sposta qui dal punto esatto;
 * 2) altrimenti riparte dall'ultimo brano ascoltato nell'hub, nella sua playlist/album, dal secondo in cui era;
 * 3) altrimenti dall'ultimo brano degli ascolti recenti.
 */
async function resumeOnHub(dev: string) {
  const now = await sp<{ device?: { id: string }; item?: { uri: string } } | undefined>("/me/player").catch(() => undefined);
  if (now?.item && now.device?.id !== dev) {
    await sp("/me/player", { method: "PUT", body: JSON.stringify({ device_ids: [dev], play: true }) });
    return;
  }
  const last = lastPlayed();
  if (last?.uri) {
    const body = last.context && !last.context.includes(":collection") ? { context_uri: last.context, offset: { uri: last.uri }, position_ms: Math.max(0, last.pos) } : { uris: [last.uri], position_ms: Math.max(0, last.pos) };
    try {
      await sp(`/me/player/play?device_id=${encodeURIComponent(dev)}`, { method: "PUT", body: JSON.stringify(body) });
      return;
    } catch {
      // la playlist non è più disponibile: si riparte almeno dal brano
      await sp(`/me/player/play?device_id=${encodeURIComponent(dev)}`, { method: "PUT", body: JSON.stringify({ uris: [last.uri], position_ms: Math.max(0, last.pos) }) });
      return;
    }
  }
  const rec = await sp<{ items: { track: { uri: string }; context?: { uri: string } | null }[] }>("/me/player/recently-played?limit=1");
  const it = rec.items[0];
  if (!it) throw new Error("Non c'è ancora niente da riprendere: scegli qualcosa da ascoltare.");
  const body = it.context?.uri ? { context_uri: it.context.uri, offset: { uri: it.track.uri } } : { uris: [it.track.uri] };
  await sp(`/me/player/play?device_id=${encodeURIComponent(dev)}`, { method: "PUT", body: JSON.stringify(body) });
}

/** Fa partire qualcosa sul lettore dell'hub: brano/episodio (uris) oppure album, playlist, podcast, artista (context). type "resume" = riprendi. */
export async function playOnHub(type: string, id: string) {
  const dev = live.deviceId;
  if (!dev) throw new Error("Il lettore Spotify dell'hub non è ancora pronto");
  controls.current?.activate();
  if (type === "resume") return resumeOnHub(dev);
  const uri = `spotify:${type === "liked" ? "track" : type}:${id}`;
  const body =
    type === "liked" && liked.uris.includes(uri)
      ? { uris: liked.uris, offset: { uri } }
      : type === "track" || type === "episode" || type === "liked"
        ? { uris: [uri] }
        : { context_uri: uri };
  await sp(`/me/player/play?device_id=${encodeURIComponent(dev)}`, { method: "PUT", body: JSON.stringify(body) });
}
