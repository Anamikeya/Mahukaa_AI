"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Piece } from "@/lib/closet";

export type Rect = { x: number; y: number; w: number; h: number };
type Props = {
  pieces: Piece[]; index: number; onIndex: (i: number) => void; onTry: (p: Piece) => void;
  open: boolean; before: string | null; after: string | null; busy: boolean; calm: boolean; onMirror: (r: Rect) => void;
};

const GW = 0.98, GH = 1.42, VISIBLE = 6;
/** Long lists loop round, so the rail is full on both sides from the start. */
const loops = (n: number) => n > VISIBLE * 2 + 1;
const wrap = (i: number, n: number) => (loops(n) ? ((i % n) + n) % n : clamp(i, 0, Math.max(0, n - 1)));
const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;

/* ---------- Layout: mirror beside the wardrobe on wide screens, above it on phones ---------- */
function useLayout() {
  const { viewport, size } = useThree();
  const w = viewport.width, h = viewport.height, tall = size.width / size.height < 1.05;
  return useMemo(() => {
    if (tall) {
      const px = size.height / h, top = 122 / px, room = h - top - (size.width < 640 ? 252 : 160) / px, mh = Math.min(room * 0.54, w * 1.3), k = (room - mh - 14 / px) / 2.3;
      return { tall, w, mirror: { x: 0, y: h / 2 - top - mh / 2, h: mh }, box: { x: 0, y: h / 2 - top - room + 1.12 * k, k, w: w / k - 0.1, h: 2.0 } };
    }
    // Fit between the header and the piece card, whatever the window height.
    const top = 76, bottom = 150, px = size.height / h, k = Math.min((size.height - top - bottom) / px / 4.25, w / 9.4), y = (bottom - top) / 2 / px - 0.06 * k;
    return { tall, w, mirror: { x: -3.0 * k, y, h: 3.75 * k }, box: { x: 1.62 * k, y, k, w: 5.5, h: 3.75 } };
  }, [w, h, tall, size.height, size.width]);
}
type Layout = ReturnType<typeof useLayout>;

/* ---------- Clothes ---------- */
const cache = new Map<string, Promise<THREE.Texture>>();
/** Draws the product photo onto a hanging-garment shape: sloped shoulders and a soft hem. */
function garmentTexture(url: string) {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const img = new Image(); img.src = url; await img.decode();
      const W = 512, H = 742, c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d")!;
      g.beginPath(); g.moveTo(W * 0.42, 8); g.quadraticCurveTo(W / 2, 26, W * 0.58, 8);
      g.lineTo(W - 34, 70); g.quadraticCurveTo(W - 6, 82, W - 6, 116); g.lineTo(W - 2, H - 24);
      g.bezierCurveTo(W * 0.8, H + 4, W * 0.66, H - 26, W / 2, H - 10); g.bezierCurveTo(W * 0.34, H + 4, W * 0.2, H - 26, 2, H - 14);
      g.lineTo(6, 116); g.quadraticCurveTo(6, 82, 34, 70); g.closePath(); g.clip();
      const k = Math.max(W / img.width, H / img.height), dw = img.width * k, dh = img.height * k;
      g.drawImage(img, (W - dw) / 2, (H - dh) * 0.15, dw, dh);
      const fold = g.createLinearGradient(0, 0, W, 0);
      [[0, 0.32], [0.08, 0], [0.3, 0.05], [0.42, 0], [0.66, 0.06], [0.8, 0], [0.93, 0], [1, 0.32]].forEach(([s, a]) => fold.addColorStop(s, `rgba(30,5,5,${a})`));
      g.fillStyle = fold; g.fillRect(0, 0, W, H);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}
const cloth = new THREE.PlaneGeometry(GW, GH, 10, 16).translate(0, -GH / 2, 0);
const hook = new THREE.TorusGeometry(0.055, 0.009, 8, 24, Math.PI * 1.35);
const stem = new THREE.CylinderGeometry(0.009, 0.009, 0.1, 8);
const brass = new THREE.MeshStandardMaterial({ color: "#d3a45c", metalness: 0.75, roughness: 0.32 });

type Motion = { scroll: number; speed: number; drag: null | { i: number; x: number; y: number; px: number; py: number; mode: "" | "rail" | "pull"; from: number; target: THREE.Vector3; moved: number }; fly: null | { i: number; t: number; from: THREE.Vector3 } };

