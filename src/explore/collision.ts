// World collision for Explore Mode — simplified proxies derived from the same layout data that builds
// the scene (world.ts / placements.ts / Architecture), so terrain, props and collision can't drift apart.
//
//   surfaceAt()  walkable heights: both island tops, bridge, planks, stairs, house & hut platforms, flat rocks
//   pushOut()    solid obstacles (buildings, trunks, rocks, posts…) and the island cliff walls
//   cameraRay()  camera occlusion: terrain, rock bodies, buildings + roofs, trunks, canopies
import { clamp, smoothstep } from '../lib/noise'
import { HOUSE, HOUSE_DIM, houseBase, HUT, HUT_DIM, hutBase } from '../scene/Architecture'
import { BRIDGE, bridgeDeckY, GROVES, LANTERNS, PLANKS, rockSpots, SHRUBS, TORII, TREES } from '../scene/placements'
import { SAKURA, SAKURA_POS } from '../scene/Sakura'
import { TREE_KINDS } from '../scene/Vegetation'
import type { TreeOpts } from '../scene/trees'
import { camBlocks, heightAt, LEVELS, lower, radialT, STAIR_RAIL, STAIRS, stairAt, upper, wallRadius, waterY, type Level } from '../scene/world'
import { villageBuild } from '../scene/village'
import { districtsBuild } from '../scene/districts'
import { expansionBuilds } from '../scene/expansion'
import { NPC_PLACEMENTS } from './Inhabitants'
import { explore } from './store'

export const CHAR_R = 0.3
export const CHAR_H = 1.72

// ---------- proxy shapes ----------
// `cam`: occludes the third-person camera; `walk` (default true): blocks the explorer.
interface Base { y0: number; y1: number; cam?: boolean; walk?: boolean; npcId?: string }
interface Circle extends Base { k: 'c'; x: number; z: number; r: number }
/** oriented box; local u = dx·c + dz·s, v = −dx·s + dz·c */
interface Box extends Base { k: 'b'; x: number; z: number; hw: number; hd: number; c: number; s: number }
interface Seg extends Base { k: 's'; ax: number; az: number; bx: number; bz: number; r: number }
interface Ball { k: 'o'; x: number; y: number; z: number; r: number; y0: number; y1: number; cam: true; walk: false }
export type Solid = Circle | Box | Seg | Ball

export interface Surf { kind: string; test: (x: number, z: number) => number | null }

const boxLocal = (b: { x: number; z: number; c: number; s: number }, x: number, z: number) => {
  const dx = x - b.x, dz = z - b.z
  return [dx * b.c + dz * b.s, -dx * b.s + dz * b.c] as const
}
/** three.js rotation-y (rad) → our box frame */
const frame = (ry: number) => ({ c: Math.cos(-ry), s: Math.sin(-ry) })
/** local (lx, lz) of a group rotated by ry around (cx, cz) → world */
const toWorld = (cx: number, cz: number, ry: number, lx: number, lz: number): [number, number] => [
  cx + lx * Math.cos(ry) + lz * Math.sin(ry),
  cz - lx * Math.sin(ry) + lz * Math.cos(ry),
]

function treeProxies(o: TreeOpts, x: number, y: number, z: number, rot: number, out: Solid[], s = 1) {
  const tr = o.trunkR
  out.push({ k: 'c', x, z, r: tr * 1.7 * s + 0.05, y0: y - 0.5, y1: y + o.height * 0.6 * s, cam: true })
  const [lx, lz] = o.lean ?? [0, 0]
  const [cx, cz] = toWorld(x, z, rot, lx * 0.7 * s, lz * 0.7 * s)
  // canopy only stops the camera — walking under a tree is the point
  out.push({ k: 'o', x: cx, y: y + o.height * 0.72 * s, z: cz, r: Math.min(o.spread * 0.8, o.height * 0.36) * s, y0: 0, y1: 0, cam: true, walk: false })
}

