// Shared Japanese carpentry built through a Kit: roofs, paper screens, lattices, timber walls, stone footings,
// railings and the small street furniture that goes with them. Every building in the world uses these.
import * as THREE from 'three'
import { mergeGeometries, roofGeometry, type RoofOpts } from '../lib/geometry'
import { BATTEN, gableGeometry, hipDetail, KAWARA, pentGeometry, polyRoofGeometry, ridgeGeometry, Soup, type GableOpts } from '../lib/roofs'
import { Cards, crownNormal } from '../lib/foliage'
import { rng } from '../lib/noise'
import { mats } from './materials'
import { distToPolyline, heightAt, pondDist, type Level } from './world'
import type { Kit } from './village'

type Mat = THREE.Material
const memo = new Map<string, unknown>()
export const once = <T,>(k: string, f: () => T): T => {
  if (!memo.has(k)) memo.set(k, f())
  return memo.get(k) as T
}

// ---------- roofs ----------
const isTile = (m: Mat) => { const M = mats(); return m === M.roof || m === M.roofBrown || m === M.roofGreen || m === M.roofDark }
/** the ridge and hip tiles that go with a roof covering */
export const edgeOf = (m: Mat) => { const M = mats(); return m === M.roofBrown ? M.roofEdgeBrown : m === M.roofGreen ? M.roofEdgeGreen : m === M.roof || m === M.roofDark ? M.roofEdge : M.woodDark }
const styleOf = (m: Mat) => (isTile(m) ? KAWARA : m === mats().thatch ? null : BATTEN)

/** a stacked ridge centred on (x, y, z), closed by demon tiles (onigawara) at both ends */
function ridgeLine(k: Kit, mat: Mat, x: number, y: number, z: number, X: number, big: boolean, sori = 0, ends = true) {
  const w = big ? 0.3 : 0.2, h = big ? 0.3 : 0.17
  k.add(mat, once(`r${X.toFixed(3)}|${w}|${sori.toFixed(3)}`, () => ridgeGeometry(X, w, h, sori)), x, y, z)
  if (ends) for (const s of [-1, 1]) {
    k.box(mat, x + s * (X + 0.02), y + sori - h * 0.7, z, 0.07, h * 1.95, w * 1.15)
    k.box(mat, x + s * (X + 0.02), y + sori + h * 1.05, z, 0.08, h * 0.5, w * 0.6)
    if (big) k.add(mat, CAP, x + s * (X + 0.1), y + sori + h * 1.5, z, 0, 0.05, 0.3, 0.05, 0, -s * 1.15)
  }
}
const CAP = new THREE.CylinderGeometry(1, 0.8, 1, 6)

/** Japanese hip roof: swept tiled slopes, rafters under the eaves, hips and a stacked ridge */
export function hipRoof(k: Kit, o: RoofOpts, x: number, y: number, z: number, tiles: Mat, ridge = true) {
  const M = mats(), thatch = tiles === M.thatch, eave = thatch ? 0.3 : 0.12
  const key = JSON.stringify(o) + (thatch ? 't' : isTile(tiles) ? 'k' : 'b')
  const r = once('h' + key, () => roofGeometry({ ...o, eave, rings: o.rings ?? 9, perSide: Math.min(24, Math.max(10, Math.round(o.hw * 4))) }))
  const d = once('d' + key, () => hipDetail(o, styleOf(tiles)))
  k.add(tiles, r.surface, x, y, z)
  k.add(thatch ? M.thatch : M.rafter, r.surface, x, y - eave + 0.02, z, 0, 0.995, 1, 0.995)
  k.add(thatch ? M.thatch : M.woodDark, r.fascia, x, y, z)
  k.add(M.woodDark, d.rafters, x, y - eave + 0.1, z, 0, 0.99, 1, 0.99)
  if (!thatch) {
    const e = edgeOf(tiles)
    k.add(tiles, d.rows, x, y, z)
    k.add(e, r.hips, x, y, z)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.ball(e, x + sx * (o.hw - 0.02), y + (o.lift ?? 0.3) + 0.08, z + sz * (o.hd - 0.02), 0.12)
    if (ridge && r.ridgeHalf > 0) ridgeLine(k, e, x, y + o.h + 0.04, z, r.ridgeHalf + 0.12, o.h > 1, 0.04)
  }
  return r
}

