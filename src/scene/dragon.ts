// The dragon of Dragon Hail: one body lofted along a curve (tail over the west wall, two and a half coils round the
// keep, a neck reared over its roof), a modelled head on the end of it, and a single skin shader for scales, breath and
// sway. Everything moves in the vertex shader from a few uniforms; only the head, eyelids and jaw are posed on the CPU.
import * as THREE from 'three'
import { mergeGeometries } from '../lib/geometry'
import { injectFog } from '../env/heightFog'
import { rng } from '../lib/noise'
import { KEEP, TAIL } from './dragonHail'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2
const PAL = {
  back: new THREE.Color('#0f4a4c'), flank: new THREE.Color('#1f8478'), belly: new THREE.Color('#d9b468'), throat: new THREE.Color('#e8c98a'),
  mane: new THREE.Color('#b3261c'), ember: new THREE.Color('#f0682a'), horn: new THREE.Color('#cdb98f'), hornTip: new THREE.Color('#5a432e'),
  claw: new THREE.Color('#efe6cf'), gold: new THREE.Color('#d8a23a'), mouth: new THREE.Color('#3a0d10'), tooth: new THREE.Color('#f5efdf'),
}

// ---------- the skin ----------
/** time, head offset (local metres) and how strongly the far tail swings */
export const du = { uT: { value: 0 }, uHead: { value: new THREE.Vector3() } }
const VERT_PARS = /* glsl */ `
attribute vec4 aD; // metres along the body, share of the head's movement, swing of the tail, 1 = scaled skin
attribute float aA; // round the body, 0..1
uniform float uT; uniform vec3 uHead;`
const VERT = /* glsl */ `
#include <begin_vertex>
transformed += normal * (0.055 * sin(uT * 0.95 - aD.x * 0.05) + 0.02 * sin(uT * 0.4 + aD.x * 0.2)) * aD.w;
transformed += uHead * aD.y;
transformed.z += sin(uT * 0.55 - aD.x * 0.16) * aD.z;
transformed.y += max(0.0, sin(uT * 0.37 - aD.x * 0.1)) * aD.z * 0.35;`
export function skin(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (s) => {
    injectFog(s)
    Object.assign(s.uniforms, du)
    s.vertexShader = VERT_PARS + '\nvarying vec3 vD;\n' + s.vertexShader.replace('#include <begin_vertex>', VERT + '\nvD = vec3(aA, aD.x, aD.w);')
    s.fragmentShader = 'varying vec3 vD;\n' + s.fragmentShader
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        // lapped scales: rows run round the body, every second one half a scale over; broad plates under the belly
        float under = smoothstep(0.17, 0.12, abs(vD.x - 0.5) * 1.0);
        vec2 q = mix(vec2(vD.x * 34.0, vD.y * 2.3), vec2(vD.x * 3.0 + 0.0, vD.y * 1.7), step(0.5, under));
        float blur = max(fwidth(vD.x * 34.0), fwidth(vD.y * 2.3)), seen = vD.z * (1.0 - smoothstep(0.35, 1.1, blur));
        if (seen > 0.01) {
          float row = floor(q.y), odd = mod(row, 2.0) * 0.5 * (1.0 - step(0.5, under));
          vec2 f = vec2(fract(q.x + odd) - 0.5, fract(q.y));
          float tipLine = 1.0 - f.x * f.x * 2.6 * (1.0 - step(0.5, under)); // each scale ends in a rounded lip
          float past = step(tipLine, f.y);                                 // beyond it the next row shows
          float along = past > 0.5 ? (f.y - tipLine) : f.y * 0.82 + 0.18;
          float edge = smoothstep(0.0, 0.16, abs(f.y - tipLine));
          float keel = exp(-f.x * f.x * 60.0) * (1.0 - past) * (1.0 - step(0.5, under));
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dx = dFdx(vD.xy), dy = dFdy(vD.xy);
          vec3 tA = dpx * dy.y - dpy * dx.y, tS = -dpx * dy.x + dpy * dx.x;
          float flip = sign(dx.x * dy.y - dx.y * dy.x + 1e-12);
          tA = normalize(tA * flip + 1e-6); tS = normalize(tS * flip + 1e-6);
          normal = normalize(normal + (tS * (along - 0.35) * 0.75 + tA * f.x * (1.0 - past) * 0.7) * seen);
          diffuseColor.rgb *= mix(1.0, (0.42 + 0.58 * edge) * (0.78 + along * 0.5) * (1.0 + keel * 0.35), seen);
          float sheen = fract(sin(dot(vec2(floor(q.x + odd), row), vec2(12.99, 78.23))) * 43758.5);
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.86, 0.95, 1.1), vec3(1.16, 1.08, 0.86), sheen), seen * 0.8);
        }
        #include <normal_fragment_maps>`)
  }
  mat.customProgramCacheKey = () => 'dragon-skin'
  return mat
}
/** the same movement in the shadow map */
export function skinDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, du); s.vertexShader = VERT_PARS + '\n' + s.vertexShader.replace('#include <begin_vertex>', VERT.replace(/normal \*/, 'vec3(0.0) *')) }
  m.customProgramCacheKey = () => 'dragon-depth'
  return m
}

