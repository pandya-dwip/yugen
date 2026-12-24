// The village terrace: six houses on their own plots, two roads, four bridges, the stairs up to the sanctuary.
// All static village geometry goes through Kit, which merges it per material (a handful of draw calls for the
// whole village) and records, from the same calls, collision proxies, walkable surfaces, grass-free ground,
// ground paint and lantern glows — what you see and what you walk on come from one place.
import * as THREE from 'three'
import { mergeGeometries, roofGeometry, taperedTube, type RoofOpts } from '../lib/geometry'
import { rng } from '../lib/noise'
import { mats } from './materials'
import { groundBlocks, heightAt, upper, VDIR, village, vl, vStairY, VSTAIRS, vYaw, wallRadius, type Level, type V2 } from './world'
import type { Solid, Surf } from '../explore/collision'
import type { TreeKind } from './placements'

type Mat = THREE.Material
type ToPx = (x: number, z: number) => [number, number]
export type Paint = (g: CanvasRenderingContext2D, toPx: ToPx, s: number) => void
export interface WBox { x: number; z: number; hw: number; hd: number; c: number; s: number }

export const BOX = new THREE.BoxGeometry(1, 1, 1)
export const CYL = new THREE.CylinderGeometry(1, 1, 1, 10)
export const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6)
export const SPH = new THREE.SphereGeometry(1, 10, 7)
export const CONE = new THREE.ConeGeometry(1, 1, 6)
const WHEEL = new THREE.TorusGeometry(1, 0.08, 5, 16)

function norm(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g.clone()
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k)
  if (!n.attributes.normal) n.computeVertexNormals()
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2))
  return n
}
export const inBox = (b: WBox, x: number, z: number) => {
  const dx = x - b.x, dz = z - b.z
  return Math.abs(dx * b.c + dz * b.s) < b.hw && Math.abs(-dx * b.s + dz * b.c) < b.hd
}
/** a box whose top slopes from hBack (z = −d/2) to hFront (z = +d/2), bottom at 0 */
export function wedge(w: number, d: number, hFront: number, hBack: number) {
  const g = BOX.clone().translate(0, 0.5, 0)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5) p.setY(i, hBack + (hFront - hBack) * (p.getZ(i) + 0.5))
  g.scale(w, 1, d)
  g.computeVertexNormals()
  return g
}
/** quad p0 p1 p2 p3 (counter-clockwise seen from the front), one uv per corner */
export function quad(p: number[][], uv: number[][]) {
  const g = new THREE.BufferGeometry()
  const [a, b, c, d] = p, [ua, ub, uc, ud] = uv
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...ua, ...ub, ...uc, ...ua, ...uc, ...ud], 2))
  g.computeVertexNormals()
  return g
}

// ---------- the builder ----------
export class Kit {
  constructor(public L: Level = village) {}
  parts = new Map<Mat, THREE.BufferGeometry[]>()
  solids: Solid[] = []
  surfs: Surf[] = []
  clear: WBox[] = []
  paints: Paint[] = []
  glows: number[] = []
  beds: WBox[] = []
  F = new THREE.Matrix4()
  ry = 0
  private stack: { F: THREE.Matrix4; ry: number }[] = []
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private e = new THREE.Euler()
  private v = new THREE.Vector3()
  private sc = new THREE.Vector3()

  at(x: number, y: number, z: number, ry = 0) {
    this.stack.length = 0
    this.F.makeRotationY(ry).setPosition(x, y, z)
    this.ry = ry
    return this
  }
  push(x: number, y: number, z: number, ry = 0) {
    this.stack.push({ F: this.F.clone(), ry: this.ry })
    this.F.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))
    this.ry += ry
  }
  pop() {
    const s = this.stack.pop()!
    this.F = s.F
    this.ry = s.ry
  }
  get oy() { return this.F.elements[13] }
  /** local (x, z) → world (x, z) */
  w(x: number, z: number): V2 {
    const p = this.v.set(x, 0, z).applyMatrix4(this.F)
    return [p.x, p.z]
  }
  /** local ground height at local (x, z) */
  gy(x: number, z: number) { return heightAt(this.L, ...this.w(x, z)) - this.oy }
  wb(x: number, z: number, hw: number, hd: number, ry = 0): WBox {
    const [wx, wz] = this.w(x, z), r = this.ry + ry
    return { x: wx, z: wz, hw, hd, c: Math.cos(-r), s: Math.sin(-r) }
  }

  add(mat: Mat, g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
    const geo = norm(g)
    this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.sc.set(sx, sy, sz))
    geo.applyMatrix4(this.m.premultiply(this.F))
    if (!this.parts.has(mat)) this.parts.set(mat, [])
    this.parts.get(mat)!.push(geo)
  }
  /** box standing on y */
  box(mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
    this.add(mat, BOX, x, y + h / 2, z, ry, w, h, d, rx, rz)
  }
  /** vertical cylinder standing on y (rx/rz tilt it about its centre) */
  cyl(mat: Mat, x: number, y: number, z: number, r: number, h: number, six = false, rx = 0, rz = 0) {
    this.add(mat, six ? CYL6 : CYL, x, y + h / 2, z, 0, r, h, r, rx, rz)
  }
  /** horizontal log between two local points at height y */
  bar(mat: Mat, ax: number, az: number, bx: number, bz: number, y: number, r: number) {
    const len = Math.hypot(bx - ax, bz - az)
    this.add(mat, CYL6, (ax + bx) / 2, y, (az + bz) / 2, Math.atan2(bx - ax, bz - az), r, len, r, Math.PI / 2)
  }
  ball(mat: Mat, x: number, y: number, z: number, r: number, sy = r) { this.add(mat, SPH, x, y, z, 0, r, sy, r) }

  // ---- collision, walkable ground, grass-free ground, paint, glows
  solidBox(x: number, z: number, hw: number, hd: number, y0: number, y1: number, ry = 0, cam = true, walk = true) {
    this.solids.push({ k: 'b', ...this.wb(x, z, hw, hd, ry), y0: this.oy + y0, y1: this.oy + y1, cam, walk })
  }
  solidCirc(x: number, z: number, r: number, y0: number, y1: number, cam = false) {
    const [wx, wz] = this.w(x, z)
    this.solids.push({ k: 'c', x: wx, z: wz, r, y0: this.oy + y0, y1: this.oy + y1, cam })
  }
  solidSeg(ax: number, az: number, bx: number, bz: number, r: number, y0: number, y1: number) {
    const [x0, z0] = this.w(ax, az), [x1, z1] = this.w(bx, bz)
    this.solids.push({ k: 's', ax: x0, az: z0, bx: x1, bz: z1, r, y0: this.oy + y0, y1: this.oy + y1 })
  }
  flat(kind: string, x: number, z: number, hw: number, hd: number, h: number, ry = 0) {
    const b = this.wb(x, z, hw, hd, ry), H = this.oy + h
    this.surfs.push({ kind, test: (px, pz) => (inBox(b, px, pz) ? H : null) })
  }
  /** walkable ramp along local z from (z0, h0) to (z1, h1), |x − cx| ≤ hw */
  ramp(kind: string, cx: number, hw: number, z0: number, h0: number, z1: number, h1: number) {
    const inv = new THREE.Matrix4().copy(this.F).invert(), oy = this.oy, v = new THREE.Vector3()
    this.surfs.push({ kind, test: (px, pz) => {
      v.set(px, 0, pz).applyMatrix4(inv)
      if (Math.abs(v.x - cx) > hw || v.z < Math.min(z0, z1) || v.z > Math.max(z0, z1)) return null
      return oy + h0 + (h1 - h0) * ((v.z - z0) / (z1 - z0))
    } })
  }
  clearBox(x: number, z: number, hw: number, hd: number, ry = 0) { this.clear.push(this.wb(x, z, hw, hd, ry)) }
  paintBox(x: number, z: number, hw: number, hd: number, fill: string, ry = 0, blur = 0) {
    const [wx, wz] = this.w(x, z), a = -(this.ry + ry)
    this.paints.push((g, toPx, s) => {
      const [px, py] = toPx(wx, wz)
      g.save()
      g.translate(px, py)
      g.rotate(a)
      if (blur) g.filter = `blur(${blur}px)`
      g.fillStyle = fill
      g.fillRect(-hw * s, -hd * s, hw * 2 * s, hd * 2 * s)
      g.restore()
    })
  }
  paintEllipse(x: number, z: number, rx: number, rz: number, fill: string, ry = 0, blur = 0) {
    const [wx, wz] = this.w(x, z), a = -(this.ry + ry)
    this.paints.push((g, toPx, s) => {
      const [px, py] = toPx(wx, wz)
      g.save()
      if (blur) g.filter = `blur(${blur}px)`
      g.fillStyle = fill
      g.beginPath()
      g.ellipse(px, py, rx * s, rz * s, a, 0, 7)
      g.fill()
      g.restore()
    })
  }
  /** stepping stones along a local polyline, grass kept clear */
  stones(pts: [number, number][], seed: number, size = 0.24, gap = 0.5) {
    const r = rng(seed)
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az)
      this.clearBox((ax + bx) / 2, (az + bz) / 2, size * 1.6, len / 2 + 0.2, Math.atan2(bx - ax, bz - az))
      for (let d = gap * 0.4; d < len; d += gap) {
        const t = d / len, [wx, wz] = this.w(ax + (bx - ax) * t + (r() - 0.5) * 0.12, az + (bz - az) * t + (r() - 0.5) * 0.12)
        const rx = size * (0.85 + r() * 0.35), rz = size * (0.7 + r() * 0.3), rot = r() * 3, k = 150 + r() * 45
        this.paints.push((g, toPx, s) => {
          const [px, py] = toPx(wx, wz)
          g.fillStyle = 'rgba(55,45,35,0.45)'
          g.beginPath()
          g.ellipse(px + 3, py + 3, rx * s, rz * s, rot, 0, 7)
          g.fill()
          g.fillStyle = `rgb(${k},${k * 0.96},${k * 0.88})`
          g.beginPath()
          g.ellipse(px, py, rx * s, rz * s, rot, 0, 7)
          g.fill()
        })
      }
    }
  }
  glow(x: number, y: number, z: number, size: number) {
    const [wx, wz] = this.w(x, z)
    this.glows.push(wx, this.oy + y, wz, size)
  }
  bed(x: number, z: number, hw: number, hd: number, ry = 0) { this.beds.push(this.wb(x, z, hw, hd, ry)) }

  meshes() {
    return [...this.parts].map(([mat, list]) => {
      const g = mergeGeometries(list)!
      g.computeBoundingSphere()
      return { mat, geo: g }
    })
  }
}

