"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { apiFetch } from "./apiFetch";
import { dmRoom } from "./chat";
import { hangupTone, ringback, ringtone } from "./sound";

/**
 * Chiamate audio e video tra utenti dell'hub, da browser a browser (WebRTC), gratis.
 * Segnalazione su Supabase Realtime (broadcast):
 *  - «squilla-<uid>»: casella di ogni utente, riceve gli squilli (ripetuti ogni 3 s finché si risponde);
 *  - «chiamata-<id>»: la singola chiamata (risposta, rifiuto, offer/answer, candidati ICE, chiusura).
 * In più, nella chat privata resta un messaggio «📞 …»: così arriva anche la notifica push sull'iPhone chiuso.
 */
export type Phase = "idle" | "outgoing" | "incoming" | "connecting" | "active" | "ended";
export interface CallState {
  phase: Phase;
  id: string;
  peerId: string;
  peerName: string;
  video: boolean;
  local: MediaStream | null;
  remote: MediaStream | null;
  muted: boolean;
  camOff: boolean;
  peerCamOff: boolean;
  sharing: boolean; // sto condividendo lo schermo
  peerScreen: boolean; // l'altro sta condividendo il suo
  since: number; // inizio della conversazione (ms)
  note: string; // motivo della fine o problema
}
const IDLE: CallState = { phase: "idle", id: "", peerId: "", peerName: "", video: false, local: null, remote: null, muted: false, camOff: false, peerCamOff: false, sharing: false, peerScreen: false, since: 0, note: "" };

let st: CallState = IDLE;
const subs = new Set<() => void>();
const set = (p: Partial<CallState>) => {
  st = { ...st, ...p };
  subs.forEach((f) => f());
};
export function useCall() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => st,
    () => IDLE,
  );
}

export const CALL_MARK = "📞 ";
const RING_MS = 45_000;

type Me = { uid: string; name: string; dnd: boolean };
let me: Me | null = null;
let pc: RTCPeerConnection | null = null;
let ch: RealtimeChannel | null = null;
let pendingIce: RTCIceCandidateInit[] = [];
let stopSound: (() => void) | null = null;
let timers: number[] = [];
let ringFrom = ""; // id chiamata già squillata (gli squilli si ripetono)

const sound = (f: (() => () => void) | null) => {
  stopSound?.();
  stopSound = f ? f() : null;
};
const clearTimers = () => {
  timers.forEach((t) => clearTimeout(t));
  timers = [];
};

async function iceServers(): Promise<RTCIceServer[]> {
  try {
    const r = await apiFetch("/api/turn");
    if (r.ok) return ((await r.json()) as { iceServers: RTCIceServer[] }).iceServers;
  } catch {
    /* si prova con i soli STUN */
  }
  return [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
}

function send(event: string, payload: Record<string, unknown> = {}) {
  void ch?.send({ type: "broadcast", event, payload: { ...payload, from: me?.uid } });
}

type Prefs = { mic?: string; cam?: string; speaker?: string };
const PREFS = "hub:chiamata-dispositivi";
export function devicePrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(PREFS) || "{}") as Prefs;
  } catch {
    return {};
  }
}
function savePref(p: Prefs) {
  localStorage.setItem(PREFS, JSON.stringify({ ...devicePrefs(), ...p }));
}
const micConstraint = (id?: string): MediaTrackConstraints => ({ echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id ? { deviceId: { ideal: id } } : {}) });
const camConstraint = (id?: string): MediaTrackConstraints => ({ width: { ideal: 1280 }, height: { ideal: 720 }, ...(id ? { deviceId: { ideal: id } } : { facingMode: "user" }) });

function mediaError(e: unknown, video: boolean): Error {
  const n = (e as DOMException).name;
  if (n === "NotAllowedError" || n === "SecurityError")
    return new Error("Il browser non dà il permesso per il microfono" + (video ? " e la fotocamera" : "") + ": clicca il lucchetto a sinistra dell'indirizzo, metti «Consenti» e riprova (sull'iPhone: Impostazioni › Safari › Microfono).");
  if (n === "NotFoundError" || n === "OverconstrainedError") return new Error("Non trovo un microfono collegato a questo dispositivo.");
  if (n === "NotReadableError" || n === "AbortError") return new Error("Il microfono è occupato da un altro programma (Teams, Zoom, Discord…): chiudilo e riprova.");
  return new Error("Microfono non disponibile su questo dispositivo.");
}