/** give a plain piece its colours and the skin's attributes; fields may vary with the vertex */
type Vary = (p: THREE.Vector3, i: number) => number
function dress(g: THREE.BufferGeometry, colour: (p: THREE.Vector3, i: number) => THREE.Color, o: { s?: Vary | number; head?: Vary | number; tail?: Vary | number; skin?: Vary | number; a?: Vary | number } = {}) {
  const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, N = p.count, q = V(0, 0, 0)
  const col = new Float32Array(N * 3), d = new Float32Array(N * 4), a = new Float32Array(N), get = (f: Vary | number | undefined, i: number) => (typeof f === 'function' ? f(q, i) : f ?? 0)
  for (let i = 0; i < N; i++) {
    q.fromBufferAttribute(p, i)
    colour(q, i).toArray(col, i * 3)
    d.set([get(o.s, i), get(o.head, i), get(o.tail, i), get(o.skin, i)], i * 4)
    a[i] = get(o.a, i)
  }
  if (!n.attributes.normal) n.computeVertexNormals()
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k)
  n.setAttribute('color', new THREE.BufferAttribute(col, 3))
  n.setAttribute('aD', new THREE.BufferAttribute(d, 4))
  n.setAttribute('aA', new THREE.BufferAttribute(a, 1))
  return n
}
/** a tube through points with its own radius at each, closed to a point at the end */
function horn(pts: THREE.Vector3[], r: number[], segs = 10, rad = 7) {
  const c = new THREE.CatmullRomCurve3(pts), fr = c.computeFrenetFrames(segs, false), pos: number[] = [], nor: number[] = [], idx: number[] = [], p = V(0, 0, 0), n = V(0, 0, 0)
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, u = t * (r.length - 1), k = Math.min(r.length - 2, Math.floor(u)), R = r[k] + (r[k + 1] - r[k]) * (u - k)
    c.getPointAt(t, p)
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * TAU
      n.copy(fr.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a))
      pos.push(p.x + n.x * R, p.y + n.y * R, p.z + n.z * R)
      nor.push(n.x, n.y, n.z)
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}
/** a curved lock of mane or a fin: flat, tapering, double sided through its thickness */
function lock(root: THREE.Vector3, dir: THREE.Vector3, bend: THREE.Vector3, len: number, w: number) {
  const pts = [0, 0.35, 0.7, 1].map((t) => root.clone().addScaledVector(dir, len * t).addScaledVector(bend, len * t * t))
  return horn(pts, [w, w * 1.15, w * 0.6, 0.01], 5, 4)
}

