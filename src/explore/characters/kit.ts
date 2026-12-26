// Modelling kit for the playable roster: ring-lofted surfaces (bodies, garments, straps, hair), painted with
// vertex colours and weighted to bones. Everything is authored in one bind-pose model space (metres, +z front,
// +x = the character's left, foot sole at y = 0), so parts meet exactly and joints bend as continuous surfaces.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng, smoothstep } from '../../lib/noise'
import { MAT_KEYS, type MatKey } from './materials'
export type { MatKey }

export type V3 = [number, number, number]
export { rng, smoothstep }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Modelling detail: 1 up close; makeRig drops it while it builds the light stand-in used at a distance. */
export const detail = { q: 1 }
const lod = (n: number, min: number) => (detail.q === 1 ? n : Math.min(n, Math.max(min, Math.round(n * detail.q))))
const sgnPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e)

/** Joint positions of the shared stylised anatomy (individual builds vary girth, posture and overall scale). */
export const J = {
  hipX: 0.088, hipY: 0.9, kneeY: 0.485, ankY: 0.085,
  waistY: 1.0, chestY: 1.2, neckY: 1.455, headY: 1.535, chin: 1.495,
  shX: 0.178, shY: 1.392, elY: 1.115, wrY: 0.868,
} as const

// ---------- Surfaces ----------
/** Raw surface: tag 0 = outside, 1 = lining, 2 = cut edge; par = (u, v) loft parameters; shade = fold occlusion. */
export class Geo {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  par: number[] = []
  tag: number[] = []
  shade: number[] = []
  idx: number[] = []
  /** surface points down one loft column (0 and seg are the two open edges) */
  column: (j: number) => SP[] = () => []
  get n() { return this.tag.length }
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, pu: number, pv: number, tag: number, shade = 1) {
    this.pos.push(p.x, p.y, p.z)
    this.nor.push(n.x, n.y, n.z)
    this.uv.push(u, v)
    this.par.push(pu, pv)
    this.tag.push(tag)
    this.shade.push(shade)
    return this.n - 1
  }
  matrix(m: THREE.Matrix4) {
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), flip = m.determinant() < 0
    for (let i = 0; i < this.n; i++) {
      v.fromArray(this.pos, i * 3).applyMatrix4(m).toArray(this.pos, i * 3)
      v.fromArray(this.nor, i * 3).applyMatrix3(nm).normalize().toArray(this.nor, i * 3)
    }
    if (flip) for (let i = 0; i < this.idx.length; i += 3) [this.idx[i], this.idx[i + 1]] = [this.idx[i + 1], this.idx[i]]
    return this
  }
  at(p: V3, r: V3 = [0, 0, 0], s: number | V3 = 1) {
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)
    return this.matrix(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), sc))
  }
  /** Small free-form displacement (normals are kept — use for gentle shears only). */
  warp(f: (p: THREE.Vector3) => void) {
    const v = new THREE.Vector3()
    for (let i = 0; i < this.n; i++) {
      f(v.fromArray(this.pos, i * 3))
      v.toArray(this.pos, i * 3)
    }
    return this
  }
}

/** One loft ring: a = half width, b = front depth, b2 = back depth, n = superellipse exponent, ref = "front" direction. */
export interface Ring { p: V3; a: number; b: number; b2?: number; n?: number; ref?: V3 }
export interface SweepO {
  seg?: number
  /** rows per ring interval */
  sub?: number
  /** angular range (0 = front, +π/2 = character's left); omit for a closed tube */
  arc?: [number, number]
  /** open front whose half-angle changes with height */
  gap?: (y: number) => number
  /** radial cloth displacement in metres */
  fold?: (phi: number, v: number) => number
  foldAmp?: number
  /** radius added across the arc — lets a wrapped garment overlap itself */
  spiral?: number
  /** cloth thickness: adds a lining and finished edges */
  thick?: number
  /** build the lining only from this fraction down (it is unseen higher up) */
  lineFrom?: number
  /** bit 1 = close start, bit 2 = close end */
  caps?: number
  ref?: V3
  linear?: boolean
  /** path closes on itself (scarf coils, headbands, rope belts); repeat the first ring at the end */
  loop?: boolean
}