/** gable (kirizuma) roof: ridge along local x, `h` above the wall plate at y; returns its height profile */
export function gableRoof(k: Kit, tiles: Mat, x: number, y: number, z: number, len: number, depth: number, h: number, over = 0.45, side = 0.35, gableMat?: Mat) {
  const M = mats(), thatch = tiles === M.thatch, tiled = isTile(tiles), small = h < 0.55
  const o: GableOpts = { len, depth, h, over, side, tile: tiled ? 0.8 : 1.2, eave: thatch ? 0.32 : small ? 0.05 : 0.08, style: styleOf(tiles) }
  if (small && o.style) o.style = { gap: 0.2, r: 0.034 }
  const g = once('g' + JSON.stringify(o), () => gableGeometry(o)), trim = thatch ? M.thatch : M.woodDark
  k.add(tiles, g.surface, x, y, z)
  k.add(thatch ? M.thatch : M.rafter, g.under, x, y, z)
  k.add(trim, g.edge, x, y, z)
  k.add(trim, g.barge, x, y, z)
  k.add(M.woodDark, g.rafters, x, y, z)
  if (o.style) k.add(tiles, g.rows, x, y, z)
  if (!thatch) ridgeLine(k, edgeOf(tiles), x, y + h + 0.03, z, g.X + 0.06, h > 0.75, g.sori)
  if (gableMat) {
    k.add(gableMat, g.fill, x, y, z)
    if (h > 0.6) {
      // gable timbers, and the carved pendant under the peak
      let s = 0
      while (s < 1 && g.y(s, len / 2) > h * 0.44) s += 0.02
      for (const e of [-1, 1]) {
        const ex = x + e * (len / 2 + 0.03)
        k.box(M.woodDark, ex, y - 0.02, z, 0.1, 0.16, depth + 0.1)
        k.box(M.woodDark, ex, y + h * 0.36, z, 0.08, 0.12, s * g.run * 2 - 0.05)
        k.box(M.woodDark, ex, y, z, 0.09, h * 0.8, 0.13)
        if (!thatch) {
          k.box(M.woodDark, x + e * (g.X + 0.04), y + h + g.sori - 0.46, z, 0.05, 0.26, 0.16)
          k.box(M.woodDark, x + e * (g.X + 0.04), y + h + g.sori - 0.36, z, 0.045, 0.12, 0.3)
        }
      }
    }
  }
  return g
}

/** lean-to roof on a wall facing local +z: top edge at y + drop on the wall, eave `depth` out at y */
export function pentRoof(k: Kit, tiles: Mat, x: number, y: number, z: number, w: number, depth: number, drop: number, ry = 0) {
  const M = mats(), fine = w < 2.4, st = styleOf(tiles)
  const style = st && fine ? { gap: isTile(tiles) ? 0.2 : 0.4, r: 0.034 } : st
  const g = once(`p${w}|${depth}|${drop}|${style?.gap}`, () => pentGeometry(w, depth, drop, 0.8, style))
  k.push(x, y, z, ry)
  k.add(tiles, g.surface, 0, 0, 0)
  k.add(M.rafter, g.under, 0, 0, 0)
  k.add(M.woodDark, g.edge, 0, 0, 0)
  k.add(M.woodDark, g.rafters, 0, 0, 0)
  if (style) k.add(tiles, g.rows, 0, 0, 0)
  k.box(edgeOf(tiles), 0, drop - 0.03, 0.04, w, 0.1, 0.1)
  k.pop()
}

/** many-sided roof wrapped round a trunk or mast of radius r0 */
export function polyRoof(k: Kit, tiles: Mat, y: number, R: number, r0: number, h: number, sides = 8) {
  const M = mats(), thatch = tiles === M.thatch, st = styleOf(tiles)
  const g = once(`y${R}|${r0}|${h}|${sides}|${st?.gap}`, () => polyRoofGeometry(R, r0, h, sides, thatch ? 0.05 : 0.2, 0.8, st, thatch ? 0.26 : 0.12))
  k.add(tiles, g.surface, 0, y, 0)
  k.add(thatch ? M.thatch : M.rafter, g.under, 0, y, 0)
  k.add(thatch ? M.thatch : M.woodDark, g.edge, 0, y, 0)
  k.add(M.woodDark, g.rafters, 0, y, 0)
  if (st) k.add(tiles, g.rows, 0, y, 0)
  if (!thatch) k.add(edgeOf(tiles), g.hips, 0, y, 0)
}
/** round timber between any two points of the current frame */
export function strut(k: Kit, mat: Mat, a: [number, number, number], b: [number, number, number], r: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz)
  k.add(mat, POLE, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(dx, dz), r, l, r, Math.acos(dy / l))
}
const POLE = new THREE.CylinderGeometry(1, 1, 1, 7)