// ---------- the pose (island frame: y = 0 at the yard, +z toward the gate) ----------
interface Node { p: THREE.Vector3; r: number; d: THREE.Vector3 }
const nodes: Node[] = []
const add = (p: THREE.Vector3, r: number, d: THREE.Vector3) => void nodes.push({ p, r, d: d.normalize() })
const COIL = { turns: 2.55, end: Math.PI * 1.02 }
{
  // tail: curled on the ground outside the west wall, up its face, over the cells and the lane, onto the foundation
  const T = [...TAIL].reverse(), up = () => V(0, 1, 0)
  T.forEach(([x, z], i) => add(V(x, 0.12 + 0.17 * i, z), 0.13 + i * 0.19, up()))
  add(V(-24.9, 2.3, -0.2), 0.98, V(-1, 0.4, 0))
  add(V(-23.9, 5.2, -1.2), 1.05, V(-0.8, 0.8, 0))
  add(V(-21.0, 7.7, -2.2), 1.14, up())
  add(V(-17.4, 7.6, -2.9), 1.25, up())
  add(V(-13.4, 7.2, -3.0), 1.4, up())
  const th0 = COIL.end - COIL.turns * TAU, n = 34
  for (let i = 0; i <= n; i++) {
    const t = i / n, th = th0 + (COIL.end - th0) * t, climb = Math.max(0, (t - 0.36) / 0.64)
    const R = 8.45 - 1.3 * Math.min(1, climb * 1.6) + 0.2 * Math.sin(th * 2.3), y = KEEP.h + 1.78 + 9.0 * Math.pow(climb, 1.05) + 0.18 * Math.sin(th * 3 + 1)
    add(V(R * Math.sin(th), y, KEEP.z + R * Math.cos(th)), 1.55 + 0.42 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)), V(Math.sin(th) * 0.8, 0.75, Math.cos(th) * 0.8))
  }
  // the neck: off the back of the keep, up past its eaves, over the roof and forward
  const z = KEEP.z
  add(V(-3.9, 16.6, z - 8.0), 1.84, V(-0.3, 0.1, -1))
  add(V(-6.6, 20.6, z - 5.4), 1.78, V(-0.7, 0.3, -0.8))
  add(V(-6.6, 24.2, z - 1.0), 1.68, V(-0.7, 0.8, -0.3))
  add(V(-4.0, 26.2, z + 3.6), 1.58, V(-0.3, 1, 0))
  add(V(-1.1, 25.6, z + 8.4), 1.48, V(0, 1, 0.1))
  add(V(0, 23.2, z + 11.8), 1.42, V(0, 0.9, 0.5))
}
/** where the head sits on the neck, and how it is held at rest */
export const HEAD = { at: V(0, 20.9, KEEP.z + 14.2), pitch: 0.4, size: 1.62 }
add(HEAD.at.clone(), 1.4, V(0, 0.75, 0.65))
const curve = new THREE.CatmullRomCurve3(nodes.map((n) => n.p), false, 'centripetal')
const LEN = curve.getLength()
/** metres from the tail tip where the neck begins to follow the head, and where the tail stops swinging */
const NECK = LEN - 25, SWING = 17

const P = V(0, 0, 0), T = V(0, 0, 0), D = V(0, 0, 0), B = V(0, 0, 0)
/** centre, tangent, dorsal direction, side and radius at arc share u */
function frame(u: number) {
  const t = curve.getUtoTmapping(u, 0), q = t * (nodes.length - 1), i = Math.min(nodes.length - 2, Math.floor(q)), f = q - i, s = f * f * (3 - 2 * f)
  curve.getPoint(t, P)
  curve.getTangent(t, T)
  D.copy(nodes[i].d).lerp(nodes[i + 1].d, s)
  D.addScaledVector(T, -D.dot(T)).normalize()
  B.copy(T).cross(D)
  return nodes[i].r + (nodes[i + 1].r - nodes[i].r) * s
}
const follow = (m: number) => { const t = Math.min(1, Math.max(0, (m - NECK) / (LEN - NECK))); return t * t * (3 - 2 * t) }
const swing = (m: number) => { const t = Math.max(0, 1 - m / SWING); return t * t * 0.75 }