let built: { solids: Solid[]; surfs: Surf[] } | undefined
export function world() {
  if (built) return built
  const solids: Solid[] = [], surfs: Surf[] = []
  const flat = (kind: string, b: { x: number; z: number; hw: number; hd: number; c: number; s: number }, h: number) =>
    surfs.push({ kind, test: (x, z) => {
      const [u, v] = boxLocal(b, x, z)
      return Math.abs(u) <= b.hw && Math.abs(v) <= b.hd ? h : null
    } })

  // terrain (both levels)
  for (const L of LEVELS) surfs.push({ kind: L.name, test: (x, z) => terrain(L, x, z) })

  // ---- house: stone plinth → veranda deck, front steps as a ramp, room + roof solid
  {
    const base = houseBase(), floor = base + 0.62, { W, D, WH, VW, VD } = HOUSE_DIM
    const f = frame(0), at = { x: HOUSE.x, z: HOUSE.z, ...f }
    flat('house', { ...at, hw: (VW + 0.6) / 2, hd: (VD + 0.6) / 2 }, base + 0.37)
    flat('house', { ...at, hw: VW / 2, hd: VD / 2 }, floor + 0.01)
    const ex = -W / 2 + (W / 4) * 1.5 // entrance bay
    const groundFront = heightAt(upper, HOUSE.x + ex, HOUSE.z + VD / 2 + 0.95)
    surfs.push({ kind: 'house', test: (x, z) => {
      const u = x - HOUSE.x - ex, v = z - HOUSE.z
      if (Math.abs(u) > 0.8 || v < VD / 2 || v > VD / 2 + 0.95) return null
      return floor + 0.01 + (groundFront - floor - 0.01) * ((v - VD / 2) / 0.95)
    } })
    solids.push({ k: 'b', ...at, hw: W / 2 + 0.05, hd: D / 2 + 0.05, y0: floor - 0.2, y1: floor + WH + 0.6, cam: true })
    solids.push({ k: 'b', ...at, hw: HOUSE_DIM.roofHW, hd: HOUSE_DIM.roofHD, y0: floor + WH + 0.3, y1: floor + WH + 0.5 + HOUSE_DIM.roofH + 0.4, cam: true, walk: false })
    solids.push({ k: 'b', ...at, hw: (VW + 0.6) / 2, hd: (VD + 0.6) / 2, y0: base - 2, y1: floor - 0.02, cam: true, walk: false })
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solids.push({ k: 'c', x: HOUSE.x + sx * (VW / 2 - 0.1), z: HOUSE.z + sz * (VD / 2 - 0.1), r: 0.1, y0: floor, y1: floor + 2.6, cam: true })
    for (const s of [-1, 1]) solids.push({ k: 's', ax: HOUSE.x + s * (VW / 2 - 0.1), az: HOUSE.z - VD / 2 + 0.15, bx: HOUSE.x + s * (VW / 2 - 0.1), bz: HOUSE.z + VD / 2 - 0.15, r: 0.05, y0: floor, y1: floor + 0.5 })
    for (const dx of [-1, 1]) solids.push({ k: 'c', x: HOUSE.x + ex + dx, z: HOUSE.z + VD / 2 + 0.75, r: 0.08, y0: floor - 0.5, y1: floor + 2 })
    solids.push({ k: 'b', x: HOUSE.x + ex + 1.6, z: HOUSE.z + VD / 2 - 0.45, ...f, hw: 0.47, hd: 0.17, y0: floor, y1: floor + 0.7 }) // sword rack
  }
  // ---- hut
  {
    const base = hutBase(), floor = base + 0.45, { W, D, WH } = HUT_DIM
    const f = frame(HUT.rot), at = { x: HUT.x, z: HUT.z, ...f }
    flat('hut', { ...at, hw: (W + 0.7) / 2, hd: (D + 0.9) / 2 }, base + 0.2)
    const [dx, dz] = toWorld(HUT.x, HUT.z, HUT.rot, 0, 0.2)
    flat('hut', { x: dx, z: dz, ...f, hw: (W + 0.6) / 2, hd: (D + 0.8) / 2 }, floor + 0.01)
    solids.push({ k: 'b', ...at, hw: W / 2 + 0.06, hd: D / 2 + 0.06, y0: floor - 0.2, y1: floor + WH + 0.3, cam: true })
    solids.push({ k: 'b', ...at, hw: HUT_DIM.roofHW, hd: HUT_DIM.roofHD, y0: floor + WH, y1: floor + WH + HUT_DIM.roofH + 0.3, cam: true, walk: false })
    const [fx, fz] = toWorld(HUT.x, HUT.z, HUT.rot, -W / 2 - 0.45, -0.2)
    solids.push({ k: 'b', x: fx, z: fz, ...f, hw: 0.28, hd: 0.42, y0: floor - 0.3, y1: floor + 0.45 }) // firewood
    const [bx, bz] = toWorld(HUT.x, HUT.z, HUT.rot, W / 2 + 0.4, D / 2 + 0.1)
    solids.push({ k: 'c', x: bx, z: bz, r: 0.24, y0: floor - 0.3, y1: floor + 0.6 }) // barrel
  }
  // ---- bridge deck + rails, plank crossing
  {
    const [ax, az] = BRIDGE.a, [bx, bz] = BRIDGE.b
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len
    surfs.push({ kind: 'bridge', test: (x, z) => {
      const t = ((x - ax) * ux + (z - az) * uz) / len, v = -(x - ax) * uz + (z - az) * ux
      return t >= 0 && t <= 1 && Math.abs(v) <= BRIDGE.halfWidth - 0.08 ? bridgeDeckY(t) + 0.035 : null
    } })
    for (const s of [-1, 1]) {
      const ox = -uz * s * BRIDGE.halfWidth, oz = ux * s * BRIDGE.halfWidth
      solids.push({ k: 's', ax: ax + ox - ux * 0.05, az: az + oz - uz * 0.05, bx: bx + ox + ux * 0.05, bz: bz + oz + uz * 0.05, r: 0.06, y0: -2, y1: 2 })
    }
    const [pa, pb] = [PLANKS.a, PLANKS.b]
    const pl = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), px = (pb[0] - pa[0]) / pl, pz = (pb[1] - pa[1]) / pl
    const ph = Math.max(heightAt(lower, ...pa), heightAt(lower, ...pb)) + 0.09
    surfs.push({ kind: 'planks', test: (x, z) => {
      const t = (x - pa[0]) * px + (z - pa[1]) * pz, v = -(x - pa[0]) * pz + (z - pa[1]) * px
      return t >= -0.1 && t <= pl + 0.1 && Math.abs(v) <= 0.36 ? ph : null
    } })
  }
  // ---- cliff stairs (a ramp along the step tops) + rope posts
  surfs.push({ kind: 'stairs', test: stairs })
  // rope rail: posts every fourth step (matching Props), the rope itself solid between them
  const ropeAt = (i: number) => { const s = stairAt(i / (STAIRS.steps - 1)), ro = s.r + STAIR_RAIL; return { x: Math.cos(s.a) * ro, z: Math.sin(s.a) * ro, y: s.y } }
  const idx = [...Array.from({ length: Math.ceil(STAIRS.steps / 4) }, (_, j) => j * 4), STAIRS.steps - 1]
  for (let j = 0, prev = ropeAt(0); j < idx.length; j++) {
    const i = idx[j], q = ropeAt(i)
    solids.push({ k: 'c', x: q.x, z: q.z, r: 0.07, y0: q.y, y1: q.y + 0.95 })
    if (i) solids.push({ k: 's', ax: prev.x, az: prev.z, bx: q.x, bz: q.z, r: 0.04, y0: Math.min(prev.y, q.y) - 0.1, y1: Math.max(prev.y, q.y) + 0.95 })
    prev = q
  }
  // ---- torii posts + lintels
  {
    const ry = Math.atan2(TORII.dir[0], TORII.dir[1]), y = heightAt(upper, TORII.x, TORII.z)
    for (const s of [-1, 1]) {
      const [x, z] = toWorld(TORII.x, TORII.z, ry, s, 0)
      solids.push({ k: 'c', x, z, r: 0.16, y0: y - 0.5, y1: y + 3, cam: true })
    }
    solids.push({ k: 'b', x: TORII.x, z: TORII.z, ...frame(ry), hw: 1.7, hd: 0.2, y0: y + 2.2, y1: y + 3.15, cam: true, walk: false })
  }
  // ---- lanterns, trees, bamboo, shrubs, rocks, small props
  for (const l of LANTERNS) {
    const s = l.s ?? 1, y = heightAt(l.L, l.x, l.z)
    solids.push({ k: 'c', x: l.x, z: l.z, r: (l.kind === 'yukimi' ? 0.55 : 0.36) * s, y0: y - 0.3, y1: y + (l.kind === 'yukimi' ? 1.45 : 2.3) * s })
  }
  for (const t of TREES) treeProxies(TREE_KINDS[t.kind], t.x, t.y ?? heightAt(t.L, t.x, t.z), t.z, t.rot ?? 0, solids, t.s)
  treeProxies(SAKURA, SAKURA_POS[0], SAKURA_POS[1], SAKURA_POS[2], 0.6, solids)
  for (const [L, x, z, rad] of GROVES) {
    const y = heightAt(L, x, z)
    solids.push({ k: 'c', x, z, r: rad * 0.85 + 0.1, y0: y - 0.5, y1: y + 6, cam: true })
  }
  for (const [L, x, z, s] of SHRUBS) {
    const y = heightAt(L, x, z)
    solids.push({ k: 'c', x, z, r: s * 0.8, y0: y - 0.3, y1: y + s * 0.8 })
  }
  for (const r of rockSpots()) {
    const g = heightAt(r.L, r.x, r.z) + (r.dy ?? 0.02), top = g + r.s * (r.sy ?? 1) * 0.9
    if (top - heightAt(r.L, r.x, r.z) < 0.42 || (r.dy ?? 0) < 0) {
      // low or stepping stones: step onto them
      const R = Math.max(0.4, r.s * 0.8)
      surfs.push({ kind: 'rock', test: (x, z) => (Math.hypot(x - r.x, z - r.z) <= R ? top : null) })
    } else solids.push({ k: 'c', x: r.x, z: r.z, r: r.s * 0.85, y0: g - 0.5, y1: top, cam: r.s > 0.45 })
  }
  {
    const mx = SAKURA_POS[0] + 1.3, mz = SAKURA_POS[2] - 1.5, y = heightAt(upper, mx, mz)
    solids.push({ k: 'c', x: mx, z: mz, r: 0.55, y0: y - 0.3, y1: y + 1.9 }) // memorial stone + offering
    for (const [x, z, r, h] of [[-7.3, 0.7, 0.18, 1.6], [-5.9, 0.2, 0.08, 3.2], [-0.6, -0.1, 0.08, 3.2]]) {
      const yy = heightAt(upper, x, z)
      solids.push({ k: 'c', x, z, r, y0: yy - 0.3, y1: yy + h }) // makiwara, banner poles
    }
    const ty = heightAt(lower, 1.25, 12.2)
    solids.push({ k: 'c', x: 1.25, z: 12.2, r: 0.42, y0: ty - 0.3, y1: ty + 0.5 }) // tsukubai basin
    for (const lx of [-0.55, -1.0]) {
      const [x, z] = toWorld(1.25, 12.2, 0.8, lx, 0)
      solids.push({ k: 'c', x, z, r: 0.07, y0: ty - 0.3, y1: ty + 0.85 })
    }
  }
  // ---- vegetable beds (raised wooden frames — no trampling the cabbages)
  {
    const rot = -0.25, u = -0.05, v = -0.04
    const x = 3.9 + u * Math.cos(rot) - v * Math.sin(rot), z = 16.2 + u * Math.sin(rot) + v * Math.cos(rot)
    const y = heightAt(lower, x, z)
    solids.push({ k: 'b', x, z, c: Math.cos(rot), s: Math.sin(rot), hw: 1.62, hd: 1.08, y0: y - 0.3, y1: y + 0.9 })
  }
  // ---- the village: houses, fences, bridges, stairs, props (recorded by its builder)
  const v = villageBuild()
  solids.push(...v.solids)
  surfs.push(...v.surfs)
  for (const d of districtsBuild()) solids.push(...d.solids), surfs.push(...d.surfs)
  for (const e of expansionBuilds()) solids.push(...e.solids), surfs.push(...e.surfs)
  // NPC inhabitants: soft cylinder collision so the player walks naturally around them
  for (const n of NPC_PLACEMENTS) {
    // islands overlap in plan: take the highest ground under the placement's ceiling
    const y = n.y ?? Math.max(...LEVELS.filter((L) => radialT(L, n.x, n.z) < 1.0).map((L) => heightAt(L, n.x, n.z)).filter((h) => h <= (n.yMax ?? Infinity)))
    solids.push({ k: 'c', x: n.x, z: n.z, r: n.r, y0: y - 0.3, y1: y + 1.8, npcId: n.id })
  }
  return (built = { solids, surfs })
}