// ---------- openings (all on a wall whose outward normal is local +z) ----------
/** paper behind a slim lattice */
function paperPane(k: Kit, x: number, y: number, w: number, h: number, z: number) {
  const M = mats(), nx = Math.max(2, Math.round(w / 0.26)), ny = Math.max(2, Math.round(h / 0.3))
  k.box(M.washi, x, y, z, w, h, 0.03)
  for (let i = 1; i < nx; i++) k.box(M.woodDark, x - w / 2 + (w * i) / nx, y, z + 0.022, 0.02, h, 0.02)
  for (let i = 1; i < ny; i++) k.box(M.woodDark, x, y + (h * i) / ny - 0.01, z + 0.022, w, 0.02, 0.02)
}
/** one shoji panel: paper, kick board, frame and kumiko */
export function shoji(k: Kit, x: number, y: number, w: number, h: number, z: number) {
  const M = mats(), kick = h > 1.5 ? 0.32 : 0.05
  paperPane(k, x, y + kick, w, h - kick, z)
  k.box(M.woodWarm, x, y, z, w, kick, 0.04)
  if (kick > 0.1) k.box(M.woodDark, x, y + kick - 0.03, z + 0.02, w, 0.045, 0.04)
  k.box(M.woodDark, x, y + h - 0.03, z + 0.02, w + 0.04, 0.05, 0.05)
  k.box(M.woodDark, x, y - 0.01, z + 0.02, w + 0.04, 0.05, 0.05)
  for (const s of [-1, 1]) k.box(M.woodDark, x + (s * w) / 2, y, z + 0.02, 0.05, h, 0.05)
}
/** framed paper window with a proud sill and a little drip board */
export function windowPane(k: Kit, pane: Mat, x: number, y: number, w: number, h: number, frame: Mat = mats().woodDark, z = 0.02) {
  if (pane === mats().washi) paperPane(k, x, y, w, h, z)
  else k.box(pane, x, y, z, w, h, 0.05)
  k.box(frame, x, y - 0.07, z + 0.04, w + 0.22, 0.07, 0.15)
  k.box(frame, x, y + h, z + 0.02, w + 0.16, 0.07, 0.1)
  k.box(frame, x, y + h + 0.09, z + 0.08, w + 0.26, 0.03, 0.22, 0, 0.22)
  for (const s of [-1, 1]) k.box(frame, x + s * (w / 2 + 0.035), y, z + 0.02, 0.07, h, 0.1)
}
/** wooden lattice (koshi) door or window over glowing paper */
export function koshi(k: Kit, x: number, y: number, w: number, h: number, z = 0.02) {
  const M = mats(), n = Math.max(3, Math.round(w / 0.1))
  k.box(M.washi, x, y, z, w, h, 0.03)
  for (let i = 0; i <= n; i++) k.box(M.woodDark, x - w / 2 + (i * w) / n, y, z + 0.04, i % n ? 0.03 : 0.055, h, 0.045)
  if (h > 1) for (const f of [0.33, 0.68]) k.box(M.woodDark, x, y + h * f, z + 0.03, w, 0.035, 0.03)
  k.box(M.woodDark, x, y - 0.05, z + 0.045, w + 0.12, 0.07, 0.1)
  k.box(M.woodDark, x, y + h, z + 0.045, w + 0.12, 0.07, 0.1)
}
export function noren(k: Kit, mat: Mat, x: number, y: number, w: number, z = 0.08) {
  const n = Math.max(3, Math.round(w / 0.36))
  for (let i = 0; i < n; i++) k.box(mat, x - w / 2 + (w / n) * (i + 0.5), y - 0.55, z + (i % 2) * 0.012, w / n - 0.025, 0.55, 0.012, 0, (i % 2 ? 1 : -1) * 0.03)
  k.bar(mats().woodDark, x - w / 2 - 0.05, z, x + w / 2 + 0.05, z, y + 0.02, 0.02)
}