async function media(video: boolean): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Questo browser non permette le chiamate.");
  const pref = devicePrefs();
  if (video) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: micConstraint(pref.mic), video: camConstraint(pref.cam) });
    } catch (e) {
      if ((e as DOMException).name === "NotAllowedError") throw mediaError(e, true);
      // fotocamera assente o occupata: si va avanti con la sola voce
    }
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: micConstraint(pref.mic) });
  } catch (e) {
    throw mediaError(e, false);
  }
}

/** Microfoni, fotocamere e altoparlanti disponibili (i nomi compaiono dopo aver dato il permesso). */
export async function listDevices() {
  const all = await navigator.mediaDevices.enumerateDevices();
  const pick = (k: MediaDeviceKind) => all.filter((d) => d.kind === k && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || `Dispositivo ${i + 1}` }));
  return { mic: pick("audioinput"), cam: pick("videoinput"), speaker: pick("audiooutput") };
}

/** Cambia microfono o fotocamera a chiamata in corso, senza interromperla. */
export async function switchDevice(kind: "mic" | "cam", id: string) {
  const local = st.local;
  if (!local) return;
  const s = await navigator.mediaDevices.getUserMedia(kind === "mic" ? { audio: { ...micConstraint(), deviceId: { exact: id } } } : { video: { ...camConstraint(), deviceId: { exact: id } } }).catch((e) => {
    throw mediaError(e, kind === "cam");
  });
  const track = s.getTracks()[0];
  const old = kind === "mic" ? local.getAudioTracks()[0] : local.getVideoTracks()[0];
  track.enabled = kind === "mic" ? !st.muted : !st.camOff;
  const sender = pc?.getSenders().find((x) => x.track === old || (x.track?.kind ?? "") === track.kind);
  if (sender && !(kind === "cam" && st.sharing)) await sender.replaceTrack(track);
  if (old) {
    local.removeTrack(old);
    old.stop();
  }
  local.addTrack(track);
  savePref({ [kind]: id });
  set({ local: new MediaStream(local.getTracks()) });
}

export function setSpeaker(id: string) {
  savePref({ speaker: id });
  set({});
}

async function makePeer(stream: MediaStream) {
  const p = new RTCPeerConnection({ iceServers: await iceServers() });
  stream.getTracks().forEach((t) => p.addTrack(t, stream));
  const remote = new MediaStream();
  p.ontrack = (e) => {
    const tracks = e.streams[0] ? e.streams[0].getTracks() : [e.track];
    for (const t of tracks) if (!remote.getTracks().includes(t)) remote.addTrack(t);
    set({ remote });
  };
  p.onicecandidate = (e) => e.candidate && send("ice", { c: e.candidate.toJSON() });
  let lost = 0;
  p.onconnectionstatechange = () => {
    const s = p.connectionState;
    if (s === "connected") {
      clearTimeout(lost);
      if (st.phase !== "active") {
        clearTimers();
        set({ phase: "active", since: Date.now(), note: "" });
      }
    } else if (s === "disconnected") {
      set({ note: "Connessione instabile…" });
      lost = window.setTimeout(() => p.connectionState !== "connected" && finish("Connessione persa", true), 12_000);
    } else if (s === "failed") {
      finish(st.phase === "active" ? "Connessione persa" : "Non riesco a collegarvi: una delle due reti blocca le chiamate dirette.", true);
    }
  };
  pc = p;
  return p;
}

/** Se dopo 20 s non si collegano, quasi sempre è una rete che blocca le connessioni dirette. */
function watchSlow() {
  timers.push(
    window.setTimeout(() => {
      if (st.phase === "connecting") set({ note: "Non riesco a collegarvi: una delle due reti blocca le chiamate dirette. Prova con un'altra rete (es. un altro Wi-Fi)." });
    }, 20_000),
  );
}

