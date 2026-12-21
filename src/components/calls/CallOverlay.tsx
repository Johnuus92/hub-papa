"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, ScreenShare, ScreenShareOff, Settings2, Video, VideoOff, X } from "lucide-react";
import { useHub } from "@/lib/store";
import { useProfiles } from "@/lib/people";
import { displayName } from "@/lib/games/useGame";
import { acceptCall, canShareScreen, devicePrefs, listDevices, setSpeaker, switchDevice, useMicLevel, fmtDuration, hangUp, rejectCall, startScreenShare, stopScreenShare, toggleCam, toggleMute, useCall, useCallHost } from "@/lib/calls";

/** Riceve gli squilli e mostra la chiamata (in arrivo, in corso). Montato una volta sul sito e sull'iPhone. */
export default function CallHost() {
  const { state, session } = useHub();
  useCallHost(session?.user.id, displayName(state, session?.user.user_metadata), state.settings.presence === "dnd");
  return <CallOverlay />;
}

function Media({ stream, muted, mirror, className }: { stream: MediaStream | null; muted?: boolean; mirror?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} style={mirror ? { transform: "scaleX(-1)" } : undefined} />;
}

function RemoteAudio({ stream, sink }: { stream: MediaStream | null; sink: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  // alcuni browser (Safari soprattutto) bloccano l'audio partito senza un tocco: si chiede un tocco
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    el.srcObject = stream;
    const speaker = devicePrefs().speaker;
    if (speaker && el.setSinkId) void el.setSinkId(speaker).catch(() => {});
    if (stream) void el.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  }, [stream, sink]);
  return (
    <>
      <audio ref={ref} autoPlay />
      {blocked && (
        <button type="button" onClick={() => void ref.current?.play().then(() => setBlocked(false))} className="absolute top-1/3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-white px-5 py-3 font-semibold text-[#111] shadow-xl">
          Tocca per sentire l&apos;audio
        </button>
      )}
    </>
  );
}

