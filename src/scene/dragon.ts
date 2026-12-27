// The dragon of Dragon Hail: one body lofted along a curve (tail over the west wall, two and a half coils round the
// keep, a neck reared over its roof), a sculpted head on the end of it, a mane of flat locks, and one material that reads
// scales, belly plates, hair and horn from a painted texture (dragonSkin.ts). Everything moves in the vertex shader from a
// few uniforms; only the head, eyelids and jaw are posed on the CPU.
import * as THREE from 'three'
import { mergeGeometries } from '../lib/geometry'
import { injectFog } from '../env/heightFog'
import { rng } from '../lib/noise'
import { dragonTexture, TEX } from './dragonSkin'
import { KEEP, TAIL } from './dragonHail'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2
const C = (c: string) => new THREE.Color(c)
const PAL = {
  back: C('#17181a'), flank: C('#37393d'), belly: C('#707276'), throat: C('#58595d'), socket: C('#060606'),
  mane: C('#1b1c1e'), tips: C('#7d7f84'), silver: C('#b4b6ba'), horn: C('#8f8e8a'), hornBase: C('#1e1e1f'),
  claw: C('#c9c8c4'), mouth: C('#2a1214'), gum: C('#3c2224'), tooth: C('#e9e4d6'),
}
const { smoothstep } = THREE.MathUtils

// ---------- the skin ----------
/** time, head offset (local metres) */
export const du = { uT: { value: 0 }, uHead: { value: new THREE.Vector3() } }
const VERT_PARS = /* glsl */ `
attribute vec4 aD; // metres along the body, share of the head's movement, swing of tail and hair, breathing
uniform float uT; uniform vec3 uHead;`
const VERT = /* glsl */ `
#include <begin_vertex>
transformed += normal * (0.055 * sin(uT * 0.95 - aD.x * 0.05) + 0.02 * sin(uT * 0.4 + aD.x * 0.2)) * aD.w;
transformed += uHead * aD.y;
transformed.z += sin(uT * 0.55 - aD.x * 0.16) * aD.z;
transformed.y += max(0.0, sin(uT * 0.37 - aD.x * 0.1)) * aD.z * 0.35;`
export function skin(mat: THREE.MeshStandardMaterial) {
  const uSkin = { value: dragonTexture() }
  mat.onBeforeCompile = (s) => {
    injectFog(s)
    Object.assign(s.uniforms, du, { uSkin })
    s.vertexShader = VERT_PARS + '\nattribute vec3 aS; varying vec3 vS;\n' + s.vertexShader.replace('#include <begin_vertex>', VERT + '\nvS = aS;')
    s.fragmentShader = 'precision highp sampler2DArray;\nuniform sampler2DArray uSkin; varying vec3 vS;\n' + s.fragmentShader
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        // on scaled skin vS = (share of the way round the body, metres along it): eight scales a tile, plates under the belly
        float layer = floor(vS.z + 0.5); vec2 rep = vec2(1.0), shift = vec2(0.0);
        if (layer < 0.5) {
          if (abs(vS.x - 0.5) < 0.15) { layer = 1.0; rep = vec2(3.3333, 0.4); shift.x = 0.35; }
          else rep = vec2(4.0, 0.27);
        }
        vec2 dx = dFdx(vS.xy), dy = dFdy(vS.xy);
        vec4 tx = textureGrad(uSkin, vec3((vS.xy - shift) * rep, layer), dx * rep, dy * rep);
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), tU = dpx * dy.y - dpy * dx.y, tV = -dpx * dy.x + dpy * dx.x;
        float turn = sign(dx.x * dy.y - dx.y * dy.x + 1e-12);
        vec2 bump = tx.xy * 2.0 - 1.0;
        normal = normalize(normal + normalize(tU * turn + 1e-7) * bump.x + normalize(tV * turn + 1e-7) * bump.y);
        diffuseColor.rgb *= tx.b * 2.0;
        roughnessFactor = tx.a;
        #include <normal_fragment_maps>`)
      // black and grey under any sky: the light keeps its strength but little of its colour
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.3, 0.59, 0.11))), outgoingLight, 0.4);\n#include <opaque_fragment>')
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


/** Give a piece its colours, its movement and its texture. `tex` = [layer, repeats round it, repeats per metre along it]
 *  for shapes that know their own surface (sweeps and lofts); scaled skin gives `a` (share round) and `s` (metres) instead. */
