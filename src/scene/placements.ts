// Hand-placed props shared by their components and by the baked ground ambient occlusion.
import { rng } from '../lib/noise'
import { distToPolyline, dl, heightAt, hl, ml, sl, vl, isFree, LEVELS, lower, mountain, pondDist, radialT, steepness, upper, village, type Level } from './world'
import { VGROVES, VSHRUBS, VTREES } from './village'
import { DGROVES, DROCKS, DSHRUBS, DTREES } from './districts'
import { EXP_GROVES, EXP_ROCKS, EXP_SHRUBS, EXP_TREES } from './expansion'
import { FR_GROVES, FR_ROCKS, FR_SHRUBS, FR_TREES } from './frontier'
import { AR_GROVES, AR_ROCKS, AR_SHRUBS, AR_TREES } from './arena'
import { DH_ROCKS, DH_SHRUBS, DH_TREES } from './dragonHail'

export const SAKURA_XZ: [number, number] = [4.6, -2.2]

export interface LanternSpot { kind: 'kasuga' | 'yukimi'; L: Level; x: number; z: number; s?: number; r?: number; dy?: number }
export const LANTERNS: LanternSpot[] = [
  { kind: 'kasuga', L: upper, x: -4.1, z: 0.9 },
  { kind: 'kasuga', L: upper, x: -1.7, z: 1.3, r: 0.4 },
  { kind: 'kasuga', L: upper, x: 5.1, z: 8.6, s: 0.8, r: 0.2 },
  { kind: 'yukimi', L: upper, x: 0.15, z: 2.35, r: 0.3, dy: -0.05 },
  { kind: 'yukimi', L: lower, x: lower.pond.x - 1.9, z: lower.pond.z + 0.9, s: 0.75, dy: -0.05 },
  { kind: 'kasuga', L: lower, x: 2.4, z: 14.5, s: 0.6 },
  { kind: 'kasuga', L: lower, x: 6.4, z: 9.6, s: 0.6, r: 0.5 },
]

/** Taiko-bashi over the upper stream; deck height along it (t∈[0,1]) is shared with explore collision. */
export const BRIDGE = { a: [1.05, 7.55] as [number, number], b: [4.55, 7.6] as [number, number], arch: 0.65, halfWidth: 0.55 }
export function bridgeDeckY(t: number) {
  const ya = heightAt(upper, ...BRIDGE.a), yb = heightAt(upper, ...BRIDGE.b)
  return ya + (yb - ya) * t + Math.sin(t * Math.PI) * BRIDGE.arch + 0.08
}
/** Plank crossing over the lower stream. */
export const PLANKS = { a: [5.45, 12.35] as [number, number], b: [4.6, 13.35] as [number, number] }

export const TORII = { x: 9.25, z: 3.55, dir: [10.7 - 8.2, 2.7 - 4.6] as [number, number] }

export type TreeKind = 'pine' | 'pine2' | 'maple' | 'maple2' | 'green' | 'mapleSmall' | 'blossom' | 'weeping' | 'cedar'
/** y: a tree on a raised floor (a terrace), not on the island's ground */
interface TreeSpot { kind: TreeKind; L: Level; x: number; z: number; rot?: number; s?: number; y?: number }
/** A tree set on a cliff, over the rim or in a path moves to the nearest sound ground. */
function settle(t: TreeSpot): TreeSpot {
  const { L } = t
  const sound = (x: number, z: number) =>
    radialT(L, x, z) < 0.94 && (L !== mountain || steepness(L, x, z, 0.5) < 0.75) && !L.paths.some((p) => distToPolyline(x, z, p.pts) < p.w + 0.35) &&
    pondDist(L, x, z) > 1.2 && distToPolyline(x, z, L.stream) > L.streamWidth + 0.4 && !L.pads?.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.6)
  if (L === upper || t.y !== undefined || sound(t.x, t.z)) return t
  for (let d = 0.4; d < 5; d += 0.4)
    for (let a = 0; a < 6.28; a += 0.4) {
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
      if (sound(x, z)) return { ...t, x, z }
    }
  return t
}
export const TREES: TreeSpot[] = [
  { kind: 'pine', L: upper, x: 6.4, z: -6.4, rot: 0.4 },
  { kind: 'pine2', L: upper, x: -1.2, z: -8.6, rot: 2.1 },
  { kind: 'maple', L: upper, x: -8.3, z: 4.6, s: 0.85 },
  { kind: 'maple2', L: upper, x: 7.9, z: 0.6, rot: 1.3 },
  { kind: 'green', L: upper, x: -8.4, z: -2.4 },
  { kind: 'mapleSmall', L: lower, x: -3.6, z: 13.0 },
  ...VTREES.map((t) => settle({ ...t, L: village })),
  ...DTREES.map(settle),
  ...EXP_TREES.map(settle),
  ...FR_TREES.map(settle),
  ...AR_TREES.map(settle),
  ...DH_TREES.map(settle),
]