// ---------- walls and footings ----------
/** run f in the frame of each wall of a W × D block centred on (x, z): local +z points out, `len` is the wall's length */
export function eachWall(k: Kit, x: number, z: number, W: number, D: number, y: number, f: (len: number, side: 'front' | 'back' | 'left' | 'right') => void) {
  for (const [dx, dz, ry, len, side] of [[0, D / 2, 0, W, 'front'], [0, -D / 2, Math.PI, W, 'back'], [W / 2, 0, Math.PI / 2, D, 'right'], [-W / 2, 0, -Math.PI / 2, D, 'left']] as const) {
    k.push(x + dx, y, z + dz, ry)
    f(len, side)
    k.pop()
  }
}
export interface WallOpts {
  W: number; D: number; H: number; y: number; x?: number; z?: number
  skin: Mat
  /** boarded lower wall and its height */
  board?: Mat; boardH?: number
  /** heights of the horizontal rails, above y */
  rails?: number[]
  /** post positions: how many bays per wall (odd keeps the middle free for a window) */
  bays?: number; frontPosts?: number[]
}
/** half-timbered walls: infill, boarded wainscot with battens, posts, rails and a wall plate */
export function timberWalls(k: Kit, o: WallOpts) {
  const M = mats(), { W, D, H, y, x = 0, z = 0 } = o, bh = o.board ? (o.boardH ?? 0.85) : 0
  k.box(o.skin, x, y + bh, z, W - 0.04, H - bh, D - 0.04)
  if (o.board) k.box(o.board, x, y, z, W, bh, D)
  eachWall(k, x, z, W, D, y, (len, side) => {
    if (o.board) {
      const n = Math.round(len / 0.34)
      for (let i = 1; i < n; i++) k.box(o.board!, -len / 2 + (i * len) / n, 0, 0.012, 0.045, bh, 0.03)
      k.box(M.woodDark, 0, bh - 0.03, 0.02, len + 0.04, 0.07, 0.07)
    }
    const bays = o.bays ?? (len > 5 ? 5 : 3), posts = side === 'front' && o.frontPosts ? o.frontPosts : Array.from({ length: bays - 1 }, (_, i) => -len / 2 + ((i + 1) * len) / bays)
    for (const p of posts) k.box(M.woodDark, p, 0, 0, 0.12, H, 0.1)
    for (const h of o.rails ?? []) k.box(M.woodDark, 0, h, 0, len, 0.1, 0.08)
    k.box(M.woodDark, 0, H - 0.16, 0.01, len + 0.1, 0.17, 0.13)
    k.box(M.woodDark, 0, -0.02, 0.01, len + 0.08, 0.12, 0.12)
  })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.woodDark, x + (sx * W) / 2, y - 0.02, z + (sz * D) / 2, 0.17, H + 0.02, 0.17)
}

/**
 * Stone footing whose top is at local y = top. Courses of fitted blocks go down to the ground on every side;
 * where the ground falls away they batter outwards like a castle base, so nothing stands on a bare pedestal.
 */
export function footing(k: Kit, W: number, D: number, top: number, x = 0, z = 0, seed = 1) {
  const M = mats(), r = rng(Math.round(W * 91 + D * 37 + seed * 13))
  let low = Infinity
  for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) low = Math.min(low, k.gy(x + (i / 4) * (W + 0.5), z + (s * (D + 0.5)) / 2), k.gy(x + (s * (W + 0.5)) / 2, z + (i / 4) * (D + 0.5)))
  const bottom = Math.min(-0.3, low - 0.3), cap = 0.13
  // kerb slabs
  k.box(M.stone, x, top - cap, z, W + 0.24, cap, D + 0.24)
  let y = top - cap, course = 0
  while (y > bottom && course < 24) {
    const h = Math.min(y - bottom + 0.05, 0.3 + r() * 0.1), out = 0.04 + Math.max(0, course - 1) * 0.055, w = W + out * 2, d = D + out * 2
    k.box(M.stone, x, y - h, z, w - 0.12, h, d - 0.12)
    eachWall(k, x, z, w, d, y - h, (len) => {
      let u = -len / 2 - (course % 2) * 0.12
      while (u < len / 2) {
        const l = Math.min(0.34 + r() * 0.42, len / 2 - u + 0.02), c = u + l / 2
        if (l > 0.08 && k.gy(c, 0.1) < h) k.box(M.paving, c, 0.015, -0.09, l - 0.025, h - 0.03, 0.19 + r() * 0.05, 0, 0, (r() - 0.5) * 0.02)
        u += l
      }
    })
    y -= h
    course++
  }
}