function Face({ name, url, size }: { name: string; url?: string | null; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- foto profilo
  if (url) return <img src={url} alt="" referrerPolicy="no-referrer" className="rounded-full object-cover shadow-lg" style={{ width: size, height: size }} />;
  return (
    <span className="flex items-center justify-center rounded-full bg-[var(--surface-elevated)] ring-1 ring-[var(--border-default)] font-semibold text-white shadow-lg" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

function RoundButton({ label, onClick, tone = "glass", children, big }: { label: string; onClick: () => void; tone?: "glass" | "red" | "green" | "on"; children: React.ReactNode; big?: boolean }) {
  const bg = tone === "red" ? "bg-[var(--danger)] !text-[var(--text-inverse)] hover:brightness-110" : tone === "green" ? "bg-[var(--success)] !text-[var(--text-inverse)] hover:brightness-110" : tone === "on" ? "bg-white text-[#111] hover:bg-white/90" : "bg-white/15 hover:bg-white/25";
  return (
    <span className="flex flex-col items-center gap-1.5">
      <button type="button" aria-label={label} title={label} onClick={onClick} className={`flex items-center justify-center rounded-full text-white transition active:scale-95 ${bg} ${tone === "on" ? "!text-[#111]" : ""}`} style={{ width: big ? 68 : 58, height: big ? 68 : 58 }}>
        {children}
      </button>
      <span className="text-[0.75rem] text-white/80">{label}</span>
    </span>
  );
}

export function CallOverlay() {
  const c = useCall();
  const { profiles } = useProfiles(true);
  const peer = profiles.find((p) => p.user_id === c.peerId);
  const [now, setNow] = useState(0);
  const [shareErr, setShareErr] = useState("");
  const [devOpen, setDevOpen] = useState(false);
  const [sink, setSink] = useState("");
  const live = c.phase === "outgoing" || c.phase === "connecting" || c.phase === "active";
  const level = useMicLevel(c.local, live && !c.muted);
  useEffect(() => {
    if (c.phase !== "active") return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [c.phase]);

  if (c.phase === "idle") return null;

  if (c.phase === "incoming") {
    return (
      <div role="dialog" data-theme="scuro" aria-label={`Chiamata da ${c.peerName}`} className="call-in fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[95] mx-auto max-w-sm rounded-2xl bg-[var(--surface-elevated)] p-5 text-white shadow-[var(--shadow-popover)] ring-1 ring-white/10 backdrop-blur-xl sm:right-5 sm:left-auto sm:mx-0">
        <div className="flex items-center gap-4">
          <span className="relative">
            <span className="absolute inset-0 animate-ping rounded-full bg-[var(--success)]/40" />
            <Face name={c.peerName} url={peer?.avatar_url} size={56} />
          </span>
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold">{c.peerName}</div>
            <div className="text-sm text-white/70">{c.video ? "Videochiamata in arrivo…" : "Chiamata vocale in arrivo…"}</div>
          </div>
        </div>
        <div className="mt-5 flex justify-around">
          <RoundButton label="Rifiuta" tone="red" onClick={rejectCall}>
            <PhoneOff size={24} />
          </RoundButton>
          {c.video && (
            <RoundButton label="Solo audio" tone="green" onClick={() => void acceptCall(false)}>
              <Phone size={24} />
            </RoundButton>
          )}
          <RoundButton label={c.video ? "Con video" : "Rispondi"} tone="green" onClick={() => void acceptCall()}>
            {c.video ? <Video size={24} /> : <Phone size={24} />}
          </RoundButton>
        </div>
      </div>
    );
  }

  const hasRemoteVideo = (c.peerScreen || (c.video && !c.peerCamOff)) && !!c.remote?.getVideoTracks().length;
  const status =
    c.phase === "ended" ? c.note : c.phase === "active" ? (c.note || fmtDuration(Math.max(0, now - c.since))) : c.phase === "connecting" ? c.note || "Collego…" : c.note || "Squilla…";

  return (
    <div role="dialog" data-theme="scuro" aria-label={`Chiamata con ${c.peerName}`} className="call-in fixed inset-0 z-[95] flex flex-col bg-[var(--bg-app)] text-white">
      {hasRemoteVideo ? (
        <Media stream={c.remote} muted className={`absolute inset-0 h-full w-full ${c.peerScreen ? "bg-black object-contain" : "object-cover"}`} />
      ) : (
        <div className="absolute inset-0 bg-[var(--bg-app)]" />
      )}
      <RemoteAudio stream={c.remote} sink={sink} />

      <div className="relative flex flex-1 flex-col items-center justify-center gap-4 px-6 pt-[env(safe-area-inset-top)] text-center">
        {!hasRemoteVideo && (
          <>
            <span className="relative">
              {(c.phase === "outgoing" || c.phase === "connecting") && <span className="absolute -inset-3 animate-pulse rounded-full bg-white/10" />}
              <Face name={c.peerName} url={peer?.avatar_url} size={128} />
            </span>
            <div className="text-2xl font-semibold">{c.peerName}</div>
            <div className="text-white/70 tabular-nums">{status}</div>
            {c.video && c.phase === "active" && c.peerCamOff && <div className="text-sm text-white/60">Ha spento la fotocamera</div>}
          </>
        )}
      </div>
      {hasRemoteVideo && (
        <div className="absolute top-[max(1rem,env(safe-area-inset-top))] left-4 rounded-full bg-black/40 px-3 py-1.5 text-sm backdrop-blur">
          <span className="font-semibold">{c.peerName}</span> <span className="tabular-nums text-white/80">· {c.peerScreen ? "condivide lo schermo · " : ""}{status}</span>
        </div>
      )}

      {c.sharing && (
        <div className="absolute top-[max(1rem,env(safe-area-inset-top))] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--success)] text-[var(--text-inverse)] py-1.5 pr-1.5 pl-3 text-sm font-medium shadow-lg">
          <ScreenShare size={16} /> Stai condividendo lo schermo
          <button type="button" onClick={() => void stopScreenShare()} className="rounded-full bg-black/25 px-2.5 py-0.5 hover:bg-black/40">Interrompi</button>
        </div>
      )}
      {shareErr && <div className="absolute bottom-36 left-1/2 -translate-x-1/2 rounded-xl bg-black/60 px-3 py-2 text-sm">{shareErr}</div>}
      {c.video && c.local && !c.camOff && !c.sharing && (
        <Media stream={c.local} muted mirror className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 aspect-[3/4] w-28 rounded-2xl object-cover shadow-xl ring-1 ring-white/20 sm:w-44" />
      )}

      {c.phase !== "ended" && (
        <div className="relative flex justify-center gap-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 sm:gap-8">
          <span className="relative">
            {/* l'alone verde si muove quando il microfono ti sente */}
            {!c.muted && <span aria-hidden className="pointer-events-none absolute top-0 left-1/2 h-[58px] w-[58px] -translate-x-1/2 rounded-full ring-[var(--success)] transition-[box-shadow] duration-75" style={{ boxShadow: `0 0 0 ${Math.round(level * 7)}px rgb(34 164 71 / ${0.25 + level * 0.6})` }} />}
            <RoundButton label={c.muted ? "Riattiva" : "Muto"} tone={c.muted ? "on" : "glass"} onClick={toggleMute}>
              {c.muted ? <MicOff size={24} /> : <Mic size={24} />}
            </RoundButton>
          </span>
          {c.video && (
            <RoundButton label={c.camOff ? "Accendi video" : "Spegni video"} tone={c.camOff ? "on" : "glass"} onClick={toggleCam}>
              {c.camOff ? <VideoOff size={24} /> : <Video size={24} />}
            </RoundButton>
          )}
          {c.phase === "active" && canShareScreen() && (
            <RoundButton
              label={c.sharing ? "Interrompi" : "Schermo"}
              tone={c.sharing ? "on" : "glass"}
              onClick={() => {
                setShareErr("");
                (c.sharing ? stopScreenShare() : startScreenShare()).catch((e: Error) => setShareErr(e.message));
              }}
            >
              {c.sharing ? <ScreenShareOff size={24} /> : <ScreenShare size={24} />}
            </RoundButton>
          )}
          <RoundButton label="Dispositivi" tone={devOpen ? "on" : "glass"} onClick={() => setDevOpen((o) => !o)}>
            <Settings2 size={24} />
          </RoundButton>
          <RoundButton label="Chiudi" tone="red" big onClick={hangUp}>
            <PhoneOff size={28} />
          </RoundButton>
        </div>
      )}
      {devOpen && c.phase !== "ended" && <DevicePanel level={level} muted={c.muted} hasVideo={!!c.local?.getVideoTracks().length} onClose={() => setDevOpen(false)} onSpeaker={(id) => { setSpeaker(id); setSink(id); }} />}
      {c.phase === "ended" && <div className="pb-[max(2.5rem,env(safe-area-inset-bottom))]" />}
    </div>
  );
}

type Dev = { id: string; label: string };

/** Scelta di microfono, fotocamera e altoparlante, con la barra del volume per capire se il microfono ti sente. */
function DevicePanel({ level, muted, hasVideo, onClose, onSpeaker }: { level: number; muted: boolean; hasVideo: boolean; onClose: () => void; onSpeaker: (id: string) => void }) {
  const [devs, setDevs] = useState<{ mic: Dev[]; cam: Dev[]; speaker: Dev[] } | null>(null);
  const [cur, setCur] = useState(devicePrefs);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    const load = () => void listDevices().then((d) => alive && setDevs(d));
    load();
    navigator.mediaDevices.addEventListener("devicechange", load);
    return () => {
      alive = false;
      navigator.mediaDevices.removeEventListener("devicechange", load);
    };
  }, []);
  const change = (kind: "mic" | "cam", id: string) => {
    setErr("");
    setCur((c) => ({ ...c, [kind]: id }));
    switchDevice(kind, id).catch((e: Error) => setErr(e.message));
  };
  const canSpeaker = typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
  const sel = "w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-white outline-none focus:border-white/40 [&>option]:text-black";
  return (
    <div className="call-in absolute inset-x-3 bottom-36 z-10 mx-auto max-w-md rounded-2xl bg-[var(--surface-elevated)] p-4 shadow-[var(--shadow-popover)] ring-1 ring-[var(--border-default)]">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-semibold">Dispositivi</span>
        <button type="button" aria-label="Chiudi" onClick={onClose} className="rounded-full p-1 text-white/70 hover:bg-white/10">
          <X size={18} />
        </button>
      </div>
      {!devs ? (
        <p className="text-sm text-white/70">Cerco i dispositivi…</p>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <label className="flex flex-col gap-1.5">
            <span className="text-white/70">Microfono</span>
            <select className={sel} value={cur.mic ?? ""} onChange={(e) => change("mic", e.target.value)}>
              {!cur.mic && <option value="">Predefinito del sistema</option>}
              {devs.mic.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
            <span className="flex items-center gap-2">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-[var(--success)] transition-[width] duration-75" style={{ width: `${Math.round((muted ? 0 : level) * 100)}%` }} />
              </span>
              <span className="w-40 text-right text-[0.8rem] text-white/60">{muted ? "Microfono spento" : level > 0.04 ? "Ti sento" : "Parla per provarlo"}</span>
            </span>
          </label>
          {hasVideo && devs.cam.length > 1 && (
            <label className="flex flex-col gap-1.5">
              <span className="text-white/70">Fotocamera</span>
              <select className={sel} value={cur.cam ?? ""} onChange={(e) => change("cam", e.target.value)}>
                {!cur.cam && <option value="">Predefinita</option>}
                {devs.cam.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          )}
          {canSpeaker && devs.speaker.length > 1 && (
            <label className="flex flex-col gap-1.5">
              <span className="text-white/70">Altoparlante</span>
              <select className={sel} value={cur.speaker ?? ""} onChange={(e) => { setCur((c) => ({ ...c, speaker: e.target.value })); onSpeaker(e.target.value); }}>
                {!cur.speaker && <option value="">Predefinito del sistema</option>}
                {devs.speaker.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
          )}
          {err && <p className="text-[var(--danger)]">{err}</p>}
          <p className="text-[0.8rem] text-white/50">La scelta resta salvata per le prossime chiamate.</p>
        </div>
      )}
    </div>
  );
}