// ---------- shared pieces ----------
const roofCache = new Map<string, ReturnType<typeof roofGeometry>>()
const roofOf = (o: RoofOpts) => {
  const k = JSON.stringify(o)
  if (!roofCache.has(k)) roofCache.set(k, roofGeometry(o))
  return roofCache.get(k)!
}
/** Japanese hip roof (shared generator with the sanctuary house) + rafters, fascia, hips and ridge tiles */
export function hipRoof(k: Kit, o: RoofOpts, x: number, y: number, z: number, tiles: Mat, ridge = true) {
  const M = mats(), r = roofOf(o)
  k.add(tiles, r.surface, x, y, z)
  k.add(M.rafter, r.surface, x, y - 0.09, z, 0, 0.995, 1, 0.995)
  k.add(M.woodDark, r.fascia, x, y, z)
  if (tiles !== M.thatch) k.add(M.roofEdge, r.hips, x, y, z)
  if (ridge && r.ridgeHalf > 0) {
    k.box(M.roofEdge, x, y + o.h - 0.02, z, r.ridgeHalf * 2 + 0.2, 0.2, 0.2)
    for (const s of [-1, 1]) k.box(M.roofEdge, x + s * (r.ridgeHalf + 0.12), y + o.h, z, 0.14, 0.42, 0.22, 0, 0, -s * 0.35)
  }
  return r
}
/** gable (kirizuma) roof: ridge along local x, `h` above the wall plate at y */
export function gableRoof(k: Kit, tiles: Mat, x: number, y: number, z: number, len: number, depth: number, h: number, over = 0.45, side = 0.35, gableMat?: Mat) {
  const M = mats(), hd = depth / 2, run = hd + over, drop = (run * h) / hd, X = len / 2 + side
  const slope = Math.hypot(run, drop), tile = tiles === M.roof ? 0.75 : 1.2
  for (const s of [1, -1]) {
    const p = [[-X, h, 0], [X, h, 0], [X, h - drop, s * run], [-X, h - drop, s * run]]
    const u = (2 * X) / tile, v = slope / tile, uv = [[0, 0], [u, 0], [u, v], [0, v]]
    const g = s > 0 ? quad([p[0], p[3], p[2], p[1]], [uv[0], uv[3], uv[2], uv[1]]) : quad(p, uv)
    k.add(tiles, g, x, y, z)
    k.add(M.rafter, g, x, y - 0.07, z)
    k.box(M.woodDark, x, y + h - drop - 0.16, z + s * run, 2 * X, 0.14, 0.06) // fascia
    for (const sx of [-1, 1]) k.box(M.woodDark, x + sx * X, y + h - drop / 2 - 0.14, z + (s * run) / 2, 0.06, 0.2, slope, 0, Math.atan2(drop, run) * s) // barge
  }
  k.box(M.roofEdge, x, y + h - 0.06, z, 2 * X + 0.12, 0.18, 0.24) // ridge
  if (gableMat) for (const sx of [-1, 1]) {
    const t = [[sx * len / 2, 0, -hd], [sx * len / 2, 0, hd], [sx * len / 2, h, 0]]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([...t[0], ...t[1], ...t[2], ...t[1], ...t[0], ...t[2]], 3))
    g.computeVertexNormals()
    k.add(gableMat, g, x, y, z)
  }
}
/** framed window pane on a wall whose outward normal is local +z (pane centre x, bottom y) */
export function windowPane(k: Kit, pane: Mat, x: number, y: number, w: number, h: number, frame: Mat = mats().woodDark, z = 0.02, bars = 0) {
  k.box(pane, x, y, z, w, h, 0.05)
  k.box(frame, x, y - 0.05, z + 0.02, w + 0.14, 0.06, 0.09)
  k.box(frame, x, y + h, z + 0.02, w + 0.14, 0.06, 0.09)
  for (const s of [-1, 1]) k.box(frame, x + s * (w / 2 + 0.03), y, z + 0.02, 0.06, h, 0.09)
  for (let i = 1; i <= bars; i++) k.box(frame, x - w / 2 + (w * i) / (bars + 1), y, z + 0.03, 0.035, h, 0.05)
}
/** wooden lattice (koshi) door or window over glowing shoji */
export function koshi(k: Kit, x: number, y: number, w: number, h: number, z = 0.02) {
  const M = mats()
  k.box(M.shoji, x, y, z, w, h, 0.04)
  for (let i = 0; i <= Math.round(w / 0.09); i++) k.box(M.woodDark, x - w / 2 + (i * w) / Math.round(w / 0.09), y, z + 0.04, 0.028, h, 0.04)
  k.box(M.woodDark, x, y - 0.04, z + 0.04, w + 0.1, 0.06, 0.08)
  k.box(M.woodDark, x, y + h, z + 0.04, w + 0.1, 0.06, 0.08)
}
export function noren(k: Kit, mat: Mat, x: number, y: number, w: number, z = 0.08) {
  const n = 3
  for (let i = 0; i < n; i++) k.box(mat, x - w / 2 + (w / n) * (i + 0.5), y - 0.55, z, w / n - 0.03, 0.55, 0.012)
  k.bar(mats().woodDark, x - w / 2 - 0.05, z, x + w / 2 + 0.05, z, y + 0.02, 0.02)
}