/** timber balustrade between two local points standing on height y */
export function railing(k: Kit, ax: number, az: number, bx: number, bz: number, y: number, h = 0.85, mat: Mat = mats().woodDark, solid = true) {
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.95)), ry = Math.atan2(bx - ax, bz - az)
  for (let i = 0; i <= n; i++) k.box(mat, ax + ((bx - ax) * i) / n, y - 0.04, az + ((bz - az) * i) / n, 0.08, h + (i % n ? 0 : 0.12), 0.08, ry)
  k.bar(mat, ax, az, bx, bz, y + h - 0.02, 0.04)
  k.box(mat, (ax + bx) / 2, y + h * 0.56, (az + bz) / 2, 0.035, 0.06, len, ry)
  k.box(mat, (ax + bx) / 2, y + h * 0.18, (az + bz) / 2, 0.035, 0.06, len, ry)
  const m = Math.round(len / 0.24)
  for (let i = 1; i < m; i++) k.box(mat, ax + ((bx - ax) * i) / m, y + h * 0.2, az + ((bz - az) * i) / m, 0.028, h * 0.38, 0.028, ry)
  if (solid) k.solidSeg(ax, az, bx, bz, 0.07, y - 0.3, y + h)
}

// ---------- stone underfoot ----------
/** irregular flat stone (unit radius, top at y = 0) with a worn, bevelled edge */
const slab = (i: number) => once('slab' + i, () => {
  const r = rng(300 + i), n = 7 + (i % 3), out = new Soup()
  const ring = Array.from({ length: n }, (_, j) => { const a = ((j + (r() - 0.5) * 0.5) / n) * Math.PI * 2, d = 0.84 + r() * 0.2; return [Math.cos(a) * d, Math.sin(a) * d] })
  ring.forEach(([ax, az], j) => {
    const [bx, bz] = ring[(j + 1) % n], n0: [number, number, number] = [ax + bx, 0.6, az + bz]
    out.quad([0, 0, 0], [ax * 0.84, 0, az * 0.84], [bx * 0.84, 0, bz * 0.84], [0, 0, 0], [0, 1, 0])
    out.quad([ax * 0.84, 0, az * 0.84], [bx * 0.84, 0, bz * 0.84], [bx, -0.35, bz], [ax, -0.35, az], n0)
    out.quad([ax, -0.35, az], [bx, -0.35, bz], [bx, -1, bz], [ax, -1, az], n0)
  })
  return out.geometry()
})
/** set one flagstone in the ground (local x, z), following its slope */
export function flagstone(k: Kit, x: number, z: number, rx: number, rz: number, ry: number, seed: number, rise = 0.035) {
  const M = mats(), y = k.gy(x, z), e = 0.18, gx = (k.gy(x + e, z) - k.gy(x - e, z)) / (2 * e), gz = (k.gy(x, z + e) - k.gy(x, z - e)) / (2 * e)
  // tilt to the ground, then turn: undo the turn inside the tilt so the slab lies along the slope
  const c = Math.cos(ry), s = Math.sin(ry), lx = gx * c - gz * s, lz = gx * s + gz * c
  k.add(M.paving, slab(seed % 5), x, y + rise, z, ry, rx, 0.1, rz, -Math.atan(lz), Math.atan(lx))
}
/** flagstones along every stone path of a level: two staggered courses on wide paths, stepping stones on narrow ones */
export function layPaths(k: Kit, L: Level) {
  k.at(0, 0, 0)
  const r = rng(L.seed * 5 + 3)
  let id = 0
  for (const p of L.paths) if (!p.earth) for (let i = 0, d = 0.18, row = 0; i < p.pts.length - 1; i++) {
    const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1], len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, wide = p.w >= 0.48
    for (; d < len; d += wide ? 0.36 : 0.52, row++) for (const s of wide ? [-1, 1] : [row % 2 ? 0.5 : -0.5]) {
      const o = (wide ? s * p.w * 0.36 : s * p.w * 0.32) + (r() - 0.5) * 0.08, t = d + (wide && s > 0 ? 0.17 : 0) + (r() - 0.5) * 0.06
      const x = ax + ux * t - uz * o, z = az + uz * t + ux * o
      id++
      if (pondDist(L, x, z) < 1.08 || distToPolyline(x, z, L.stream) < L.streamWidth * 1.02) continue
      if (L.name === 'mountain' && Math.abs(heightAt(L, x + 0.3, z) - heightAt(L, x - 0.3, z)) > 0.5) continue
      const a = 0.17 + r() * 0.06, b = 0.14 + r() * 0.05
      flagstone(k, x, z, wide ? b * 1.12 : a * 1.15, wide ? a * 0.98 : b * 1.1, Math.atan2(ux, uz) + (r() - 0.5) * 0.5, id)
      if (wide && r() < 0.3) flagstone(k, x - uz * s * 0.26, z + ux * s * 0.26, 0.07, 0.06, r() * 6, id + 1, 0.02)
    }
    d -= len
  }
}

