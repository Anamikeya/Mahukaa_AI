"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

type Props = { before: string | null; after: string | null; busy: boolean; calm: boolean; glow: boolean };
const damp = THREE.MathUtils.damp;
const brass = new THREE.MeshStandardMaterial({ color: "#d3a45c", metalness: 0.75, roughness: 0.32 });
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; };
const RATIO = 0.64;
function Glass({ h, before, after, busy, calm }: { h: number; before: string | null; after: string | null; busy: boolean; calm: boolean }) {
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

/** The mirror, as large as its place allows. It turns a little towards the pointer and lights up when a piece is held over it. */
function World({ glow, ...p }: Props) {
  const { viewport: v } = useThree(), h = Math.min(v.height - 0.3, (v.width - 0.3) / RATIO), stage = useRef<THREE.Group>(null);
  useFrame(({ pointer }, dt) => {
    const g = stage.current; if (!g) return;
    g.scale.setScalar(damp(g.scale.x, glow ? 1.03 : 1, 10, Math.min(dt, 0.05)));
    if (!p.calm) { g.rotation.y = damp(g.rotation.y, pointer.x * 0.06, 3, dt); g.rotation.x = damp(g.rotation.x, -pointer.y * 0.03, 3, dt); }
  });
  return (
    <>
      <ambientLight intensity={0.55} color="#ffdccb" />
      <directionalLight position={[-3, 5, 7]} intensity={1.7} color="#ffe9dc" />
      <pointLight position={[0, 1.2, 1.9]} intensity={glow ? 26 : 9} color="#ffd2a6" distance={6} />
      <group ref={stage}><Glass h={h} {...p} /></group>
    </>
  );
}
const Scene = memo(function Scene(p: Props) {
  return <Canvas aria-hidden dpr={[1, 1.75]} camera={{ position: [0, 0, 9], fov: 35 }} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}><World {...p} /></Canvas>;
});
export default Scene;
