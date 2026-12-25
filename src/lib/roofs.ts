// Carpentry for Japanese roofs: swept gables, rows of half-round tiles, exposed rafters, stacked ridges.
// Everything returns plain merged geometry in the roof's own frame (ridge along x, y = 0 at the wall plate).
import * as THREE from 'three'
import { roofGeometry, type RoofOpts } from './geometry'

type P3 = [number, number, number]
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mix = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** loose quads; each is wound so that it faces `n` */
export class Soup {
  p: number[] = []
  u: number[] = []
  quad(a: P3, b: P3, c: P3, d: P3, n: P3, uv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    let f = cross(sub(b, a), sub(c, a))
    if (dot(f, f) < 1e-12) f = cross(sub(c, a), sub(d, a))
    const [q, t] = dot(f, n) >= 0 ? [[a, b, c, a, c, d], [0, 1, 2, 0, 2, 3]] : [[a, c, b, a, d, c], [0, 2, 1, 0, 3, 2]]
    for (const v of q) this.p.push(...v)
    for (const i of t) this.u.push(...uv[i])
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2))
    g.computeVertexNormals()
    return g
  }
}

/** one half-round tile row running down `line` (ridge → eave), closed by a round end tile */
export function tileRow(out: Soup, line: P3[], side: P3, r: number, tile: number) {
  const N = 3, ring: P3[][] = [], len: number[] = []
  let l = 0
  line.forEach((p, i) => {
    const t = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)]))
    let n = unit(cross(side, t))
    if (n[1] < 0) n = [-n[0], -n[1], -n[2]]
    if (i) l += Math.hypot(...sub(p, line[i - 1]))
    len.push(l)
    ring.push(Array.from({ length: N + 1 }, (_, j) => mix(mix(p, side, Math.cos((j / N) * Math.PI) * r), n, Math.sin((j / N) * Math.PI) * r * 1.15 - 0.008)))
  })
  for (let i = 0; i < line.length - 1; i++)
    for (let j = 0; j < N; j++) {
      const a = ((j + 0.5) / N) * Math.PI, v0 = len[i] / tile, v1 = len[i + 1] / tile
      out.quad(ring[i][j], ring[i][j + 1], ring[i + 1][j + 1], ring[i + 1][j], mix([side[0] * Math.cos(a), 0, side[2] * Math.cos(a)], [0, 1, 0], Math.sin(a)), [[0.4, v0], [0.6, v0], [0.6, v1], [0.4, v1]])
    }
  const e = line[line.length - 1], t = unit(sub(e, line[line.length - 2])), h = unit([t[0], 0, t[2]])
  const c = (k: number): P3 => { const a = (k / 6) * Math.PI * 2; return mix(mix(mix(e, h, 0.025), side, Math.cos(a) * r * 1.2), [0, 1, 0], Math.sin(a) * r * 1.2 + 0.012) }
  out.quad(c(0), c(1), c(2), c(3), h, [[0.4, 0.3], [0.5, 0.3], [0.5, 0.35], [0.4, 0.35]])
  out.quad(c(3), c(4), c(5), c(0), h, [[0.4, 0.3], [0.5, 0.3], [0.5, 0.35], [0.4, 0.35]])
}
/** a squared rafter hanging `drop` under `line` */
export function rafter(out: Soup, line: P3[], side: P3, w: number, h: number, drop: number) {
  const at = (p: P3, s: number, y: number): P3 => [p[0] + (side[0] * s * w) / 2, p[1] - drop - y, p[2] + (side[2] * s * w) / 2]
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1]
    out.quad(at(a, -1, h), at(a, 1, h), at(b, 1, h), at(b, -1, h), [0, -1, 0], [[0, 0], [0.08, 0], [0.08, 0.3], [0, 0.3]])
    for (const s of [-1, 1]) out.quad(at(a, s, 0), at(a, s, h), at(b, s, h), at(b, s, 0), [side[0] * s, 0, side[2] * s], [[0, 0], [0.1, 0], [0.1, 0.3], [0, 0.3]])
  }
  const e = line[line.length - 1], t = unit(sub(e, line[line.length - 2]))
  out.quad(at(e, -1, 0), at(e, 1, 0), at(e, 1, h), at(e, -1, h), t, [[0, 0], [0.08, 0], [0.08, 0.1], [0, 0.1]])
}

const centred = (half: number, gap: number) => {
  const n = Math.max(1, Math.round((half * 2) / gap)), g = (half * 2) / n
  return Array.from({ length: n + 1 }, (_, i) => -half + i * g)
}

export interface RowStyle { gap: number; r: number }
export const KAWARA: RowStyle = { gap: 0.3, r: 0.05 }
export const BATTEN: RowStyle = { gap: 0.52, r: 0.032 }