// ---------- clipped greenery ----------
const flat = (g: THREE.BufferGeometry) => { g.deleteAttribute('color'); return g }
const WHITE = new THREE.Color('#fff')
const leafBallGeo = () => once('leafball', () => {
  const c = new Cards(), r = rng(5), o = new THREE.Vector3()
  for (let i = 0; i < 15; i++) {
    const y = 1 - ((i + 0.5) / 15) * 1.5, a = i * 2.4, q = Math.sqrt(Math.max(0, 1 - y * y)), p = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q)
    c.card(i % 2 ? 'azalea' : 'broad', p.clone().multiplyScalar(0.62), 1.25, 1.25, -Math.asin(Math.max(-1, Math.min(1, y))) * 0.8, Math.atan2(p.x, p.z) + (r() - 0.5), r() * 6, crownNormal(p, o, 0.4), WHITE)
  }
  return flat(c.geometry())
})
/** a small leafy clump: pot plants, cabbages, clipped balls */
export function leafBall(k: Kit, x: number, y: number, z: number, r: number, sy = r) { k.add(mats().leaf, leafBallGeo(), x, y, z, x * 7 + z * 3, r, sy, r) }
const hedgeGeo = () => once('hedge', () => {
  // unit block (x across, z along): leaf cards lapped over every face
  const c = new Cards(), r = rng(9)
  const face = (n: THREE.Vector3, ry: number, rx: number, at: (u: number, v: number) => THREE.Vector3, U: number, V: number, w: number, h: number) => {
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) c.card('azalea', at((i + 0.5) / U - 0.5, (j + 0.5) / V - 0.5), w * 1.45, h * 1.45, rx + (r() - 0.5) * 0.3, ry + (r() - 0.5) * 0.3, r() * 0.4, n, WHITE)
  }
  for (const s of [-1, 1]) face(new THREE.Vector3(s, 0.55, 0).normalize(), (s * Math.PI) / 2, 0, (u, v) => new THREE.Vector3(s * (0.5 + r() * 0.06), v + 0.5, u), 3, 2, 0.4, 0.5)
  face(new THREE.Vector3(0, 1, 0), 0, -Math.PI / 2, (u, v) => new THREE.Vector3(v, 1 + r() * 0.04, u), 3, 1, 1, 0.4)
  for (const s of [-1, 1]) face(new THREE.Vector3(0, 0.5, s).normalize(), s > 0 ? 0 : Math.PI, 0, (u, v) => new THREE.Vector3(u, v + 0.5, s * 0.5), 1, 2, 1, 0.5)
  return flat(c.geometry())
})
/** one clipped hedge segment: dark core, leafy skin */
export function hedge(k: Kit, x: number, y: number, z: number, w: number, h: number, l: number, ry: number) {
  k.box(mats().hedge, x, y, z, w * 0.84, h * 0.93, l, ry)
  k.add(mats().leaf, hedgeGeo(), x, y, z, ry, w, h, l)
}