// ---------- garden pieces (ground-following; all in the current local frame) ----------
export type FenceStyle = 'wood' | 'bamboo' | 'hedge' | 'wall' | 'block' | 'slat'
export function fence(k: Kit, pts: [number, number][], style: FenceStyle, seed = 1) {
  const M = mats(), r = rng(seed)
  const H = { wood: 0.85, bamboo: 0.9, hedge: 0.75, wall: 1.05, block: 1.0, slat: 1.0 }[style]
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az)
    const n = Math.max(1, Math.round(len / 1.2))
    let gMin = Infinity
    for (let j = 0; j < n; j++) {
      const t0 = j / n, t1 = (j + 1) / n, tm = (t0 + t1) / 2
      const x = ax + (bx - ax) * tm, z = az + (bz - az) * tm, l = len / n
      const y = Math.min(k.gy(ax + (bx - ax) * t0, az + (bz - az) * t0), k.gy(x, z), k.gy(ax + (bx - ax) * t1, az + (bz - az) * t1)) - 0.04
      gMin = Math.min(gMin, y)
      if (style === 'hedge') {
        k.box(M.hedge, x, y - 0.1, z, 0.5 + r() * 0.06, H + 0.1 + r() * 0.08, l + 0.06, ry)
      } else if (style === 'wall') {
        k.box(M.stone, x, y - 0.25, z, 0.32, 0.5, l + 0.02, ry)
        k.box(M.plaster, x, y + 0.25, z, 0.24, H - 0.4, l + 0.01, ry)
        k.box(M.roofEdge, x, y + H - 0.15, z, 0.42, 0.1, l + 0.04, ry)
        k.box(M.roofEdge, x, y + H - 0.05, z, 0.16, 0.08, l + 0.04, ry)
      } else if (style === 'block') {
        k.box(M.concrete, x, y - 0.2, z, 0.16, H + 0.2, l + 0.01, ry)
        k.box(M.concreteDark, x, y + H, z, 0.2, 0.05, l + 0.02, ry)
      } else {
        const post = style === 'bamboo' ? M.bamboo : M.woodAged
        k.cyl(post, ax + (bx - ax) * t0, y - 0.2, az + (bz - az) * t0, 0.045, H + 0.25, true)
        if (style === 'bamboo')
          for (const hy of [0.25, 0.55, 0.85]) k.bar(M.bamboo, ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1, y + hy, 0.025)
        else if (style === 'wood') {
          for (const hy of [0.3, 0.72]) k.box(M.woodAged, x, y + hy, z, 0.05, 0.07, l, ry)
          for (let q = 0; q < l / 0.16; q++) {
            const tt = t0 + ((q + 0.5) * 0.16) / len
            k.box(M.woodAged, ax + (bx - ax) * tt, y, az + (bz - az) * tt, 0.11, H - 0.05 + (q % 2) * 0.05, 0.025, ry)
          }
        } else {
          // horizontal slats (modern)
          for (let q = 0; q < 6; q++) k.box(M.woodPale, x, y + 0.15 + q * 0.15, z, 0.04, 0.09, l, ry)
        }
      }
    }
    if (style === 'bamboo' || style === 'wood' || style === 'slat') k.cyl(style === 'bamboo' ? M.bamboo : M.woodAged, bx, k.gy(bx, bz) - 0.24, bz, 0.045, H + 0.25, true)
    k.solidSeg(ax, az, bx, bz, style === 'hedge' ? 0.25 : 0.12, gMin - 0.3, gMin + H)
    k.clearBox((ax + bx) / 2, (az + bz) / 2, 0.3, len / 2 + 0.1, ry)
  }
}
/** roofed wooden gate (kabuki-mon) spanning local x ∈ [x − w/2, x + w/2] at z */
export function gate(k: Kit, x: number, z: number, w: number, roofed = true) {
  const M = mats(), y = Math.min(k.gy(x - w / 2, z), k.gy(x + w / 2, z)) - 0.05
  for (const s of [-1, 1]) {
    k.box(M.woodDark, x + s * w / 2, y - 0.2, z, 0.16, 2.25, 0.16)
    k.box(M.stone, x + s * w / 2, y - 0.1, z, 0.26, 0.2, 0.26)
    k.solidCirc(x + s * w / 2, z, 0.12, y - 0.3, y + 2.1)
  }
  k.box(M.woodDark, x, y + 1.85, z, w + 0.45, 0.12, 0.14)
  if (roofed) {
    k.push(x, y + 2.0, z)
    gableRoof(k, M.roof, 0, 0, 0, w + 0.2, 0.5, 0.32, 0.25, 0.18)
    k.pop()
  } else k.box(M.woodDark, x, y + 2.05, z, w + 0.6, 0.1, 0.18)
}
export function kasuga(k: Kit, x: number, z: number, s = 0.7) {
  const M = mats(), y = k.gy(x, z) - 0.03
  k.cyl(M.stone, x, y, z, 0.31 * s, 0.16 * s, true)
  k.cyl(M.stone, x, y + 0.16 * s, z, 0.23 * s, 0.12 * s, true)
  k.cyl(M.stoneMoss, x, y + 0.25 * s, z, 0.1 * s, 1.0 * s)
  k.cyl(M.stone, x, y + 1.24 * s, z, 0.26 * s, 0.12 * s, true)
  k.cyl(M.paper, x, y + 1.36 * s, z, 0.17 * s, 0.38 * s, true)
  for (let i = 0; i < 3; i++) k.box(M.stone, x, y + 1.36 * s, z, 0.4 * s, 0.38 * s, 0.05 * s, (i * Math.PI) / 3)
  k.add(M.stoneMoss, CONE, x, y + 1.92 * s, z, 0, 0.44 * s, 0.36 * s, 0.44 * s)
  k.ball(M.stone, x, y + 2.16 * s, z, 0.08 * s)
  k.glow(x, y + 1.55 * s, z, 1.4 * s)
  k.solidCirc(x, z, 0.33 * s, y - 0.3, y + 2.2 * s)
  k.clearBox(x, z, 0.3 * s, 0.3 * s)
}
export function okiDoro(k: Kit, x: number, z: number, s = 1) {
  const M = mats(), y = k.gy(x, z) - 0.02
  k.box(M.stoneMoss, x, y, z, 0.34 * s, 0.1 * s, 0.34 * s)
  k.box(M.paper, x, y + 0.1 * s, z, 0.2 * s, 0.22 * s, 0.2 * s)
  for (const a of [0, Math.PI / 2]) k.box(M.stone, x, y + 0.1 * s, z, 0.26 * s, 0.22 * s, 0.04 * s, a)
  k.add(M.stoneMoss, CONE, x, y + 0.42 * s, z, Math.PI / 4, 0.32 * s, 0.2 * s, 0.32 * s)
  k.glow(x, y + 0.22 * s, z, 0.8 * s)
  k.solidCirc(x, z, 0.22 * s, y - 0.3, y + 0.55 * s)
}
export function bench(k: Kit, x: number, z: number, ry: number, len = 1.3, stone = false) {
  const M = mats(), y = k.gy(x, z) - 0.02
  k.push(x, 0, z, ry)
  if (stone) {
    for (const s of [-1, 1]) k.box(M.stone, s * len * 0.35, y - 0.1, 0, 0.22, 0.5, 0.32)
    k.box(M.stoneMoss, 0, y + 0.38, 0, len, 0.1, 0.4)
  } else {
    for (const s of [-1, 1]) k.box(M.woodDark, s * (len / 2 - 0.1), y - 0.1, 0, 0.08, 0.52, 0.36)
    k.box(M.woodWarm, 0, y + 0.4, 0, len, 0.06, 0.4)
  }
  k.solidBox(0, 0, len / 2, 0.22, y - 0.3, y + 0.5, 0, false)
  k.pop()
}
export function tsukubai(k: Kit, x: number, z: number, ry = 0) {
  const M = mats(), y = k.gy(x, z) - 0.03
  k.push(x, 0, z, ry)
  k.cyl(M.stoneMoss, 0, y, 0, 0.32, 0.36, true)
  k.cyl(M.basinWater, 0, y + 0.36, 0, 0.21, 0.01)
  k.bar(M.bamboo, -0.95, 0, -0.12, 0, y + 0.62, 0.035)
  for (const px of [-0.55, -0.95]) k.cyl(M.woodAged, px, y, 0, 0.035, 0.7, true)
  for (let i = 0; i < 4; i++) k.ball(M.stone, 0.2 + i * 0.12, y + 0.05, 0.3 - i * 0.05, 0.1 + (i % 2) * 0.04, 0.07)
  k.solidCirc(0, 0, 0.36, y - 0.3, y + 0.5)
  k.pop()
}
export function well(k: Kit, x: number, z: number) {
  const M = mats(), y = k.gy(x, z) - 0.03
  k.cyl(M.stoneMoss, x, y, z, 0.48, 0.62, true)
  k.cyl(M.dark, x, y + 0.62, z, 0.36, 0.01)
  for (const s of [-1, 1]) k.box(M.woodDark, x + s * 0.5, y, z, 0.09, 1.75, 0.09)
  k.box(M.woodDark, x, y + 1.7, z, 1.2, 0.1, 0.12)
  k.ball(M.woodWarm, x, y + 1.55, z, 0.09)
  k.cyl(M.woodWarm, x + 0.18, y + 0.62, z + 0.2, 0.13, 0.22)
  k.cyl(M.rope, x, y + 0.82, z, 0.008, 0.72)
  k.solidCirc(x, z, 0.52, y - 0.3, y + 1.8)
}
export function planter(k: Kit, x: number, z: number, w: number, d: number, ry = 0) {
  const M = mats(), y = k.gy(x, z) - 0.03
  k.push(x, 0, z, ry)
  k.box(M.concrete, 0, y, 0, w, 0.45, d)
  k.box(M.soil, 0, y + 0.4, 0, w - 0.1, 0.06, d - 0.1)
  for (let i = 0; i < Math.round(w / 0.45); i++) k.ball(M.hedge, -w / 2 + 0.25 + i * 0.45, y + 0.62, 0, 0.26, 0.24)
  k.solidBox(0, 0, w / 2, d / 2, y - 0.3, y + 0.8, 0, false)
  k.pop()
}
function bike(k: Kit, x: number, z: number, ry: number) {
  const M = mats(), y = k.gy(x, z)
  k.push(x, y, z, ry)
  for (const s of [-1, 1]) k.add(M.lacquerDark, WHEEL, 0, 0.32, s * 0.48, Math.PI / 2, 0.3, 0.3, 0.3)
  k.box(M.lacquer, 0, 0.32, 0, 0.04, 0.04, 0.9, 0, -0.35)
  k.box(M.lacquer, 0, 0.32, -0.12, 0.04, 0.5, 0.04)
  k.box(M.dark, 0, 0.82, -0.18, 0.14, 0.05, 0.24)
  k.box(M.metal, 0, 0.88, 0.42, 0.5, 0.03, 0.03)
  k.box(M.metal, 0, 0.6, 0.42, 0.03, 0.3, 0.03)
  k.pop()
  k.solidCirc(x, z, 0.35, y - 0.3, y + 1)
}
function laundry(k: Kit, x: number, y: number, z: number, len: number, seed: number) {
  const M = mats(), r = rng(seed), cloths = [M.plaster, M.cloth, M.clothOchre, M.plaster, M.clothRed]
  k.bar(M.metal, x - len / 2, z, x + len / 2, z, y, 0.015)
  for (let i = 0; i < Math.floor(len / 0.4); i++) {
    const h = 0.35 + r() * 0.35
    k.box(cloths[Math.floor(r() * cloths.length)], x - len / 2 + 0.25 + i * 0.4, y - h, z, 0.3 + r() * 0.08, h, 0.01)
  }
}
export function woodpile(k: Kit, x: number, z: number, ry = 0) {
  const M = mats(), y = k.gy(x, z)
  k.push(x, y, z, ry)
  for (let i = 0; i < 12; i++) k.add(M.woodWarm, CYL6, ((i % 4) - 1.5) * 0.15, 0.08 + Math.floor(i / 4) * 0.14, 0, 0, 0.07, 0.75, 0.07, Math.PI / 2)
  k.solidBox(0, 0, 0.32, 0.4, -0.3, 0.45, 0, false)
  k.pop()
}