/** detail the level-of-detail pass drops at a distance (see Kit) */
const fine = (s: Soup) => { const g = s.geometry(); g.userData.fine = true; return g }
/** tile rows and rafters that belong on a hip or skirt roof */
export function hipDetail(o: RoofOpts, style: RowStyle | null) {
  const { at, ridgeHalf } = roofGeometry({ ...o, rings: 1, perSide: 2 }), { hw, hd, sMin = 0, tile = 0.9 } = o
  const rows = new Soup(), rafters = new Soup()
  for (let side = 0; side < 4; side++) {
    const ext = side % 2 ? hd : hw, r0 = side % 2 ? 0 : ridgeHalf
    const dir: P3 = side === 0 ? [1, 0, 0] : side === 1 ? [0, 0, -1] : side === 2 ? [-1, 0, 0] : [0, 0, 1]
    const line = (x: number, s0: number, s1: number, n: number): P3[] => Array.from({ length: n + 1 }, (_, i) => {
      const s = s0 + (s1 - s0) * (i / n), w = r0 + (ext - r0) * s, p = at(s, side, w > 1e-5 ? Math.max(-1, Math.min(1, x / w)) : 0)
      return [p.x, p.y, p.z]
    })
    const first = (x: number) => Math.max(sMin, (Math.abs(x) - r0) / Math.max(1e-5, ext - r0))
    if (style) for (const x of centred(ext - 0.1, style.gap)) {
      const s0 = Math.min(0.985, first(x))
      if (1 - s0 > 0.05) tileRow(rows, line(x, s0, 1, Math.max(2, Math.ceil((1 - s0) * 6))), dir, style.r, tile)
    }
    for (const x of centred(ext - 0.16, 0.42)) {
      const s0 = Math.max(first(x), sMin, 0.55)
      if (0.975 - s0 > 0.04) rafter(rafters, line(x, s0, 0.975, 2), dir, 0.065, 0.085, 0.1)
    }
  }
  return { rows: fine(rows), rafters: fine(rafters) }
}

export interface GableOpts { len: number; depth: number; h: number; over: number; side: number; tile: number; eave: number; style: RowStyle | null }
/** Swept gable: steep at the ridge, easing out over the eaves; the ridge rises a little toward the ends. */
export function gableGeometry(o: GableOpts) {
  const { len, depth, h, over, side, tile, eave } = o
  const hd = depth / 2, run = hd + over, X = len / 2 + side
  const He = -Math.min(over * 0.42, h * 0.45), sw = hd / run
  const c = Math.min(2.2, Math.max(1.05, Math.log((0.03 - He) / (h - He)) / Math.log(1 - sw)))
  const sori = Math.min(0.2, X * 0.035)
  const y = (s: number, x: number) => He + (h - He) * Math.pow(Math.max(0, 1 - s), c) + sori * Math.pow(Math.abs(x) / X, 4)
  const S = 9, NX = Math.max(4, Math.round(X * 1.6))
  const surface = new Soup(), under = new Soup(), edge = new Soup(), barge = new Soup(), rows = new Soup(), rafters = new Soup(), fill = new Soup()
  const v: number[] = [0]
  for (let i = 1; i <= S; i++) v.push(v[i - 1] + Math.hypot(run / S, y(i / S, 0) - y((i - 1) / S, 0)))
  for (const z of [1, -1]) {
    const pt = (s: number, x: number, dy = 0): P3 => [x, y(s, x) + dy, z * s * run]
    for (let i = 0; i < S; i++) for (let j = 0; j < NX; j++) {
      const s0 = i / S, s1 = (i + 1) / S, x0 = -X + (2 * X * j) / NX, x1 = -X + (2 * X * (j + 1)) / NX
      const uv: [number, number][] = [[x0 / tile, v[i] / tile], [x1 / tile, v[i] / tile], [x1 / tile, v[i + 1] / tile], [x0 / tile, v[i + 1] / tile]]
      surface.quad(pt(s0, x0), pt(s0, x1), pt(s1, x1), pt(s1, x0), [0, 1, z * 0.5], uv)
      under.quad(pt(s0, x0, -eave), pt(s0, x1, -eave), pt(s1, x1, -eave), pt(s1, x0, -eave), [0, -1, 0], uv)
    }
    for (let j = 0; j < NX; j++) {
      const x0 = -X + (2 * X * j) / NX, x1 = -X + (2 * X * (j + 1)) / NX
      edge.quad(pt(1, x0, 0.01), pt(1, x1, 0.01), pt(1, x1, -eave), pt(1, x0, -eave), [0, 0, z], [[x0, 0], [x1, 0], [x1, eave], [x0, eave]])
    }
    // barge boards: a plank following the sweep at each gable end
    const bd = eave + 0.11, bt = 0.055
    for (const e of [-1, 1]) for (let i = 0; i < S; i++) {
      const s0 = i / S, s1 = (i + 1) / S, xo = e * (X + bt), xi = e * X, q = (s: number, x: number, dy: number): P3 => [x, y(s, X) + dy, z * s * run]
      const uv: [number, number][] = [[0, v[i]], [0.2, v[i]], [0.2, v[i + 1]], [0, v[i + 1]]]
      barge.quad(q(s0, xo, 0.035), q(s0, xo, -bd), q(s1, xo, -bd), q(s1, xo, 0.035), [e, 0, 0], uv)
      barge.quad(q(s0, xi, 0), q(s0, xi, -bd), q(s1, xi, -bd), q(s1, xi, 0), [-e, 0, 0], uv)
      barge.quad(q(s0, xo, -bd), q(s0, xi, -bd), q(s1, xi, -bd), q(s1, xo, -bd), [0, -1, 0], uv)
      barge.quad(q(s0, xo, 0.035), q(s0, xi, 0.035), q(s1, xi, 0.035), q(s1, xo, 0.035), [0, 1, 0], uv)
    }
    if (o.style) for (const x of centred(X - o.style.r, o.style.gap)) tileRow(rows, Array.from({ length: 7 }, (_, i) => pt(i / 6, x)), [1, 0, 0], o.style.r, tile)
    for (const x of centred(X - 0.12, 0.42)) rafter(rafters, [pt(Math.max(0, sw - 0.06), x), pt((sw + 1) / 2, x), pt(0.965, x)], [1, 0, 0], 0.065, 0.085, eave + 0.005)
    // gable walls under the sweep
    for (const e of [-1, 1]) {
      const n = 6, x = e * (len / 2), top = (i: number): P3 => { const s = (i / n) * sw; return [x, Math.max(0, y(s, x) - eave * 0.7), z * s * run] }
      for (let i = 0; i < n; i++) {
        const a = top(i), b = top(i + 1)
        fill.quad([x, 0, a[2]], a, b, [x, 0, b[2]], [e, 0, 0], [[a[2], 0], [a[2], a[1]], [b[2], b[1]], [b[2], 0]])
      }
    }
  }
  return {
    surface: surface.geometry(), under: under.geometry(), edge: edge.geometry(), barge: barge.geometry(),
    rows: fine(rows), rafters: fine(rafters), fill: fill.geometry(), X, y, sori, run,
  }
}