function bodyLoft(segs: number, rad: number) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], d: number[] = [], a: number[] = [], idx: number[] = [], c = new THREE.Color()
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, r = frame(u), m = u * LEN
    for (let j = 0; j <= rad; j++) {
      // j = 0 at the spine, half way round is the belly; the belly is flattened, the back a little ridged
      const th = (j / rad) * TAU, cs = Math.cos(th), sn = Math.sin(th), k = r * (cs < 0 ? 1 - 0.1 * cs * cs : 1 + 0.05 * Math.pow(cs, 6))
      const x = D.x * cs + B.x * sn, y = D.y * cs + B.y * sn, z = D.z * cs + B.z * sn
      pos.push(P.x + x * k, P.y + y * k, P.z + z * k)
      nor.push(x, y, z)
      const w = (1 - cs) / 2 // 0 back … 1 belly
      c.copy(PAL.back).lerp(PAL.flank, THREE.MathUtils.smoothstep(w, 0.08, 0.5)).lerp(PAL.belly, THREE.MathUtils.smoothstep(w, 0.74, 0.86))
      c.multiplyScalar(0.92 + 0.12 * Math.sin(m * 0.9) * (1 - w))
      col.push(c.r, c.g, c.b)
      d.push(m, follow(m), swing(m), 1)
      a.push(j / rad)
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) { const p = i * (rad + 1) + j, q = p + rad + 1; idx.push(p, p + 1, q, q, p + 1, q + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 4))
  g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 1))
  g.setIndex(idx)
  return g.toNonIndexed()
}
const fade = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.min(1, Math.max(0, t)))

/** the crest: swept fins along the spine, growing into a mane on the neck; a tuft of flame at the tail's tip */
function crest(gap: number, fine: boolean) {
  const parts: THREE.BufferGeometry[] = [], r = rng(31)
  for (let m = 3; m < LEN - 0.5; m += gap * (m > LEN - 13 ? 0.62 : 1)) {
    const R = frame(m / LEN), neck = Math.max(0, (m - (LEN - 13)) / 13), root = P.clone().addScaledVector(D, R * 0.92), h = R * (0.62 + neck * 0.9) * (0.85 + r() * 0.3)
    const dir = D.clone().addScaledVector(T, -0.75 - neck * 0.35).normalize(), f = follow(m), w = swing(m), M = m
    const paint = (p: THREE.Vector3) => fade(PAL.mane, PAL.ember, p.distanceTo(root) / (h * 1.3))
    parts.push(dress(lock(root, dir, T.clone().multiplyScalar(-0.35), h, 0.16 * R + 0.03), paint, { s: M, head: f, tail: w }))
    if (fine && neck > 0) for (const q of [-1, 1]) for (const lean of [0.45, 0.9]) {
      const side = D.clone().multiplyScalar(Math.cos(lean)).addScaledVector(B, q * Math.sin(lean)), rt = P.clone().addScaledVector(side, R * 0.92)
      const l = h * (1.15 - lean * 0.35) * (0.8 + r() * 0.5)
      parts.push(dress(lock(rt, side.clone().addScaledVector(T, -1.1).normalize(), D.clone().multiplyScalar(0.2), l, 0.15 * R), (p) => fade(PAL.mane, PAL.ember, p.distanceTo(rt) / (l * 1.2)), { s: M, head: f, tail: 0 }))
    }
  }
  const R0 = frame(0.004), tip = P.clone(), back = T.clone().multiplyScalar(-1)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, dir = back.clone().addScaledVector(D, 0.25 + 0.5 * Math.abs(Math.cos(a))).addScaledVector(B, Math.sin(a) * 0.7).normalize(), l = 1.5 + (i % 3) * 0.5
    parts.push(dress(lock(tip, dir, V(0, 0.18, 0), l, 0.16 + R0 * 0.3), (p) => fade(PAL.mane, PAL.ember, p.distanceTo(tip) / l), { s: 0, tail: swing(0) }))
  }
  return parts
}