async function addIce(c: RTCIceCandidateInit) {
  if (!pc || !pc.remoteDescription) return void pendingIce.push(c);
  await pc.addIceCandidate(c).catch(() => {});
}
async function flushIce() {
  const list = pendingIce;
  pendingIce = [];
  for (const c of list) await pc?.addIceCandidate(c).catch(() => {});
}

function joinCall(id: string) {
  const client = supabase!;
  const c = client.channel(`chiamata-${id}`, { config: { broadcast: { self: false } } });
  c.on("broadcast", { event: "*" }, ({ event, payload }) => void onSignal(event, payload as Record<string, unknown>));
  ch = c;
  return new Promise<void>((ok) => c.subscribe((s) => s === "SUBSCRIBED" && ok()));
}

async function onSignal(event: string, p: Record<string, unknown>) {
  if (p.from === me?.uid) {
    // un altro mio dispositivo ha già risposto o rifiutato: qui si smette di squillare
    if (st.phase === "incoming" && (event === "accept" || event === "reject")) finish(event === "accept" ? "Hai risposto da un altro dispositivo" : "Chiamata rifiutata", false);
    return;
  }
  try {
    switch (event) {
      case "accept":
        if (st.phase !== "outgoing" || !pc) return;
        sound(null);
        clearTimers();
        set({ phase: "connecting", note: "" });
        watchSlow();
        await pc.setLocalDescription(await pc.createOffer());
        send("offer", { sdp: pc.localDescription?.toJSON() });
        break;
      case "offer":
        if (!pc) return;
        await pc.setRemoteDescription(p.sdp as RTCSessionDescriptionInit);
        await flushIce();
        await pc.setLocalDescription(await pc.createAnswer());
        send("answer", { sdp: pc.localDescription?.toJSON() });
        break;
      case "answer":
        if (!pc) return;
        await pc.setRemoteDescription(p.sdp as RTCSessionDescriptionInit);
        await flushIce();
        break;
      case "ice":
        await addIce(p.c as RTCIceCandidateInit);
        break;
      case "reject":
        finish(p.reason === "dnd" ? `${st.peerName} è in «Non disturbare»` : p.reason === "busy" ? `${st.peerName} è già in un'altra chiamata` : `${st.peerName} non può rispondere ora`, true, st.phase === "outgoing");
        break;
      case "cancel":
        if (st.phase === "incoming") finish("Chiamata persa", false);
        break;
      case "hangup":
        finish("Chiamata terminata", true);
        break;
      case "cam":
        set({ peerCamOff: !!p.off });
        break;
      case "screen":
        set({ peerScreen: !!p.on });
        break;
    }
  } catch (e) {
    console.warn("Chiamata:", e);
  }
}

function cleanup() {
  clearTimers();
  screen?.getTracks().forEach((t) => t.stop());
  screen = null;
  screenSender = null;
  sound(null);
  st.local?.getTracks().forEach((t) => t.stop());
  pc?.close();
  pc = null;
  pendingIce = [];
  if (ch) void supabase?.removeChannel(ch);
  ch = null;
}

/** Chiude la chiamata e mostra per qualche secondo il motivo. */
function finish(note: string, tone: boolean, missed = false) {
  if (st.phase === "idle" || st.phase === "ended") return;
  const wasActive = st.phase === "active";
  if (missed && me) logMessage(st.peerId, st.video ? "Videochiamata persa" : "Chiamata persa");
  const dur = wasActive ? Date.now() - st.since : 0;
  cleanup();
  if (tone) hangupTone();
  set({ phase: "ended", note: dur ? `${note} · ${fmtDuration(dur)}` : note, local: null, remote: null });
  window.setTimeout(() => st.phase === "ended" && set(IDLE), 2500);
}

export function fmtDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Messaggio nella chat privata: resta traccia della chiamata e arriva la notifica push a chi ha l'app chiusa. */
function logMessage(peer: string, text: string) {
  if (!supabase || !me) return;
  void supabase
    .from("chat_messages")
    .insert({ room: dmRoom(me.uid, peer), user_id: me.uid, name: me.name, body: CALL_MARK + text })
    .then(() => undefined);
}