type Vary = (p: THREE.Vector3, i: number) => number
interface Dress { s?: Vary | number; head?: Vary | number; tail?: Vary | number; breath?: Vary | number; a?: Vary; tex?: [number, number, number] }
function dress(g: THREE.BufferGeometry, colour: (p: THREE.Vector3, i: number) => THREE.Color, o: Dress = {}) {
  const n = g, p = n.attributes.position, N = p.count, q = V(0, 0, 0), own = n.attributes.own, [layer, ku, kv] = o.tex ?? [TEX.plain, 1, 1]
  const col = new Float32Array(N * 3), d = new Float32Array(N * 4), t = new Float32Array(N * 3), get = (f: Vary | number | undefined, i: number) => (typeof f === 'function' ? f(q, i) : f ?? 0)
  for (let i = 0; i < N; i++) {
    q.fromBufferAttribute(p, i)
    colour(q, i).toArray(col, i * 3)
    const s = get(o.s, i)
    d.set([s, get(o.head, i), get(o.tail, i), get(o.breath, i)], i * 4)
    if (o.a) t.set([o.a(q, i), s, TEX.scales], i * 3)
    else if (own) t.set([own.getX(i) * ku, own.getY(i) * kv, layer], i * 3)
    else t.set([q.x + q.y, q.z, TEX.plain], i * 3)
  }
  if (!n.attributes.normal) n.computeVertexNormals()
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k)
  n.setAttribute('color', new THREE.BufferAttribute(col, 3))
  n.setAttribute('aD', new THREE.BufferAttribute(d, 4))
  n.setAttribute('aS', new THREE.BufferAttribute(t, 3))
  return n
}
const built = (pos: number[], nor: number[] | null, own: number[], idx: number[]) => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('own', new THREE.Float32BufferAttribute(own, 2))
  g.setIndex(idx)
  return g
}
/** a tube through points with its own radius at each, closed to a point at the end */
function horn(pts: THREE.Vector3[], r: number[], segs = 10, rad = 7) {
  const c = new THREE.CatmullRomCurve3(pts), fr = c.computeFrenetFrames(segs, false), pos: number[] = [], nor: number[] = [], own: number[] = [], idx: number[] = [], p = V(0, 0, 0), n = V(0, 0, 0), L = c.getLength()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, u = t * (r.length - 1), k = Math.min(r.length - 2, Math.floor(u)), R = r[k] + (r[k + 1] - r[k]) * (u - k)
    c.getPointAt(t, p)
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * TAU
      n.copy(fr.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a))
      pos.push(p.x + n.x * R, p.y + n.y * R, p.z + n.z * R)
      nor.push(n.x, n.y, n.z)
      own.push(j / rad, t * L)
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  return built(pos, nor, own, idx)
}
/** A lock of hair: a flat, tapering ribbon with some body to it, lying on the side `face`, bending and curling as it goes. */
function lock(root: THREE.Vector3, dir: THREE.Vector3, face: THREE.Vector3, bend: THREE.Vector3, len: number, w: number, curl = 0, segs = 5) {
  const side = dir.clone().cross(face).normalize(), at = (t: number) => root.clone().addScaledVector(dir, len * t).addScaledVector(bend, len * t * t).addScaledVector(side, curl * len * Math.sin(t * 4.4) * t)
  const pos: number[] = [], own: number[] = [], idx: number[] = [], rad = 4, tan = V(0, 0, 0), W = V(0, 0, 0), F = V(0, 0, 0)
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = at(t), k = w * (0.55 + 1.1 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) - 0.55 * t) * (t > 0.99 ? 0.02 : 1)
    tan.copy(at(Math.min(1, t + 0.02))).sub(at(t - 0.02)).normalize()
    W.copy(tan).cross(face).normalize()
    F.copy(W).cross(tan)
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * TAU, x = Math.cos(a) * k, y = Math.sin(a) * k * 0.42
      pos.push(p.x + W.x * x + F.x * y, p.y + W.y * x + F.y * y, p.z + W.z * x + F.z * y)
      own.push(j / rad, t * len)
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = built(pos, null, own, idx)
  g.computeVertexNormals()
  return g
}
const HAIR: [number, number, number] = [TEX.hair, 0.5, 0.22], HORN: [number, number, number] = [TEX.horn, 1, 0.3]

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
  const pos: number[] = [], nor: number[] = [], col: number[] = [], d: number[] = [], tex: number[] = [], idx: number[] = [], c = new THREE.Color()
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, r = frame(u), m = u * LEN
    for (let j = 0; j <= rad; j++) {
      // j = 0 at the spine, half way round is the belly; the belly is flattened, the back a little ridged
      const th = (j / rad) * TAU, cs = Math.cos(th), sn = Math.sin(th), k = r * (cs < 0 ? 1 - 0.1 * cs * cs : 1 + 0.07 * Math.pow(cs, 6)) * (1 + 0.035 * Math.sin(m * 1.15) * sn * sn)
      const x = D.x * cs + B.x * sn, y = D.y * cs + B.y * sn, z = D.z * cs + B.z * sn
      pos.push(P.x + x * k, P.y + y * k, P.z + z * k)
      nor.push(x, y, z)
      const w = (1 - cs) / 2 // 0 back … 1 belly
      c.copy(PAL.back).lerp(PAL.flank, smoothstep(w, 0.1, 0.62)).lerp(PAL.belly, smoothstep(w, 0.76, 0.84))
      // darker saddles across the back
      c.multiplyScalar(1 - 0.38 * smoothstep(Math.sin(m * 1.05 + 0.6 * Math.sin(m * 0.37)), 0.1, 0.8) * (1 - smoothstep(w, 0.25, 0.6)))
      col.push(c.r, c.g, c.b)
      d.push(m, follow(m), swing(m), 1)
      tex.push(j / rad, m, TEX.scales)
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) { const p = i * (rad + 1) + j, q = p + rad + 1; idx.push(p, p + 1, q, q, p + 1, q + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 4))
  g.setAttribute('aS', new THREE.Float32BufferAttribute(tex, 3))
  g.setIndex(idx)
  return g
}
const fade = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.min(1, Math.max(0, t)))
/** hair: black at the root, grey toward the tip, a few locks silver */
const strand = (root: THREE.Vector3, len: number, pale: number) => (p: THREE.Vector3) => fade(PAL.mane, pale > 0.82 ? PAL.silver : PAL.tips, (p.distanceTo(root) / len - 0.3) * (0.45 + pale * 0.75))