// ---------- terrain & stairs ----------
/** rim height of a level's rock body at angle a (where the cliff mesh starts) */
const rimY = (L: Level, a: number) => {
  const R = L.radius(a)
  return heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R) - 0.22
}

function terrain(L: Level, x: number, z: number) {
  const dx = x - L.cx, dz = z - L.cz, a = Math.atan2(dz, dx)
  if (Math.hypot(dx, dz) > L.radius(a) - 0.06) return null
  const h = heightAt(L, x, z)
  // ground tucked under a higher island is inside its rock wall
  for (const H of LEVELS) {
    if (H.topY <= L.topY) continue
    const hx = x - H.cx, hz = z - H.cz, ua = Math.atan2(hz, hx), d = Math.hypot(hx, hz)
    if (d > H.radius(ua) + 1.5) continue
    if (d < wallRadius(H, ua, Math.max(0.05, rimY(H, ua) - (h + CHAR_H))) + 0.1) return null
  }
  return h
}

function stairs(x: number, z: number) {
  const a = Math.atan2(z, x)
  if (a < STAIRS.a0 - 0.03 || a > STAIRS.a1 + 0.03) return null
  const t = clamp((a - STAIRS.a0) / (STAIRS.a1 - STAIRS.a0), 0, 1), s = stairAt(t)
  // + outward; the inner half of each step is set into the cliff, except at the top where it meets the rim
  const off = Math.hypot(x, z) - s.r
  return off >= -0.12 - 1.0 * (1 - smoothstep(0, 0.15, t)) && off <= STAIR_RAIL - 0.1 ? s.y + 0.1 : null
}

