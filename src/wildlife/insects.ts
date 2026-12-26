// Butterflies 蝶 and dragonflies 蜻蛉. Where each one flies is worked out on the graphics card from its home spot and the
// time, so a hundred of them cost one draw call each kind and nothing per frame.
import * as THREE from 'three'
import { injectFog } from '../env/heightFog'
import { windTime } from '../lib/wind'
import type { World } from './herd'

/** x, y, z of the ground or water at home; how far it strays; how high a flower stands there (0: none) */
export type Home = [number, number, number, number, number]
const you = { value: new THREE.Vector4(0, -999, 0, 0) }

const PATH = `
  attribute vec4 home; attribute vec4 trait; attribute float part;
  uniform float uTime; uniform vec4 uYou; varying float vPart, vKind; varying vec2 vWing;
  float h1(float n){ return fract(sin(n * 127.1 + trait.x * 311.7) * 43758.5453); }
  vec3 stop(float k){ float a = h1(k) * 6.283, d = sqrt(h1(k + 0.37)); return vec3(cos(a) * d, h1(k + 0.71), sin(a) * d); }
  mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
  mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0.0, -s,c,0.0, 0.0,0.0,1.0); }
  vec3 shy(vec3 p, out float near){
    // drifts out of reach of whoever walks up
    vec3 d = p - uYou.xyz; float l = length(vec3(d.x, d.y * 0.5, d.z)); near = smoothstep(2.6, 0.7, l) * uYou.w;
    return p + vec3(normalize(d.xz + 1e-3) * near * 1.7, near * 0.9).xzy;
  }`
const material = (key: string, uniforms: Record<string, THREE.IUniform>, vertex: string, paint: string, clear: boolean) => {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: clear, depthWrite: !clear, forceSinglePass: true })
  m.onBeforeCompile = (s) => {
    injectFog(s)
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = PATH + vertex + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal, transformed; fly(transformed, objectNormal);')
      .replace('#include <begin_vertex>', '')
    s.fragmentShader = 'varying float vPart, vKind; varying vec2 vWing;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 col = vec3(0.03); float alpha = 1.0; ${paint} diffuseColor = vec4(col, alpha); }`)
  }
  m.customProgramCacheKey = () => key
  return m
}

class Swarm {
  mesh: THREE.Mesh
  private all: number
  private g: THREE.InstancedBufferGeometry
  constructor(g: THREE.InstancedBufferGeometry, mat: THREE.Material, homes: Home[], traits: number[]) {
    g.setAttribute('home', new THREE.InstancedBufferAttribute(new Float32Array(homes.flatMap((h) => h.slice(0, 4))), 4))
    g.setAttribute('trait', new THREE.InstancedBufferAttribute(new Float32Array(traits), 4))
    this.all = g.instanceCount = homes.length
    this.g = g
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
  }
  /** how many are about, 0-1; nothing is drawn while none of them live within sight of the camera */
  show(k: number, eye: THREE.Vector3) {
    this.g.instanceCount = Math.round(this.all * k)
    let near = false
    const h = this.g.attributes.home.array
    for (let i = 0; i < this.g.instanceCount * 4 && !near; i += 4) near = Math.abs(h[i] - eye.x) < 42 && Math.abs(h[i + 2] - eye.z) < 42 && Math.abs(h[i + 1] - eye.y) < 42
    this.mesh.visible = near
  }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose() }
}

/** flat pieces, one unit long: part 0 body, 1 right wing, -1 left wing; `uv` runs over the wing for the painter */
function shape(parts: { part: number; pts: [number, number, number][]; uv: [number, number][]; tri: number[] }[]) {
  const pos: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = []
  for (const p of parts) {
    const o = part.length
    p.pts.forEach((v, i) => (pos.push(...v), uv.push(...p.uv[i]), part.push(p.part)))
    idx.push(...p.tri.map((i) => i + o))
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('wing', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1))
  g.setIndex(idx)
  return g
}
const fan = (n: number) => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat()
/** a slim body of three-sided rings along z */
function body(rows: [number, number, number][]) {
  const pts: [number, number, number][] = [], uv: [number, number][] = [], tri: number[] = []
  rows.forEach(([z, r, y], i) => {
    for (let j = 0; j < 4; j++) { const a = (j / 4) * 6.283 + 0.785; pts.push([Math.cos(a) * r, y + Math.sin(a) * r, z]); uv.push([0, z]) }
    if (i) for (let j = 0; j < 4; j++) { const a = (i - 1) * 4 + j, b = (i - 1) * 4 + ((j + 1) % 4); tri.push(a, a + 4, b, b, a + 4, b + 4) }
  })
  return { part: 0, pts, uv, tri }
}

