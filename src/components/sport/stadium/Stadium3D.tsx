"use client";

import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";
import { fieldSize, type Field, type StadiumSpec } from "./model";

type THREE = typeof THREE_NS;

/** Punto della superellisse di semiassi a, b ed esponente n, all'angolo t. */
function sup(t: number, a: number, b: number, n: number): [number, number] {
  const c = Math.cos(t),
    s = Math.sin(t);
  return [a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n)];
}

/** Disegna il terreno di gioco su una tela, con le linee giuste per ogni sport. */
function fieldCanvas(f: Field, track: boolean, L: number, W: number): HTMLCanvasElement {
  const px = 10;
  const c = document.createElement("canvas");
  c.width = Math.round(L * px);
  c.height = Math.round(W * px);
  const g = c.getContext("2d")!;
  const X = (m: number) => c.width / 2 + m * px;
  const Y = (m: number) => c.height / 2 + m * px;
  g.lineWidth = 0.25 * px;
  g.strokeStyle = "rgba(255,255,255,.9)";
  if (f === "basket") {
    g.fillStyle = "#c98a4b";
    g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < c.height; i += px * 0.6) {
      g.fillStyle = i % (px * 1.2) ? "rgba(0,0,0,.04)" : "rgba(255,255,255,.03)";
      g.fillRect(0, i, c.width, px * 0.6);
    }
    g.strokeRect(X(-14), Y(-7.5), 28 * px, 15 * px);
    g.beginPath();
    g.moveTo(X(0), Y(-7.5));
    g.lineTo(X(0), Y(7.5));
    g.stroke();
    g.beginPath();
    g.arc(X(0), Y(0), 1.8 * px, 0, Math.PI * 2);
    g.stroke();
    for (const s of [-1, 1]) {
      g.fillStyle = "rgba(29,66,138,.75)";
      g.fillRect(s < 0 ? X(-14) : X(14 - 5.8), Y(-2.45), 5.8 * px, 4.9 * px);
      g.strokeRect(s < 0 ? X(-14) : X(14 - 5.8), Y(-2.45), 5.8 * px, 4.9 * px);
      g.beginPath();
      g.arc(X(s * (14 - 1.575)), Y(0), 6.75 * px, s < 0 ? -1.37 : Math.PI - 1.37 + 0.0, s < 0 ? 1.37 : Math.PI + 1.37);
      g.stroke();
    }
    return c;
  }
  if (f === "hockey") {
    g.fillStyle = "#eef4f8";
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = "#c62828";
    g.beginPath();
    g.moveTo(X(0), Y(-15));
    g.lineTo(X(0), Y(15));
    g.stroke();
    g.strokeStyle = "#1e40af";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(X(s * 8.5), Y(-15));
      g.lineTo(X(s * 8.5), Y(15));
      g.stroke();
    }
    return c;
  }
  // erba a strisce
  const stripes = f === "football" ? 24 : 14;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? "#2f8a4c" : "#2a7d44";
    g.fillRect((i / stripes) * c.width, 0, c.width / stripes + 1, c.height);
  }
  if (track) {
    g.fillStyle = "#b5523b";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#2f8a4c";
    g.beginPath();
    g.roundRect(X(-60), Y(-38), 120 * px, 76 * px, 36 * px);
    g.fill();
  }
  if (f === "football") {
    const hl = 50,
      hw = 24.4;
    g.fillStyle = "rgba(20,40,120,.85)";
    g.fillRect(X(-60), Y(-hw), 10 * px, 2 * hw * px);
    g.fillStyle = "rgba(160,20,30,.85)";
    g.fillRect(X(50), Y(-hw), 10 * px, 2 * hw * px);
    g.strokeRect(X(-60), Y(-hw), 120 * px, 2 * hw * px);
    for (let yd = 0; yd <= 100; yd += 5) {
      const x = X(-hl + yd);
      g.lineWidth = (yd % 10 ? 0.15 : 0.3) * px;
      g.beginPath();
      g.moveTo(x, Y(-hw));
      g.lineTo(x, Y(hw));
      g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,.9)";
    g.font = `bold ${2.2 * px}px sans-serif`;
    g.textAlign = "center";
    for (let yd = 10; yd < 100; yd += 10) g.fillText(String(yd <= 50 ? yd : 100 - yd), X(-hl + yd), Y(hw - 4));
    return c;
  }
  // calcio
  g.strokeRect(X(-52.5), Y(-34), 105 * px, 68 * px);
  g.beginPath();
  g.moveTo(X(0), Y(-34));
  g.lineTo(X(0), Y(34));
  g.stroke();
  g.beginPath();
  g.arc(X(0), Y(0), 9.15 * px, 0, Math.PI * 2);
  g.stroke();
  for (const s of [-1, 1]) {
    g.strokeRect(s < 0 ? X(-52.5) : X(52.5 - 16.5), Y(-20.15), 16.5 * px, 40.3 * px);
    g.strokeRect(s < 0 ? X(-52.5) : X(52.5 - 5.5), Y(-9.15), 5.5 * px, 18.3 * px);
  }
  return c;
}