// ---------- the six houses (local frame: x along the facade, front at +z, y from the plot base) ----------
/** Ikodate 一戸建て — two-storey family home: pent roof wrapping the ground floor, hip roof above, genkan porch. */
function ikodate(k: Kit) {
  const M = mats(), W = 5, D = 4, p = 0.3, H1 = 2.45, W2 = 3.8, D2 = 3.2, H2 = 2.2
  const y2 = p + H1 + 0.28
  k.box(M.stone, 0, -0.8, 0, W + 0.4, 0.8 + p, D + 0.4)
  k.box(M.charred, 0, p, 0, W, 0.95, D)
  k.box(M.plaster, 0, p + 0.95, 0, W - 0.04, H1 - 0.95, D - 0.04)
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [-0.4, D / 2], [-0.4, -D / 2]]) k.box(M.woodDark, x, p, z, 0.15, H1, 0.15)
  k.box(M.woodDark, 0, p + H1 - 0.16, D / 2, W + 0.05, 0.14, 0.1)
  k.box(M.woodDark, 0, p + H1 - 0.16, -D / 2, W + 0.05, 0.14, 0.1)
  // front: shoji window, lattice entrance door under a porch
  k.push(0, p, D / 2)
  windowPane(k, M.shoji, -1.5, 1.0, 1.5, 1.05)
  koshi(k, 1.25, 0.05, 1.1, 2.0, 0.03)
  k.pop()
  k.push(W / 2, p, 0, Math.PI / 2)
  windowPane(k, M.shoji, 0, 1.0, 1.4, 1.0)
  k.pop()
  k.push(-W / 2, p, 0, -Math.PI / 2)
  windowPane(k, M.glass, -0.8, 1.2, 0.7, 0.7, M.woodDark, 0.02, 1)
  windowPane(k, M.shoji, 0.8, 1.0, 1.0, 1.0)
  k.pop()
  k.push(0, p, -D / 2, Math.PI)
  windowPane(k, M.glass, 0, 1.3, 1.2, 0.7, M.woodDark, 0.02, 2)
  k.pop()
  hipRoof(k, { hw: 0.95, hd: 0.55, h: 0.42, curve: 1.4, lift: 0.12, tile: 0.5 }, 1.25, p + 2.3, D / 2 + 0.55, M.roof, false)
  for (const s of [-1, 1]) k.box(M.woodDark, 1.25 + s * 0.78, 0, D / 2 + 0.95, 0.11, p + 2.3, 0.11)
  k.box(M.stone, 1.25, -0.2, D / 2 + 0.55, 1.2, p + 0.08, 0.6)
  // pent roof wrapping the first floor, then the upper storey and its hip roof
  hipRoof(k, { hw: W / 2 + 0.55, hd: D / 2 + 0.55, h: 1.6, curve: 1.25, lift: 0.1, sMin: 0.6, tile: 0.7 }, 0, p + H1, 0, M.roof, false)
  k.box(M.roofEdge, 0, p + H1 + 0.38, 0, 4.1, 0.12, 3.1)
  k.box(M.plaster, 0, y2 - 0.25, 0, W2, H2 + 0.25, D2)
  for (const [x, z] of [[-W2 / 2, -D2 / 2], [W2 / 2, -D2 / 2], [-W2 / 2, D2 / 2], [W2 / 2, D2 / 2]]) k.box(M.woodDark, x, y2 - 0.25, z, 0.15, H2 + 0.25, 0.15)
  k.box(M.woodDark, 0, y2 + 0.85, D2 / 2, W2, 0.1, 0.08)
  k.push(0, y2, D2 / 2)
  windowPane(k, M.shoji, -0.9, 0.35, 1.2, 1.1)
  windowPane(k, M.shoji, 0.9, 0.35, 1.2, 1.1)
  k.box(M.woodDark, -0.9, 0.25, 0.14, 1.4, 0.05, 0.22) // flower-box rail
  k.box(M.woodDark, 0.9, 0.25, 0.14, 1.4, 0.05, 0.22)
  k.pop()
  for (const s of [-1, 1]) {
    k.push(s * W2 / 2, y2, 0, s * Math.PI / 2)
    windowPane(k, M.shoji, 0, 0.45, 1.0, 0.9)
    k.pop()
  }
  hipRoof(k, { hw: W2 / 2 + 0.62, hd: D2 / 2 + 0.62, h: 1.5, curve: 1.6, lift: 0.22, tile: 0.75 }, 0, y2 + H2, 0, M.roof)
  k.solidBox(0, 0, W / 2 + 0.2, D / 2 + 0.2, -0.6, y2 + H2 + 0.3)
  k.solidBox(0, 0, W / 2 + 0.55, D / 2 + 0.55, p + H1 - 0.1, p + H1 + 0.6, 0, true, false)
  k.solidBox(0, 0, W2 / 2 + 0.62, D2 / 2 + 0.62, y2 + H2, y2 + H2 + 1.6, 0, true, false)
  for (const s of [-1, 1]) k.solidCirc(1.25 + s * 0.78, D / 2 + 0.95, 0.08, -0.5, p + 2.3)
  k.flat('house', 1.25, D / 2 + 0.55, 0.6, 0.3, p + 0.08 - 0.2)
  k.clearBox(0, 0, W / 2 + 0.5, D / 2 + 0.5)
  k.paintBox(0, 0, W / 2 + 0.6, D / 2 + 0.6, 'rgba(118,100,70,0.75)', 0, 10)
}

/** Manshon マンション — four storeys of concrete with deep balconies, rooftop water tank, glass lobby. */
function manshon(k: Kit) {
  const M = mats(), W = 5.4, D = 3.6, FH = 2.8, N = 4, p = 0.15, top = p + FH * N
  k.box(M.concreteDark, 0, -0.6, 0, W + 0.3, 0.6 + p, D + 0.3)
  k.box(M.concrete, 0, p, 0, W, FH * N, D)
  for (let f = 1; f < N; f++) k.box(M.concreteDark, 0, p + f * FH - 0.06, 0, W + 0.05, 0.12, D + 0.05)
  // ground floor: glass lobby with a canopy, two ground units
  k.push(0, p, D / 2)
  windowPane(k, M.glass, 0, 0.02, 1.5, 2.2, M.metal, 0.02, 1)
  k.box(M.concrete, 0, 2.55, 0.6, 2.4, 0.14, 1.2)
  k.box(M.woodDark, 0, 2.3, 0.04, 1.2, 0.22, 0.04)
  windowPane(k, M.glass, -1.9, 0.8, 1.15, 1.3, M.metal, 0.02, 1)
  windowPane(k, M.glass, 1.9, 0.8, 1.15, 1.3, M.metal, 0.02, 1)
  for (let i = 0; i < 4; i++) k.box(M.metal, -1.1 + (i % 2) * 0.3, 1.0 + Math.floor(i / 2) * 0.28, 0.05, 0.26, 0.24, 0.1) // mailboxes
  k.pop()
  // upper floors: balconies with solid parapets, sliding windows, an AC unit, some laundry
  for (let f = 1; f < N; f++) {
    const y = p + f * FH
    k.box(M.concrete, 0, y - 0.02, D / 2 + 0.47, W + 0.1, 0.16, 0.95)
    k.box(M.concrete, 0, y + 0.14, D / 2 + 0.9, W + 0.1, 0.95, 0.1)
    k.box(M.concreteDark, 0, y + 1.09, D / 2 + 0.9, W + 0.14, 0.06, 0.14)
    k.box(M.concreteDark, 0, y + 0.14, D / 2 + 0.47, 0.08, 2.4, 0.9)
    for (const s of [-1, 1]) k.box(M.concreteDark, s * (W / 2 + 0.02), y + 0.14, D / 2 + 0.47, 0.08, 2.4, 0.95)
    k.push(0, y, D / 2)
    for (const s of [-1, 1]) {
      windowPane(k, M.glass, s * 1.35, 0.15, 1.9, 2.0, M.metal, 0.02, 1)
      k.box(M.concreteDark, s * 2.3, 0.15, 0.55, 0.5, 0.45, 0.25) // AC unit
    }
    if (f % 2) laundry(k, -1.5, 2.1, 0.45, 1.9, f * 7)
    k.pop()
    for (const s of [-1, 1]) {
      k.push(s * W / 2, y, 0, s * Math.PI / 2)
      windowPane(k, M.glass, 0.5, 1.0, 0.6, 1.0, M.metal)
      k.pop()
    }
    k.push(0, y, -D / 2, Math.PI)
    for (const x of [-1.85, -0.6, 0.6, 1.85]) windowPane(k, M.glass, x, 1.1, 0.7, 0.9, M.metal)
    k.pop()
  }
  k.push(0, p, -D / 2, Math.PI)
  for (const x of [-1.85, 1.85]) windowPane(k, M.glass, x, 1.1, 0.7, 0.9, M.metal)
  k.pop()
  // roof: parapet, stair house, water tank, antenna
  for (const s of [-1, 1]) {
    k.box(M.concrete, 0, top, s * (D / 2 - 0.06), W, 0.55, 0.12)
    k.box(M.concrete, s * (W / 2 - 0.06), top, 0, 0.12, 0.55, D)
  }
  k.box(M.concrete, -1.4, top, -0.4, 1.5, 2.1, 2.0)
  k.box(M.concreteDark, -1.4, top + 2.1, -0.4, 1.7, 0.12, 2.2)
  for (const [x, z] of [[1.0, -0.8], [2.0, -0.8], [1.0, 0.4], [2.0, 0.4]]) k.box(M.metal, x, top, z, 0.08, 1.1, 0.08)
  k.cyl(M.metal, 1.5, top + 1.1, -0.2, 0.68, 1.2)
  k.cyl(M.concreteDark, 1.5, top + 2.3, -0.2, 0.72, 0.08)
  k.cyl(M.metal, -2.2, top, 1.2, 0.03, 2.4)
  k.box(M.metal, -2.2, top + 2.0, 1.2, 0.9, 0.03, 0.03)
  k.solidBox(0, 0, W / 2 + 0.15, D / 2 + 0.15, -0.6, top + 2.5)
  k.solidBox(0, D / 2 + 0.5, W / 2 + 0.1, 0.5, p + FH - 0.1, top, 0, true, false)
  k.solidBox(0, D / 2 + 0.6, 1.2, 0.6, 2.5, 2.8, 0, true, false)
  k.clearBox(0, 0, W / 2 + 0.4, D / 2 + 0.4)
  k.paintBox(0, 0.6, W / 2 + 0.5, D / 2 + 1.4, 'rgba(176,168,152,0.95)', 0, 4) // paved forecourt
}