// ---------- queries ----------
export interface Ground { h: number; kind: string; deep: boolean }
const NO_GROUND: Ground = { h: -Infinity, kind: '', deep: false }

/** Highest walkable surface at (x, z) that is not above `yMax`. */
export function surfaceAt(x: number, z: number, yMax: number): Ground {
  let best = -Infinity, kind = ''
  for (const s of world().surfs) {
    const h = s.test(x, z)
    if (h !== null && h <= yMax && h > best) (best = h), (kind = s.kind)
  }
  if (best === -Infinity) return NO_GROUND
  const L = LEVELS.find((l) => l.name === kind)
  return { h: best, kind, deep: !!L && waterY(L) - best > 0.2 }
}

/** The cylinder that keeps the explorer off one of the islanders; it moves with them. */
export const npcSolid = (id: string) => world().solids.find((o): o is Circle => o.k === 'c' && o.npcId === id)!

/** Is the (x, z) column within `r` of the open sky beyond either island? (used for the safe-spot memory) */
export function nearEdge(x: number, z: number, r: number) {
  return LEVELS.every((L) => radialT(L, x + r, z) > 0.97 || radialT(L, x - r, z) > 0.97 || radialT(L, x, z + r) > 0.97 || radialT(L, x, z - r) > 0.97)
}