function build(T: THREE, scene: THREE_NS.Scene, spec: StadiumSpec) {
  const [L, W] = fieldSize(spec.field, spec.track);
  const a0 = L / 2 + 2,
    b0 = W / 2 + 2;
  const n = spec.shape;
  const SEG = 180;
  const roofGroup = new T.Group();

  // terreno di gioco
  const tex = new T.CanvasTexture(fieldCanvas(spec.field, !!spec.track, L, W));
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const field = new T.Mesh(new T.PlaneGeometry(L, W), new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);
  // bordo attorno al campo
  const apron = new T.Mesh(new T.ShapeGeometry(new T.Shape(Array.from({ length: SEG }, (_, i) => new T.Vector2(...sup((i / SEG) * Math.PI * 2, a0 + 1, b0 + 1, n))))), new T.MeshStandardMaterial({ color: spec.indoor ? "#2a2a2e" : "#3b6e45", roughness: 1 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.05;
  scene.add(apron);

  // anelli: ogni anello è una superficie a gradoni colorata a file alterne
  let inner = 0; // distanza dal bordo campo
  let base = 0.8;
  let top = 0;
  let outer = 0;
  spec.tiers.forEach((tier, ti) => {
    const ROWS = Math.max(6, Math.round(tier.depth / 1.6));
    const start = ti === 0 ? 0 : inner;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const seat = new T.Color(spec.seats[ti % spec.seats.length]);
    const dark = seat.clone().multiplyScalar(0.72);
    const verts = (d: number, h: number, c: THREE_NS.Color) => {
      const first = pos.length / 3;
      for (let i = 0; i <= SEG; i++) {
        const [x, z] = sup((i / SEG) * Math.PI * 2, a0 + d, b0 + d, n);
        pos.push(x, h, z);
        col.push(c.r, c.g, c.b);
      }
      return first;
    };
    const strip = (r0: number, r1: number) => {
      for (let i = 0; i < SEG; i++) idx.push(r0 + i, r1 + i, r0 + i + 1, r0 + i + 1, r1 + i, r1 + i + 1);
    };
    // parapetto anteriore
    let prev = verts(start, base, dark);
    const row = verts(start, base + 1.1, dark);
    strip(prev, row);
    for (let r = 0; r < ROWS; r++) {
      const d0 = start + (r / ROWS) * tier.depth;
      const d1 = start + ((r + 1) / ROWS) * tier.depth;
      const h0 = base + 1.1 + (r / ROWS) * tier.rise;
      const h1 = base + 1.1 + ((r + 1) / ROWS) * tier.rise;
      const c = r % 2 ? seat : dark;
      // pedata e alzata: il gradone
      const tA = verts(d0, h0, c);
      const tB = verts(d1, h0, c);
      strip(tA, tB);
      const uA = verts(d1, h0, dark);
      const uB = verts(d1, h1, dark);
      strip(uA, uB);
      prev = uB;
    }
    void prev;
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    // sottotetto dell'anello (chiude lo sbalzo) se non è il primo
    if (ti > 0) {
      const under = new T.BufferGeometry();
      const p2: number[] = [];
      const i2: number[] = [];
      for (let i = 0; i <= SEG; i++) {
        const t = (i / SEG) * Math.PI * 2;
        const [x0, z0] = sup(t, a0 + start, b0 + start, n);
        const [x1, z1] = sup(t, a0 + start + tier.depth, b0 + start + tier.depth, n);
        p2.push(x0, base, z0, x1, base + tier.rise * 0.6, z1);
      }
      for (let i = 0; i < SEG; i++) i2.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      under.setAttribute("position", new T.Float32BufferAttribute(p2, 3));
      under.setIndex(i2);
      under.computeVertexNormals();
      scene.add(new T.Mesh(under, new T.MeshStandardMaterial({ color: "#3f3f46", side: T.DoubleSide, roughness: 1 })));
    }
    top = base + 1.1 + tier.rise;
    outer = start + tier.depth;
    // l'anello sopra parte un po' arretrato e sporge sopra questo
    inner = start + tier.depth * 0.55;
    base = top + (tier.gap ?? 2.5) + 1.5;
  });

  // facciata esterna
  const facadeH = top + 3;
  const fShape = new T.CylinderGeometry(1, 1, facadeH, SEG, 1, true);
  const fp = fShape.attributes.position as THREE_NS.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const t = Math.atan2(fp.getZ(i), fp.getX(i));
    const [x, z] = sup(t, a0 + outer + 1.5, b0 + outer + 1.5, n);
    fp.setXYZ(i, x, fp.getY(i) + facadeH / 2, z);
  }
  fShape.computeVertexNormals();
  const ext = spec.extras ?? [];
  const facadeMat = new T.MeshStandardMaterial({
    color: spec.facade,
    roughness: ext.includes("nastri") ? 0.25 : 0.7,
    metalness: ext.includes("nastri") ? 0.8 : 0.05,
    side: T.DoubleSide,
    ...(ext.includes("pelle") ? { emissive: new T.Color(spec.facade), emissiveIntensity: 0.55 } : {}),
  });
  const facade = new T.Mesh(fShape, facadeMat);
  facade.castShadow = true;
  scene.add(facade);
  // pannelli a rombi (Allianz Arena) o nastri orizzontali: righe sottili sulla facciata
  if (ext.includes("pelle") || ext.includes("nastri")) {
    for (let k = 1; k < 7; k++) {
      const h = (k / 7) * facadeH;
      const ring = new T.BufferGeometry().setFromPoints(Array.from({ length: SEG + 1 }, (_, i) => {
        const [x, z] = sup((i / SEG) * Math.PI * 2, a0 + outer + 1.6, b0 + outer + 1.6, n);
        return new T.Vector3(x, h, z);
      }));
      scene.add(new T.Line(ring, new T.LineBasicMaterial({ color: ext.includes("pelle") ? "#fecaca" : "#ffffff" })));
    }
  }
  if (ext.includes("anello-led")) {
    const ring = new T.Mesh(new T.TorusGeometry(1, 0.6, 6, SEG), new T.MeshStandardMaterial({ color: "#60a5fa", emissive: new T.Color("#3b82f6"), emissiveIntensity: 1.2 }));
    const rp = ring.geometry.attributes.position as THREE_NS.BufferAttribute;
    for (let i = 0; i < rp.count; i++) {
      const t = Math.atan2(rp.getY(i), rp.getX(i));
      const [x, z] = sup(t, a0 + outer + 1.7, b0 + outer + 1.7, n);
      rp.setXYZ(i, x, facadeH - 1 + rp.getZ(i), z);
    }
    ring.geometry.computeVertexNormals();
    scene.add(ring);
  }

  // copertura
  const roofMat = new T.MeshStandardMaterial({ color: spec.roofColor ?? "#e5e7eb", roughness: 0.5, transparent: true, opacity: spec.roof === "full" || spec.roof === "dome" ? 0.55 : 0.92, side: T.DoubleSide });
  const roofY = facadeH + 4;
  if (spec.roof === "canopy" || spec.roof === "retractable") {
    const depth = spec.roofDepth ?? 25;
    const g = new T.BufferGeometry();
    const p: number[] = [];
    const id: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      const t = (i / SEG) * Math.PI * 2;
      const [x0, z0] = sup(t, a0 + outer + 2, b0 + outer + 2, n);
      const [x1, z1] = sup(t, a0 + Math.max(-4, outer + 2 - depth), b0 + Math.max(-4, outer + 2 - depth), n);
      p.push(x0, roofY, z0, x1, roofY - 3, z1);
    }
    for (let i = 0; i < SEG; i++) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setIndex(id);
    g.computeVertexNormals();
    const m = new T.Mesh(g, roofMat);
    m.castShadow = true;
    roofGroup.add(m);
    if (spec.roof === "retractable") {
      // tetto mobile semichiuso: due pannelli centrali traslucidi
      const panel = new T.Mesh(new T.BoxGeometry(a0 * 0.9, 0.6, b0 * 0.9), new T.MeshStandardMaterial({ color: "#cbd5e1", transparent: true, opacity: 0.35 }));
      panel.position.set(-a0 * 0.5, roofY - 2, 0);
      roofGroup.add(panel);
    }
  } else if (spec.roof === "full") {
    const shape = new T.Shape(Array.from({ length: SEG }, (_, i) => new T.Vector2(...sup((i / SEG) * Math.PI * 2, a0 + outer + 2, b0 + outer + 2, n))));
    const m = new T.Mesh(new T.ShapeGeometry(shape), roofMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = roofY;
    roofGroup.add(m);
  } else if (spec.roof === "dome") {
    const d = new T.Mesh(new T.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), roofMat);
    d.scale.set(a0 + outer + 2, 14, b0 + outer + 2);
    d.position.y = facadeH;
    roofGroup.add(d);
  }

  // dettagli riconoscibili
  const concrete = new T.MeshStandardMaterial({ color: "#a8a29e", roughness: 0.9 });
  if (ext.includes("torri")) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const tw = new T.Mesh(new T.CylinderGeometry(6, 6, roofY + 8, 24), concrete);
        const [x, z] = sup(Math.atan2(sz * (b0 + outer), sx * (a0 + outer)), a0 + outer + 7, b0 + outer + 7, n);
        tw.position.set(x, (roofY + 8) / 2, z);
        tw.castShadow = true;
        scene.add(tw);
        // rampe a spirale accennate
        for (let k = 1; k < 6; k++) {
          const band = new T.Mesh(new T.TorusGeometry(6.2, 0.35, 6, 24), concrete);
          band.rotation.x = Math.PI / 2 + 0.15;
          band.position.set(x, (k / 6) * (roofY + 8), z);
          scene.add(band);
        }
      }
  }
  if (ext.includes("travi")) {
    const red = new T.MeshStandardMaterial({ color: "#c81e1e", roughness: 0.6 });
    for (const sz of [-1, 1]) {
      const beam = new T.Mesh(new T.BoxGeometry(2 * (a0 + outer + 10), 4, 4), red);
      beam.position.set(0, roofY + 4, sz * (b0 + outer - 6));
      beam.castShadow = true;
      roofGroup.add(beam);
    }
    for (const sx of [-1, 1]) {
      const beam = new T.Mesh(new T.BoxGeometry(4, 4, 2 * (b0 + outer + 6)), red);
      beam.position.set(sx * (a0 + outer - 8), roofY + 4, 0);
      roofGroup.add(beam);
    }
  }
  if (ext.includes("arco")) {
    const span = a0 + outer + 18;
    const h = spec.field === "football" ? 45 : 95;
    const curve = new T.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => {
      const u = i / 20;
      const x = -span + 2 * span * u;
      return new T.Vector3(x, h * (1 - (x / span) ** 2), spec.field === "football" ? 0 : -(b0 + outer) * 0.55);
    }));
    const arch = new T.Mesh(new T.TubeGeometry(curve, 80, 2.2, 10), new T.MeshStandardMaterial({ color: "#f8fafc", metalness: 0.4, roughness: 0.4 }));
    arch.castShadow = true;
    scene.add(arch);
  }
  if (ext.includes("piloni")) {
    const yellow = spec.seats[0] === "#facc15";
    const mat = new T.MeshStandardMaterial({ color: yellow ? "#facc15" : "#f8fafc", roughness: 0.5 });
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const [x, z] = sup(t, a0 + outer + 6, b0 + outer + 6, n);
      const pl = new T.Mesh(new T.CylinderGeometry(1.2, 1.6, roofY + 26, 10), mat);
      pl.position.set(x, (roofY + 26) / 2, z);
      pl.castShadow = true;
      scene.add(pl);
    }
  }
  scene.add(roofGroup);

  // terreno attorno
  const ground = new T.Mesh(new T.CircleGeometry(Math.max(a0, b0) + outer + 140, 64), new T.MeshStandardMaterial({ color: spec.indoor ? "#4b5563" : "#6b7280", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  ground.receiveShadow = true;
  scene.add(ground);

  return { roofGroup, radius: Math.max(a0, b0) + outer + 10, height: roofY };
}

/** Modello 3D navigabile: trascina per ruotare, rotella per lo zoom. */
export default function Stadium3D({ spec, label }: { spec: StadiumSpec; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const roofRef = useRef<THREE_NS.Group | null>(null);
  const ctlRef = useRef<{ autoRotate: boolean } | null>(null);
  const [roof, setRoof] = useState(!spec.indoor);
  const [spin, setSpin] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let dead = false;
    let cleanup = () => {};
    Promise.all([import("three"), import("three/addons/controls/OrbitControls.js")])
      .then(([T, { OrbitControls }]) => {
        if (dead) return;
        let renderer: THREE_NS.WebGLRenderer;
        try {
          renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        } catch {
          setErr("Questo computer non riesce a mostrare il 3D (WebGL non disponibile).");
          return;
        }
        const w = el.clientWidth,
          h = el.clientHeight;
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
        renderer.setSize(w, h);
        renderer.shadowMap.enabled = true;
        el.appendChild(renderer.domElement);
        const scene = new T.Scene();
        scene.background = new T.Color("#c7dcef");
        scene.fog = new T.Fog("#c7dcef", 400, 900);
        const { roofGroup, radius, height } = build(T, scene, spec);
        roofRef.current = roofGroup;
        roofGroup.visible = !spec.indoor;
        scene.add(new T.HemisphereLight("#ffffff", "#5b6470", 1.4));
        const sun = new T.DirectionalLight("#fff6e5", 2.2);
        sun.position.set(radius, radius * 1.4, radius * 0.6);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        const sc = sun.shadow.camera;
        sc.left = sc.bottom = -radius * 1.4;
        sc.right = sc.top = radius * 1.4;
        sc.far = radius * 5;
        scene.add(sun);
        const cam = new T.PerspectiveCamera(42, w / h, 1, 3000);
        cam.position.set(radius * 1.7, radius * 1.2 + height, radius * 1.55);
        const ctl = new OrbitControls(cam, renderer.domElement);
        ctl.target.set(0, height * 0.2, 0);
        ctl.enableDamping = true;
        ctl.maxPolarAngle = Math.PI / 2.08;
        ctl.minDistance = radius * 0.3;
        ctl.maxDistance = radius * 4;
        ctl.autoRotate = true;
        ctl.autoRotateSpeed = 0.6;
        ctlRef.current = ctl;
        let raf = 0;
        const loop = () => {
          ctl.update();
          renderer.render(scene, cam);
          raf = requestAnimationFrame(loop);
        };
        loop();
        const ro = new ResizeObserver(() => {
          const W = el.clientWidth,
            H = el.clientHeight;
          renderer.setSize(W, H);
          cam.aspect = W / H;
          cam.updateProjectionMatrix();
        });
        ro.observe(el);
        cleanup = () => {
          cancelAnimationFrame(raf);
          ro.disconnect();
          ctl.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => !dead && setErr("Non riesco a caricare il modello 3D."));
    return () => {
      dead = true;
      cleanup();
    };
  }, [spec]);

  useEffect(() => {
    if (roofRef.current) roofRef.current.visible = roof;
  }, [roof]);
  useEffect(() => {
    if (ctlRef.current) ctlRef.current.autoRotate = spin;
  }, [spin]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={box} className="relative h-[28rem] w-full overflow-hidden rounded-xl bg-[#c7dcef]" aria-label={`Modello 3D: ${label}`} role="img">
        {err && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-muted">{err}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-[0.9em]">
        <label className="flex items-center gap-2"><input type="checkbox" checked={spin} onChange={(e) => setSpin(e.target.checked)} /> Ruota da solo</label>
        {spec.roof !== "none" && <label className="flex items-center gap-2"><input type="checkbox" checked={roof} onChange={(e) => setRoof(e.target.checked)} /> Mostra la copertura</label>}
        <span className="text-muted">Trascina per girare, rotella per avvicinarti.</span>
      </div>
    </div>
  );
}