/** Apāto アパート — compact two-storey block, open walkway and external steel stair, shed roof. */
function apato(k: Kit) {
  const M = mats(), W = 4.4, D = 2.4, FH = 2.5, p = 0.2, top = p + FH * 2, cw = 1.0
  k.box(M.concreteDark, 0, -0.6, 0.3, W + 0.2, 0.6 + p, D + 1.2)
  k.add(M.siding, wedge(W, D, FH * 2 + 0.45, FH * 2), 0, p, 0)
  k.box(M.concreteDark, 0, p + FH - 0.05, 0, W + 0.04, 0.1, D + 0.04)
  for (let f = 0; f < 2; f++) {
    k.push(0, p + f * FH, D / 2)
    for (const xu of [-1.1, 1.1]) {
      k.box(M.woodDark, xu - 0.4, 0.02, 0.03, 0.8, 1.95, 0.05)
      k.box(M.metal, xu - 0.15, 0.95, 0.07, 0.08, 0.04, 0.05)
      windowPane(k, M.glass, xu + 0.45, 0.95, 0.7, 0.85, M.metal, 0.02, 1)
      k.box(M.concreteDark, xu + 0.45, 1.85, 0.12, 0.9, 0.05, 0.25)
    }
    k.pop()
    k.push(0, p + f * FH, -D / 2, Math.PI)
    for (const x of [-1.2, 1.2]) windowPane(k, M.glass, x, 1.0, 1.2, 1.0, M.metal, 0.02, 1)
    k.pop()
    k.box(M.concreteDark, W / 2 + 0.25, p + f * FH + 1.4, -0.4, 0.45, 0.55, 0.7) // AC units on the side wall
  }
  // open walkway with a solid parapet, posts, the steel stair up the west side
  const cy = p + FH
  k.box(M.concrete, 0, cy - 0.12, D / 2 + cw / 2, W, 0.14, cw)
  k.box(M.siding, 0, cy + 0.02, D / 2 + cw - 0.05, W, 0.95, 0.06)
  k.box(M.metal, 0, cy + 0.97, D / 2 + cw - 0.05, W + 0.04, 0.05, 0.08)
  for (const s of [-1, 1]) k.box(M.metal, s * (W / 2 - 0.08), 0, D / 2 + cw - 0.08, 0.1, cy, 0.1)
  laundry(k, 0.6, cy + 1.9, D / 2 + 0.25, 1.6, 31)
  const sx = -W / 2 - 0.48, z0 = -D / 2 + 0.05, z1 = D / 2 + 0.05, steps = 13
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    k.box(M.lacquerDark, sx, cy * t - 0.04, z0 + (z1 - z0) * t, 0.82, 0.05, (z1 - z0) / steps + 0.02)
  }
  for (const s of [-1, 1]) k.box(M.lacquerDark, sx + s * 0.42, cy / 2 - 0.1, (z0 + z1) / 2, 0.05, 0.2, Math.hypot(z1 - z0, cy), 0, -Math.atan2(cy, z1 - z0))
  k.box(M.concrete, sx, cy - 0.12, D / 2 + cw / 2, 0.9, 0.14, cw)
  k.box(M.metal, sx - 0.43, cy, D / 2 + cw / 2, 0.04, 1.0, cw)
  k.box(M.metal, sx - 0.43, cy * 0.625 + 0.85, z0 + (z1 - z0) * 0.625, 0.04, 0.04, Math.hypot(z1 - z0, cy) * 0.75, 0, -Math.atan2(cy, z1 - z0)) // handrail, open at the foot
  k.box(M.metal, sx - 0.43, 0, z1 + cw - 0.1, 0.08, cy, 0.08)
  k.add(M.metalRoof, wedge(W + 0.8, D + 1.6, 0.1, 0.1), 0, top + 0.27, 0.25, 0, 1, 1, 1, -Math.atan2(0.45, D))
  // vending machine and bikes out front
  k.push(1.75, k.gy(1.75, D / 2 + cw + 0.55), D / 2 + cw + 0.55)
  k.box(M.lacquer, 0, 0, 0, 0.9, 1.8, 0.7)
  k.box(M.vend, 0, 0.75, 0.36, 0.76, 0.9, 0.02)
  k.box(M.dark, 0, 0.2, 0.36, 0.5, 0.18, 0.03)
  k.solidBox(0, 0, 0.48, 0.38, -0.3, 1.8, 0, false)
  k.pop()
  bike(k, -0.4, D / 2 + cw + 0.55, Math.PI / 2 + 0.15)
  bike(k, 0.25, D / 2 + cw + 0.6, Math.PI / 2 - 0.1)
  // collision: building, walkway (walkable), stair ramp + landing, rails
  k.solidBox(0, 0, W / 2 + 0.1, D / 2 + 0.1, -0.6, top + 0.6)
  k.solidBox(0, 0.25, W / 2 + 0.4, D / 2 + 0.8, top, top + 0.6, 0, true, false)
  k.flat('apato', 0, D / 2 + cw / 2, W / 2, cw / 2, cy + 0.02)
  k.flat('apato', sx, D / 2 + cw / 2, 0.45, cw / 2, cy + 0.02)
  k.ramp('apato', sx, 0.4, z0 - 0.15, 0, z1, cy + 0.02)
  k.solidSeg(-W / 2 - 0.9, D / 2 + cw - 0.05, W / 2, D / 2 + cw - 0.05, 0.08, cy - 0.2, cy + 1.0)
  k.solidSeg(W / 2, D / 2, W / 2, D / 2 + cw, 0.08, cy - 0.2, cy + 1.0)
  k.solidSeg(sx - 0.45, z0 + (z1 - z0) * 0.25, sx - 0.45, D / 2 + cw, 0.06, -0.3, cy + 1.0)
  for (const s of [-1, 1]) k.solidCirc(s * (W / 2 - 0.08), D / 2 + cw - 0.08, 0.08, -0.3, cy)
  k.solidCirc(sx - 0.43, z1 + cw - 0.1, 0.06, -0.3, cy)
  k.clearBox(-0.3, 0.4, W / 2 + 1.0, D / 2 + 1.2)
  k.paintBox(-0.3, 0.6, W / 2 + 1.1, D / 2 + 1.5, 'rgba(150,140,124,0.9)', 0, 5)
}

/** Nagaya 長屋 — one long timber row of four homes under a single tiled gable, firewalls between them. */
function nagaya(k: Kit) {
  const M = mats(), U = 4, UW = 1.8, W = U * UW, D = 3.2, H = 2.3, p = 0.22
  const cloths = [M.cloth, M.clothRed, M.clothOchre, M.clothGreen]
  k.box(M.stone, 0, -0.7, 0, W + 0.3, 0.7 + p, D + 0.3)
  k.box(M.woodAged, 0, p, 0, W, H, D)
  k.box(M.woodDark, 0, p + H - 0.15, D / 2, W + 0.05, 0.16, 0.1)
  for (let i = 0; i < U; i++) {
    const x = -W / 2 + UW * (i + 0.5)
    k.push(x, p, D / 2)
    koshi(k, -0.4, 0.04, 0.8, 1.85)
    noren(k, cloths[i], -0.4, 1.9, 0.86, 0.1)
    koshi(k, 0.45, 0.8, 0.62, 0.8)
    k.pop()
    k.push(x, p, -D / 2, Math.PI)
    windowPane(k, M.shoji, 0, 1.0, 0.8, 0.7)
    k.pop()
    // potted plants by each door
    const [px, pz] = [x + 0.12, D / 2 + 0.3]
    const py = k.gy(px, pz)
    k.cyl(M.earthWall, px, py - 0.02, pz, 0.14, 0.3)
    k.ball(M.hedge, px, py + 0.36, pz, 0.18, 0.16)
  }
  for (let i = 0; i <= U; i++) k.box(M.woodDark, -W / 2 + UW * i, p, D / 2 + 0.02, 0.14, H, 0.14)
  gableRoof(k, M.roof, 0, p + H, 0, W, D, 1.05, 0.55, 0.35, M.woodAged)
  // udatsu: small plastered firewalls rising through the roof between homes
  for (let i = 1; i < U; i++) {
    const x = -W / 2 + UW * i
    k.add(M.plaster, wedge(0.16, D * 0.55, 0.55, 0.55), x, p + H + 0.5, D * 0.15)
    k.box(M.roofEdge, x, p + H + 1.05, D * 0.15, 0.3, 0.08, D * 0.6)
  }
  well(k, 1.0, D / 2 + 0.85)
  bench(k, -2.4, D / 2 + 0.55, 0, 1.2)
  k.cyl(M.woodWarm, W / 2 - 0.3, k.gy(W / 2 - 0.3, D / 2 + 0.35) - 0.02, D / 2 + 0.35, 0.28, 0.55) // rain barrel
  k.solidCirc(W / 2 - 0.3, D / 2 + 0.35, 0.3, -0.5, 1)
  k.solidBox(0, 0, W / 2 + 0.15, D / 2 + 0.15, -0.6, p + H + 1.0)
  k.solidBox(0, 0, W / 2 + 0.35, D / 2 + 0.55, p + H - 0.2, p + H + 1.1, 0, true, false)
  k.clearBox(0, 0.5, W / 2 + 0.4, D / 2 + 1.0)
  k.paintBox(0, D / 2 + 0.75, W / 2 + 0.3, 0.8, 'rgba(160,140,108,0.85)', 0, 4) // roji: the shared front alley
  k.stones([[-W / 2 + 0.2, D / 2 + 0.75], [W / 2 - 0.2, D / 2 + 0.75]], 71, 0.22, 0.48)
}