const overlapsY = (o: { y0: number; y1: number }, y: number, h: number) => y < o.y1 && y + h > o.y0

/**
 * Push a vertical capsule (feet y, height h, radius r) out of every solid and cliff wall it overlaps.
 * Mutates and returns p. Pushing gives natural sliding along walls.
 */
export function pushOut(p: { x: number; z: number }, y: number, h = CHAR_H, r = CHAR_R, among = world().solids) {
  for (const o of among) {
    if (o.walk === false || (o.npcId && o.npcId === explore.character) || !overlapsY(o, y, h)) continue
    if (o.k === 'c') {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r
      if (d < m && d > 1e-6) (p.x = o.x + (dx / d) * m), (p.z = o.z + (dz / d) * m)
    } else if (o.k === 's') {
      const ex = o.bx - o.ax, ez = o.bz - o.az
      const t = clamp(((p.x - o.ax) * ex + (p.z - o.az) * ez) / (ex * ex + ez * ez), 0, 1)
      const cx = o.ax + ex * t, cz = o.az + ez * t, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), m = o.r + r
      if (d < m && d > 1e-6) (p.x = cx + (dx / d) * m), (p.z = cz + (dz / d) * m)
    } else {
      const [u, v] = boxLocal(o, p.x, p.z)
      let nu: number, nv: number
      if (Math.abs(u) < o.hw && Math.abs(v) < o.hd) {
        // centre inside the box: leave through the nearest face
        if (o.hw - Math.abs(u) < o.hd - Math.abs(v)) (nu = Math.sign(u || 1) * (o.hw + r)), (nv = v)
        else (nu = u), (nv = Math.sign(v || 1) * (o.hd + r))
      } else {
        const cu = clamp(u, -o.hw, o.hw), cv = clamp(v, -o.hd, o.hd), d = Math.hypot(u - cu, v - cv)
        if (d >= r) continue
        nu = cu + ((u - cu) / d) * r
        nv = cv + ((v - cv) / d) * r
      }
      p.x = o.x + nu * o.c - nv * o.s
      p.z = o.z + nu * o.s + nv * o.c
    }
  }
  // cliff walls of both rock bodies, beside the explorer (not under or on top of them)
  for (const L of LEVELS) {
    const dx = p.x - L.cx, dz = p.z - L.cz, a = Math.atan2(dz, dx), d = Math.hypot(dx, dz)
    const R = L.radius(a)
    if (d > R + 1.5) continue
    const rim = rimY(L, a)
    if (y > rim - 0.45) continue // on (or stepping up to) the top: surfaces decide
    // sunken valleys (the mountain amphitheatre) lie far below the rim yet are open ground, not rock
    if (d <= R && y > heightAt(L, p.x, p.z) - 0.45) continue
    // sample the wall at foot depth — the stairs are built against it there; the rim's bulges above
    // overhang the steps, and ground under a real overhang is already excluded by terrain()
    const dBot = rim - y
    if (dBot - h >= L.depth) continue
    const wall = wallRadius(L, a, Math.min(L.depth, dBot))
    if (d < wall + r) (p.x = L.cx + (dx / d) * (wall + r)), (p.z = L.cz + (dz / d) * (wall + r))
  }
  return p
}

