"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, ScreenShare, ScreenShareOff, Video, VideoOff } from "lucide-react";
import { useHub } from "@/lib/store";
import { useProfiles } from "@/lib/people";
import { displayName } from "@/lib/games/useGame";
import { acceptCall, canShareScreen, fmtDuration, hangUp, rejectCall, startScreenShare, stopScreenShare, toggleCam, toggleMute, useCall, useCallHost } from "@/lib/calls";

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

function RemoteAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.srcObject = stream;
    if (stream) void ref.current.play().catch(() => {});
  }, [stream]);
  return <audio ref={ref} autoPlay />;
}

function Face({ name, url, size }: { name: string; url?: string | null; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- foto profilo
  if (url) return <img src={url} alt="" referrerPolicy="no-referrer" className="rounded-full object-cover shadow-lg" style={{ width: size, height: size }} />;
  return (
    <span className="flex items-center justify-center rounded-full bg-gradient-to-b from-[#5b5b66] to-[#3a3a42] font-semibold text-white shadow-lg" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {(name || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

function RoundButton({ label, onClick, tone = "glass", children, big }: { label: string; onClick: () => void; tone?: "glass" | "red" | "green" | "on"; children: React.ReactNode; big?: boolean }) {
  const bg = tone === "red" ? "bg-[#e5372b] hover:bg-[#cf2c21]" : tone === "green" ? "bg-[#22a447] hover:bg-[#1c8f3d]" : tone === "on" ? "bg-white text-[#111] hover:bg-white/90" : "bg-white/15 hover:bg-white/25";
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
      <div role="dialog" aria-label={`Chiamata da ${c.peerName}`} className="call-in fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[95] mx-auto max-w-sm rounded-3xl bg-[#18181b]/95 p-5 text-white shadow-2xl ring-1 ring-white/10 backdrop-blur-xl sm:right-5 sm:left-auto sm:mx-0">
        <div className="flex items-center gap-4">
          <span className="relative">
            <span className="absolute inset-0 animate-ping rounded-full bg-[#22a447]/40" />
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
    c.phase === "ended" ? c.note : c.phase === "active" ? (c.note || fmtDuration(Math.max(0, now - c.since))) : c.phase === "connecting" ? "Collego…" : c.note || "Squilla…";

  return (
    <div role="dialog" aria-label={`Chiamata con ${c.peerName}`} className="call-in fixed inset-0 z-[95] flex flex-col bg-[#0f0f12] text-white">
      {hasRemoteVideo ? (
        <Media stream={c.remote} muted className={`absolute inset-0 h-full w-full ${c.peerScreen ? "bg-black object-contain" : "object-cover"}`} />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,#2a2a33,#0f0f12_70%)]" />
      )}
      <RemoteAudio stream={c.remote} />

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
        <div className="absolute top-[max(1rem,env(safe-area-inset-top))] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#22a447] py-1.5 pr-1.5 pl-3 text-sm font-medium shadow-lg">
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
          <RoundButton label={c.muted ? "Riattiva" : "Muto"} tone={c.muted ? "on" : "glass"} onClick={toggleMute}>
            {c.muted ? <MicOff size={24} /> : <Mic size={24} />}
          </RoundButton>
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
          <RoundButton label="Chiudi" tone="red" big onClick={hangUp}>
            <PhoneOff size={28} />
          </RoundButton>
        </div>
      )}
      {c.phase === "ended" && <div className="pb-[max(2.5rem,env(safe-area-inset-bottom))]" />}
    </div>
  );
}