// ---------- street furniture ----------
/** lantern hat (kasa): six swept faces with curled-up corners, unit eave radius and height, base at y = 0 */
export const kasaGeo = () => once('kasa', () => {
  const g = polyRoofGeometry(1, 0.16, 1, 6, 0.28, 1, null, 0.2)
  return mergeGeometries([g.surface, g.under, g.edge])!
})
/** Yukimi-dōrō: wide-hatted snow-viewing lantern on three splayed legs */
export function yukimi(k: Kit, x: number, z: number, s = 1, r = 0, dy = 0) {
  const M = mats(), y = k.gy(x, z) + dy
  for (let i = 0; i < 3; i++) {
    const a = r + (i / 3) * Math.PI * 2, c = Math.cos(a) * s, n = Math.sin(a) * s
    strut(k, M.stone, [x + c * 0.4, y - 0.05, z + n * 0.4], [x + c * 0.34, y + 0.36 * s, z + n * 0.34], 0.06 * s)
    strut(k, M.stone, [x + c * 0.34, y + 0.34 * s, z + n * 0.34], [x + c * 0.2, y + 0.62 * s, z + n * 0.2], 0.065 * s)
  }
  k.cyl(M.stone, x, y + 0.6 * s, z, 0.31 * s, 0.1 * s, true)
  k.cyl(M.paper, x, y + 0.7 * s, z, 0.18 * s, 0.32 * s, true)
  for (let i = 0; i < 3; i++) k.box(M.stone, x, y + 0.7 * s, z, 0.43 * s, 0.32 * s, 0.05 * s, r + (i * Math.PI) / 3)
  k.add(M.stoneMoss, kasaGeo(), x, y + 1.05 * s, z, r, 0.74 * s, 0.26 * s, 0.74 * s)
  k.ball(M.stone, x, y + 1.36 * s, z, 0.075 * s, 0.1 * s)
  k.glow(x, y + 0.86 * s, z, 1.3 * s)
}
/** straw-wrapped sake barrels, three below and two above, against a wall facing +z */
export function barrels(k: Kit, x: number, y: number, z: number) {
  const M = mats()
  for (const [dx, dy, i] of [[-0.44, 0, 0], [0, 0, 1], [0.44, 0, 2], [-0.22, 0.46, 3], [0.22, 0.46, 4]]) {
    k.cyl(M.rope, x + dx, y + dy, z, 0.205, 0.44)
    k.cyl(M.woodWarm, x + dx, y + dy + 0.43, z, 0.17, 0.03)
    for (const h of [0.08, 0.32]) k.cyl(M.woodDark, x + dx, y + dy + h, z, 0.212, 0.025)
    k.box([M.clothRed, M.cloth, M.lacquerDark][i % 3], x + dx, y + dy + 0.14, z + 0.2, 0.17, 0.16, 0.02)
  }
  k.solidBox(x, z, 0.66, 0.22, y - 0.3, y + 0.9, 0, false)
}
/** standing paper lantern (andon) with a glow */
export function andon(k: Kit, x: number, y: number, z: number, h = 0.62) {
  const M = mats()
  k.box(M.lacquerDark, x, y, z, 0.32, 0.06, 0.32)
  k.box(M.paper, x, y + 0.12, z, 0.21, h - 0.18, 0.21)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.lacquerDark, x + sx * 0.115, y, z + sz * 0.115, 0.03, h, 0.03)
  k.box(M.lacquerDark, x, y + h - 0.05, z, 0.29, 0.04, 0.29)
  k.glow(x, y + h * 0.5, z, 0.8)
}
/** hanging shop board with painted characters, on a bracket */
export function kanban(k: Kit, x: number, y: number, z: number, h = 0.8) {
  const M = mats()
  k.box(M.woodPale, x, y - h, z, 0.05, h, 0.32)
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    k.box(M.dark, x + s * 0.028, y - 0.2 - i * h * 0.29, z, 0.006, 0.03, 0.17)
    k.box(M.dark, x + s * 0.028, y - 0.26 - i * h * 0.29, z + 0.02 * (i - 1), 0.006, 0.13, 0.03)
  }
  k.box(M.woodDark, x, y, z - 0.08, 0.06, 0.06, 0.6)
}
/** potted plant or small bonsai on the ground */
export function potted(k: Kit, x: number, z: number, s = 1, pine = false) {
  const M = mats(), y = k.gy(x, z) - 0.02
  k.cyl(pine ? M.lacquerDark : M.earthWall, x, y, z, 0.15 * s, (pine ? 0.14 : 0.26) * s)
  if (pine) {
    k.cyl(M.woodDark, x + 0.03 * s, y + 0.12 * s, z, 0.03 * s, 0.34 * s, true, 0.2, -0.25)
    for (const [dx, dy, dz, r] of [[0.12, 0.44, 0.02, 0.17], [-0.1, 0.34, 0.06, 0.13], [0.02, 0.56, -0.04, 0.12]]) leafBall(k, x + dx * s, y + dy * s, z + dz * s, r * s, r * 0.5 * s)
  } else for (const [dx, dy, dz, r] of [[0, 0.36, 0, 0.17], [0.09, 0.44, 0.05, 0.1], [-0.09, 0.42, -0.04, 0.11]]) leafBall(k, x + dx * s, y + dy * s, z + dz * s, r * s * 1.1, r * 0.95 * s)
}
/** bucket and dipper */
export function bucket(k: Kit, x: number, z: number) {
  const M = mats(), y = k.gy(x, z) - 0.02
  k.cyl(M.woodWarm, x, y, z, 0.15, 0.24)
  k.cyl(M.woodDark, x, y + 0.15, z, 0.156, 0.025)
  k.cyl(M.basinWater, x, y + 0.235, z, 0.13, 0.01)
  k.box(M.woodDark, x, y + 0.36, z, 0.32, 0.025, 0.03)
  for (const s of [-1, 1]) k.box(M.woodDark, x + s * 0.145, y + 0.1, z, 0.025, 0.28, 0.03)
}