export const SHRUBS: [Level, number, number, number][] = [
  [upper, -6.6, -0.6, 0.6], [upper, 0.5, 1.6, 0.5], [upper, -0.2, 3.0, 0.42],
  [upper, 3.9, 6.1, 0.45], [upper, 5.0, 2.6, 0.5], [upper, -4.6, 1.2, 0.48], [upper, -7.6, -4.6, 0.55],
  [upper, 6.8, 3.6, 0.45], [upper, -2.2, 6.8, 0.5], [upper, 8.6, 5.4, 0.4],
  [lower, -2.8, 16.4, 0.45], [lower, 0.4, 16.6, 0.4], [lower, 1.2, 10.0, 0.45], [lower, 6.2, 11.2, 0.4],
  ...VSHRUBS.map(([x, z, s]): [Level, number, number, number] => [village, x, z, s]),
  ...DSHRUBS,
  ...EXP_SHRUBS,
  ...FR_SHRUBS,
  ...AR_SHRUBS,
  ...DH_SHRUBS,
]

export const GROVES: [Level, number, number, number, number][] = [
  [upper, -7.4, -6.2, 1.8, 22],
  [lower, -4.0, 11.0, 0.8, 7],
  ...VGROVES.map(([x, z, r, n]): [Level, number, number, number, number] => [village, x, z, r, n]),
  ...DGROVES,
  ...EXP_GROVES,
  ...FR_GROVES,
  ...AR_GROVES,
]

/** where the island's people stand */
const OCCUPIED = [ml(5.0, 5.8), dl(-5.6, 7.2), hl(-5.6, 7.8), sl(-2.0, -4.4), vl(-3.6, 4.1)]