/** the mane down the spine: overlapping locks swept back, long and full on the neck; a plume at the tail's tip */
function crest(gap: number, fine: boolean) {
  const parts: THREE.BufferGeometry[] = [], r = rng(31), segs = fine ? 4 : 2
  for (let m = 2.4; m < LEN - 0.3; m += gap * (m > LEN - 14 ? 0.7 : 1)) {
    const R = frame(m / LEN), neck = smoothstep(m, LEN - 16, LEN - 4), f = follow(m), w = swing(m), back = T.clone().negate()
    const put = (lean: number, len: number, wide: number, lift: number) => {
      const out = D.clone().multiplyScalar(Math.cos(lean)).addScaledVector(B, Math.sin(lean)), root = P.clone().addScaledVector(out, R * 0.94), dir = back.clone().addScaledVector(out, lift).normalize()
      parts.push(dress(lock(root, dir, out, out.clone().multiplyScalar(-lift * 0.55), len, wide, (r() - 0.5) * 0.35, segs), strand(root, len, r() * (0.55 + neck * 0.45)), { s: m, head: f, tail: (p) => w + 0.1 * Math.min(1, p.distanceTo(root) / len) ** 2, tex: HAIR }))
    }
    const len = (1.0 + R * 0.95 + neck * 0.8) * (0.75 + r() * 0.5), wide = 0.07 + R * 0.045 + neck * 0.08
    put((r() - 0.5) * 0.16, len, wide, 0.62 + neck * 0.33)
    put((r() - 0.5) * 0.3, len * 0.8, wide, 0.4 + r() * 0.25)
    if (fine) for (const q of [-1, 1]) {
      put(q * (0.14 + r() * 0.12), len * 0.85, wide, 0.42)
      if (neck > 0.05) for (const lean of [0.5, 0.85]) put(q * (lean + r() * 0.2), len * (1.1 - lean * 0.3), 0.2, 0.42)
    }
  }
  const R0 = frame(0.004), tip = P.clone(), back = T.clone().negate(), up = D.clone(), side = B.clone()
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, out = up.clone().multiplyScalar(0.3 + Math.cos(a) * 0.6).addScaledVector(side, Math.sin(a) * 0.6), dir = back.clone().add(out).normalize(), l = 1.7 + (i % 3) * 0.6
    parts.push(dress(lock(tip, dir, V(0, 1, 0.01), V(0, 0.22, 0), l, 0.15 + R0 * 0.3, (r() - 0.5) * 0.4, segs), strand(tip, l, r()), { s: 0, tail: swing(0), tex: HAIR }))
  }
  return parts
}