function Hanging({ piece, i, m, layout, calm, box, n }: { piece: Piece; i: number; n: number; m: React.RefObject<Motion>; layout: Layout; calm: boolean; box: number }) {
  const root = useRef<THREE.Group>(null), [tex, setTex] = useState<THREE.Texture | null>(null);
  const s = useRef({ swing: 0, v: 0, lastX: 0, pull: 0, seed: (i * 7919) % 100 });
  const mat = useMemo(() => {
    const u = { uSwing: { value: 0 }, uTime: { value: 0 }, uAir: { value: 0 } };
    const x = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, toneMapped: false });
    x.userData.u = u;
    x.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = `uniform float uSwing,uTime,uAir;\n${sh.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        float t = clamp(-position.y / ${GH.toFixed(2)}, 0.0, 1.0);
        transformed.x += uSwing * t * t;
        transformed.z += (sin(position.x * 8.0 + uTime * 1.7) * 0.02 + sin(position.y * 5.0 + uTime * 2.6) * 0.05 * uAir) * t;`);
    };
    return x;
  }, []);
  useEffect(() => { let on = true; garmentTexture(piece.image).then((t) => { if (on) { mat.map = t; mat.needsUpdate = true; setTex(t); } }, () => {}); return () => { on = false; }; }, [piece.image, mat]);
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(({ clock }, dtRaw) => {
    const g = root.current; if (!g) return;
    const dt = Math.min(dtRaw, 0.05), st = s.current, { scroll, drag, fly } = m.current;
    const raw = i - scroll, d = loops(n) ? raw - n * Math.round(raw / n) : raw, side = Math.sign(d), a = Math.min(Math.abs(d), 1);
    // The middle piece faces the shopper; its neighbours turn edge-on, as on a packed rail.
    const railX = side * (a * (layout.tall ? 0.8 : 1.3) + Math.max(0, Math.abs(d) - 1) * (layout.tall ? 0.34 : 0.42)), turn = -side * a * 1.02;
    const pulled = drag?.i === i && drag.mode === "pull", flying = fly?.i === i;
    let x = railX, y = 0, z = 0.12 + (1 - a) * 0.4, ry = turn, k = layout.tall ? 1 + (1 - a) * 0.1 : 1.5 + (1 - a) * 0.4;
    st.pull = damp(st.pull, pulled ? 1 : 0, 9, dt);
    if (pulled) { x = drag.target.x; y = drag.target.y; z = 1.3; ry = 0; k = layout.tall ? 0.95 : 1.55; }
    if (flying) {
      const e = 1 - (1 - fly.t) ** 3, mx = (layout.mirror.x - layout.box.x) / layout.box.k, my = (layout.mirror.y - layout.box.y) / layout.box.k + GH * 0.55 - railY(layout);
      x = THREE.MathUtils.lerp(fly.from.x, mx, e); y = THREE.MathUtils.lerp(fly.from.y, my, e) + Math.sin(e * Math.PI) * 0.35; z = THREE.MathUtils.lerp(1.3, 0.35, e); ry = Math.sin(e * Math.PI) * 0.7; k = THREE.MathUtils.lerp(layout.tall ? 0.95 : 1.55, 1, e);
      mat.opacity = 1 - Math.max(0, e - 0.7) / 0.3; mat.transparent = true;
    } else if (mat.transparent) { mat.opacity = 1; mat.transparent = false; }
    const hidden = !pulled && !flying && Math.abs(railX) > box / 2 - (layout.tall ? 0.1 : 0.4);
    g.visible = !!tex && !hidden;
    const lam = pulled ? 16 : flying ? 60 : 13;
    g.position.set(damp(g.position.x, x, lam, dt), damp(g.position.y, y, lam, dt), damp(g.position.z, z, lam, dt));
    g.rotation.y = damp(g.rotation.y, ry, lam, dt);
    g.scale.setScalar(damp(g.scale.x, k, 10, dt));
    const vx = (g.position.x - st.lastX) / dt; st.lastX = g.position.x;
    st.v += (-st.swing * 70 - st.v * 5 - clamp(vx, -8, 8) * 2.4) * dt; st.swing = clamp(st.swing + st.v * dt, -0.6, 0.6);
    const idle = calm ? 0 : Math.sin(clock.elapsedTime * 1.1 + st.seed) * 0.012;
    g.rotation.z = st.swing * 0.35 + idle;
    const u = mat.userData.u; u.uSwing.value = st.swing * 0.5; u.uTime.value = calm ? 0 : clock.elapsedTime + st.seed; u.uAir.value = st.pull;
    mat.color.setScalar(0.5 + 0.5 * Math.cos(g.rotation.y) ** 0.7);
  });
  return (
    <group ref={root} userData={{ i }}>
      <mesh geometry={hook} material={brass} position={[0, 0.03, 0]} rotation={[0, Math.PI / 2, -0.4]} />
      <mesh geometry={stem} material={brass} position={[0, -0.07, 0]} />
      <mesh geometry={cloth} material={mat} position={[0, -0.1, 0]} userData={{ i }} name="cloth" />
    </group>
  );
}
const railY = (l: Layout) => (l.tall ? 0.78 : 1.42);

