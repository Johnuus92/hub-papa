"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Camera, Trash2 } from "lucide-react";
import { useHub } from "@/lib/store";

/** Riduce la foto a un quadrato di 160px (JPEG): pochi KB, si salva insieme ai dati dell'hub. */
async function squareThumb(file: File, size = 160): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close();
  return c.toDataURL("image/jpeg", 0.82);
}

/** Foto profilo: quella scelta qui vince su quella di Google ed è visibile anche in chat agli altri. */
export default function AvatarPicker() {
  const { state, update, session } = useHub();
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const google = session?.user.user_metadata?.avatar_url as string | undefined;
  const current = state.settings.avatar || google;
  const name = state.settings.userName || session?.user.email || "?";

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr("");
    try {
      const avatar = await squareThumb(f);
      update((s) => ({ ...s, settings: { ...s.settings, avatar } }));
    } catch {
      setErr("Non riesco a leggere questa immagine: prova con una foto JPG o PNG.");
    }
  }

  return (
    <div className="flex items-center gap-4">
      <button className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-primary/15" onClick={() => input.current?.click()} aria-label="Cambia foto profilo">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[1.8em] font-semibold text-primary">{name[0]?.toUpperCase()}</span>
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
          <Camera size={22} />
        </span>
      </button>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => input.current?.click()}>
            <Camera size={15} /> {state.settings.avatar ? "Cambia foto" : "Scegli una foto"}
          </button>
          {state.settings.avatar && (
            <button className="btn" onClick={() => update((s) => ({ ...s, settings: { ...s.settings, avatar: undefined } }))}>
              <Trash2 size={15} /> {google ? "Torna a quella di Google" : "Togli"}
            </button>
          )}
        </div>
        <p className="text-[0.85em] text-muted">La vedono anche gli altri nella chat e quando li tagghi.</p>
        {err && <p className="text-[0.85em] text-critical">{err}</p>}
      </div>
      <input ref={input} type="file" accept="image/*" className="sr-only" onChange={pick} />
    </div>
  );
}