/** a leg from its root on the body to a paw set down flat on `foot`, toes pointing along `fwd` */
function leg(m: number, side: number, foot: THREE.Vector3, fwd: THREE.Vector3, size: number) {
  const parts: THREE.BufferGeometry[] = [], R = frame(m / LEN), f0 = follow(m)
  const root = P.clone().addScaledVector(B, side * R * 0.72).addScaledVector(D, -R * 0.15), out = root.clone().sub(P).setY(0).normalize(), mid = root.clone().lerp(foot, 0.5)
  const ankle = foot.clone().addScaledVector(fwd, -0.55 * size).add(V(0, 0.62 * size, 0)), elbow = mid.clone().addScaledVector(out, 0.55 * size).add(V(0, 0.4 * size, 0)).addScaledVector(fwd, -0.45 * size)
  const total = root.distanceTo(foot), w = (p: THREE.Vector3) => f0 * Math.min(1, Math.max(0, p.distanceTo(foot) / total - 0.12) * 1.14)
  const paint = (p: THREE.Vector3) => fade(PAL.back, PAL.flank, Math.min(p.distanceTo(foot) / total - 0.3, p.distanceTo(elbow) / (1.6 * size) - 0.45))
  // one bent limb, shoulder to ankle, in the same scales as the body
  const limb = horn([root, root.clone().lerp(elbow, 0.5).addScaledVector(out, 0.2 * size), elbow, elbow.clone().lerp(ankle, 0.5).add(V(0, 0.12 * size, 0)), ankle], [0.86 * size, 0.98 * size, 0.62 * size, 0.5 * size, 0.33 * size], 22, 12), own = limb.attributes.own
  parts.push(dress(limb, paint, { head: w, breath: 1, s: (_, i) => own.getY(i) * 1.7, a: (_, i) => own.getX(i) * 0.5 - 0.2 }))
  parts.push(dress(horn([ankle, foot.clone().add(V(0, 0.32 * size, 0)), foot.clone().addScaledVector(fwd, 0.4 * size).add(V(0, 0.2 * size, 0))], [0.36 * size, 0.46 * size, 0.24 * size], 5, 10), paint, { head: w, s: (p) => p.y, a: (p) => Math.atan2(p.x - foot.x, p.z - foot.z) / 25 + 0.13 }))
  const acr = V(0, 1, 0).cross(fwd).normalize()
  for (const [q, back] of [[-1.05, 0], [-0.36, 0], [0.36, 0], [1.05, 0], [0, 1]]) { // four toes and a spur behind
    const d = back ? fwd.clone().negate() : fwd.clone().multiplyScalar(Math.cos(q * 0.62)).addScaledVector(acr, Math.sin(q * 0.62)), a = foot.clone().addScaledVector(d, 0.25 * size).add(V(0, 0.26 * size, 0)), l = (back ? 0.6 : 0.95) * size
    const kn = a.clone().addScaledVector(d, l * 0.6).add(V(0, 0.22 * size, 0)), tip = a.clone().addScaledVector(d, l).add(V(0, -0.08 * size, 0)), pt = tip.clone().addScaledVector(d, 0.55 * size).add(V(0, -0.42 * size, 0))
    parts.push(dress(horn([a, kn, tip], [0.22 * size, 0.19 * size, 0.17 * size], 5, 7), () => PAL.back, { s: (p) => p.distanceTo(foot), a: (p) => p.y / 9 + 0.1 }))
    parts.push(dress(horn([tip.clone().addScaledVector(d, -0.08 * size), tip.clone().addScaledVector(d, 0.34 * size).add(V(0, 0.03 * size, 0)), pt], [0.17 * size, 0.12 * size, 0.008], 6, 7), (p) => fade(PAL.hornBase, PAL.claw, p.distanceTo(tip) / (0.45 * size)), { tex: HORN }))
  }
  for (let i = 0; i < 9; i++) { // hair at the elbow
    const d = out.clone().multiplyScalar(0.45 + (i % 3) * 0.2).addScaledVector(fwd, -0.9).add(V(0, 0.75 - i * 0.13, 0)).normalize(), l = (1.7 - i * 0.07) * size, root = elbow.clone().addScaledVector(d, 0.5 * size)
    parts.push(dress(lock(root, d, out, V(0, 0.15, 0), l, 0.13 * size, (i % 2 ? 1 : -1) * 0.12), strand(root, l, (i * 0.37) % 1), { head: w, tex: HAIR }))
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
    near: mergeGeometries([bodyLoft(420, 22), ...crest(0.72, true), ...legs])!,
    far: mergeGeometries([bodyLoft(170, 10), ...crest(1.5, false), ...legs])!,
  }
}