export interface Machiya {
  x?: number; W: number; D: number; p: number; H1: number; H2: number; roofH: number
  skin: Mat; board: Mat; cloth: Mat; tiles: Mat
  door: -1 | 1; upper: 'mushiko' | 'slat' | 'shoji'
  shop?: boolean
}
/** Machiya 町家: a narrow two-storey townhouse — latticed shopfront under a tiled pent roof, low upper floor, gable roof */
export function machiya(k: Kit, o: Machiya) {
  const M = mats(), { x = 0, W, D, p, H1, H2 } = o, y2 = p + H1, top = y2 + H2, D2 = D - 0.35
  k.push(x, 0, 0)
  timberWalls(k, { W, D, H: H1, y: p, skin: o.skin, board: o.board, boardH: 0.9, rails: [1.95], frontPosts: [] })
  timberWalls(k, { W, D: D2, z: -0.175, H: H2, y: y2, skin: o.skin, rails: [], bays: 3, frontPosts: [] })
  // street front: sliding lattice door, low bench-boards and lattice bays beside it
  const dw = Math.min(1.0, W * 0.42), dx = o.door * (W / 2 - dw / 2 - 0.16), rest = W - dw - 0.5, rx = -o.door * (W / 2 - rest / 2 - 0.14)
  k.push(0, p, D / 2)
  koshi(k, dx, 0.04, dw, 1.86, 0.03)
  noren(k, o.cloth, dx, 1.93, dw + 0.05, 0.16)
  k.box(M.woodAged, rx, 0.02, 0.05, rest, 0.5, 0.08)
  const n = Math.max(1, Math.round(rest / 1.0))
  for (let i = 0; i < n; i++) koshi(k, rx - rest / 2 + ((i + 0.5) * rest) / n, 0.58, rest / n - 0.1, 1.3, 0.03)
  if (o.shop) {
    k.box(M.woodWarm, rx, 0.36, 0.36, rest - 0.1, 0.06, 0.46) // display bench
    for (const s of [-1, 1]) k.box(M.woodDark, rx + s * (rest / 2 - 0.2), -0.3, 0.36, 0.07, 0.66, 0.36)
    for (let i = 0; i < 5; i++) k.cyl([M.earthWall, M.lacquerDark, M.roofEdge][i % 3], rx - rest / 2 + 0.35 + i * ((rest - 0.7) / 4), 0.42, 0.38, 0.07 + (i % 2) * 0.03, 0.16 + (i % 3) * 0.05)
  }
  k.pop()
  pentRoof(k, o.tiles, 0, p + H1 - 0.35, D / 2 - 0.18, W + 0.1, 1.05, 0.55)
  for (const s of [-1, 1]) k.box(M.woodDark, s * (W / 2 - 0.05), p + H1 - 0.62, D / 2 + 0.34, 0.08, 0.08, 0.75, 0, -0.55) // brackets
  // upper floor
  k.push(0, y2, -0.175 + D2 / 2)
  if (o.upper === 'mushiko') {
    // clay-barred "insect cage" windows
    const w = W - 0.8, h = Math.min(0.75, H2 - 0.75), y = 0.42
    k.box(M.washi, 0, y, -0.005, w, h, 0.03)
    for (let i = 0; i <= Math.round(w / 0.17); i++) k.box(o.skin, -w / 2 + (i * w) / Math.round(w / 0.17), y, 0.03, 0.07, h, 0.07)
    for (const yy of [y - 0.09, y + h]) k.box(o.skin, 0, yy, 0.03, w + 0.16, 0.09, 0.09)
  } else if (o.upper === 'slat') koshi(k, 0, 0.42, W - 0.5, H2 - 0.85, 0.03)
  else {
    for (const s of [-1, 1]) windowPane(k, M.washi, s * (W / 4), 0.45, W / 2 - 0.35, H2 - 0.95)
    railing(k, -W / 2 + 0.12, 0.2, W / 2 - 0.12, 0.2, 0.28, 0.36, M.woodDark, false)
    k.box(M.woodDark, 0, 0.22, 0.12, W - 0.1, 0.06, 0.26)
  }
  k.pop()
  for (const [yy, z, h] of [[p, -D / 2, 1.0], [y2, -0.175 - D2 / 2, 0.45]]) {
    k.push(0, yy, z, Math.PI)
    windowPane(k, M.washi, 0, h, Math.min(1.1, W * 0.45), 0.8)
    k.pop()
  }
  const depth = D2, zc = -0.175
  gableRoof(k, o.tiles, 0, top, zc, W, depth, o.roofH, 0.55, 0.16, o.skin)
  k.pop()
  return top + o.roofH
}