/** Chiama un altro utente dell'hub. */
export async function startCall(peerId: string, peerName: string, video: boolean) {
  if (!supabase || !me) throw new Error("Le chiamate funzionano con l'accesso all'hub attivo.");
  if (st.phase !== "idle" && st.phase !== "ended") throw new Error("C'è già una chiamata in corso.");
  const id = crypto.randomUUID();
  set({ ...IDLE, phase: "outgoing", id, peerId, peerName, video, note: "Preparo microfono" + (video ? " e fotocamera…" : "…") });
  let stream: MediaStream;
  try {
    stream = await media(video);
  } catch (e) {
    set(IDLE);
    throw e;
  }
  if (st.id !== id) return void stream.getTracks().forEach((t) => t.stop()); // annullata nel frattempo
  set({ local: stream, note: "Squilla…", camOff: video && !stream.getVideoTracks().length });
  await makePeer(stream);
  await joinCall(id);
  // squilli nella casella dell'altro, ripetuti: arrivano anche se apre l'hub qualche secondo dopo
  const inbox = supabase.channel(`squilla-${peerId}`);
  await new Promise<void>((ok) => inbox.subscribe((s) => s === "SUBSCRIBED" && ok()));
  const ring = () => st.id === id && st.phase === "outgoing" && void inbox.send({ type: "broadcast", event: "ring", payload: { id, from: me!.uid, name: me!.name, video } });
  ring();
  const every = window.setInterval(ring, 3000);
  const stopInbox = () => {
    clearInterval(every);
    void supabase?.removeChannel(inbox);
  };
  timers.push(window.setTimeout(stopInbox, RING_MS + 1000));
  logMessage(peerId, video ? "Videochiamata" : "Chiamata vocale");
  sound(ringback);
  timers.push(
    window.setTimeout(() => {
      if (st.id !== id || st.phase !== "outgoing") return;
      send("cancel");
      finish("Nessuna risposta", true, true);
    }, RING_MS),
  );
  // quando l'altro risponde smettiamo di squillare
  const watch = window.setInterval(() => {
    if (st.id !== id || st.phase !== "outgoing") {
      clearInterval(watch);
      stopInbox();
    }
  }, 500);
}

async function onRing(p: { id: string; from: string; name: string; video: boolean }) {
  if (!me || p.from === me.uid || p.id === ringFrom) return;
  ringFrom = p.id;
  if (st.phase !== "idle" && st.phase !== "ended") {
    // già al telefono: si avvisa chi chiama
    const busy = supabase!.channel(`chiamata-${p.id}`);
    busy.subscribe((s) => {
      if (s !== "SUBSCRIBED") return;
      void busy.send({ type: "broadcast", event: "reject", payload: { reason: "busy", from: me?.uid } }).finally(() => supabase?.removeChannel(busy));
    });
    return;
  }
  if (me.dnd) {
    const c = supabase!.channel(`chiamata-${p.id}`);
    c.subscribe((s) => {
      if (s !== "SUBSCRIBED") return;
      void c.send({ type: "broadcast", event: "reject", payload: { reason: "dnd", from: me?.uid } }).finally(() => supabase?.removeChannel(c));
    });
    return;
  }
  set({ ...IDLE, phase: "incoming", id: p.id, peerId: p.from, peerName: p.name || "Qualcuno", video: !!p.video });
  await joinCall(p.id);
  sound(ringtone);
  timers.push(window.setTimeout(() => st.id === p.id && st.phase === "incoming" && finish("Chiamata persa", false), RING_MS + 5000));
}

/** Rispondi (con o senza video). */
export async function acceptCall(video = st.video) {
  if (st.phase !== "incoming") return;
  sound(null);
  clearTimers();
  set({ phase: "connecting", note: "Collego…", video });
  try {
    const stream = await media(video);
    set({ local: stream, camOff: video && !stream.getVideoTracks().length });
    await makePeer(stream);
    send("accept");
    watchSlow();
  } catch (e) {
    send("reject", { reason: "error" });
    finish(e instanceof Error ? e.message : "Microfono non disponibile", false);
  }
}