export interface RockSpot { L: Level; x: number; z: number; s: number; sy?: number; dy?: number; ry?: number }
let rockCache: RockSpot[] | undefined
export function rockSpots() {
  if (rockCache) return rockCache
  const r = rng(19)
  const out: RockSpot[] = []
  // pond rims
  for (const L of LEVELS) {
    const n = L === upper ? 14 : L === lower ? 10 : L === village ? 16 : Math.round(L.pond.r * 5)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.3
      const rad = L.pond.r * (1.05 + r() * 0.12)
      const x = L.pond.x + Math.cos(a) * rad, z = L.pond.z + Math.sin(a) * rad
      if (L === upper && Math.abs(a - 1.35) < 0.4) continue // stream outlet
      if (L === lower && (Math.abs(a - 0.45) < 0.45 || Math.abs(a + 1.6) < 0.5)) continue // outlet & waterfall
      if (L === village && (distToPolyline(x, z, L.stream.slice(2, 4)) < 1.7 || distToPolyline(x, z, L.stream.slice(4, 6)) < 1.7 || !isFree(L, x, z, 0))) continue // river in/out, bridge, pier
      if (L !== upper && L !== lower && L !== village && (distToPolyline(x, z, L.stream) < L.streamWidth + 0.5 || !isFree(L, x, z, 0))) continue
      out.push({ L, x, z, s: 0.25 + r() * 0.35, sy: 0.6 + r() * 0.4 })
    }
  }
  // stepping stones across the pond's west lobe
  const stones: [number, number][] = [[0.0, 3.0], [0.55, 3.6], [0.95, 4.35], [1.35, 5.05]]
  for (const [x, z] of stones) out.push({ L: upper, x, z, s: 0.36, sy: 0.25, dy: -0.03 })
  // zen garden composition
  out.push({ L: upper, x: 1.0, z: -6.9, s: 0.7, sy: 0.9, ry: 0.3 }, { L: upper, x: 1.7, z: -6.4, s: 0.35, sy: 0.6 }, { L: upper, x: 0.4, z: -7.4, s: 0.28 })
  // river banks: mossy stones along both sides, gaps left where bridges land
  for (let i = 0; i < 46; i++) {
    const pts = village.stream, seg = 1 + Math.floor(r() * (pts.length - 2)), t = r()
    const [ax, az] = pts[seg], [bx, bz] = pts[seg + 1], l = Math.hypot(bx - ax, bz - az)
    const side = r() < 0.5 ? -1 : 1, off = village.streamWidth * (1.0 + r() * 0.25)
    const x = ax + (bx - ax) * t - ((bz - az) / l) * side * off, z = az + (bz - az) * t + ((bx - ax) / l) * side * off
    if (pondDist(village, x, z) < 1.25 || !isFree(village, x, z, 0)) continue
    out.push({ L: village, x, z, s: 0.18 + r() * 0.3, sy: 0.55 + r() * 0.4 })
  }
  out.push(...DROCKS, ...EXP_ROCKS, ...FR_ROCKS, ...AR_ROCKS, ...DH_ROCKS)
  // accent boulders near the rim and random scatter
  for (const L of LEVELS) {
    let n = 0
    for (let k = 0; k < 600 && n < (L === upper ? 26 : L === lower ? 14 : L === village ? 24 : Math.round(L.span * 1.1)); k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * L.radius(a)
      const x = L.cx + Math.cos(a) * d, z = L.cz + Math.sin(a) * d
      if (!isFree(L, x, z, 0.6) || pondDist(L, x, z) < 1.4) continue
      const edge = d / L.radius(a) > 0.85
      const s = edge ? 0.4 + r() * 0.6 : 0.12 + r() * 0.22
      if (L.paths.some((p) => distToPolyline(x, z, p.pts) < p.w + s)) continue // never in anyone's way
      if (OCCUPIED.some(([a, b]) => Math.hypot(x - a, z - b) < 1.6 + s)) continue
      out.push({ L, x, z, s, sy: 0.6 + r() * 0.5 })
      n++
    }
  }
  return (rockCache = out)
}

/** Contact-shadow blobs (x, z, radius, strength) for the baked ground AO of one level. */
export function aoSpots(L: Level): [number, number, number, number][] {
  const out: [number, number, number, number][] = []
  for (const l of LANTERNS) if (l.L === L) out.push([l.x, l.z, 0.55 * (l.s ?? 1), 0.55])
  for (const t of TREES) if (t.L === L) out.push([t.x, t.z, 0.9, 0.6])
  for (const [SL, x, z, s] of SHRUBS) if (SL === L) out.push([x, z, s * 1.5, 0.55])
  for (const [GL, x, z, rad] of GROVES) if (GL === L) out.push([x, z, rad * 1.2, 0.35])
  for (const s of rockSpots()) if (s.L === L && (s.dy ?? 0) >= 0) out.push([s.x, s.z, s.s * 1.6, 0.6])
  if (L === upper) {
    out.push([SAKURA_XZ[0], SAKURA_XZ[1], 1.3, 0.7])
    const d = Math.hypot(...TORII.dir), px = -TORII.dir[1] / d, pz = TORII.dir[0] / d
    out.push([TORII.x + px, TORII.z + pz, 0.4, 0.6], [TORII.x - px, TORII.z - pz, 0.4, 0.6])
  }
  return out
}