/** stacked ridge: flat courses and a round cap, rising toward the ends */
export function ridgeGeometry(X: number, w: number, h: number, sori: number) {
  const out = new Soup(), N = Math.max(4, Math.round(X * 2)), prof: [number, number][] = [
    [0.5, -0.4], [0.5, 0.22], [0.66, 0.22], [0.66, 0.34], [0.42, 0.34], [0.42, 0.62], [0.55, 0.62], [0.55, 0.72], [0.3, 0.72], [0.22, 0.94], [0, 1.02],
  ]
  const lift = (x: number) => sori * Math.pow(Math.abs(x) / X, 4)
  for (let i = 0; i < N; i++) {
    const x0 = -X + (2 * X * i) / N, x1 = -X + (2 * X * (i + 1)) / N
    for (const z of [1, -1]) for (let j = 0; j < prof.length - 1; j++) {
      const [a, b] = [prof[j], prof[j + 1]], q = (x: number, p: [number, number]): P3 => [x, p[1] * h + lift(x), z * p[0] * w]
      out.quad(q(x0, a), q(x1, a), q(x1, b), q(x0, b), b[1] === a[1] ? [0, b[0] < a[0] ? 1 : -1, 0] : [0, 0.3, z])
    }
  }
  for (const e of [-1, 1]) for (const z of [1, -1]) for (let j = 0; j < prof.length - 1; j++) {
    const [a, b] = [prof[j], prof[j + 1]], q = (p: [number, number]): P3 => [e * X, p[1] * h + sori, z * p[0] * w]
    if (a[1] !== b[1]) out.quad([e * X, a[1] * h + sori, 0], q(a), q(b), [e * X, b[1] * h + sori, 0], [e, 0, 0])
  }
  return out.geometry()
}