export function rejectCall() {
  if (st.phase !== "incoming") return;
  send("reject", { reason: "rifiuto" });
  finish("Chiamata rifiutata", false);
}

export function hangUp() {
  if (st.phase === "outgoing") {
    send("cancel");
    finish("Chiamata annullata", true);
  } else if (st.phase === "incoming") rejectCall();
  else {
    send("hangup");
    finish("Chiamata terminata", true);
  }
}

export function toggleMute() {
  const muted = !st.muted;
  st.local?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  set({ muted });
}

export function toggleCam() {
  const camOff = !st.camOff;
  st.local?.getVideoTracks().forEach((t) => (t.enabled = !camOff));
  set({ camOff });
  send("cam", { off: camOff });
}

let screen: MediaStream | null = null;
let screenSender: RTCRtpSender | null = null;

/** Condivisione dello schermo: possibile dal computer (i browser dell'iPhone non la permettono, ma la vedono). */
export const canShareScreen = () => typeof navigator !== "undefined" && !!navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices;

async function renegotiate() {
  if (!pc) return;
  await pc.setLocalDescription(await pc.createOffer());
  send("offer", { sdp: pc.localDescription?.toJSON() });
}

export async function startScreenShare() {
  if (!pc || st.phase !== "active" || st.sharing) return;
  let s: MediaStream;
  try {
    s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
  } catch (e) {
    if ((e as DOMException).name === "NotAllowedError") return; // ha annullato la scelta
    throw new Error("Questo browser non permette di condividere lo schermo.");
  }
  const track = s.getVideoTracks()[0];
  if (!track || !pc) return void s.getTracks().forEach((t) => t.stop());
  track.contentHint = "detail";
  screen = s;
  track.onended = () => void stopScreenShare(); // «Interrompi condivisione» del browser
  const camSender = pc.getSenders().find((x) => x.track?.kind === "video") ?? screenSender;
  if (camSender) {
    await camSender.replaceTrack(track);
    screenSender = camSender;
  } else {
    // chiamata solo voce: si aggiunge un canale video e si rinegozia
    screenSender = pc.addTrack(track, s);
    await renegotiate();
  }
  set({ sharing: true });
  send("screen", { on: true });
}

export async function stopScreenShare() {
  if (!st.sharing) return;
  const cam = st.local?.getVideoTracks()[0] ?? null;
  await screenSender?.replaceTrack(cam).catch(() => {});
  screen?.getTracks().forEach((t) => t.stop());
  screen = null;
  set({ sharing: false });
  send("screen", { on: false });
}

/** Messaggi di chiamata nella chat: solo quelli persi meritano un avviso (lo squillo c'è già). */
export const isQuietCallMessage = (body: string) => body.startsWith(CALL_MARK) && !body.endsWith("persa");

/** Volume del microfono (0-1), per vedere se ti sente: si aggiorna circa 12 volte al secondo. */
export function useMicLevel(stream: MediaStream | null, on: boolean) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const track = stream?.getAudioTracks()[0];
    if (!track || !on) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const src = ctx.createMediaStreamSource(new MediaStream([track]));
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    const id = window.setInterval(() => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
    }, 80);
    return () => {
      clearInterval(id);
      void ctx.close();
    };
  }, [stream, on]);
  return level;
}

/** Da montare una volta sola (sito e iPhone): riceve gli squilli. */
export function useCallHost(uid: string | undefined, name: string, dnd: boolean) {
  useEffect(() => {
    me = uid ? { uid, name, dnd } : null;
  }, [uid, name, dnd]);
  useEffect(() => {
    const client = supabase;
    if (!client || !uid) return;
    const inbox = client.channel(`squilla-${uid}`).on("broadcast", { event: "ring" }, ({ payload }) => void onRing(payload as never));
    inbox.subscribe();
    const bye = () => {
      if (st.phase === "active" || st.phase === "connecting") send("hangup");
      else if (st.phase === "outgoing") send("cancel");
    };
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      void client.removeChannel(inbox);
    };
  }, [uid]);
}