function samples(rings: Ring[], sub: number, linear?: boolean, loop?: boolean) {
  const R = rings.length, out: { p: THREE.Vector3; a: number; b: number; b2: number; n: number; ref?: THREE.Vector3 }[] = []
  const chan = (f: (r: Ring) => number) => {
    const y = rings.map(f), d = y.slice(1).map((v, i) => v - y[i])
    // monotone tangents: girth never overshoots between authored rings
    const m = y.map((_, i) => (i === 0 ? d[0] : i === R - 1 ? d[R - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
    return (i: number, t: number) => {
      if (linear) return mix(y[i], y[i + 1], t)
      const t2 = t * t, t3 = t2 * t
      return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * m[i] + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * m[i + 1]
    }
  }
  const smoothP = (k: 0 | 1 | 2) => {
    const y = rings.map((r) => r.p[k])
    return (i: number, t: number) => {
      if (linear) return mix(y[i], y[i + 1], t)
      const a = y[i ? i - 1 : loop ? R - 2 : 0], b = y[i], c = y[i + 1], d = y[i < R - 2 ? i + 2 : loop ? 1 : R - 1], t2 = t * t, t3 = t2 * t
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)
    }
  }
  const X = smoothP(0), Y = smoothP(1), Z = smoothP(2)
  const A = chan((r) => r.a), B = chan((r) => r.b), B2 = chan((r) => r.b2 ?? r.b), N = chan((r) => r.n ?? 2)
  const has = rings.some((r) => r.ref)
  for (let i = 0; i < R - 1; i++)
    for (let k = 0; k < sub + (i === R - 2 ? 1 : 0); k++) {
      const t = k / sub
      const ref = has ? new THREE.Vector3(...(rings[i].ref ?? [0, 0, 1])).lerp(new THREE.Vector3(...(rings[i + 1].ref ?? [0, 0, 1])), t) : undefined
      out.push({ p: new THREE.Vector3(X(i, t), Y(i, t), Z(i, t)), a: A(i, t), b: B(i, t), b2: B2(i, t), n: N(i, t), ref })
    }
  return out
}

/** Loft a surface through rings. Vertical bodies are authored top → bottom (that makes phi 0 = +z, π/2 = +x). */
export function sweep(rings: Ring[], o: SweepO = {}): Geo {
  const seg0 = o.seg ?? 16, seg = lod(seg0, 3), rows = samples(rings, lod(o.sub ?? 3, 1), o.linear, o.loop), H = rows.length
  const closed = !o.arc && !o.gap
  const g = new Geo(), W = seg + 1
  const P: THREE.Vector3[] = [], shade: number[] = [], Ts: THREE.Vector3[] = [], lens: number[] = []
  let perim = 0, len = 0
  const T = new THREE.Vector3(0, -1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), d = new THREE.Vector3()
  const amp = o.foldAmp ?? 0.012
  for (let i = 0; i < H; i++) {
    const ends = o.loop && (i === 0 || i === H - 1)
    d.copy(rows[ends ? 1 : Math.min(H - 1, i + 1)].p).sub(rows[ends ? H - 2 : Math.max(0, i - 1)].p)
    if (d.lengthSq() > 1e-10) T.copy(d).normalize()
    Ts.push(T.clone())
    B.copy(rows[i].ref ?? d.set(...(o.ref ?? [0, 0, 1])))
    B.addScaledVector(T, -B.dot(T)).normalize()
    A.crossVectors(B, T)
    if (i) len += rows[i].p.distanceTo(rows[i - 1].p)
    lens.push(len)
    const r = rows[i], e = 2 / r.n, q = o.gap?.(r.p.y), [p0, p1] = q !== undefined ? [q, Math.PI * 2 - q] : (o.arc ?? [-Math.PI, Math.PI])
    for (let j = 0; j <= seg; j++) {
      const phi = p0 + ((p1 - p0) * j) / seg, s = Math.sin(phi), c = Math.cos(phi)
      const f0 = o.fold ? o.fold(phi, i / (H - 1)) : 0, f = f0 + (o.spiral ?? 0) * (j / seg)
      P.push(new THREE.Vector3().copy(r.p).addScaledVector(A, (r.a + f) * sgnPow(s, e)).addScaledVector(B, ((c > 0 ? r.b : r.b2) + f) * sgnPow(c, e)))
      shade.push(1 + Math.max(-1, Math.min(1, f0 / amp)) * 0.17)
      if (j) perim += P[P.length - 1].distanceTo(P[P.length - 2]) / H
    }
  }
  // smooth normals, welded across the closing seam
  const N = P.map(() => new THREE.Vector3()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3()
  const quads: [number, number, number, number][] = []
  for (let i = 0; i < H - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * W + j, b = a + W
      quads.push([a, b, b + 1, a + 1])
      for (const [x, y, z] of [[a, b, a + 1], [b, b + 1, a + 1]]) {
        e1.subVectors(P[y], P[x]).cross(e2.subVectors(P[z], P[x]))
        N[x].add(e1), N[y].add(e1), N[z].add(e1)
      }
    }
  if (closed) for (let i = 0; i < H; i++) { const a = i * W, b = a + seg; N[a].add(N[b]); N[b].copy(N[a]) }
  if (o.loop) for (let j = 0; j <= seg; j++) { const b = (H - 1) * W + j; N[j].add(N[b]); N[b].copy(N[j]) }
  // closed tips: share one normal
  for (const i of [0, H - 1]) if (rows[i].a < 1e-4) { const t = Ts[i].clone().multiplyScalar(i ? 1 : -1); for (let j = 0; j <= seg; j++) N[i * W + j].copy(t) }
  N.forEach((n, i) => (n.lengthSq() < 1e-16 ? n.copy(Ts[Math.floor(i / W)]) : n.normalize()))
  g.column = (at) => { const j = Math.round((at / seg0) * seg); return Array.from({ length: H }, (_, i) => ({ p: P[i * W + j].toArray() as V3, n: N[i * W + j].toArray() as V3 })) }
  const push = (off: number, tag: number) => {
    for (let i = 0; i < H; i++)
      for (let j = 0; j <= seg; j++) {
        const k = i * W + j, n = N[k].clone().multiplyScalar(tag ? -1 : 1)
        g.vert(P[k].clone().addScaledVector(N[k], -off), n, (j / seg) * perim, -lens[i], j / seg, i / (H - 1), tag, shade[k])
      }
  }
  push(0, 0)
  for (const [a, b, c, e] of quads) g.idx.push(a, b, e, b, c, e)
  if (o.thick) {
    const base = g.n
    push(o.thick, 1)
    for (const [a, b, c, e] of quads) if (Math.floor(b / W) / (H - 1) > (o.lineFrom ?? 0)) g.idx.push(base + a, base + e, base + b, base + b, base + e, base + c)
    const edge = (list: number[], nf: (k: number) => THREE.Vector3) => {
      const at: number[] = []
      for (const k of list) {
        const n = nf(k), v = Math.floor(k / W) / (H - 1), u = (k % W) / seg
        at.push(g.vert(P[k], n, u * perim, -v * len, u, v, 2), g.vert(P[k].clone().addScaledVector(N[k], -o.thick!), n, u * perim, -v * len + o.thick!, u, v, 2))
      }
      for (let i = 0; i + 3 < at.length; i += 2) quad(g, at[i], at[i + 1], at[i + 3], at[i + 2])
    }
    const row = (i: number) => Array.from({ length: W }, (_, j) => i * W + j)
    edge(row(0), () => Ts[0].clone().negate())
    edge(row(H - 1), () => Ts[H - 1].clone())
    if (!closed) for (const j of [0, seg]) edge(Array.from({ length: H }, (_, i) => i * W + j), (k) => new THREE.Vector3().subVectors(P[k], P[k + (j ? -1 : 1)]).normalize())
  }
  const caps = o.caps ?? 0
  for (const [bit, i] of [[1, 0], [2, H - 1]]) {
    if (!(caps & bit)) continue
    const n = Ts[i].clone().multiplyScalar(i ? 1 : -1), c = g.vert(rows[i].p, n, 0, 0, 0.5, i ? 1 : 0, 0)
    const ring = Array.from({ length: W }, (_, j) => g.vert(P[i * W + j], n, P[i * W + j].x, P[i * W + j].z, j / seg, i ? 1 : 0, 0))
    for (let j = 0; j < seg; j++) tri(g, c, ring[j], ring[j + 1])
  }
  return g
}
/** Triangle / quad wound to agree with its first vertex normal. */
function tri(g: Geo, a: number, b: number, c: number) {
  const v = (i: number) => new THREE.Vector3().fromArray(g.pos, i * 3)
  const n = v(b).sub(v(a)).cross(v(c).sub(v(a)))
  g.idx.push(...(n.dot(new THREE.Vector3().fromArray(g.nor, a * 3)) >= 0 ? [a, b, c] : [a, c, b]))
}
function quad(g: Geo, a: number, b: number, c: number, d: number) {
  tri(g, a, b, c)
  tri(g, a, c, d)
}

// ---------- Convenience shapes ----------
export const vec = (p: V3) => new THREE.Vector3(...p)
/** Round cord / limb / stick through points; r may vary per point. */
export function tube(pts: V3[], r: number | number[], o: SweepO & { taper?: boolean } = {}): Geo {
  const d = vec(pts[pts.length - 1]).sub(vec(pts[0])).normalize()
  const ref: V3 = o.ref ?? (Math.abs(d.z) < 0.75 ? [0, 0, 1] : [0, 1, 0])
  return sweep(pts.map((p, i) => ({ p, a: typeof r === 'number' ? r : r[i], b: typeof r === 'number' ? r : r[i] })), { seg: 8, caps: 3, ...o, ref })
}
/** Twisted rope / braided cord. */
export function rope(pts: V3[], r: number, o: { sub?: number; twist?: number; seg?: number; loop?: boolean } = {}): Geo {
  let L = 0
  for (let i = 1; i < pts.length; i++) L += vec(pts[i]).distanceTo(vec(pts[i - 1]))
  const tw = (o.twist ?? 1) * (L / (r * 7)) * Math.PI * 2
  const sub = o.sub ?? Math.max(3, Math.min(12, Math.round(L / (r * 2.1) / (pts.length - 1))))
  return tube(pts, r, { seg: o.seg ?? 7, sub, ...(o.loop ? { loop: true, caps: 0, ref: [0, 1, 0] as V3 } : {}), fold: (p, v) => r * 0.24 * Math.sin(p * 2 + v * tw), foldAmp: r * 0.17 })
}
export interface SP { p: V3; n: V3 }
/** Flat strap / collar / ribbon lying on surface points (p, outward normal n). */
export function band(pts: SP[], w: number | number[], th = 0.008, o: SweepO = {}): Geo {
  return sweep(pts.map(({ p, n }, i) => ({ p, a: (typeof w === 'number' ? w : w[i]) / 2, b: th / 2, n: 4.5, ref: n })), { seg: 8, caps: 3, sub: 3, ...o })
}
/** Pointed clump of hair (or beard, straw, leaf): full at the root, tapering to a tip. */
export function lock(pts: V3[], n: V3 | V3[], w: number, th: number, tip = 0.06, root = 0.55, o: SweepO = {}): Geo {
  const m = pts.length - 1
  return sweep(pts.map((p, i) => {
    const t = i / m, k = t < 0.35 ? mix(root, 1, t / 0.35) : mix(1, tip, Math.pow((t - 0.35) / 0.65, 1.25))
    return { p, a: (w / 2) * k, b: (th / 2) * mix(0.8, 1, k), ref: Array.isArray(n[0]) ? (n as V3[])[i] : (n as V3) }
  }), { seg: 5, sub: 2, caps: 0, ...o })
}
export function fromThree(b: THREE.BufferGeometry): Geo {
  const g = new Geo(), p = b.attributes.position, n = b.attributes.normal, uv = b.attributes.uv
  for (let i = 0; i < p.count; i++) g.vert(new THREE.Vector3().fromBufferAttribute(p, i), new THREE.Vector3().fromBufferAttribute(n, i), uv.getX(i) * 0.15, uv.getY(i) * 0.15, uv.getX(i), 1 - uv.getY(i), 0)
  g.idx = b.index ? Array.from(b.index.array) : Array.from({ length: p.count }, (_, i) => i)
  return g
}
export const ball = (p: V3, r: number | V3, seg = 10, rot: V3 = [0, 0, 0]) => fromThree(new THREE.SphereGeometry(1, lod(seg, 5), lod(Math.max(5, Math.round(seg * 0.7)), 4))).at(p, rot, r)
export const ringG = (p: V3, r: number, t: number, rot: V3 = [0, 0, 0], arc = Math.PI * 2, s: V3 = [1, 1, 1]) => fromThree(new THREE.TorusGeometry(r, t, lod(6, 3), lod(18, 7), arc)).at(p, rot, s)
/** Bevelled block (w × h × d). */
export function block(w: number, h: number, d: number, p: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], bev = 0.18): Geo {
  const k = Math.min(w, h, d) * bev, n = 14
  return sweep([
    { p: [0, h / 2, 0], a: w / 2 - k, b: d / 2 - k, n }, { p: [0, h / 2 - k, 0], a: w / 2, b: d / 2, n },
    { p: [0, -h / 2 + k, 0], a: w / 2, b: d / 2, n }, { p: [0, -h / 2, 0], a: w / 2 - k, b: d / 2 - k, n },
  ], { seg: 8, sub: 1, linear: true, caps: 3, arc: undefined }).at(p, rot)
}
export const disc = (r: number, h: number, p: V3, rot: V3 = [0, 0, 0], seg = 14, r2 = r) =>
  sweep([{ p: [0, h / 2, 0], a: r * 0.93, b: r * 0.93 }, { p: [0, h * 0.32, 0], a: r, b: r }, { p: [0, -h * 0.32, 0], a: r2, b: r2 }, { p: [0, -h / 2, 0], a: r2 * 0.93, b: r2 * 0.93 }], { seg, sub: 1, linear: true, caps: 3 }).at(p, rot)

// ---------- Cloth folds ----------
/** Soft hanging folds that deepen toward the hem. n1/n2 are fold counts around the body. */
export const drape = (amp: number, n1: number, n2: number, seed = 0, top = 0.15) => (phi: number, v: number) =>
  amp * mix(top, 1, Math.pow(v, 0.8)) * (0.62 * Math.sin(n1 * phi + seed + v * 1.1) + 0.38 * Math.sin(n2 * phi + seed * 2.3 - v * 1.7))
/** Crisp pressed hakama pleats. */
export const pleats = (amp: number, n: number, top = 0.4) => (phi: number, v: number) => {
  const t = (((phi / (Math.PI * 2)) * n) % 1 + 1) % 1
  return amp * mix(top, 1, v) * (t < 0.72 ? t / 0.72 : 1 - (t - 0.72) / 0.28) * 2 - amp
}
/** Bunched horizontal creases (gathered sleeves, behind knees, boot tops). */
export const crease = (amp: number, n: number, seed = 0) => (phi: number, v: number) => amp * Math.sin(v * n * Math.PI * 2 + Math.sin(phi * 2 + seed) * 1.6 + seed) * (0.7 + 0.3 * Math.sin(phi * 3 + seed))

// ---------- Body profile: lets collars, straps and pouches sit exactly on a garment ----------
/** rows: [y, halfWidth, front, back, centreZ], top → bottom */
export class Prof {
  rows: number[][]
  n: number
  constructor(rows: number[][], n = 2.25) { this.rows = rows; this.n = n }
  row(y: number) {
    const R = this.rows
    if (y >= R[0][0]) return R[0]
    for (let i = 1; i < R.length; i++)
      if (y >= R[i][0]) {
        // Hermite through the rows (slopes per metre), so no profile kinks show up as shading bands
        const h = R[i][0] - R[i - 1][0], t = (y - R[i - 1][0]) / h, t2 = t * t, t3 = t2 * t
        const slope = (j: number, k: number) => { const a = R[Math.max(0, j - 1)], b = R[Math.min(R.length - 1, j + 1)]; return (b[k] - a[k]) / (b[0] - a[0]) }
        return R[i].map((v, k) => (k ? (2 * t3 - 3 * t2 + 1) * R[i - 1][k] + (t3 - 2 * t2 + t) * h * slope(i - 1, k) + (3 * t2 - 2 * t3) * v + (t3 - t2) * h * slope(i, k) : y))
      }
    return R[R.length - 1]
  }
  pt(phi: number, y: number, off = 0): SP {
    const at = (f: number, h: number) => {
      const [, a, b, b2, cz] = this.row(h), s = Math.sin(f), c = Math.cos(f), e = 2 / this.n
      return new THREE.Vector3(a * sgnPow(s, e), h, cz + (c > 0 ? b : b2) * sgnPow(c, e))
    }
    const p = at(phi, y), du = at(phi + 0.04, y).sub(at(phi - 0.04, y)), dv = at(phi, y - 0.012).sub(at(phi, y + 0.012))
    const n = dv.cross(du).normalize()
    p.addScaledVector(n, off)
    return { p: p.toArray() as V3, n: n.toArray() as V3 }
  }
  /** surface point at a given x (front or back) */
  x(x: number, y: number, off = 0, back = false): SP {
    const a = this.row(y)[1], s = Math.max(-0.999, Math.min(0.999, x / a)), f = Math.asin(sgnPow(s, this.n / 2))
    return this.pt(back ? Math.PI - f : f, y, off)
  }
  rings(ys: number[], off = 0): Ring[] {
    return ys.map((y) => { const [, a, b, b2, cz] = this.row(y); return { p: [0, y, cz], a: a + off, b: b + off, b2: b2 + off, n: this.n } })
  }
  /** Belt / sash hoop hugging the profile; tilt shears it, fold wrinkles it. */
  hoop(y: number, h: number, off: number, th: number, o: { tilt?: number; dip?: number; seg?: number; fold?: SweepO['fold'] } = {}): Geo {
    const at = (yy: number, k: number): Ring => { const [, a, b, b2, cz] = this.row(yy); return { p: [0, yy, cz], a: a + off + k, b: b + off + k, b2: b2 + off + k, n: this.n } }
    return sweep([at(y + h * 0.5, 0), at(y + h * 0.42, th), at(y, th * 1.15), at(y - h * 0.42, th), at(y - h * 0.5, 0)], { seg: o.seg ?? 28, sub: 2, fold: o.fold, foldAmp: 0.005 })
      .warp((p) => { p.y += (o.tilt ?? 0) * p.x + (o.dip ?? 0) * p.z })
  }
}

// ---------- Bones ----------
const CORE = ['body', 'pelvis', 'spine', 'chest', 'neck', 'head', 'lid', 'shL', 'elL', 'haL', 'slL', 'shR', 'elR', 'haR', 'slR', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR'] as const
export type CoreBone = (typeof CORE)[number]
export const EYE: V3 = [0.0315, J.chin + 0.112, 0.0585]
export interface BoneDef { name: string; parent: string; p: V3 }
export function coreBones(): BoneDef[] {
  const b = (name: CoreBone, parent: string, p: V3): BoneDef => ({ name, parent, p })
  const out = [
    b('body', '', [0, 0, 0]), b('pelvis', 'body', [0, 0.95, 0]), b('spine', 'pelvis', [0, J.waistY, 0]), b('chest', 'spine', [0, J.chestY, 0]),
    b('neck', 'chest', [0, J.neckY, -0.012]), b('head', 'neck', [0, J.headY, -0.008]), b('lid', 'head', [0, EYE[1], EYE[2]]),
  ]
  for (const [k, s] of [['L', 1], ['R', -1]] as const)
    out.push(
      b(`sh${k}`, 'chest', [s * J.shX, J.shY, 0]), b(`el${k}`, `sh${k}`, [s * J.shX, J.elY, 0]), b(`ha${k}`, `el${k}`, [s * J.shX, J.wrY, 0]), b(`sl${k}`, `el${k}`, [s * J.shX, J.wrY + 0.1, -0.02]),
      b(`hip${k}`, 'body', [s * J.hipX, J.hipY, 0]), b(`kn${k}`, `hip${k}`, [s * J.hipX, J.kneeY, 0]), b(`an${k}`, `kn${k}`, [s * J.hipX, J.ankY, 0]),
    )
  return out
}

/** Bone weights for a bind-pose point. */
export type Skin = (x: number, y: number, z: number) => [string, number][]
export const rigid = (b: string): Skin => () => [[b, 1]]
const K = (s: number) => (s > 0 ? 'L' : 'R')
export const torsoSkin: Skin = (_x, y) => {
  const a = smoothstep(0.93, 1.06, y), b = smoothstep(1.12, 1.27, y), c = smoothstep(1.43, 1.475, y), d = smoothstep(1.505, 1.55, y)
  return [['pelvis', 1 - a], ['spine', a * (1 - b)], ['chest', b * (1 - c)], ['neck', c * (1 - d)], ['head', c * d]]
}
export const legSkin = (s: number, soft = 0.055): Skin => (_x, y) => {
  const h = 1 - smoothstep(J.hipY - 0.03, J.hipY + 0.1, y), k = 1 - smoothstep(J.kneeY - soft, J.kneeY + soft, y), a = 1 - smoothstep(J.ankY - 0.01, J.ankY + 0.045, y)
  return [['pelvis', 1 - h], ['hip' + K(s), h * (1 - k)], ['kn' + K(s), h * k * (1 - a)], ['an' + K(s), h * k * a]]
}
export const armSkin = (s: number, soft = 0.05): Skin => (x, y) => {
  const c = smoothstep(J.shX - 0.085, J.shX - 0.005, Math.abs(x) + Math.max(0, J.shY - 0.03 - y) * 1.2)
  const e = 1 - smoothstep(J.elY - soft, J.elY + soft, y), h = 1 - smoothstep(J.wrY - 0.022, J.wrY + 0.022, y)
  return [['chest', 1 - c], ['sh' + K(s), c * (1 - e)], ['el' + K(s), c * e * (1 - h)], ['ha' + K(s), c * e * h]]
}
/** Sleeve: like the arm, but never follows the wrist, and cloth hanging behind the forearm swings on its own bone. */
export const sleeveSkin = (s: number, soft = 0.06): Skin => (x, y, z) => {
  const c = smoothstep(J.shX - 0.085, J.shX - 0.005, Math.abs(x) + Math.max(0, J.shY - 0.03 - y) * 1.2)
  const e = 1 - smoothstep(J.elY - soft, J.elY + soft, y), d = smoothstep(0.045, 0.13, -z) * e
  return [['chest', 1 - c], ['sh' + K(s), c * (1 - e)], ['el' + K(s), c * e * (1 - d)], ['sl' + K(s), c * e * d]]
}
/** Robes and coat skirts: each side follows its own thigh; the back follows the calves so a trailing leg stays covered. */
export const skirtSkin = (follow = 1): Skin => (x, y, z) => {
  const t = (1 - smoothstep(J.hipY - 0.1, J.hipY + 0.09, y)) * follow, l = smoothstep(-0.09, 0.09, x)
  const k = (1 - smoothstep(J.kneeY - 0.14, J.kneeY + 0.1, y)) * mix(0.22, 0.85, smoothstep(0.08, -0.1, z))
  return [['pelvis', 1 - t], ['hipL', t * l * (1 - k)], ['hipR', t * (1 - l) * (1 - k)], ['knL', t * l * k], ['knR', t * (1 - l) * k]]
}
/** Trouser seat: hands over to both thighs across the crotch. */
export const seatSkin: Skin = (x, y) => {
  const t = 1 - smoothstep(0.76, 0.95, y), l = smoothstep(-0.07, 0.07, x)
  return [['pelvis', 1 - t], ['hipL', t * l], ['hipR', t * (1 - l)]]
}
/** Upper garment that continues below the waist as a skirt. */
export const coatSkin = (follow = 0.8): Skin => {
  const sk = skirtSkin(follow)
  return (x, y, z) => torsoSkin(x, y, z).flatMap(([b, w]) => (b === 'pelvis' ? sk(x, y, z).map(([c, v]): [string, number] => [c, v * w]) : [[b, w] as [string, number]]))
}
/** Blend from one bone to another along y (top → bottom), e.g. scarf tails and ponytails. */
export const chainSkin = (bones: [string, number][]): Skin => (_x, y) => {
  for (let i = 0; i < bones.length - 1; i++) {
    const [a, ya] = bones[i], [b, yb] = bones[i + 1]
    if (y > yb) { const t = y > ya ? 0 : (ya - y) / (ya - yb); return [[a, 1 - t], [b, t]] }
  }
  return [[bones[bones.length - 1][0], 1]]
}

// ---------- Painting & assembly ----------
export interface Paint {
  /** lining and cut-edge colours */
  lin?: string
  rim?: string
  /** brightness at the lowest / highest point */
  ao?: [number, number]
  /** crisp per-face colour from loft parameters (hem borders, V-necks, bindings) */
  /** return 'cut' to leave an opening (neckline) */
  face?: (u: number, v: number, x: number, y: number, z: number) => string | undefined | false
  /** smooth per-vertex tinting (blush, stubble, dirt at a hem) */
  tint?: (c: THREE.Color, x: number, y: number, z: number, u: number, v: number) => void
  /** woven pattern + its colour */
  pat?: [number, string]
}
const extent = (g: Geo) => {
  let s = 0
  for (const k of [0, 1, 2]) { let lo = Infinity, hi = -Infinity; for (let i = k; i < g.pos.length; i += 3) { if (g.pos[i] < lo) lo = g.pos[i]; if (g.pos[i] > hi) hi = g.pos[i] } s = Math.max(s, hi - lo) }
  return s
}
export class Model {
  parts: Record<MatKey, THREE.BufferGeometry[]> = Object.fromEntries(MAT_KEYS.map((k) => [k, []])) as never
  bones: BoneDef[] = coreBones()
  bone(name: string, parent: string, p: V3) { this.bones.push({ name, parent, p }) }

  add(mat: MatKey, g: Geo, skin: Skin | string, color: string, o: Paint = {}) {
    if (detail.q < 1 && extent(g) < 0.034) return // buttons, beads, eyes: under a pixel or two out there
    let { pos, nor, uv, par, tag, shade, idx } = g as { pos: number[]; nor: number[]; uv: number[]; par: number[]; tag: number[]; shade: number[]; idx: number[] }
    const faceCol: (string | undefined)[] = []
    if (o.face) {
      // split only for crisp colour borders
      const keep: number[] = []
      for (let i = 0; i < idx.length; i += 3) {
        // colour whole quads: use the bounding centre of the triangle's parameters
        const T = [idx[i], idx[i + 1], idx[i + 2]], mid = (a: number[], n: number, k: number) => { const v = T.map((t) => a[t * n + k]); return (Math.min(...v) + Math.max(...v)) / 2 }
        const c = o.face(mid(par, 2, 0), mid(par, 2, 1), mid(pos, 3, 0), mid(pos, 3, 1), mid(pos, 3, 2)) || undefined
        if (c === 'cut') continue
        keep.push(...T)
        faceCol.push(...Array(3).fill(tag[T[0]] === 0 ? c : undefined))
      }
      idx = keep
      const pick = (a: number[], n: number) => idx.flatMap((i) => a.slice(i * n, i * n + n))
      ;[pos, nor, uv, par, tag, shade] = [pick(pos, 3), pick(nor, 3), pick(uv, 2), pick(par, 2), pick(tag, 1), pick(shade, 1)]
      idx = tag.map((_, i) => i)
    }
    const n = tag.length, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < n; i++) { lo = Math.min(lo, pos[i * 3 + 1]); hi = Math.max(hi, pos[i * 3 + 1]) }
    const base = new THREE.Color(color), lin = new THREE.Color(o.lin ?? color), rim = new THREE.Color(o.rim ?? color), c = new THREE.Color()
    if (!o.lin) lin.multiplyScalar(0.55)
    const [aoB, aoT] = o.ao ?? [0.9, 1.02], sk = typeof skin === 'string' ? rigid(skin) : skin
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
      c.copy(tag[i] === 1 ? lin : tag[i] === 2 ? rim : base)
      if (faceCol[i]) c.set(faceCol[i]!)
      o.tint?.(c, x, y, z, par[i * 2], par[i * 2 + 1])
      c.multiplyScalar(mix(aoB, aoT, (y - lo) / Math.max(1e-4, hi - lo)) * shade[i] * (0.97 + 0.09 * Math.max(-1, Math.min(0.4, nor[i * 3 + 1])))).toArray(col, i * 3)
      const w = sk(x, y, z).filter((e) => e[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((s, e) => s + e[1], 0)
      w.forEach(([b, v], k) => {
        const bi = this.bones.findIndex((d) => d.name === b)
        if (bi < 0) throw new Error('unknown bone ' + b)
        si[i * 4 + k] = bi
        sw[i * 4 + k] = v / sum
      })
    }
    const b = new THREE.BufferGeometry()
    b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    b.setAttribute('color', new THREE.BufferAttribute(col, 3))
    b.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4))
    b.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    if (mat === 'cloth' || mat === 'silk') {
      const pc = new THREE.Color(o.pat?.[1] ?? '#000'), pa = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) pa.set([pc.r, pc.g, pc.b, tag[i] === 0 && !faceCol[i] ? (o.pat?.[0] ?? 0) : 0], i * 4)
      b.setAttribute('aPat', new THREE.BufferAttribute(pa, 4))
    }
    b.setIndex(idx)
    this.parts[mat].push(b)
  }
  /** One merged geometry per finish. */
  bake() {
    const out: [MatKey, THREE.BufferGeometry][] = []
    for (const k of MAT_KEYS) if (this.parts[k].length) out.push([k, mergeGeometries(this.parts[k], false)!])
    return { meshes: out, bones: this.bones }
  }
  /** The whole figure as one geometry for one material: colours only, no woven pattern. */
  bakeFar() {
    const all = MAT_KEYS.flatMap((k) => this.parts[k])
    for (const g of all) g.setAttribute('aPat', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4))
    return mergeGeometries(all, false)!
  }
}
export type Baked = ReturnType<Model['bake']>