function inSolid(o: Solid, x: number, y: number, z: number, pad: number) {
  if (o.k === 'o') return Math.hypot(x - o.x, y - o.y, z - o.z) < o.r + pad
  if (y < o.y0 - pad || y > o.y1 + pad) return false
  if (o.k === 'c') return Math.hypot(x - o.x, z - o.z) < o.r + pad
  if (o.k === 'b') {
    const [u, v] = boxLocal(o, x, z)
    return Math.abs(u) < o.hw + pad && Math.abs(v) < o.hd + pad
  }
  const ex = o.bx - o.ax, ez = o.bz - o.az
  const t = clamp(((x - o.ax) * ex + (z - o.az) * ez) / (ex * ex + ez * ez), 0, 1)
  return Math.hypot(x - o.ax - ex * t, z - o.az - ez * t) < o.r + pad
}

/** Inside either island: under the grass skin or within the rock body. */
function inIsland(x: number, y: number, z: number, pad: number) {
  for (const L of LEVELS) {
    const dx = x - L.cx, dz = z - L.cz, a = Math.atan2(dz, dx), d = Math.hypot(dx, dz)
    if (d > L.radius(a) + 1.5) continue
    const rim = rimY(L, a)
    if (y >= rim) {
      if (d <= L.radius(a) && y < heightAt(L, x, z) + pad) return true
    } else if (y > rim - L.depth && d < wallRadius(L, a, rim - y) + pad && (d > L.radius(a) || y < heightAt(L, x, z) + pad)) return true
  }
  return false
}

