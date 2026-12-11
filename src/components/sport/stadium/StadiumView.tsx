"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ExternalLink, MapPin, Users } from "lucide-react";
import { createMap } from "@/lib/maps";
import "maplibre-gl/dist/maplibre-gl.css";
import Stadium3D from "./Stadium3D";
import { famousSpec, genericSpec } from "./model";
import { venueWiki, type VenueWiki } from "./wiki";

/** Edifici veri in 3D (OpenStreetMap), con la vista che gira attorno allo stadio. */
function Map3D({ lat, lon }: { lat: number; lon: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [spin, setSpin] = useState(true);
  const spinRef = useRef(spin);
  useEffect(() => {
    spinRef.current = spin;
  }, [spin]);
  useEffect(() => {
    if (!box.current) return;
    let map: { remove: () => void } | null = null;
    let raf = 0;
    let dead = false;
    void createMap(box.current, { center: [lon, lat], zoom: 16.1 }).then(({ map: m }) => {
      if (dead) return m.remove();
      map = m;
      m.setPitch(62);
      m.setMaxPitch(80);
      m.on("load", () => {
        // gli edifici in rilievo un po' più evidenti
        for (const l of m.getStyle().layers ?? []) if (l.type === "fill-extrusion") m.setPaintProperty(l.id, "fill-extrusion-opacity", 0.92);
      });
      const turn = () => {
        if (spinRef.current && !m.isMoving()) m.setBearing((m.getBearing() + 0.08) % 360);
        raf = requestAnimationFrame(turn);
      };
      turn();
      m.on("mousedown", () => setSpin(false));
    });
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      map?.remove();
    };
  }, [lat, lon]);
  return (
    <div className="flex flex-col gap-2">
      <div ref={box} className="h-[28rem] w-full overflow-hidden rounded-xl bg-hover" />
      <div className="flex flex-wrap items-center gap-4 text-[0.9em]">
        <label className="flex items-center gap-2"><input type="checkbox" checked={spin} onChange={(e) => setSpin(e.target.checked)} /> Ruota da sola</label>
        <span className="text-muted">Edifici e alture da OpenStreetMap. Tasto destro (o Ctrl) e trascina per inclinare.</span>
      </div>
    </div>
  );
}

export default function StadiumView() {
  const p = useSearchParams();
  const router = useRouter();
  const name = p.get("n") ?? "";
  const city = p.get("c") ?? undefined;
  const sport = p.get("s") ?? "calcio";
  const capParam = Number(p.get("cap")) || undefined;
  const photo = p.get("img") ?? undefined;
  const indoor = p.get("in") === "1";
  const [wiki, setWiki] = useState<VenueWiki | null | undefined>(undefined);
  const [view, setView] = useState<"modello" | "mappa">("modello");

  useEffect(() => {
    if (!name) return;
    let dead = false;
    venueWiki(name, city)
      .then((w) => !dead && setWiki(w))
      .catch(() => !dead && setWiki(null));
    return () => {
      dead = true;
    };
  }, [name, city]);

  const famous = famousSpec(name) ?? (wiki ? famousSpec(wiki.label) : null);
  const capacity = wiki?.capacity ?? capParam;
  const spec = useMemo(() => famous?.spec ?? genericSpec(sport, capacity, indoor), [famous?.spec, sport, capacity, indoor]);
  const img = wiki?.image ?? photo;
  const hasMap = wiki?.lat !== undefined && wiki?.lon !== undefined;

  if (!name) return <div className="page"><p className="card text-muted">Stadio non indicato.</p></div>;
  return (
    <div className="page flex flex-col gap-4">
      <button className="chip inline-flex items-center gap-1.5 self-start" onClick={() => router.back()}><ArrowLeft size={15} /> Indietro</button>
      <section className="relative overflow-hidden rounded-2xl bg-[#0c0c11] text-white">
        {img && (
          // eslint-disable-next-line @next/next/no-img-element -- foto libera da Wikimedia Commons o ESPN
          <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} />
        )}
        <div className="relative flex min-h-56 flex-col justify-end gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6">
          <h1 className="text-[2em] font-extrabold leading-tight">{wiki?.label ?? famous?.title ?? name}</h1>
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-white/85">
            {(wiki?.place ?? city) && <span className="inline-flex items-center gap-1"><MapPin size={15} /> {wiki?.place ?? city}</span>}
            {capacity && <span className="inline-flex items-center gap-1"><Users size={15} /> {capacity.toLocaleString("it-IT")} posti</span>}
            {wiki?.opened && <span>Inaugurato nel {wiki.opened}</span>}
          </p>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-2 font-semibold">In 3D</h2>
            <button className={`chip ${view === "modello" ? "chip-active" : ""}`} onClick={() => setView("modello")}>Modello</button>
            <button className={`chip ${view === "mappa" ? "chip-active" : ""}`} onClick={() => setView("mappa")} disabled={!hasMap} title={hasMap ? undefined : "Posizione non trovata"}>Edifici reali</button>
          </div>
          {view === "modello" || !hasMap ? <Stadium3D key={name} spec={spec} label={wiki?.label ?? name} /> : <Map3D lat={wiki!.lat!} lon={wiki!.lon!} />}
          <p className="text-[0.8em] text-muted">
            {famous
              ? `Modello stilizzato di ${famous.title} costruito dall'hub (forma, anelli, copertura e dettagli principali), non un rilievo esatto.`
              : "Modello generico costruito dall'hub in base allo sport e alla capienza: per questo impianto non c'è una ricostruzione dedicata."}
          </p>
        </section>
        <section className="card flex flex-col gap-3">
          <h2 className="font-semibold">Scheda</h2>
          {wiki === undefined && <p className="text-muted">Cerco lo stadio su Wikipedia…</p>}
          {wiki === null && <p className="text-muted">Scheda non trovata su Wikidata.</p>}
          {wiki && (
            <>
              {wiki.description && <p className="text-muted first-letter:uppercase">{wiki.description}</p>}
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[0.95em]">
                {capacity && (<><dt className="text-muted">Capienza</dt><dd className="font-medium">{capacity.toLocaleString("it-IT")}</dd></>)}
                {wiki.opened && (<><dt className="text-muted">Apertura</dt><dd className="font-medium">{wiki.opened}</dd></>)}
                {!!wiki.architect?.length && (<><dt className="text-muted">Progetto</dt><dd className="font-medium">{wiki.architect.join(", ")}</dd></>)}
                {!!wiki.tenants?.length && (<><dt className="text-muted">Ci giocano</dt><dd className="font-medium">{wiki.tenants.slice(0, 6).join(", ")}</dd></>)}
              </dl>
              {wiki.extract && <p className="text-[0.95em] leading-relaxed">{wiki.extract}</p>}
              {wiki.wikiUrl && (
                <a href={wiki.wikiUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[0.9em] text-primary hover:underline">
                  Leggi su Wikipedia <ExternalLink size={13} />
                </a>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