// ---------- the head (its own frame: +z along the muzzle, origin at the neck) ----------
/** loft through [z, centre y, half width, half height above, half height below] */
function loftZ(rows: number[][], rad = 22, power = 2.3, S = 5) {
  const pos: number[] = [], own: number[] = [], idx: number[] = [], all: number[][] = []
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  for (let i = 0; i < rows.length - 1; i++) for (let s = 0; s < S; s++) { const g = (k: number) => rows[Math.max(0, Math.min(rows.length - 1, k))]; all.push(rows[0].map((_, q) => cr(g(i - 1)[q], g(i)[q], g(i + 1)[q], g(i + 2)[q], s / S))) }
  all.push(rows[rows.length - 1])
  for (const [z, y, w, hu, hd] of all) for (let j = 0; j <= rad; j++) {
    const a = (j / rad) * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / power
    pos.push(Math.sign(c) * Math.pow(Math.abs(c), e) * w, y + Math.sign(s) * Math.pow(Math.abs(s), e) * (s > 0 ? hu : hd), z)
    own.push(j / rad, z)
  }
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, a + 1, b, b, a + 1, b + 1) }
  return smooth(built(pos, null, own, idx), rad)
}
/** normals, joined across the seam of a loft */
function smooth(g: THREE.BufferGeometry, rad: number) {
  g.computeVertexNormals()
  const n = g.attributes.normal, a = V(0, 0, 0), b = V(0, 0, 0)
  for (let i = 0; i + rad < n.count; i += rad + 1) {
    a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, i + rad)).normalize()
    n.setXYZ(i, a.x, a.y, a.z)
    n.setXYZ(i + rad, a.x, a.y, a.z)
  }
  return g
}
export const EYE = V(0.93, 0.45, 2.14)

/** Modelling on the skull, both sides alike: from a to b, within `r`, raised by `h` (pressed in if negative). */
type Dab = [a: THREE.Vector3, b: THREE.Vector3, r: number, h: number]
const at = (x: number, y: number, z: number, r: number, h: number): Dab => [V(x, y, z), V(x, y, z), r, h]
const FACE: Dab[] = [
  at(1.25, 0.5, 2.15, 0.62, -0.42), // eye socket
  [V(0.5, 0.62, 3.25), V(1.0, 0.92, 2.35), 0.34, 0.3], [V(1.0, 0.92, 2.35), V(1.5, 1.05, 1.0), 0.4, 0.42], // the scowling brow
  [V(1.0, -0.02, 3.1), V(1.5, 0.0, 1.5), 0.26, 0.2], // ridge under the eye
  at(1.45, -0.3, 0.9, 0.75, 0.3), // jaw muscle
  [V(0, 0.75, 2.5), V(0, 0.42, 5.1), 0.24, 0.2], // bridge of the snout
  at(0, 1.05, 1.5, 0.45, -0.14),
  at(0.62, 0.3, 5.62, 0.42, 0.26), at(0.74, 0.34, 5.98, 0.2, -0.34), // nostrils: flared, and the hole
  [V(0.95, -0.34, 2.6), V(1.0, -0.36, 5.4), 0.2, 0.13], at(0.95, -0.2, 5.35, 0.34, 0.14), // the lip, lifted over the fang
  [V(0.62, 0.42, 3.2), V(0.55, 0.3, 4.9), 0.3, -0.1],
]
function sculpt(g: THREE.BufferGeometry, rad: number) {
  const p = g.attributes.position, n = g.attributes.normal, q = V(0, 0, 0), m = V(0, 0, 0), u = V(0, 0, 0), dent = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i)
    m.set(Math.abs(q.x), q.y, q.z)
    let h = 0
    for (const [a, b, r, up] of FACE) {
      u.copy(b).sub(a)
      const L = u.lengthSq(), t = L ? Math.min(1, Math.max(0, m.clone().sub(a).dot(u) / L)) : 0, d = m.distanceTo(u.multiplyScalar(t).add(a)) / r
      if (d < 1.6) { const k = up * Math.exp(-d * d * 2.2); h += k; if (up < -0.2) dent[i] -= k * 3 }
    }
    // the snarl: folds of skin across the snout
    h += 0.05 * Math.sin(q.z * 9.5 + m.x * 2.4) * smoothstep(q.z, 2.9, 3.5) * (1 - smoothstep(q.z, 4.7, 5.3)) * smoothstep(q.y, 0.0, 0.3) * smoothstep(m.x, 0.12, 0.4)
    p.setXYZ(i, q.x + n.getX(i) * h, q.y + n.getY(i) * h, q.z + n.getZ(i) * h * 0.6)
  }
  g.setAttribute('dent', new THREE.BufferAttribute(dent, 1))
  return smooth(g, rad)
}