/* ---------- Cabinet ---------- */
function Cabinet({ w, h, open, calm }: { w: number; h: number; open: boolean; calm: boolean }) {
  const L = useRef<THREE.Group>(null), R = useRef<THREE.Group>(null), L2 = useRef<THREE.Group>(null), R2 = useRef<THREE.Group>(null), light = useRef<THREE.PointLight>(null), a = useRef(calm && open ? 1 : 0);
  const lacquer = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5c0f14", roughness: 0.38, metalness: 0.08 }), []);
  const panel = useMemo(() => new THREE.MeshStandardMaterial({ color: "#6d161b", roughness: 0.45 }), []);
  const inner = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c99c86", roughness: 0.9 }), []);
  const geo = useMemo(() => {
    const T = 0.12, D = 1.1, dw = w / 4;
    return { T, D, dw, side: new RoundedBoxGeometry(T, h + T * 2, D, 3, 0.03), slab: new RoundedBoxGeometry(w + T * 2, T, D, 3, 0.03), crown: new RoundedBoxGeometry(w + 0.46, 0.13, D + 0.16, 3, 0.05), back: new THREE.PlaneGeometry(w, h), door: new RoundedBoxGeometry(dw, h, 0.07, 3, 0.02), inset: new RoundedBoxGeometry(dw - 0.3, h * 0.6, 0.03, 3, 0.012), low: new RoundedBoxGeometry(dw - 0.3, h * 0.22, 0.03, 3, 0.012), rail: new THREE.CylinderGeometry(0.03, 0.03, w, 20).rotateZ(Math.PI / 2) };
  }, [w, h]);
  useFrame((_, dt) => {
    a.current = calm ? (open ? 1 : 0) : damp(a.current, open ? 1 : 0, 3.2, Math.min(dt, 0.2));
    const r = a.current * 1.47; // each door folds in half and tucks against its side
    if (L.current && L2.current) { L.current.rotation.y = -r; L2.current.rotation.y = r * 2; }
    if (R.current && R2.current) { R.current.rotation.y = r; R2.current.rotation.y = -r * 2; }
    if (light.current) light.current.intensity = 0.5 + a.current * 13;
  });
  const { T, D, dw } = geo;
  const leaf = (s: 1 | -1, knob: boolean) => (
    <group position={[(dw / 2) * s, 0, 0]}>
      <mesh geometry={geo.door} material={lacquer} />
      {[1, -1].map((z) => <group key={z}><mesh geometry={geo.inset} material={panel} position={[0, h * 0.14, 0.04 * z]} /><mesh geometry={geo.low} material={panel} position={[0, -h * 0.33, 0.04 * z]} /></group>)}
      {knob && <mesh material={brass} position={[(dw / 2 - 0.1) * s, -0.05, 0.075]}><sphereGeometry args={[0.045, 20, 16]} /></mesh>}
    </group>
  );
  return (
    <group>
      <mesh geometry={geo.back} material={inner} position={[0, 0, -D / 2]} />
      <mesh geometry={geo.side} material={lacquer} position={[-(w / 2 + T / 2), 0, 0]} /><mesh geometry={geo.side} material={lacquer} position={[w / 2 + T / 2, 0, 0]} />
      <mesh geometry={geo.slab} material={lacquer} position={[0, h / 2 + T / 2, 0]} /><mesh geometry={geo.slab} material={lacquer} position={[0, -h / 2 - T / 2, 0]} />
      <mesh geometry={geo.crown} material={lacquer} position={[0, h / 2 + T + 0.05, 0]} />
      <group ref={L} position={[-w / 2, 0, D / 2]}>{leaf(1, false)}<group ref={L2} position={[dw, 0, 0]}>{leaf(1, true)}</group></group>
      <group ref={R} position={[w / 2, 0, D / 2]}>{leaf(-1, false)}<group ref={R2} position={[-dw, 0, 0]}>{leaf(-1, true)}</group></group>
      <pointLight ref={light} position={[0, h * 0.32, 0.5]} color="#ffd9b0" distance={7} decay={1.6} />
    </group>
  );
}