/** kinds: small white, swallowtail, great purple emperor, pale grass blue, painted orange, black swallowtail */
export function butterflies(homes: Home[], r: () => number) {
  // outline of fore and hind wing, x out from the body, z forward
  const fore: [number, number][] = [[0.03, 0.1], [0.25, 0.42], [0.62, 0.66], [0.86, 0.68], [0.9, 0.55], [0.76, 0.2], [0.6, 0.0], [0.04, -0.03]], hind: [number, number][] = [[0.03, 0.02], [0.58, 0.02], [0.66, -0.16], [0.6, -0.36], [0.44, -0.5], [0.36, -0.68], [0.3, -0.5], [0.12, -0.4], [0.03, -0.2]]
  const wing = (o: [number, number][], q: number, y: number) => ({ part: q, pts: o.map(([x, z]) => [x * q, y, z] as [number, number, number]), uv: o, tri: fan(o.length) })
  const g = shape([body([[0.3, 0.012, 0.01], [0.22, 0.04, 0.01], [0.08, 0.045, 0], [-0.1, 0.034, 0], [-0.34, 0.01, 0]]), wing(fore, 1, 0.004), wing(fore, -1, 0.004), wing(hind, 1, 0), wing(hind, -1, 0)])
  const sizes = [0.034, 0.055, 0.056, 0.022, 0.036, 0.06], traits = homes.flatMap((h, i) => { const k = [0, 1, 4, 3, 0, 2, 5, 4, 3, 1][i % 10]; return [r(), k, sizes[k] * (0.92 + r() * 0.2) * 1.5, h[4]] })
  const mat = material('butterfly', { uTime: windTime, uYou: you }, `
    attribute vec2 wing;
    vec3 way(float t, out float rest){
      float T = 5.0 + trait.x * 3.0, u = t / T + trait.x * 17.0, k = floor(u), f = u - k;
      vec3 a = stop(k), b = stop(k + 1.0);
      // about every third stop is the flower at home
      bool fa = trait.w > 0.0 && h1(k + 0.13) < 0.4, fb = trait.w > 0.0 && h1(k + 1.13) < 0.4;
      a = fa ? vec3(0.0) : a; b = fb ? vec3(0.0) : b;
      float m = smoothstep(fa ? 0.4 : 0.0, fb ? 0.6 : 1.0, f);
      float ha = fa ? trait.w : 0.4 + a.y * 1.1, hb = fb ? trait.w : 0.4 + b.y * 1.1;
      float air = fa && fb ? 0.0 : fa ? smoothstep(0.38, 0.5, f) : fb ? 1.0 - smoothstep(0.5, 0.62, f) : 1.0; rest = 1.0 - air;
      vec3 p = vec3(mix(a.xz, b.xz, m) * home.w, mix(ha, hb, m)).xzy;
      // the tumbling flight
      p += air * vec3(sin(t * 2.3 + trait.x * 40.0) * 0.16 + sin(t * 5.1) * 0.05, sin(t * 3.7 + trait.x * 9.0) * 0.12 + abs(sin(t * 6.1)) * 0.07, cos(t * 2.9 + trait.x * 23.0) * 0.16);
      return home.xyz + p;
    }
    void fly(out vec3 p, out vec3 n){
      float r0, r1, near; vec3 a = way(uTime, r0), b = way(uTime + 0.12, r1), at = shy(a, near), dir = b - a;
      float still = r0 * (1.0 - smoothstep(0.02, 0.2, near));
      vec2 f = length(dir.xz) > 0.004 ? normalize(dir.xz) : vec2(sin(trait.x * 30.0), cos(trait.x * 30.0));
      if (r0 > 0.99) f = vec2(sin(trait.x * 30.0), cos(trait.x * 30.0));
      vPart = part; vKind = trait.y; vWing = wing;
      float beat = sin(uTime * (trait.y == 3.0 ? 58.0 : 40.0) + trait.x * 60.0), open = mix(0.35 + beat * 0.95, 1.25 - 0.55 * (0.5 + 0.5 * sin(uTime * 1.7 + trait.x * 20.0)), still);
      vec3 q = position; n = normal;
      if (part != 0.0) { mat3 W = rz(part * open); q = W * q; n = W * n; }
      else q.y -= beat * 0.05 * (1.0 - still);
      mat3 T = rx(mix(-0.25, 0.1, still)); q = T * q * trait.z; n = T * n;
      p = at + vec3(q.x * f.y + q.z * f.x, q.y, -q.x * f.x + q.z * f.y);
      n = vec3(n.x * f.y + n.z * f.x, n.y, -n.x * f.x + n.z * f.y);
      if (distance(p, cameraPosition) > 38.0) p = vec3(0.0, -9999.0, 0.0);
    }\n`, `
    if (vPart != 0.0) {
      vec2 w = vWing; float out1 = length(w * vec2(1.0, w.y > 0.0 ? 1.0 : 1.25)), edge = smoothstep(0.62, 0.8, w.y > 0.02 ? max(w.x, w.y * 1.12) : out1);
      float vein = smoothstep(0.035, 0.0, abs(fract(atan(w.y, w.x) * 4.2) - 0.5) * out1);
      if (vKind < 0.5) col = mix(vec3(0.86, 0.86, 0.78), vec3(0.09), max(smoothstep(0.7, 0.8, w.y * 0.7 + w.x * 0.42), smoothstep(0.055, 0.04, distance(w, vec2(0.55, 0.3)))));
      else if (vKind < 1.5) { col = mix(vec3(0.86, 0.72, 0.28), vec3(0.03), max(vein * 0.85, edge)); col = mix(col, vec3(0.1, 0.2, 0.5), step(w.y, -0.25) * smoothstep(0.1, 0.04, abs(out1 - 0.55))); col = mix(col, vec3(0.7, 0.16, 0.04), smoothstep(0.06, 0.04, distance(w, vec2(0.2, -0.42)))); }
      else if (vKind < 2.5) { col = mix(vec3(0.21, 0.09, 0.42), vec3(0.05, 0.035, 0.04), smoothstep(0.42, 0.62, out1)); col = mix(col, vec3(0.85, 0.82, 0.7), smoothstep(0.045, 0.03, min(distance(w, vec2(0.6, 0.45)), min(distance(w, vec2(0.7, 0.28)), min(distance(w, vec2(0.45, 0.3)), distance(w, vec2(0.5, -0.2))))))); }
      else if (vKind < 3.5) col = mix(vec3(0.36, 0.46, 0.72), vec3(0.12, 0.11, 0.14), smoothstep(0.66, 0.78, out1));
      else if (vKind < 4.5) { col = mix(vec3(0.74, 0.30, 0.05), vec3(0.04, 0.03, 0.03), max(edge, smoothstep(0.35, 0.6, sin(w.x * 26.0 + w.y * 7.0) * sin(w.y * 24.0)))); }
      else col = mix(vec3(0.018, 0.02, 0.026), vec3(0.02, 0.10, 0.16), smoothstep(0.2, 0.55, out1) * step(w.y, 0.0)) + vec3(0.55, 0.06, 0.03) * smoothstep(0.05, 0.03, abs(out1 - 0.5)) * step(w.y, -0.3);
    } else col = vKind < 0.5 ? vec3(0.16, 0.15, 0.13) : vec3(0.04, 0.034, 0.03);`, false)
  return new Swarm(g, mat, homes, traits)
}