/** a leg from its root on the body to a paw set down flat on `foot`, toes pointing along `fwd` */
function leg(m: number, side: number, foot: THREE.Vector3, fwd: THREE.Vector3, size: number) {
  const parts: THREE.BufferGeometry[] = [], R = frame(m / LEN), f0 = follow(m)
  const root = P.clone().addScaledVector(B, side * R * 0.72).addScaledVector(D, -R * 0.15), out = root.clone().sub(P).setY(0).normalize(), mid = root.clone().lerp(foot, 0.5)
  const ankle = foot.clone().addScaledVector(fwd, -0.55 * size).add(V(0, 0.62 * size, 0)), elbow = mid.clone().addScaledVector(out, 1.0 * size).add(V(0, 0.55 * size, 0)).addScaledVector(fwd, -0.7 * size)
  const total = root.distanceTo(foot), w = (p: THREE.Vector3) => f0 * Math.min(1, Math.max(0, p.distanceTo(foot) / total - 0.12) * 1.14)
  const paint = (p: THREE.Vector3) => fade(PAL.flank, PAL.back, p.distanceTo(foot) / total)
  // one bent limb, shoulder to ankle, in the same scales as the body (11 rows round it; the vertex order is horn()'s)
  const segs = 18, rad = 10, long = root.distanceTo(elbow) + elbow.distanceTo(ankle), ring = [0, 1, 0, 1, 1, 0], turn = [0, 0, 1, 0, 1, 1]
  parts.push(dress(horn([root, root.clone().lerp(elbow, 0.5).addScaledVector(out, 0.3 * size), elbow, elbow.clone().lerp(ankle, 0.5).add(V(0, 0.12 * size, 0)), ankle], [0.82 * size, 0.96 * size, 0.6 * size, 0.5 * size, 0.33 * size], segs, rad), paint, {
    head: w, skin: 1,
    s: (_, i) => ((Math.floor(i / 6 / rad) + ring[i % 6]) / segs) * long,
    a: (_, i) => (((Math.floor(i / 6) % rad) + turn[i % 6]) / rad) * (11 / 34),
  }))
  parts.push(dress(horn([ankle, foot.clone().add(V(0, 0.32 * size, 0)), foot.clone().addScaledVector(fwd, 0.4 * size).add(V(0, 0.2 * size, 0))], [0.36 * size, 0.46 * size, 0.24 * size], 5, 10), paint, { head: w }))
  const acr = V(0, 1, 0).cross(fwd).normalize()
  for (const [q, back] of [[-1.05, 0], [-0.36, 0], [0.36, 0], [1.05, 0], [0, 1]]) { // four toes and a spur behind
    const d = back ? fwd.clone().negate() : fwd.clone().multiplyScalar(Math.cos(q * 0.62)).addScaledVector(acr, Math.sin(q * 0.62)), a = foot.clone().addScaledVector(d, 0.25 * size).add(V(0, 0.26 * size, 0)), l = (back ? 0.6 : 0.95) * size
    const kn = a.clone().addScaledVector(d, l * 0.6).add(V(0, 0.22 * size, 0)), tip = a.clone().addScaledVector(d, l).add(V(0, -0.08 * size, 0)), pt = tip.clone().addScaledVector(d, 0.55 * size).add(V(0, -0.42 * size, 0))
    parts.push(dress(horn([a, kn, tip], [0.22 * size, 0.19 * size, 0.17 * size], 5, 7), () => PAL.flank, {}))
    parts.push(dress(horn([tip.clone().addScaledVector(d, -0.08 * size), tip.clone().addScaledVector(d, 0.34 * size).add(V(0, 0.03 * size, 0)), pt], [0.17 * size, 0.12 * size, 0.008], 6, 7), () => PAL.claw, {}))
  }
  for (let i = 0; i < 5; i++) { // flames of hair at the elbow
    const d = out.clone().multiplyScalar(0.6).addScaledVector(fwd, -0.8).add(V(0, 0.7 - i * 0.22, 0)).normalize(), l = (1.5 - i * 0.12) * size
    parts.push(dress(lock(elbow, d, V(0, 0.2, 0), l, 0.17 * size), (p) => fade(PAL.mane, PAL.ember, p.distanceTo(elbow) / l), { head: w }))
  }
  return parts
}
/** arc length at which the coil passes a bearing (radians from +z toward +x) for the n-th time */
function bearing(th: number, nth: number) {
  let last = 0, hits = 0
  for (let i = 0; i <= 4000; i++) {
    const u = i / 4000
    curve.getPointAt(u, P)
    const a = Math.atan2(P.x, P.z - KEEP.z), e = Math.atan2(Math.sin(a - th), Math.cos(a - th))
    if (i && last < 0 && e >= 0 && e < 0.5 && u * LEN > 30 && hits++ === nth) return u * LEN
    last = e
  }
  return LEN * 0.6
}