/** Terrace house — three narrow contemporary homes in a row, staggered shed roofs, tiny private front gardens. */
function terrace(k: Kit) {
  const M = mats(), U = 3, UW = 1.85, W = U * UW, D = 3.2, H = 5.1, p = 0.15
  const skins = [M.woodPale, M.plaster, M.charred]
  k.box(M.concreteDark, 0, -0.6, 0, W + 0.2, 0.6 + p, D + 0.2)
  for (let i = 0; i < U; i++) {
    const x = -W / 2 + UW * (i + 0.5), hi = i % 2 === 0
    const hf = hi ? 1.0 : 0.2, hb = hi ? 0.2 : 1.0
    k.add(skins[i], wedge(UW - 0.04, D, H + hf, H + hb), x, p, 0)
    k.add(M.metalRoof, wedge(UW + 0.1, D + 0.6, 0.06, 0.06), x, p + H + (hf + hb) / 2, 0, 0, 1, 1, 1, Math.atan2(hb - hf, D))
    k.push(x, p, D / 2)
    windowPane(k, M.glass, -0.3, 0.05, 0.95, 2.1, M.charred, 0.02, 1)
    k.box(i === 2 ? M.woodPale : M.woodDark, 0.6, 0.03, 0.03, 0.55, 2.0, 0.05)
    windowPane(k, M.glass, 0, 3.0, 1.35, 0.75, M.charred)
    for (let q = 0; q < 8; q++) k.box(M.woodPale, -0.6 + q * 0.17, 2.85, 0.14, 0.05, 1.1, 0.05) // louvre screen
    k.box(M.charred, 0, 2.3, 0.35, UW - 0.1, 0.08, 0.7) // canopy
    k.pop()
    k.push(x, p, -D / 2, Math.PI)
    windowPane(k, M.glass, 0, 1.0, 0.9, 1.0, M.charred)
    windowPane(k, M.glass, 0, 3.4, 0.9, 0.8, M.charred)
    k.pop()
    // private front garden: deck, slatted fence, one personal touch each
    const gz = D / 2 + 0.75
    k.box(M.woodWarm, x - 0.3, k.gy(x - 0.3, gz - 0.25) - 0.05, gz - 0.3, 1.1, 0.14, 0.7)
    if (i === 1) bench(k, x - 0.35, gz + 0.3, 0, 0.8)
    if (i === 2) bike(k, x - 0.4, gz + 0.3, Math.PI / 2)
    if (i > 0) fence(k, [[-W / 2 + UW * i, D / 2 + 0.05], [-W / 2 + UW * i, D / 2 + 1.35]], 'slat', 40 + i)
    fence(k, [[x - UW / 2 + 0.05, D / 2 + 1.35], [x + 0.05, D / 2 + 1.35]], 'slat', 50 + i)
  }
  k.solidBox(0, 0, W / 2 + 0.1, D / 2 + 0.1, -0.6, p + H + 1.2)
  k.solidBox(0, D / 2 + 0.35, W / 2, 0.35, p + 2.25, p + 2.4, 0, true, false)
  k.clearBox(0, 0.6, W / 2 + 0.3, D / 2 + 1.3)
  k.paintBox(0, 0.6, W / 2 + 0.25, D / 2 + 1.3, 'rgba(126,110,84,0.85)', 0, 4)
}

/** Minka 民家 — farmhouse: steep thatched hip roof, earthen walls in a timber frame, engawa and an open yard. */
function minka(k: Kit) {
  const M = mats(), W = 5.6, D = 3.6, zc = -0.3, p = 0.42, H = 2.25
  k.box(M.stoneMoss, 0, -0.7, zc, W + 0.3, 0.7 + p - 0.1, D + 0.3)
  k.box(M.earthWall, 0, p - 0.1, zc, W, H + 0.1, D)
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const z of [zc - D / 2, zc + D / 2]) {
    k.box(M.woodDark, x, p - 0.1, z, 0.2, H + 0.1, 0.2)
    k.cyl(M.stone, x, -0.12, z, 0.16, p, true)
  }
  for (const z of [zc - D / 2, zc + D / 2]) for (const h of [1.05, H - 0.1]) k.box(M.woodDark, 0, p + h, z, W + 0.1, 0.13, 0.13)
  for (const x of [-W / 2, W / 2]) for (const h of [1.05, H - 0.1]) k.box(M.woodDark, x, p + h, zc, 0.13, 0.13, D)
  // doma (earth-floored entrance) with heavy board doors; shoji behind the engawa
  k.push(-1.75, 0, zc + D / 2)
  k.box(M.woodAged, -0.38, 0.02, 0.05, 0.74, 2.0, 0.06)
  k.box(M.woodAged, 0.38, 0.02, 0.08, 0.74, 2.0, 0.06)
  for (const y of [0.4, 1.0, 1.6]) k.box(M.woodDark, 0, y, 0.12, 1.5, 0.07, 0.03)
  noren(k, M.cloth, 0, 2.0, 1.3, 0.16)
  k.pop()
  k.push(1.1, p, zc + D / 2)
  for (const x of [-1.2, -0.4, 0.4, 1.2]) koshi(k, x, 0.03, 0.78, 1.75, 0.02)
  k.pop()
  for (const s of [-1, 1]) {
    k.push(s * W / 2, p, zc, s * Math.PI / 2)
    koshi(k, 0, 0.9, 0.9, 0.6)
    k.pop()
  }
  const ex0 = -0.75, ex1 = W / 2 + 0.25, ez0 = zc + D / 2, ez1 = ez0 + 0.95
  k.box(M.woodWarm, (ex0 + ex1) / 2, p - 0.1, (ez0 + ez1) / 2, ex1 - ex0, 0.1, ez1 - ez0)
  for (const x of [ex0 + 0.1, (ex0 + ex1) / 2, ex1 - 0.1]) k.cyl(M.woodDark, x, -0.25, ez1 - 0.1, 0.06, p + 0.15, true)
  k.box(M.stone, 1.2, -0.25, ez1 + 0.32, 0.8, 0.47, 0.5) // kutsunugi-ishi
  hipRoof(k, { hw: W / 2 + 1.25, hd: D / 2 + 1.25, h: 3.3, curve: 1.05, lift: 0.04, tile: 0.6, rings: 10 }, 0, p + H, zc, M.thatch, false)
  // ridge: thick bundled ridge with crossed logs
  // ridge: a thatch bundle capped by a log, short crossed timbers (karasu-odori) riding on it
  const rh = p + H + 3.3, rl = 1.0
  k.add(M.thatch, CYL6, 0, rh - 0.12, zc, 0, 0.34, rl * 2 + 0.5, 0.3, 0, Math.PI / 2)
  k.bar(M.woodDark, -rl - 0.3, zc, rl + 0.3, zc, rh + 0.16, 0.13)
  for (let i = 0; i < 5; i++) {
    const x = -rl + i * ((rl * 2) / 4)
    for (const s of [-1, 1]) k.box(M.woodDark, x, rh - 0.05, zc + s * 0.12, 0.07, 0.5, 0.07, 0, s * 0.75)
  }
  // yard: well, drying rack, vegetable patch, woodpile, log bench
  well(k, -2.5, 3.2)
  woodpile(k, -W / 2 - 0.45, zc + 0.5, 0)
  {
    const z = 3.25, x0 = 0.9, x1 = 2.9, y = Math.min(k.gy(x0, z), k.gy(x1, z))
    for (const x of [x0, x1]) k.box(M.woodAged, x, y - 0.2, z, 0.1, 1.7, 0.1)
    k.bar(M.woodAged, x0, z, x1, z, y + 1.35, 0.04)
    for (let i = 0; i < 9; i++) k.add(M.thatch, CONE, x0 + 0.2 + i * 0.2, y + 1.08, z, 0, 0.11, 0.6, 0.18, Math.PI)
    k.solidSeg(x0, z, x1, z, 0.12, y - 0.3, y + 1.4)
  }
  {
    const bx = 3.4, bz = 1.6
    k.box(M.soil, bx, k.gy(bx, bz) - 0.1, bz, 0.8, 0.2, 2.6)
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.ball(M.hedge, bx + s * 0.18, k.gy(bx, bz) + 0.14, bz - 1.0 + i * 0.5, 0.15, 0.11)
    k.solidBox(bx, bz, 0.4, 1.3, -1, k.gy(bx, bz) + 0.35, 0, false)
    k.clearBox(bx, bz, 0.45, 1.35)
  }
  k.add(M.woodAged, CYL6, -0.2, k.gy(-0.2, 3.5) + 0.22, 3.5, 0.15, 0.17, 1.4, 0.17, Math.PI / 2)
  k.solidBox(-0.2, 3.5, 0.72, 0.2, -1, k.gy(-0.2, 3.5) + 0.42, 0.15, false)
  okiDoro(k, -1.0, ez1 + 0.4, 1.1)
  fence(k, [[3.95, 3.9], [3.95, -2.35], [-3.4, -2.35], [-3.4, 1.2]], 'bamboo', 61)
  // collision
  k.solidBox(0, zc, W / 2 + 0.15, D / 2 + 0.15, -0.6, p + H + 0.6)
  k.flat('house', (ex0 + ex1) / 2, (ez0 + ez1) / 2, (ex1 - ex0) / 2, (ez1 - ez0) / 2, p)
  k.flat('house', 1.2, ez1 + 0.32, 0.4, 0.25, 0.22)
  k.solidBox(0, zc, W / 2 + 1.25, D / 2 + 1.25, p + H - 0.2, p + H + 3.5, 0, true, false)
  for (const x of [ex0 + 0.1, (ex0 + ex1) / 2, ex1 - 0.1]) k.solidCirc(x, ez1 - 0.1, 0.07, -0.3, p + H)
  k.clearBox(0, zc, W / 2 + 0.6, D / 2 + 1.5)
  k.paintEllipse(-0.2, 2.6, 4.2, 1.6, 'rgba(150,124,84,0.85)', 0, 8) // swept earth yard
  k.paintBox(0, zc, W / 2 + 0.5, D / 2 + 0.5, 'rgba(120,100,70,0.8)', 0, 8)
}

// ---------- plots: where each house stands and which way its front faces ----------
export interface Plot { u: number; v: number; face: 1 | -1 }
export const PLOTS = {
  minka: { u: -5.8, v: 7.6, face: -1 },
  ikodate: { u: 1.4, v: 8.0, face: -1 },
  terrace: { u: 8.6, v: 7.0, face: -1 },
  nagaya: { u: -4.4, v: -8.6, face: 1 },
  manshon: { u: 2.8, v: -8.8, face: 1 },
  apato: { u: 10.2, v: -6.9, face: 1 },
} satisfies Record<string, Plot>
const plotYaw = (p: Plot) => vYaw(0, p.face)
/** plot-local (x along the facade, z toward the street) → world */
export function pw(p: Plot, x: number, z: number): V2 {
  const [ox, oz] = vl(p.u, p.v), r = plotYaw(p), c = Math.cos(r), s = Math.sin(r)
  return [ox + x * c + z * s, oz - x * s + z * c]
}
function plotBase(p: Plot, hw: number, hd: number) {
  let h = -Infinity
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) h = Math.max(h, heightAt(village, ...pw(p, (i / 2) * hw, (j / 2) * hd)))
  return h
}