export function dragonHead() {
  const parts: THREE.BufferGeometry[] = [], jaw: THREE.BufferGeometry[] = [], r = rng(77)
  // skull and upper jaw
  const skull = sculpt(loftZ([
    [-0.9, -0.1, 0.92, 0.95, 0.95], [0.1, 0.1, 1.3, 1.1, 1.05], [1.0, 0.16, 1.5, 0.98, 0.95], [1.9, 0.08, 1.3, 0.76, 0.62], [2.8, 0.0, 1.0, 0.54, 0.44], [3.8, -0.03, 0.86, 0.44, 0.38], [4.8, -0.02, 0.92, 0.44, 0.4], [5.6, -0.04, 0.96, 0.44, 0.42], [6.1, -0.08, 0.78, 0.36, 0.36], [6.35, -0.1, 0.42, 0.2, 0.22], [6.45, -0.1, 0.005, 0.005, 0.005],
  ], 48, 2.4, 7), 48), dent = skull.attributes.dent
  parts.push(dress(skull, (p, i) => fade(fade(PAL.flank, PAL.back, (p.y - 0.05) * 1.3), PAL.throat, smoothstep(-p.y, 0.4, 0.8)).lerp(PAL.socket, Math.min(0.92, dent.getX(i))), {
    // small scales on the face, finer still toward the nose
    s: (p) => p.z * 2.3 + 40, a: (p) => (Math.abs(Math.atan2(p.x, p.y + 0.3)) / TAU) * 0.62 + 0.01, breath: 0.3,
  }))
  for (const s of [-1, 1]) {
    // a heavy scaled brow hooding the eye, and a fold below it
    const brow = horn([V(s * 0.42, 0.5, 3.35), V(s * 0.82, 0.78, 2.75), V(s * 1.22, 0.93, 2.05), V(s * 1.5, 1.0, 1.25), V(s * 1.45, 0.95, 0.5)], [0.05, 0.2, 0.27, 0.27, 0.1], 16, 12), under = horn([V(s * 0.72, 0.1, 2.85), V(s * 1.16, 0.12, 2.35), V(s * 1.36, 0.22, 1.75), V(s * 1.3, 0.4, 1.3)], [0.03, 0.13, 0.15, 0.05], 10, 9)
    for (const g of [brow, under]) { const o = g.attributes.own; parts.push(dress(g, () => PAL.back, { s: (_, i) => o.getY(i) * 2.6, a: (_, i) => o.getX(i) * 0.25 })) }
    // spikes sweeping back from the brow, and a fan of them behind the jaw
    for (const [a, b, c, w] of [[V(0.95, 0.75, 1.5), V(1.75, 1.6, 0.4), V(2.15, 2.5, -1.3), 0.27], [V(1.0, 0.5, 0.9), V(2.1, 1.0, 0.0), V(2.7, 1.6, -1.2), 0.2], [V(1.05, 0.0, 0.7), V(2.2, 0.05, -0.1), V(2.9, 0.35, -1.2), 0.2], [V(0.95, -0.4, 0.6), V(2.0, -0.75, 0.0), V(2.6, -0.9, -1.0), 0.17]] as [THREE.Vector3, THREE.Vector3, THREE.Vector3, number][]) {
      const [A, E, F] = [a, b, c].map((v) => V(v.x * s, v.y, v.z))
      parts.push(dress(horn([A, E, F], [w * 1.25, w, 0.012], 9, 8), (p) => fade(PAL.hornBase, PAL.horn, (p.distanceTo(A) - 1.1) / 1.7), { tex: HORN }))
    }
    // antlers: a heavy beam swept up and back, four tines
    const H = [V(s * 0.6, 0.95, 0.6), V(s * 1.05, 2.2, -0.1), V(s * 1.75, 3.3, -1.3), V(s * 2.0, 4.5, -2.9), V(s * 1.55, 5.9, -4.4)], bone = (p: THREE.Vector3) => fade(PAL.hornBase, PAL.horn, (p.y - 1.6) / 3.2)
    parts.push(dress(horn(H, [0.44, 0.33, 0.27, 0.18, 0.015], 26, 12), bone, { tex: [TEX.horn, 1, 0.22] }))
    for (const [a, to, w] of [[H[1], V(s * 1.45, 3.15, 1.25), 0.2], [new THREE.CatmullRomCurve3(H).getPoint(0.4), V(s * 2.5, 3.7, 0.3), 0.15], [H[2], V(s * 2.9, 4.8, -0.8), 0.18], [H[3], V(s * 3.0, 6.0, -2.7), 0.13]] as [THREE.Vector3, THREE.Vector3, number][])
      parts.push(dress(horn([a, a.clone().lerp(to, 0.5).add(V(s * 0.22, -0.18, 0.2)), to], [w * 0.55, w * 1.05, w * 0.7, 0.01], 10, 8), bone, { tex: HORN }))
    // ears
    for (const k of [0, 1]) parts.push(dress(lock(V(s * 1.2, 0.95, -0.05), V(s * 0.95, 0.32 - k * 0.2, -0.5).normalize(), V(0, 1, 0.3), V(0, 0.1, -0.35), 1.5 - k * 0.35, 0.3), () => (k ? PAL.flank : PAL.back), { tex: HAIR }))
    // teeth of the upper jaw, seated in the gum, the long ones in front
    for (let i = 0; i < 11; i++) {
      const z = 2.2 + i * 0.37, w = 0.86 + (z > 4.4 ? 0.05 : 0) - (z > 5.6 ? 0.2 : 0), l = i === 9 ? 1.2 : i === 6 ? 0.58 : 0.26 + ((i * 7) % 4) * 0.05
      parts.push(dress(horn([V(s * w, -0.22, z), V(s * (w + 0.05), -0.28 - l * 0.5, z + 0.04), V(s * (w - 0.03), -0.28 - l, z - 0.12)], [0.05 + l * 0.15, 0.03 + l * 0.1, 0.006], 6, 7), (p) => fade(PAL.tooth, PAL.gum, (p.y + 0.4) * 5), { tex: [TEX.plain, 1, 1] }))
    }
  }
  parts.push(dress(new THREE.BoxGeometry(1.55, 0.12, 4.0).translate(0, -0.36, 3.7), () => PAL.mouth))
  // the mane: rings of long locks from crown to throat, streaming back over the neck
  for (let ring = 0; ring < 6; ring++) for (let i = 0, n = 22; i < n; i++) {
    const a = ((i + (ring % 2) * 0.5 + (r() - 0.5) * 0.4) / n) * TAU, c = Math.cos(a), sn = Math.sin(a), R = 1.2 - ring * 0.045, root = V(sn * R, 0.06 + c * R * 0.92, 0.55 - ring * 0.34), out = V(sn, c, 0)
    const l = (2.0 + (c + 1) * 0.65 + r() * 1.1) * (c < -0.5 ? 0.75 : 1), dir = V(sn * 0.55, c * 0.5 + 0.06, -1).normalize(), pale = r()
    parts.push(dress(lock(root, dir, out, out.clone().multiplyScalar(0.16).add(V(0, -0.12, 0)), l, 0.17 + r() * 0.09, (r() - 0.5) * 0.4, 5), strand(root, l, pale), { s: i * 1.7 + ring, tail: (p) => 0.13 * Math.min(1, p.distanceTo(root) / l) ** 2, tex: HAIR }))
  }
  // lower jaw, hinged at its own origin
  jaw.push(dress(loftZ([[-0.5, -0.05, 0.9, 0.3, 0.42], [0.6, -0.02, 0.94, 0.24, 0.46], [1.8, 0.02, 0.76, 0.2, 0.34], [3.2, 0.06, 0.7, 0.2, 0.3], [4.0, 0.1, 0.6, 0.2, 0.32], [4.4, 0.12, 0.36, 0.14, 0.2], [4.55, 0.12, 0.14, 0.07, 0.09], [4.6, 0.12, 0.004, 0.004, 0.004]], 28), (p) => fade(PAL.throat, PAL.back, (p.y + 0.2) * 3.4), { s: (p) => p.z * 2.3, a: (p) => (Math.abs(Math.atan2(p.x, p.y + 0.5)) / TAU) * 0.6 + 0.01 }))
  jaw.push(dress(new THREE.BoxGeometry(1.1, 0.08, 3.6).translate(0, 0.17, 2.1), () => PAL.mouth))
  jaw.push(dress(horn([V(0, 0.24, 0.4), V(0, 0.36, 1.8), V(0, 0.32, 3.1), V(0, 0.56, 3.9)], [0.3, 0.34, 0.24, 0.02], 10, 10), () => PAL.gum))
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) {
    const z = 1.0 + i * 0.34, l = i === 9 ? 0.85 : 0.24 + ((i * 5) % 3) * 0.06
    jaw.push(dress(horn([V(s * (0.76 - i * 0.022), 0.1, z), V(s * (0.78 - i * 0.022), 0.14 + l * 0.55, z + 0.02), V(s * (0.74 - i * 0.022), 0.14 + l, z - 0.08)], [0.05 + l * 0.15, 0.03 + l * 0.09, 0.006], 6, 7), (p) => fade(PAL.gum, PAL.tooth, (p.y - 0.18) * 6)))
  }
  for (let i = 0; i < 17; i++) { // the beard
    const s = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.085, root = V(s, -0.14, 4.0 - Math.abs(s) * 2.8), l = 2.3 - Math.abs(s) * 1.5 + r() * 0.3
    jaw.push(dress(lock(root, V(s * 0.35, -1, -0.2).normalize(), V(s, 0, 1).normalize(), V(0, 0, -0.45), l, 0.13, (r() - 0.5) * 0.4), strand(root, l, r()), { tail: (p) => 0.12 * Math.min(1, p.distanceTo(root) / l) ** 2, tex: HAIR }))
  }
  // whiskers: the skin's own sway, strongest at the tips
  const whisk = [-1, 1].flatMap((s) => {
    const w = [V(s * 0.85, 0.05, 5.6), V(s * 1.6, 0.5, 6.5), V(s * 2.9, 0.2, 6.1), V(s * 3.8, -1.2, 4.3), V(s * 3.6, -2.7, 1.8), V(s * 4.5, -3.2, -0.8), V(s * 5.6, -2.2, -2.8)]
    const b = [V(s * 0.86, -0.2, 2.6), V(s * 1.7, -0.9, 2.5), V(s * 2.2, -1.8, 1.5), V(s * 2.0, -2.5, 0.2)]
    const sw = (o: THREE.Vector3, l: number) => (p: THREE.Vector3) => Math.min(1, p.distanceTo(o) / l) ** 1.6 * 0.55
    return [
      dress(horn(w, [0.13, 0.085, 0.066, 0.052, 0.04, 0.028, 0.006], 44, 7), (p) => fade(PAL.back, PAL.tips, p.distanceTo(w[0]) / 6), { s: (p) => p.distanceTo(w[0]) * 6, tail: sw(w[0], 6), tex: HORN }),
      dress(horn(b, [0.08, 0.055, 0.035, 0.006], 16, 6), () => PAL.tips, { s: (p) => p.distanceTo(b[0]) * 6 + 9, tail: sw(b[0], 4), tex: HORN }),
    ]
  })
  return { head: mergeGeometries([...parts, ...whisk])!, jaw: mergeGeometries(jaw)! }
}