export function dragonBody() {
  const dir = (a: number) => V(Math.sin(a), 0, Math.cos(a)), on = (a: number, r: number, y: number) => V(r * Math.sin(a), y, KEEP.z + r * Math.cos(a)), edge = KEEP.h + 0.05
  const legs = [
    ...leg(bearing(0.35, 0), -1, on(0.62, 10.2, edge), dir(0.6), 1.5), // hind feet clutch the edge of the foundation
    ...leg(bearing(-1.0, 1), -1, on(-0.72, 10.2, edge), dir(-0.7), 1.5),
    ...leg(LEN - 14.5, 1, V(-4.0, 15.1, KEEP.z + 3.6), V(-0.55, 0, 0.84), 1.6), // forefeet grip the roof of the keep
    ...leg(LEN - 11.5, -1, V(3.0, 15.2, KEEP.z + 3.9), V(0.4, 0, 0.92), 1.6),
  ]
  return {
    near: mergeGeometries([bodyLoft(560, 28), ...crest(0.82, true), ...legs])!,
    far: mergeGeometries([bodyLoft(170, 10), ...crest(2.2, false), ...legs])!,
  }
}

// ---------- the head (its own frame: +z along the muzzle, origin at the neck) ----------
/** loft through [z, centre y, half width, half height above, half height below] */
function loftZ(rows: number[][], rad = 22, power = 2.3) {
  const pos: number[] = [], idx: number[] = [], S = 5, all: number[][] = []
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  for (let i = 0; i < rows.length - 1; i++) for (let s = 0; s < S; s++) { const g = (k: number) => rows[Math.max(0, Math.min(rows.length - 1, k))]; all.push(rows[0].map((_, q) => cr(g(i - 1)[q], g(i)[q], g(i + 1)[q], g(i + 2)[q], s / S))) }
  all.push(rows[rows.length - 1])
  for (const [z, y, w, hu, hd] of all) for (let j = 0; j <= rad; j++) {
    const a = (j / rad) * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / power
    pos.push(Math.sign(c) * Math.pow(Math.abs(c), e) * w, y + Math.sign(s) * Math.pow(Math.abs(s), e) * (s > 0 ? hu : hd), z)
  }
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, a + 1, b, b, a + 1, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const ball = (x: number, y: number, z: number, rx: number, ry = rx, rz = rx) => new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).translate(x, y, z)
export const EYE = V(1.2, 0.52, 2.12)