/** kinds: autumn red darter, blue skimmer, golden-ringed */
export function dragonflies(homes: Home[], r: () => number) {
  const w = (z: number, len: number, wide: number, back: number): [number, number][] => [[0.03, z + 0.03], [len * 0.5, z + 0.05 - back * 0.4], [len * 0.92, z + 0.03 - back], [len, z - 0.03 - back], [len * 0.9, z - wide * 0.8 - back], [len * 0.45, z - wide - back * 0.3], [0.04, z - wide * 0.45]]
  const wing = (o: [number, number][], q: number, y: number) => ({ part: q * (y > 0.02 ? 1 : 2), pts: o.map(([x, z]) => [x * q, y, z] as [number, number, number]), uv: o, tri: fan(o.length) })
  const f = w(0.2, 0.62, 0.13, -0.02), h = w(0.08, 0.58, 0.17, 0.05)
  const g = shape([body([[0.37, 0.02, 0.0], [0.34, 0.058, 0.0], [0.285, 0.05, 0.0], [0.25, 0.03, 0.0], [0.17, 0.058, 0.005], [0.05, 0.05, 0.0], [0.0, 0.024, 0.0], [-0.3, 0.02, 0.0], [-0.52, 0.022, 0.0], [-0.58, 0.008, 0.0]]), wing(f, 1, 0.045), wing(f, -1, 0.045), wing(h, 1, 0.01), wing(h, -1, 0.01)])
  const traits = homes.flatMap((h, i) => [r(), [0, 1, 0, 2][i % 4], (i % 4 === 3 ? 0.13 : 0.092) * (0.94 + r() * 0.12), h[4]])
  const mat = material('dragonfly', { uTime: windTime, uYou: you }, `
    attribute vec2 wing;
    vec3 way(float t){
      float T = 1.7 + trait.x * 1.3, u = t / T + trait.x * 31.0, k = floor(u), f = u - k;
      // hangs in the air, then is suddenly somewhere else
      vec3 a = stop(k), b = stop(k + 1.0); float m = smoothstep(0.62, 1.0, f);
      vec3 p = vec3(mix(a.xz, b.xz, m) * home.w, mix(0.22 + a.y * 0.75, 0.22 + b.y * 0.75, m)).xzy;
      return home.xyz + p + vec3(sin(t * 3.1 + trait.x * 9.0), sin(t * 4.3) * 0.7, cos(t * 2.7)) * 0.018;
    }
    void fly(out vec3 p, out vec3 n){
      float near; vec3 a = way(uTime), at = shy(a, near);
      // faces the way of its next dart
      float T = 1.7 + trait.x * 1.3, u = uTime / T + trait.x * 31.0, k = floor(u), t = u - k;
      vec3 d0 = stop(k) - stop(k - 1.0), d1 = stop(k + 1.0) - stop(k); float a0 = atan(d0.x, d0.z), a1 = atan(d1.x, d1.z);
      float y = a0 + (mod(a1 - a0 + 3.14159, 6.28318) - 3.14159) * smoothstep(0.35, 0.6, t), go = smoothstep(0.62, 0.75, t) * (1.0 - smoothstep(0.85, 1.0, t));
      vPart = part; vKind = trait.y; vWing = wing;
      vec3 q = position; n = normal;
      if (part != 0.0) { mat3 W = rz(sign(part) * (0.08 + sin(uTime * 95.0 + trait.x * 50.0 + abs(part) * 2.2) * 0.42)); q = W * q; n = W * n; }
      mat3 R = rx(go * 0.35); q = R * q * trait.z; n = R * n;
      float s = sin(y), c = cos(y);
      p = at + vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
      if (distance(p, cameraPosition) > 34.0) p = vec3(0.0, -9999.0, 0.0);
    }\n`, `
    if (vPart != 0.0) { col = mix(vec3(0.75, 0.8, 0.82), vec3(0.12, 0.08, 0.05), smoothstep(0.02, 0.008, abs(vWing.x - 0.53)) * step(0.0, vWing.y)); alpha = 0.34 + 0.4 * smoothstep(0.02, 0.008, abs(vWing.x - 0.53)) * step(0.0, vWing.y); }
    else {
      float z = vWing.y; vec3 c = vKind < 0.5 ? vec3(0.62, 0.07, 0.025) : vKind < 1.5 ? vec3(0.22, 0.38, 0.55) : vec3(0.03, 0.03, 0.028);
      col = z > 0.28 ? c * 0.7 + 0.03 : z > 0.02 ? mix(c, vec3(0.3, 0.22, 0.09), vKind > 1.5 ? 0.0 : 0.5) : c;
      if (vKind > 1.5) col = mix(col, vec3(0.75, 0.6, 0.06), smoothstep(0.3, 0.6, sin(z * 62.0)));
      else col *= 0.86 + 0.14 * sin(z * 70.0);
    }`, true)
  return new Swarm(g, mat, homes, traits)
}

/** who the insects make way for */
export function meet(w: World) { if (w.px === w.px) you.value.set(w.px, w.py + 0.9, w.pz, 1); else you.value.w = 0 }