/**
 * How far the camera may sit along the ray from `f` (unit dir d) before something blocks the view.
 * Coarse march + bisection; solids that contain the start point are ignored (standing under a tree).
 */
export function cameraRay(fx: number, fy: number, fz: number, dx: number, dy: number, dz: number, maxDist: number, pad = 0.25) {
  const list = world().solids.filter((o) => o.cam && nearRay(o, fx, fz, dx, dz, maxDist) && !inSolid(o, fx, fy, fz, 0))
  const blocked = (s: number) => {
    const x = fx + dx * s, y = fy + dy * s, z = fz + dz * s
    return inIsland(x, y, z, pad) || camBlocks.some((f) => f(x, y, z)) || list.some((o) => inSolid(o, x, y, z, pad))
  }
  const N = 22
  let prev = 0
  for (let i = 1; i <= N; i++) {
    const s = (i / N) * maxDist
    if (blocked(s)) {
      let lo = prev, hi = s
      for (let k = 0; k < 5; k++) {
        const m = (lo + hi) / 2
        if (blocked(m)) hi = m
        else lo = m
      }
      return lo
    }
    prev = s
  }
  return maxDist
}

/** Is anything solid between two points a few steps apart? (blows do not pass through walls, posts or ground) */
export function between(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz), n = Math.ceil(len / 0.08)
  const list = world().solids.filter((o) => o.walk !== false && !o.npcId && nearRay(o, ax, az, dx / len, dz / len, len))
  for (let i = 1; i < n; i++) {
    const x = ax + (dx * i) / n, y = ay + (dy * i) / n, z = az + (dz * i) / n
    if (list.some((o) => inSolid(o, x, y, z, 0)) || inIsland(x, y, z, 0) || camBlocks.some((f) => f(x, y, z))) return true
  }
  return false
}

function nearRay(o: Solid, fx: number, fz: number, dx: number, dz: number, len: number) {
  const ox = o.k === 's' ? (o.ax + o.bx) / 2 : o.x, oz = o.k === 's' ? (o.az + o.bz) / 2 : o.z
  const ext = o.k === 'c' || o.k === 'o' ? o.r : o.k === 'b' ? Math.hypot(o.hw, o.hd) : Math.hypot(o.bx - o.ax, o.bz - o.az) / 2 + o.r
  const h2 = dx * dx + dz * dz
  const t = h2 < 1e-6 ? 0 : clamp(((ox - fx) * dx + (oz - fz) * dz) / h2, 0, len)
  return Math.hypot(ox - fx - dx * t, oz - fz - dz * t) < ext + 1
}

/** Spawn on the path in front of the house, facing the pond. */
export const SPAWN = { x: -2.55, z: 1.95, yaw: 2.2 }