/** lean-to (hisashi): one slope falling from the wall (z = 0, y = drop) to the eave (z = depth, y = 0) */
export function pentGeometry(w: number, depth: number, drop: number, tile: number, style: RowStyle | null, eave = 0.07) {
  const surface = new Soup(), under = new Soup(), edge = new Soup(), rows = new Soup(), rafters = new Soup(), X = w / 2, S = 4
  const pt = (s: number, x: number, dy = 0): P3 => [x, drop * Math.pow(1 - s, 1.25) + dy, s * depth]
  for (let i = 0; i < S; i++) {
    const a = i / S, b = (i + 1) / S, v = depth / tile
    const uv: [number, number][] = [[-X / tile, a * v], [X / tile, a * v], [X / tile, b * v], [-X / tile, b * v]]
    surface.quad(pt(a, -X), pt(a, X), pt(b, X), pt(b, -X), [0, 1, 0.5], uv)
    under.quad(pt(a, -X, -eave), pt(a, X, -eave), pt(b, X, -eave), pt(b, -X, -eave), [0, -1, 0], uv)
    for (const e of [-1, 1]) edge.quad(pt(a, e * X, 0.03), pt(b, e * X, 0.03), pt(b, e * X, -eave - 0.07), pt(a, e * X, -eave - 0.07), [e, 0, 0])
  }
  edge.quad(pt(1, -X), pt(1, X), pt(1, X, -eave), pt(1, -X, -eave), [0, 0, 1])
  if (style) for (const x of centred(X - style.r, style.gap)) tileRow(rows, [pt(0, x), pt(0.33, x), pt(0.67, x), pt(1, x)], [1, 0, 0], style.r, tile)
  for (const x of centred(X - 0.08, 0.42)) rafter(rafters, [pt(0, x), pt(0.5, x), pt(0.95, x)], [1, 0, 0], 0.055, 0.07, eave)
  return { surface: surface.geometry(), under: under.geometry(), edge: edge.geometry(), rows: fine(rows), rafters: fine(rafters) }
}

/** many-sided swept roof (tree houses, drum towers): eave radius R, open collar of radius r0 at the top */
export function polyRoofGeometry(R: number, r0: number, h: number, sides: number, lift: number, tile: number, style: RowStyle | null, eave = 0.12) {
  const surface = new Soup(), under = new Soup(), edge = new Soup(), rows = new Soup(), rafters = new Soup(), hips = new Soup(), S = 7, U = 6
  const half = Math.PI / sides
  for (let k = 0; k < sides; k++) {
    const am = k * 2 * half, n: P3 = [Math.cos(am), 0, Math.sin(am)], t: P3 = [-Math.sin(am), 0, Math.cos(am)]
    const wide = (s: number) => (r0 + (R - r0) * s) * Math.sin(half), out = (s: number) => (r0 + (R - r0) * s) * Math.cos(half)
    const pt = (s: number, u: number, dy = 0): P3 => {
      const p = mix(mix([0, 0, 0], n, out(s)), t, u * wide(s))
      return [p[0], h * Math.pow(1 - s, 1.5) + lift * s ** 3 * Math.abs(u) ** 5 + dy, p[2]]
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < U; j++) {
      const a = i / S, b = (i + 1) / S, u0 = (j / U) * 2 - 1, u1 = ((j + 1) / U) * 2 - 1, v = R / tile
      const uv: [number, number][] = [[(u0 * wide(a)) / tile, a * v], [(u1 * wide(a)) / tile, a * v], [(u1 * wide(b)) / tile, b * v], [(u0 * wide(b)) / tile, b * v]]
      surface.quad(pt(a, u0), pt(a, u1), pt(b, u1), pt(b, u0), [n[0], 1, n[2]], uv)
      under.quad(pt(a, u0, -eave), pt(a, u1, -eave), pt(b, u1, -eave), pt(b, u0, -eave), [0, -1, 0], uv)
      if (i === 0) edge.quad(pt(1, u0, 0.02), pt(1, u1, 0.02), pt(1, u1, -eave - 0.04), pt(1, u0, -eave - 0.04), n)
    }
    const line = (x: number, s0: number, s1: number, m: number): P3[] => Array.from({ length: m + 1 }, (_, i) => { const s = s0 + (s1 - s0) * (i / m); return pt(s, Math.max(-1, Math.min(1, x / wide(s)))) })
    const first = (x: number) => Math.max(0, (Math.abs(x) / Math.sin(half) - r0) / (R - r0))
    if (style) for (const x of centred(wide(1) - 0.1, style.gap)) if (first(x) < 0.94) tileRow(rows, line(x, first(x), 1, 5), t, style.r, tile)
    for (const x of centred(wide(1) - 0.14, 0.42)) { const s0 = Math.max(first(x), 0.6); if (s0 < 0.94) rafter(rafters, line(x, s0, 0.975, 2), t, 0.06, 0.08, eave - 0.02) }
    tileRow(hips, Array.from({ length: 8 }, (_, i) => pt(i / 7, 1, 0.03)), t, style ? 0.085 : 0.05, tile)
  }
  return { surface: surface.geometry(), under: under.geometry(), edge: edge.geometry(), rows: fine(rows), rafters: fine(rafters), hips: hips.geometry() }
}