/** Trees, shrubs and bamboo of the village (rendered by the shared vegetation, collided like the rest). */
const P = PLOTS
export const VTREES: { kind: TreeKind; x: number; z: number; rot?: number; s?: number }[] = [
  ...([['blossom', -9.6, 2.9, 1.1], ['pine2', -12.0, 3.2, 0.9], ['maple', 4.9, -2.3, 1], ['pine', 13.4, -4.6, 1.15], ['maple2', 15.0, -4.2, 1], ['blossom', -1.9, -4.2, 0.9], ['blossom', 2.6, 1.75, 0.85]] as const).map(
    ([kind, u, v, s], i) => ({ kind, x: vl(u, v)[0], z: vl(u, v)[1], s, rot: i * 1.3 }),
  ),
  ...([[P.minka, 'maple2', 3.3, 3.5, 1.05], [P.ikodate, 'maple', -2.6, 3.0, 0.9], [P.terrace, 'mapleSmall', -2.35, 2.35, 0.8], [P.nagaya, 'blossom', -4.3, 1.8, 0.95], [P.manshon, 'green', 2.6, 2.85, 0.9], [P.apato, 'mapleSmall', 2.9, 2.6, 0.9]] as const).map(
    ([pl, kind, x, z, s], i) => ({ kind, x: pw(pl, x, z)[0], z: pw(pl, x, z)[1], s, rot: i * 2.1 }),
  ),
]
export const VSHRUBS: [number, number, number][] = [
  ...([[-10.4, 1.6, 0.5], [-10.6, -1.3, 0.4], [-3.6, 2.0, 0.38], [5.9, 2.4, 0.4], [12.0, -1.6, 0.42]] as const).map(([u, v, s]): [number, number, number] => [...vl(u, v), s]),
  ...([[P.ikodate, 2.95, 1.85, 0.38], [P.ikodate, -3.0, 2.3, 0.4], [P.minka, -2.9, 1.9, 0.42], [P.nagaya, -3.4, 2.3, 0.36]] as const).map(([pl, x, z, s]): [number, number, number] => [...pw(pl, x, z), s]),
]
export const VGROVES: [number, number, number, number][] = [
  [...vl(-11.8, -6.4), 1.3, 13],
  [...vl(-11.4, 6.6), 1.1, 10],
]

// ---------- bridges ----------
export interface VBridge { kind: 'long' | 'foot' | 'red' | 'slab'; a: V2; b: V2; arch: number; hw: number; L?: Level }
export const VBRIDGES: VBridge[] = [
  { kind: 'foot', a: vl(-7.95, -0.2), b: vl(-7.65, -4.7), arch: 0.28, hw: 0.55 },
  { kind: 'long', a: vl(-0.9, 3.0), b: vl(0.1, -5.3), arch: 0.5, hw: 0.75 },
  { kind: 'red', a: vl(6.9, 3.1), b: vl(7.2, -2.0), arch: 0.75, hw: 0.55 },
  { kind: 'slab', a: vl(11.55, 1.9), b: vl(11.95, -3.4), arch: 0.14, hw: 0.5 },
]
export const deckY = (b: VBridge, t: number) => {
  const L = b.L ?? village, ya = heightAt(L, ...b.a), yb = heightAt(L, ...b.b)
  return ya + (yb - ya) * t + Math.sin(t * Math.PI) * b.arch + 0.08
}
export function bridge(k: Kit, b: VBridge) {
  const M = mats(), dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], len = Math.hypot(dx, dz)
  k.at((b.a[0] + b.b[0]) / 2, 0, (b.a[1] + b.b[1]) / 2, -Math.atan2(dz, dx))
  // local x runs a → b; deck height along it
  const X = (t: number) => t * len - len / 2, Y = (t: number) => deckY(b, t)
  const N = Math.round(len / (b.kind === 'slab' ? 2.6 : 0.32))
  const deck = b.kind === 'red' ? M.woodWarm : b.kind === 'slab' ? M.stoneMoss : b.kind === 'long' ? M.woodAged : M.woodWarm
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N, tm = (t0 + t1) / 2
    const slope = Math.atan2(Y(t1) - Y(t0), len / N)
    k.add(deck, BOX, X(tm), Y(tm) - (b.kind === 'slab' ? 0.12 : 0.035), 0, 0, len / N - (b.kind === 'slab' ? 0.04 : 0.025), b.kind === 'slab' ? 0.24 : 0.07, b.hw * 2, 0, slope)
  }
  const railMat = b.kind === 'red' ? M.lacquer : M.woodDark
  if (b.kind !== 'slab') {
    // stringers under the deck, posts, a continuous top rail
    for (const s of [-1, 1]) {
      const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(X(i / 8), Y(i / 8) - 0.12, s * (b.hw - 0.12)))
      k.add(M.woodDark, taperedTube(new THREE.CatmullRomCurve3(pts), 24, 6, 0.07, 0.07), 0, 0, 0)
      const rh = b.kind === 'foot' ? 0.6 : 0.72
      const rail = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(X(i / 8), Y(i / 8) + rh, s * b.hw))
      k.add(railMat, taperedTube(new THREE.CatmullRomCurve3(rail), 30, 6, 0.04, 0.04), 0, 0, 0)
      if (b.kind !== 'foot') {
        const mid = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(X(i / 8), Y(i / 8) + rh * 0.5, s * b.hw))
        k.add(railMat, taperedTube(new THREE.CatmullRomCurve3(mid), 30, 5, 0.025, 0.025), 0, 0, 0)
      }
      const np = b.kind === 'long' ? 9 : 5
      for (let i = 0; i < np; i++) {
        const t = 0.03 + (i / (np - 1)) * 0.94
        k.box(railMat, X(t), Y(t) - 0.05, s * b.hw, 0.09, rh + 0.1, 0.09)
        if ((i === 0 || i === np - 1) && b.kind !== 'foot') k.ball(b.kind === 'red' ? M.metal : M.woodDark, X(t), Y(t) + rh + 0.12, s * b.hw, 0.08, 0.11)
      }
      k.solidSeg(X(0) - 0.05, s * b.hw, X(1) + 0.05, s * b.hw, 0.06, Y(0.5) - 3, Y(0.5) + 3)
    }
    // piles down into the river bed
    const piles = b.kind === 'long' ? [0.22, 0.4, 0.6, 0.78] : [0.3, 0.7]
    for (const t of piles) for (const s of [-1, 1]) {
      const [wx, wz] = k.w(X(t), s * (b.hw - 0.12))
      const gy = heightAt(b.L ?? village, wx, wz)
      k.cyl(M.woodDark, X(t), gy - 0.3, s * (b.hw - 0.12), 0.08, Y(t) - gy + 0.2, true)
    }
    if (b.kind === 'long') for (const t of [0.01, 0.99]) k.glow(X(t), Y(t) + 0.9, 0, 0.7)
  } else {
    // granite slabs: stone curbs, stone piers
    for (const s of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const tm = (i + 0.5) / N
        k.box(M.stone, X(tm), Y(tm) - 0.04, s * (b.hw - 0.06), len / N - 0.08, 0.2, 0.14, 0, 0, Math.atan2(Y((i + 1) / N) - Y(i / N), len / N))
      }
      k.solidSeg(X(0.07), s * (b.hw - 0.06), X(0.93), s * (b.hw - 0.06), 0.08, Y(0.5) - 2, Y(0.5) + 0.25) // low curbs: step on at the ends
    }
    for (let i = 1; i < N; i++) {
      const t = i / N, [wx, wz] = k.w(X(t), 0), gy = heightAt(b.L ?? village, wx, wz)
      k.box(M.stone, X(t), gy - 0.3, 0, 0.5, Y(t) - gy + 0.1, b.hw * 1.8)
    }
  }
  const ux = dx / len, uz = dz / len
  k.surfs.push({ kind: 'bridge', test: (x, z) => {
    const t = ((x - b.a[0]) * ux + (z - b.a[1]) * uz) / len, v = -(x - b.a[0]) * uz + (z - b.a[1]) * ux
    return t >= -0.02 && t <= 1.02 && Math.abs(v) <= b.hw - 0.08 ? deckY(b, Math.min(1, Math.max(0, t))) + 0.035 : null
  } })
  k.clearBox(0, 0, len / 2 + 0.2, b.hw + 0.2)
}