export function dragonHead() {
  const parts: THREE.BufferGeometry[] = [], jaw: THREE.BufferGeometry[] = [], r = rng(77)
  const hide = (p: THREE.Vector3) => fade(PAL.flank, PAL.back, Math.max((p.y - 0.1) * 1.1, (p.z - 4.9) * 0.75)).lerp(PAL.throat, THREE.MathUtils.smoothstep(-p.y, 0.32, 0.7))
  const scaled = { s: (p: THREE.Vector3) => p.z * 1.5 + 40, a: (p: THREE.Vector3) => Math.abs(Math.atan2(p.x, p.y - 0.1)) / TAU * 0.72, skin: (p: THREE.Vector3) => (p.z > 5.6 ? 0.2 : 0.8) }
  // skull and upper jaw
  parts.push(dress(loftZ([
    [-0.9, -0.1, 0.92, 0.95, 0.95], [0.1, 0.1, 1.3, 1.1, 1.05], [1.0, 0.16, 1.52, 0.98, 0.95], [1.9, 0.06, 1.3, 0.72, 0.6], [2.8, -0.02, 1.0, 0.5, 0.42], [3.8, -0.04, 0.9, 0.42, 0.38], [4.8, -0.02, 0.98, 0.46, 0.4], [5.6, -0.04, 1.0, 0.46, 0.42], [6.1, -0.08, 0.8, 0.36, 0.36], [6.35, -0.1, 0.3, 0.14, 0.16],
  ], 28, 2.7), hide, scaled))
  // the ridge down the muzzle, the pearl on the brow, nostrils flared and dark
  parts.push(dress(horn([V(0, 1.02, 1.0), V(0, 0.6, 2.4), V(0, 0.38, 3.8), V(0, 0.42, 5.3)], [0.42, 0.34, 0.24, 0.14], 10, 8), () => PAL.back))
  for (const s of [-1, 1]) {
    parts.push(dress(ball(s * 0.56, 0.24, 5.6, 0.26, 0.2, 0.5), () => PAL.back))
    parts.push(dress(ball(s * 0.62, 0.27, 5.98, 0.13, 0.09, 0.13), () => PAL.mouth))
    // heavy gilded brows over deep sockets
    parts.push(dress(horn([V(s * 0.3, 0.5, 3.35), V(s * 0.82, 0.78, 2.7), V(s * 1.32, 1.12, 1.85), V(s * 1.72, 1.55, 0.8), V(s * 2.2, 2.4, -0.4)], [0.1, 0.34, 0.4, 0.28, 0.015], 14, 9), (p) => fade(PAL.back, PAL.ember, (1.5 - p.z) * 0.5)))
    parts.push(dress(ball(s * 1.0, 0.4, 1.95, 0.4, 0.4, 0.62), () => PAL.back))
    // cheeks: a fan of fins behind the jaw
    for (let i = 0; i < 6; i++) {
      const a = -0.75 + i * 0.36, root = V(s * 1.28, -0.35 + i * 0.22, 0.55 - i * 0.04), l = 1.5 + Math.sin(i * 0.9 + 0.4) * 0.8
      parts.push(dress(lock(root, V(s * 0.85, Math.sin(a) * 0.9, -0.75).normalize(), V(s * -0.1, 0.12, -0.2), l, 0.2), (p) => fade(PAL.mane, PAL.gold, p.distanceTo(root) / l)))
    }
    // antlers: a main beam swept up and back, three tines
    const H = [V(s * 0.62, 1.05, 0.55), V(s * 1.05, 2.3, -0.1), V(s * 1.6, 3.4, -1.3), V(s * 1.7, 4.5, -2.9), V(s * 1.35, 5.6, -4.2)], bone = (p: THREE.Vector3) => fade(PAL.horn, PAL.hornTip, 1 - (p.y - 1) / 1.6)
    parts.push(dress(horn(H, [0.36, 0.31, 0.25, 0.16, 0.015], 18, 9), bone))
    for (const [at, to, w] of [[H[1], V(s * 1.5, 3.1, 1.15), 0.2], [H[2], V(s * 2.55, 4.6, -0.7), 0.17], [H[3], V(s * 2.5, 5.7, -2.6), 0.12]] as [THREE.Vector3, THREE.Vector3, number][])
      parts.push(dress(horn([at, at.clone().lerp(to, 0.55).add(V(s * 0.14, -0.12, 0.14)), to], [w, w * 0.8, 0.01], 8, 7), bone))
    // ears
    parts.push(dress(lock(V(s * 1.25, 1.0, 0.0), V(s * 0.85, 0.42, -0.5).normalize(), V(0, 0.15, -0.3), 1.3, 0.26), (p) => fade(PAL.flank, PAL.mane, (Math.abs(p.x) - 1.5) * 1.4)))
    // teeth of the upper jaw, the long ones in front
    for (let i = 0; i < 9; i++) {
      const z = 2.3 + i * 0.44, w = 0.86 + (z > 4.4 ? 0.06 : 0) - (z > 5.7 ? 0.2 : 0), l = i === 7 ? 1.15 : i === 4 ? 0.5 : 0.3 + (i % 2) * 0.08
      parts.push(dress(horn([V(s * w, -0.26, z), V(s * (w + 0.05), -0.26 - l * 0.55, z + 0.03), V(s * (w - 0.02), -0.26 - l, z - 0.08)], [0.03 + l * 0.17, 0.02 + l * 0.11, 0.006], 5, 6), () => PAL.tooth))
    }
  }
  parts.push(dress(ball(0, 1.06, 1.5, 0.24, 0.2, 0.32), () => PAL.gold))
  parts.push(dress(new THREE.BoxGeometry(1.6, 0.12, 4.0).translate(0, -0.36, 3.7), () => PAL.mouth))
  // the mane: rings of flame from crown to throat, streaming back over the neck
  for (let ring = 0; ring < 4; ring++) for (let i = 0, n = 17; i < n; i++) {
    const a = ((i + (ring % 2) * 0.5) / n) * TAU, c = Math.cos(a), sn = Math.sin(a), R = 1.14 - ring * 0.05, root = V(sn * R, 0.08 + c * R, 0.35 - ring * 0.42)
    const l = (1.7 + (c + 1) * 0.55 + r() * 0.7) * (c < -0.5 ? 0.7 : 1), dir = V(sn * 0.8, c * 0.75 + 0.1, -0.85 - r() * 0.3).normalize()
    parts.push(dress(lock(root, dir, V(sn * 0.12, 0.16, -0.16), l, 0.2 + r() * 0.06), (p) => fade(PAL.mane, PAL.ember, p.distanceTo(root) / (l * 1.25) - 0.1)))
  }
  // lower jaw, hinged at its own origin
  jaw.push(dress(loftZ([[-0.5, -0.05, 0.9, 0.3, 0.42], [0.6, -0.02, 0.92, 0.22, 0.42], [1.8, 0.02, 0.74, 0.18, 0.32], [3.2, 0.06, 0.7, 0.2, 0.3], [4.2, 0.12, 0.56, 0.18, 0.26], [4.5, 0.12, 0.14, 0.06, 0.1]], 20), (p) => fade(PAL.throat, PAL.back, (p.y + 0.16) * 5)))
  jaw.push(dress(new THREE.BoxGeometry(1.1, 0.08, 3.6).translate(0, 0.17, 2.1), () => PAL.mouth))
  jaw.push(dress(horn([V(0, 0.24, 0.4), V(0, 0.36, 1.8), V(0, 0.32, 3.1), V(0, 0.56, 3.9)], [0.3, 0.34, 0.24, 0.02], 8, 8), () => PAL.mane))
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const z = 1.1 + i * 0.42, l = i === 7 ? 0.8 : 0.26 + (i % 2) * 0.08
    jaw.push(dress(horn([V(s * (0.76 - i * 0.028), 0.12, z), V(s * (0.78 - i * 0.028), 0.12 + l * 0.6, z), V(s * (0.74 - i * 0.028), 0.12 + l, z - 0.05)], [0.03 + l * 0.17, 0.02 + l * 0.1, 0.006], 5, 6), () => PAL.tooth))
  }
  for (let i = 0; i < 11; i++) { // the beard
    const s = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.13, root = V(s, -0.16, 4.0 - Math.abs(s) * 2.6), l = 1.95 - Math.abs(s) * 1.1
    jaw.push(dress(lock(root, V(s * 0.4, -1, -0.12).normalize(), V(0, 0, -0.35), l, 0.15), (p) => fade(PAL.mane, PAL.ember, p.distanceTo(root) / l)))
  }
  // whiskers: the skin's own sway, strongest at the tips
  const whisk = [-1, 1].flatMap((s) => {
    const w = [V(s * 0.85, 0.0, 5.7), V(s * 1.7, 0.45, 6.5), V(s * 2.9, 0.1, 6.0), V(s * 3.7, -1.3, 4.2), V(s * 3.5, -2.7, 1.8), V(s * 4.4, -3.1, -0.8), V(s * 5.2, -2.2, -2.4)]
    const b = [V(s * 0.86, -0.2, 2.6), V(s * 1.7, -0.9, 2.5), V(s * 2.2, -1.8, 1.5), V(s * 2.0, -2.5, 0.2)]
    const sw = (at: THREE.Vector3, l: number) => (p: THREE.Vector3) => Math.min(1, p.distanceTo(at) / l) ** 1.6 * 0.55
    return [
      dress(horn(w, [0.15, 0.115, 0.09, 0.07, 0.055, 0.04, 0.01], 40, 7), (p) => fade(PAL.gold, PAL.ember, p.distanceTo(w[0]) / 8), { s: (p) => p.distanceTo(w[0]) * 6, tail: sw(w[0], 6) }),
      dress(horn(b, [0.1, 0.08, 0.05, 0.008], 16, 6), () => PAL.gold, { s: (p) => p.distanceTo(b[0]) * 6 + 9, tail: sw(b[0], 4) }),
    ]
  })
  return { head: mergeGeometries([...parts, ...whisk])!, jaw: mergeGeometries(jaw)! }
}