/* ---------- Mirror ---------- */
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; };
const RATIO = 0.64;
function Mirror({ h, before, after, busy, calm }: { h: number; before: string | null; after: string | null; busy: boolean; calm: boolean }) {
  const w = h * RATIO, target = useRef(0);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, toneMapped: false,
    uniforms: { a: { value: blank() }, b: { value: blank() }, ra: { value: 0 }, rb: { value: 0 }, mixer: { value: 0 }, busy: { value: 0 }, time: { value: 0 } },
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 v; uniform sampler2D a, b; uniform float ra, rb, mixer, busy, time;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      vec2 cover(vec2 u, float r){ float m = ${RATIO.toFixed(2)}; return r > m ? vec2((u.x-.5)*m/r+.5, u.y) : vec2(u.x, 1.-(1.-u.y)*r/m); }
      void main(){
        vec2 p = vec2((v.x-.5)*${RATIO.toFixed(2)}, v.y), c = vec2(0., 1.-${(RATIO / 2).toFixed(2)});
        float d = p.y > c.y ? length(p-c)-${(RATIO / 2).toFixed(2)} : abs(p.x)-${(RATIO / 2).toFixed(2)};
        float alpha = 1.-smoothstep(-.004, .001, d); if (alpha < .01) discard;
        vec2 u = v + busy * vec2(sin(v.y*18.+time*2.4), cos(v.x*14.+time*2.)) * .004;
        vec3 glass = mix(vec3(.55,.45,.44), vec3(.86,.79,.76), smoothstep(-.2, 1.2, v.y + (v.x-.5)*.6)) + .05*smoothstep(.06, .0, abs(v.x*.8+v.y*.5-.75));
        vec3 A = ra > 0. ? texture2D(a, cover(u, ra)).rgb : glass, B = rb > 0. ? texture2D(b, cover(u, rb)).rgb : A;
        float n = v.y + (noise(v*vec2(7.,10.))-.5)*.22, cut = 1.25-mixer*1.5, k = smoothstep(cut-.03, cut+.03, n);
        vec3 col = mix(A, B, k) + vec3(1.,.78,.5)*smoothstep(.09, 0., abs(n-cut))*step(.001, mixer)*step(mixer, .999)*.8;
        float sweep = fract(time*.35)*1.6-.3; col += busy*vec3(1.,.82,.6)*.32*smoothstep(.16, 0., abs(v.y-sweep+(noise(v*6.+time)-.5)*.15));
        gl_FragColor = vec4(col, alpha);
      }`,
  }), []);
  const frame = useMemo(() => {
    const r = w / 2, y = h / 2 - r, o = 0.09, arch = (e: number) => { const s = new THREE.Shape(); s.moveTo(-r - e, -h / 2 - e); s.lineTo(-r - e, y); s.absarc(0, y, r + e, Math.PI, 0, true); s.lineTo(r + e, -h / 2 - e); s.closePath(); return s; };
    const s = arch(o); s.holes.push(arch(-0.004));
    return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3, curveSegments: 40 });
  }, [w, h]);
  useEffect(() => {
    let on = true;
    const load = (url: string) => new THREE.TextureLoader().loadAsync(url).then((t) => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; });
    const put = (slot: "a" | "b", t: THREE.Texture | null) => {
      const u = mat.uniforms, r = slot === "a" ? "ra" : "rb"; u[slot].value.dispose(); u[slot].value = t ?? blank();
      const im = t?.image as HTMLImageElement | undefined; u[r].value = im ? im.width / im.height : 0;
    };
    Promise.all([before ? load(before) : null, after ? load(after) : null]).then(([x, y]) => { if (!on) { x?.dispose(); y?.dispose(); return; } put("a", x); put("b", y); mat.uniforms.mixer.value = 0; target.current = y ? 1 : 0; }).catch(() => {});
    return () => { on = false; };
  }, [before, after, mat]);
  useFrame((_, dt) => {
    const u = mat.uniforms;
    if (!calm) u.time.value += dt;
    u.mixer.value = calm ? target.current : THREE.MathUtils.clamp(u.mixer.value + (target.current ? dt / 1.8 : -dt * 3), 0, 1);
    u.busy.value = damp(u.busy.value, busy ? 1 : 0, 4, dt);
  });
  return <group><mesh material={mat}><planeGeometry args={[w, h]} /></mesh><mesh geometry={frame} material={brass} position={[0, 0, -0.04]} /></group>;
}

/* ---------- Everything together ---------- */
function World({ pieces, index, onIndex, onTry, open, before, after, busy, calm, onMirror }: Props) {
  const layout = useLayout(), { size, camera, gl, viewport, raycaster } = useThree();
  const m = useRef<Motion>({ scroll: index, speed: 0, drag: null, fly: null }), railGroup = useRef<THREE.Group>(null), goal = useRef(index);
  const [shown, setShown] = useState(index), [glow, setGlow] = useState(false);
  const live = useRef({ pieces, onIndex, onTry, busy });
  useEffect(() => { live.current = { pieces, onIndex, onTry, busy }; });
  const n = pieces.length;
  useEffect(() => { m.current.scroll = 0; goal.current = 0; }, [pieces]);
  // The nearest copy of that piece, so stepping past the end keeps moving the same way.
  useEffect(() => { goal.current = loops(n) ? index + n * Math.round((goal.current - index) / n) : index; }, [index, n]);

  const px = size.width / viewport.width;
  useEffect(() => {
    const { x, y, h } = layout.mirror, w = h * RATIO;
    onMirror({ x: (x - w / 2) * px + size.width / 2, y: size.height / 2 - (y + h / 2) * px, w: w * px, h: h * px });
  }, [layout, px, size.width, size.height, onMirror]);

  useEffect(() => {
    const el = gl.domElement, unit = layout.box.k * px;
    const world = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
    // From the pointer to the rail's own coordinates, on the plane where a pulled piece floats.
    const local = (p: THREE.Vector2, z: number) => { raycaster.setFromCamera(p, camera); const o = raycaster.ray, v = o.origin.clone().addScaledVector(o.direction, (z - o.origin.z) / o.direction.z); return railGroup.current!.worldToLocal(v); };
    const hit = (p: THREE.Vector2) => {
      raycaster.setFromCamera(p, camera);
      return raycaster.intersectObjects(railGroup.current?.children ?? [], true).find((x) => x.object.name === "cloth" && x.object.parent?.visible)?.object.userData.i as number | undefined;
    };
    const overMirror = (p: THREE.Vector2) => { const { x, y, h } = layout.mirror, wx = (p.x * viewport.width) / 2, wy = (p.y * viewport.height) / 2; return Math.abs(wx - x) < h * RATIO * 0.72 && Math.abs(wy - y) < h * 0.56; };
    const down = (e: PointerEvent) => {
      if (e.button) return;
      const p = world(e), i = hit(p); if (i === undefined && p.y > 0.5 && layout.tall) return;
      m.current.drag = { i: i ?? -1, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, mode: "", from: m.current.scroll, target: local(p, 1.3), moved: 0 };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const d = m.current.drag, p = world(e);
      if (!d) { el.style.cursor = hit(p) !== undefined ? "grab" : ""; return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved = Math.max(d.moved, Math.hypot(dx, dy));
      if (!d.mode && d.moved > 8) d.mode = d.i >= 0 && Math.abs(dy) > Math.abs(dx) * 0.9 ? "pull" : "rail";
      // Sliding the middle piece out past the wardrobe's edge also takes it off the rail.
      if (d.mode === "rail" && !layout.tall && d.i === wrap(Math.round(d.from), live.current.pieces.length) && overMirror(p)) d.mode = "pull";
      if (d.mode === "rail") { const to = d.from - dx / (unit * 0.62), len = live.current.pieces.length; m.current.scroll = loops(len) ? to : clamp(to, -0.4, len - 0.6); m.current.speed = -(e.clientX - d.px) / (unit * 0.62); }
      if (d.mode === "pull") { d.target = local(p, 1.3); d.target.y += GH * 0.45; setGlow(overMirror(p)); }
      d.px = e.clientX; d.py = e.clientY; el.style.cursor = "grabbing";
    };
    const up = (e: PointerEvent) => {
      const d = m.current.drag; if (!d) return;
      m.current.drag = null; el.style.cursor = ""; setGlow(false);
      const L = live.current, n = L.pieces.length, choose = (i: number) => { const c = wrap(i, n); goal.current = loops(n) ? c + n * Math.round((m.current.scroll - c) / n) : c; L.onIndex(c); };
      if (e.type === "pointercancel") return choose(Math.round(m.current.scroll));
      if (d.mode === "pull") {
        choose(d.i);
        if (overMirror(world(e)) && !L.busy && L.pieces[d.i]) { m.current.fly = { i: d.i, t: 0, from: d.target.clone() }; L.onTry(L.pieces[d.i]); }
      } else if (d.mode === "rail") choose(Math.round(m.current.scroll + clamp(m.current.speed * 7, -4, 4)));
      else if (d.i >= 0) choose(d.i);
    };
    let acc = 0;
    const wheel = (e: WheelEvent) => { e.preventDefault(); acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(acc) > 40) { const len = live.current.pieces.length, c = goal.current + Math.sign(acc); acc = 0; goal.current = loops(len) ? c : wrap(c, len); live.current.onIndex(wrap(c, len)); } };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("wheel", wheel, { passive: false });
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("wheel", wheel); };
  }, [gl, camera, raycaster, layout, px, viewport.width, viewport.height]);

  const stage = useRef<THREE.Group>(null);
  useFrame(({ pointer }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), s = m.current;
    if (s.drag?.mode !== "rail") s.scroll = damp(s.scroll, goal.current, 8, dt);
    if (s.fly) { s.fly.t += dt / 0.75; if (s.fly.t >= 1) s.fly = null; }
    const r = Math.round(s.scroll); if (r !== shown) setShown(r);
    if (stage.current && !calm) { stage.current.rotation.y = damp(stage.current.rotation.y, pointer.x * 0.025, 3, dt); stage.current.rotation.x = damp(stage.current.rotation.x, -pointer.y * 0.012, 3, dt); }
  });
  const near = loops(n) ? Array.from({ length: VISIBLE * 2 + 1 }, (_, k) => wrap(shown - VISIBLE + k, n)) : pieces.map((_, k) => k), { box, mirror } = layout, ry = railY(layout);
  return (
    <>
      <color attach="background" args={["#2b0b0e"]} />
      <ambientLight intensity={0.55} color="#ffdccb" />
      <directionalLight position={[-3, 5, 7]} intensity={1.7} color="#ffe9dc" />
      <group ref={stage}>
        <mesh position={[0, 0, -1.4]}><planeGeometry args={[40, 24]} /><meshStandardMaterial color="#471418" roughness={0.95} /></mesh>
        {!layout.tall && <mesh position={[0, -2.55, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[40, 12]} /><meshStandardMaterial color="#2a0c0e" roughness={0.55} /></mesh>}
        <pointLight position={[mirror.x, mirror.y + 1.2, 1.9]} intensity={glow ? 26 : 9} color="#ffd2a6" distance={6} />
        <group position={[mirror.x, mirror.y, 0]} scale={glow ? 1.03 : 1}><Mirror h={mirror.h} before={before} after={after} busy={busy} calm={calm} /></group>
        <group position={[box.x, box.y, 0]} scale={box.k}>
          <Cabinet w={box.w} h={box.h} open={open} calm={calm} />
          <mesh position={[0, ry + 0.05, 0.12]} rotation={[0, 0, Math.PI / 2]} material={brass}><cylinderGeometry args={[0.028, 0.028, box.w, 16]} /></mesh>
          <group ref={railGroup} position={[0, ry, 0]}>
            {near.map((i) => <Hanging key={pieces[i].id} piece={pieces[i]} i={i} n={n} m={m} layout={layout} calm={calm} box={box.w} />)}
          </group>
        </group>
      </group>
    </>
  );
}
const Scene = memo(function Scene(p: Props) {
  return <Canvas aria-hidden dpr={[1, 1.75]} camera={{ position: [0, 0, 9], fov: 35 }} gl={{ antialias: true, powerPreference: "high-performance" }} style={{ touchAction: "none" }}><World {...p} /></Canvas>;
});
export default Scene;