/** Pier: a short boardwalk from the south road out over the pool. */
function pier(k: Kit) {
  const M = mats(), [ax, az] = vl(-3.3, 2.5), [bx, bz] = vl(-1.6, -0.15)
  const len = Math.hypot(bx - ax, bz - az), y = heightAt(village, ax, az) + 0.14
  k.at((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(bx - ax, bz - az))
  for (let i = 0; i < Math.round(len / 0.3); i++) k.box(M.woodAged, 0, -0.06, -len / 2 + 0.15 + i * 0.3, 1.2, 0.06, 0.27)
  for (const s of [-1, 1]) {
    k.box(M.woodDark, s * 0.5, -0.16, 0, 0.1, 0.1, len)
    for (const t of [0.15, 0.55, 0.95]) {
      const z = -len / 2 + t * len
      k.cyl(M.woodDark, s * 0.52, k.gy(s * 0.52, z) - 0.3, z, 0.07, -k.gy(s * 0.52, z) + 0.3, true)
    }
  }
  k.flat('pier', 0, 0, 0.6, len / 2, 0.0)
  k.box(M.woodDark, 0, 0, len / 2 - 0.05, 1.2, 0.5, 0.08)
  k.solidSeg(-0.6, len / 2, 0.6, len / 2, 0.06, -1, 0.5)
  for (const s of [-1, 1]) k.solidSeg(s * 0.62, -len / 2 + 0.6, s * 0.62, len / 2, 0.05, -1, 0.2)
  k.clearBox(0, 0, 0.8, len / 2 + 0.2)
}

/** Stone stairs from the sanctuary's east rim down to the village. */
function stairs(k: Kit) {
  const M = mats(), S = VSTAIRS
  k.at(0, 0, 0, Math.atan2(VDIR[0], VDIR[1])) // local +z = outward from the upper centre
  const run = S.r1 - S.lip, n = Math.max(6, Math.round((S.yTop - S.yBot) / 0.19))
  k.box(M.stoneMoss, 0, S.yTop - 0.35, (S.r0 - 0.3 + S.lip) / 2, S.hw * 2 + 0.5, 0.35, S.lip - S.r0 + 0.3)
  for (let i = 0; i < n; i++) {
    const z0 = S.lip + (i / n) * run, z1 = S.lip + ((i + 1) / n) * run, top = vStairY((z0 + z1) / 2) + 0.06
    const base = Math.min(S.yBot, heightAt(village, VDIR[0] * z1, VDIR[1] * z1)) - 0.5
    k.box(i % 3 === 1 ? M.stoneMoss : M.stone, 0, base, (z0 + z1) / 2, S.hw * 2, top - base, z1 - z0 + 0.02)
  }
  for (const s of [-1, 1]) {
    // low parapets following the flight; a lantern at the foot
    for (let i = 0; i < n; i += 2) {
      const z0 = S.lip + (i / n) * run, z1 = S.lip + (Math.min(n, i + 2) / n) * run
      const y = vStairY((z0 + z1) / 2)
      k.box(M.stoneMoss, s * (S.hw + 0.14), y - 0.4, (z0 + z1) / 2, 0.26, 0.95, z1 - z0 + 0.04)
    }
    k.box(M.stone, s * (S.hw + 0.14), S.yTop - 0.3, (S.r0 + S.lip) / 2 + 0.1, 0.26, 0.85, S.lip - S.r0 + 0.2)
    k.solidSeg(s * (S.hw + 0.14), S.r0 - 0.2, s * (S.hw + 0.14), S.r1 - 0.05, 0.13, S.yBot - 1, S.yTop + 0.6)
  }
  k.ramp('stairs', 0, S.hw, S.r0 - 0.5, S.yTop, S.lip, S.yTop)
  k.ramp('stairs', 0, S.hw, S.lip, S.yTop, S.r1, S.yBot)
  k.clearBox(0, (S.r0 + S.r1) / 2, S.hw + 0.4, (S.r1 - S.r0) / 2 + 0.6)
  // the notice board and lanterns that greet you at the foot
  kasuga(k, -S.hw - 0.7, S.r1 + 0.3, 0.85)
  {
    const x = -S.hw - 1.7, z = S.r1 - 0.6, y = k.gy(x, z)
    for (const s of [-1, 1]) k.box(M.woodDark, x + s * 0.55, y - 0.2, z, 0.1, 1.95, 0.1)
    k.box(M.woodPale, x, y + 0.85, z, 1.0, 0.7, 0.05)
    k.box(M.plaster, x - 0.2, y + 0.95, z + 0.03, 0.3, 0.42, 0.01)
    k.box(M.plaster, x + 0.22, y + 1.0, z + 0.03, 0.28, 0.36, 0.01)
    k.push(x, y + 1.72, z)
    gableRoof(k, M.roof, 0, 0, 0, 1.15, 0.36, 0.2, 0.18, 0.12)
    k.pop()
    k.solidBox(x, z, 0.62, 0.12, y - 0.3, y + 2)
  }
}

/** A thin waterfall-side stone where the cascade lands, plus lanterns along the roads and seats by the pool. */
function commons(k: Kit) {
  const [cx, cz] = vl(0, 0)
  k.at(cx, 0, cz, vYaw(0, 1)) // local x = +u, local z = +v from the village centre
  for (const [u, v, s] of [[-2.2, 4.0, 0.72], [5.22, 4.4, 0.7], [-6.0, -4.0, 0.7], [3.6, -3.4, 0.7], [10.6, -2.2, 0.68]] as const) kasuga(k, u, v, s)
  bench(k, -4.6, 1.4, 0.3, 1.3)
  bench(k, 3.6, 2.45, 0.1, 1.2, true)
  bench(k, 8.2, -3.8, 0.3, 1.2)
  okiDoro(k, -1.5, 1.95, 1.0)
  okiDoro(k, 13.0, 0.9, 1.0)
}

// ---------- assembly ----------
type Build = ReturnType<typeof build>
let cached: Build | undefined
export const villageBuild = () => (cached ??= build())

function build() {
  const k = new Kit()
  const place = (pl: Plot, hw: number, hd: number, f: (k: Kit) => void) => {
    const [x, z] = vl(pl.u, pl.v)
    k.at(x, plotBase(pl, hw, hd), z, plotYaw(pl))
    f(k)
  }
  // each plot: the house, then its garden (local frame: x along the facade, z toward the street)
  place(P.ikodate, 2.6, 2.1, (k) => {
    ikodate(k)
    const M = mats()
    fence(k, [[-3.4, -2.2], [-3.4, 3.7], [0.62, 3.7]], 'wall', 11)
    fence(k, [[1.88, 3.7], [3.4, 3.7], [3.4, -2.2]], 'wall', 12)
    fence(k, [[-3.4, -2.6], [3.4, -2.6]], 'hedge', 13)
    gate(k, 1.25, 3.7, 1.2)
    k.stones([[1.25, 3.9], [1.25, 2.9]], 14, 0.25, 0.45)
    k.stones([[1.25, 3.1], [-1.0, 2.7], [-2.6, 1.2]], 15, 0.2, 0.42)
    kasuga(k, -1.15, 3.15, 0.62)
    tsukubai(k, 2.65, 2.85, -0.5)
    bench(k, -3.05, 0.4, Math.PI / 2, 1.1)
    // a little raised garden pond
    {
      const x = -1.9, z = 2.75, y = k.gy(x, z)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        k.ball(M.stoneMoss, x + Math.cos(a) * 0.62, y + 0.05, z + Math.sin(a) * 0.42, 0.16, 0.12)
      }
      k.add(M.basinWater, CYL, x, y + 0.01, z, 0, 0.56, 0.12, 0.38)
      k.solidCirc(x, z, 0.62, y - 0.3, y + 0.25)
      k.clearBox(x, z, 0.7, 0.5)
    }
    k.bed(-3.05, -1.3, 0.2, 0.6)
    k.bed(3.0, -0.2, 0.2, 0.9)
  })
  place(P.manshon, 3.1, 1.9, (k) => {
    manshon(k)
    planter(k, -2.4, 2.55, 1.0, 0.45)
    planter(k, 1.5, 2.45, 1.0, 0.45)
    bench(k, -1.2, 2.6, 0, 1.2, true)
    for (const [x, r] of [[-2.95, 1.95], [-2.95, 2.3], [-2.95, 2.65]]) bike(k, x, r, 0)
    fence(k, [[-3.0, -1.95], [-3.0, 1.3]], 'block', 21)
    fence(k, [[3.0, -1.95], [3.0, 1.2]], 'block', 22)
    k.bed(0, -2.15, 2.4, 0.22)
  })
  place(P.apato, 2.3, 1.3, (k) => {
    apato(k)
    fence(k, [[2.7, -0.6], [2.7, 1.9]], 'block', 31)
    fence(k, [[-3.0, -1.6], [1.6, -1.6]], 'block', 32)
    k.bed(0.6, -1.4, 0.9, 0.12)
  })
  place(P.nagaya, 3.7, 1.7, (k) => {
    nagaya(k)
    fence(k, [[-3.85, -1.75], [-3.85, 2.2]], 'bamboo', 41)
    fence(k, [[-3.85, -1.85], [3.85, -1.85]], 'bamboo', 42)
    k.bed(-1.2, 1.9, 0.5, 0.12)
    k.bed(2.6, 1.9, 0.5, 0.12)
  })
  place(P.terrace, 2.9, 1.7, (k) => {
    terrace(k)
    fence(k, [[-2.95, -1.75], [-2.95, 2.95]], 'hedge', 51)
    fence(k, [[2.95, -1.75], [2.95, 2.95]], 'hedge', 52)
  })
  place(P.minka, 3.2, 2.3, (k) => minka(k))
  for (const b of VBRIDGES) bridge(k, b)
  pier(k)
  stairs(k)
  commons(k)
  return {
    meshes: k.meshes(), solids: k.solids, surfs: k.surfs, clear: k.clear, paints: k.paints,
    glows: new Float32Array(k.glows), beds: k.beds,
  }
}

groundBlocks.push({ L: village, fn: (x, z) => villageBuild().clear.some((b) => inBox(b, x, z)) })
export const inVillageBed = (b: WBox, x: number, z: number) => inBox(b, x, z)

// ---------- water: the river's fall off the far rim, and the cascade from the sanctuary cliff ----------
const end = village.stream[village.stream.length - 1], before = village.stream[village.stream.length - 2]
export const VILLAGE_RIVER_ANGLE = Math.atan2(end[1] - village.cz, end[0] - village.cx)
export const RIVER_FALL = (() => {
  const l = Math.hypot(end[0] - before[0], end[1] - before[1])
  return { start: [end[0], village.topY - 0.12, end[1]] as [number, number, number], dir: [(end[0] - before[0]) / l, (end[1] - before[1]) / l] as V2 }
})()
/** where the cascade leaves the upper cliff, above the river head */
export const CASCADE = (() => {
  const head = village.stream[1]
  const a = Math.atan2(head[1], head[0])
  const r = wallRadius(upper, a, 0.35) + 0.08
  return { start: [Math.cos(a) * r, upper.topY - 0.3, Math.sin(a) * r] as [number, number, number], dir: [Math.cos(a), Math.sin(a)] as V2, a }
})()
