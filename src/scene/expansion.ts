// World Expansion:
//   1. The Great Tree Village (east) — 5 colossal ancient trees with multi-tier treehouses, circular
//      drum dwellings, spiral trunk stairs, two levels of aerial suspension bridges, and a mossy ground village.
//   2. The Great Mountain River Village (north-west) — the largest island: sculpted mountain amphitheater,
//      huge main waterfall + 2 flanking cascades + rim outflow, central village river, 4 varied bridges,
//      organic riverside homes with accessible front yards on both banks, a 3-tier pagoda, and sakura/pine forests.
import * as THREE from 'three'
import { mergeGeometries, rockGeometry, taperedTube } from '../lib/geometry'
import { leafMaterial } from '../lib/foliage'
import { rng } from '../lib/noise'
import { addWind } from '../lib/wind'
import { mats } from './materials'
import { buildTree, type Species } from './trees'
import { distToPolyline, greatTree, groundBlocks, gtl, heightAt, mnl, mountain, MOUNTAIN_FALLS, pondDist, radialT, steepness, type Level, type V2 } from './world'
import {
  CYL, bench, bridge, fence, gableRoof, gate, hipRoof, covers, kasuga, Kit, koshi, noren, okiDoro, STAIR_LOG, tsukubai, well,
} from './village'
import { azumaya, cottage, hangLantern, paved, roofOver, shachi, shoji, site, stepStone } from './districts'
import { andon, barrels, bucket, eachWall, footing, hedge, layPaths, leafBall, once, polyRoof, potted, railing, strut, timberWalls } from './carpentry'
import type { TreeKind } from './placements'
import { frontierBuilds } from './frontier'
import { arenaBuilds } from './arena'
import { dragonBuilds } from './dragonHail'
import { addFeatures } from './features'

type Mat = THREE.Material

// =================================================================================================
// ISLAND 1 — THE GREAT TREE VILLAGE
// =================================================================================================
interface GiantTreeSpec {
  x: number; z: number
  trunkR: number
  height: number
  lean: [number, number]
  seed: number
  limbs: number
  fork: number
  spread: number
  colors: [string, string, string]
  species?: Species
}

/** 5 organically arranged colossal ancient trees (varying height, girth, lean, species and foliage tone). */
const ANCIENT_TREES: GiantTreeSpec[] = [
  { x: 0.0, z: -2.2, trunkR: 1.95, height: 21, lean: [0.9, -0.7], seed: 211, limbs: 9, spread: 8.6, fork: 0.5, colors: ['#26472c', '#8db062', '#b7c876'] }, // Elder Heart Tree
  { x: -8.6, z: -1.6, trunkR: 1.48, height: 17.5, lean: [-0.8, 0.4], seed: 223, limbs: 7, spread: 6.6, fork: 0.56, colors: ['#25432d', '#6f9652', '#94ad62'] }, // West Watch Tree
  { x: 8.2, z: 4.8, trunkR: 1.56, height: 18, lean: [0.8, 0.5], seed: 227, limbs: 7, spread: 6.8, fork: 0.57, colors: ['#2c4c2e', '#86a955', '#a9bd6a'] }, // South-East Canopy Tree
  { x: 7.6, z: -7.4, trunkR: 1.38, height: 15.6, lean: [0.6, -0.8], seed: 229, limbs: 6, spread: 6.0, fork: 0.5, colors: ['#7d6426', '#d9b04c', '#c98f3c'] }, // North-East Golden Tree
  { x: -6.4, z: 7.6, trunkR: 1.42, height: 14.6, lean: [-0.8, 0.7], seed: 233, limbs: 7, spread: 6.2, fork: 0.46, species: 'sakura', colors: ['#b56d8a', '#efbccd', '#fde6ee'] }, // South-West Blossom-Crown Tree
]

/** The colossal trees come from the same builder as every other tree, scaled up: each stands in its own frame (5 × wood + canopy). */
const GIANT_WEIGHT = 'pow(max(position.y, 0.0) * 0.3, 2.0) * 0.06'
function buildAncientTrees() {
  const bark = mats().treeWood
  return {
    trees: ANCIENT_TREES.map((t) => {
      const [x, z] = gtl(t.x, t.z)
      const g = buildTree({ species: t.species ?? 'broad', seed: t.seed, height: t.height, spread: t.spread, lean: t.lean, trunkR: t.trunkR, limbs: t.limbs, fork: t.fork, colors: t.colors, bark: t.species ? '#5d4a42' : '#74604c', leaf: 1.35, dense: 4, roots: 2.9 })
      return { ...g, at: [x, heightAt(greatTree, x, z) - 0.1, z] as [number, number, number] }
    }),
    woodMat: addWind(new THREE.MeshLambertMaterial({ map: bark.map, bumpMap: bark.bumpMap, bumpScale: 5, vertexColors: true }), 0.06, GIANT_WEIGHT, 0),
    canopyMat: leafMaterial(0.06, GIANT_WEIGHT, 0.5),
  }
}

let ancientCache: ReturnType<typeof buildAncientTrees> | undefined
export const getAncientTrees = () => (ancientCache ??= buildAncientTrees())

type P3 = [number, number, number]
/** a trunk in the current local frame: position and radius where the braces land */
type Hub = [number, number, number]
/** diagonal braces from a trunk out to points under a platform, footed on an iron-dark collar */
function braces(k: Kit, hub: Hub, pts: [number, number][], top: number, drop: number, r = 0.1) {
  const M = mats(), [hx, hz, hr] = hub
  for (const [x, z] of pts) {
    const a = Math.atan2(z - hz, x - hx)
    strut(k, M.woodDark, [hx + Math.cos(a) * hr * 0.8, top - drop, hz + Math.sin(a) * hr * 0.8], [x, top, z], r)
    strut(k, M.woodDark, [hx + Math.cos(a) * hr * 0.7, top - 0.06, hz + Math.sin(a) * hr * 0.7], [x, top - 0.06, z], r * 0.9)
  }
}
/** planks laid across a disc */
function discPlanks(k: Kit, mat: Mat, r: number, y: number, turn = 0) {
  const n = Math.round((r * 2) / 0.27)
  k.push(0, 0, 0, turn)
  for (let i = 0; i < n; i++) {
    const x = -r + ((i + 0.5) * 2 * r) / n, l = 2 * Math.sqrt(Math.max(0.02, r * r - x * x))
    k.box(mat, x, y - 0.09 - (i % 3) * 0.004, 0, (2 * r) / n - 0.018, 0.09, l)
  }
  k.pop()
}
const ring = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i): [number, number] => [Math.cos((i / n) * Math.PI * 2 + turn) * r, Math.sin((i / n) * Math.PI * 2 + turn) * r])

/** Planked deck built round a giant trunk: ring beam, joists, braces down to the trunk, rope rail. */
function treeDeck(k: Kit, x: number, y: number, z: number, r: number, tr: number, sides = 8, railGapAngles: number[] = []) {
  const M = mats(), n = sides * 2
  k.push(x, y, z)
  discPlanks(k, M.woodWarm, r, 0, tr)
  const rim = ring(n, r - 0.04)
  rim.forEach(([ax, az], i) => {
    const [bx, bz] = rim[(i + 1) % n]
    k.box(M.woodDark, (ax + bx) / 2, -0.27, (az + bz) / 2, 0.12, 0.2, Math.hypot(bx - ax, bz - az) + 0.05, Math.atan2(bx - ax, bz - az))
  })
  braces(k, [0, 0, tr], ring(sides, r * 0.84, 0.3), -0.2, 2.1, 0.11)
  // rope lashings where the braces meet the trunk
  for (const h of [-2.35, -2.2, -2.05]) k.cyl(M.rope, 0, h, 0, tr * 0.93, 0.07)
  // rope rail, open where bridges and stairs arrive
  const posts = ring(n, r - 0.12)
  posts.forEach(([x0, z0], i) => {
    const [x1, z1] = posts[(i + 1) % n], mid = Math.atan2(z0 + z1, x0 + x1)
    // a gap at least a bridge wide (1.9 m) round each arrival angle
    const skip = railGapAngles.some((g) => Math.abs(Math.atan2(Math.sin(mid - g), Math.cos(mid - g))) < 0.95 / r + Math.PI / n)
    k.cyl(M.woodDark, x0, -0.2, z0, 0.055, 1.2, true)
    k.cyl(M.rope, x0, 0.78, z0, 0.07, 0.1, true)
    if (skip) return
    const m: P3 = [(x0 + x1) / 2, 0.76, (z0 + z1) / 2]
    strut(k, M.rope, [x0, 0.84, z0], m, 0.026)
    strut(k, M.rope, m, [x1, 0.84, z1], 0.026)
    k.bar(M.woodAged, x0, z0, x1, z1, 0.42, 0.025)
    for (const t of [0.25, 0.5, 0.75]) k.cyl(M.rope, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 0.012, 0.78, true)
    k.solidSeg(x0, z0, x1, z1, 0.08, -0.2, 1.0)
    if (i % 4 === 0) hangLantern(k, x0 * 1.05, 0.5, z0 * 1.05)
  })
  const [wx, wz] = k.w(0, 0), oy = k.oy
  k.surfs.push({ kind: 'treeDeck', test: (px, pz) => (Math.hypot(px - wx, pz - wz) <= r - 0.05 ? oy : null) })
  k.pop()
}

/** Drum house: eight timber-framed walls under a swept many-sided roof, built round the trunk or beside it. */
function roundTreehouse(k: Kit, x: number, y: number, z: number, rad: number, wallH: number, hub: Hub, o: { roof?: Mat; skin?: Mat; gallery?: number } = {}) {
  const M = mats(), wrap = Math.hypot(hub[0], hub[1]) < 0.5, S = 8, half = Math.PI / S, roof = o.roof ?? M.roofBrown
  k.push(x, y, z)
  const R = rad + (o.gallery ?? 0.7)
  discPlanks(k, M.woodWarm, R, 0, 0.4)
  const rim = ring(16, R - 0.03)
  rim.forEach(([ax, az], i) => {
    const [bx, bz] = rim[(i + 1) % 16]
    k.box(M.woodDark, (ax + bx) / 2, -0.27, (az + bz) / 2, 0.11, 0.19, Math.hypot(bx - ax, bz - az) + 0.05, Math.atan2(bx - ax, bz - az))
  })
  if (wrap) braces(k, hub, ring(8, R * 0.86, 0.2), -0.2, 1.9)
  else {
    // cantilevered beside the trunk: braces fan back to it
    const a = Math.atan2(-hub[1], -hub[0])
    braces(k, hub, [-1.1, -0.55, 0, 0.55, 1.1].map((d): [number, number] => [Math.cos(a + d) * R * 0.8, Math.sin(a + d) * R * 0.8]), -0.2, 2.6, 0.12)
  }
  const rw = rad * Math.cos(half), len = 2 * rad * Math.sin(half)
  for (let i = 0; i < S; i++) {
    const a = i * 2 * half
    k.push(Math.cos(a) * rw, 0, Math.sin(a) * rw, Math.PI / 2 - a)
    k.box(o.skin ?? M.plaster, 0, 0, -0.05, len, wallH, 0.1)
    k.box(M.woodAged, 0, 0, 0, len, 0.55, 0.06)
    for (let j = 1; j < 5; j++) k.box(M.woodAged, -len / 2 + (j * len) / 5, 0, 0.03, 0.045, 0.55, 0.03)
    k.box(M.woodDark, 0, 0.55, 0.02, len, 0.08, 0.1)
    k.box(M.woodDark, 0, wallH - 0.2, 0.02, len + 0.06, 0.18, 0.12)
    k.box(M.woodDark, -len / 2, 0, 0, 0.15, wallH, 0.15)
    if (i % 4 === 0) {
      koshi(k, 0, 0.04, Math.min(0.95, len - 0.3), 1.65, 0.05)
      noren(k, i ? M.clothOchre : M.clothGreen, 0, 1.72, Math.min(0.95, len - 0.3), 0.16)
    } else shoji(k, 0, 0.68, len - 0.34, wallH - 1.0, 0.03)
    k.pop()
  }
  polyRoof(k, roof, wallH - 0.05, rad + 1.05, wrap ? hub[2] * 0.72 : 0.12, wrap ? 1.5 : 1.7, S)
  if (wrap) {
    // a lead-dark collar and straw rope seal the roof against the living trunk
    k.cyl(M.rope, 0, wallH + 1.32, 0, hub[2] * 0.93, 0.22)
    k.cyl(M.woodDark, 0, wallH + 1.2, 0, hub[2] * 0.98, 0.14)
  } else { k.cyl(M.woodDark, 0, wallH + 1.55, 0, 0.17, 0.3); k.ball(M.gold, 0, wallH + 1.95, 0, 0.12) }
  // low rail round the gallery
  const posts = ring(16, R - 0.1)
  posts.forEach(([x0, z0], i) => { if (i % 2 === 0) k.box(M.woodDark, x0, 0, z0, 0.07, 0.16, 0.07) })
  for (let i = 0; i < 4; i++) {
    const a = half + (i * Math.PI) / 2
    hangLantern(k, Math.cos(a) * (rad + 0.72), wallH - 0.62, Math.sin(a) * (rad + 0.72))
  }
  k.solidCirc(0, 0, rad + 0.08, -0.2, wallH + 1.4, true)
  const [wx, wz] = k.w(0, 0), oy = k.oy
  k.surfs.push({ kind: 'treehouse', test: (px, pz) => (Math.hypot(px - wx, pz - wz) <= R - 0.1 ? oy : null) })
  k.pop()
}

/** Cabin on a braced platform beside a trunk: front (+z) faces the deck, the trunk stands `hub` metres in front. */
function cabinTreehouse(k: Kit, x: number, y: number, z: number, ry: number, w: number, d: number, wallH: number, kind: 'thatch' | 'hip' | 'board', skin: Mat, cloth: Mat, hub: number, tr: number) {
  const M = mats()
  k.push(x, y, z, ry)
  const W = w + 0.9, D = d + 1.2
  for (let i = 0, n = Math.round(W / 0.27); i < n; i++) k.box(M.woodWarm, -W / 2 + ((i + 0.5) * W) / n, -0.09, 0.25, W / n - 0.018, 0.09, D)
  for (const zz of [-D / 2 + 0.35, 0.25, D / 2 + 0.1]) k.box(M.woodDark, 0, -0.27, zz, W + 0.1, 0.19, 0.14)
  for (const s of [-1, 1]) k.box(M.woodDark, (s * W) / 2, -0.27, 0.25, 0.12, 0.2, D + 0.06)
  braces(k, [0, hub, tr], [[-W * 0.42, -D / 2 + 0.35], [0, -D / 2 + 0.35], [W * 0.42, -D / 2 + 0.35], [-W * 0.46, 0.25], [W * 0.46, 0.25]], -0.22, 2.7, 0.12)
  timberWalls(k, { W: w, D: d, H: wallH, y: 0, z: -0.1, skin, board: M.woodAged, boardH: 0.7, rails: [], frontPosts: [0.3] })
  koshi(k, 0.85, 0.04, 0.85, 1.7, d / 2 - 0.05)
  noren(k, cloth, 0.85, 1.78, 0.9, d / 2 + 0.06)
  shoji(k, -0.62, 0.72, 1.3, 0.95, d / 2 - 0.06)
  eachWall(k, 0, -0.1, w, d, 0, (_len, side) => { if (side !== 'front') koshi(k, 0, 0.85, 0.8, 0.65, 0.02) })
  if (kind === 'thatch') {
    gableRoof(k, M.thatch, 0, wallH, -0.1, w, d, 1.6, 0.6, 0.4, M.woodAged)
    k.bar(M.woodDark, -w / 2 - 0.4, -0.1, w / 2 + 0.4, -0.1, wallH + 1.68, 0.09)
  } else if (kind === 'board') gableRoof(k, M.woodAged, 0, wallH, -0.1, w, d, 1.05, 0.55, 0.35, skin)
  else hipRoof(k, { hw: w / 2 + 0.62, hd: d / 2 + 0.62, h: 1.3, curve: 1.5, lift: 0.2, tile: 0.7 }, 0, wallH, -0.1, M.roofBrown)
  k.solidBox(0, -0.1, w / 2 + 0.6, d / 2 + 0.6, wallH, wallH + 1.4, 0, true, false)
  hangLantern(k, w / 2 + 0.3, wallH - 0.5, d / 2 + 0.55)
  hangLantern(k, -w / 2 - 0.3, wallH - 0.5, d / 2 + 0.55)
  k.solidBox(0, -0.1, w / 2 + 0.08, d / 2 + 0.08, -0.2, wallH + 0.4)
  k.flat('treehouse', 0, d / 2 + 0.35, w / 2 + 0.42, 0.55, 0)
  k.pop()
}

/** Walkable aerial suspension bridge between any two 3D points (x, y, z) inside the current Kit frame. */
function aerialBridge(k: Kit, a: [number, number, number], b: [number, number, number], hw = 0.62, sag = -0.35) {
  const M = mats()
  hw = Math.max(hw, 0.86) // the standard 1.6 m between the rails
  if (import.meta.env.DEV) { const [ax, az] = k.w(a[0], a[2]), [bx, bz] = k.w(b[0], b[2]); STAIR_LOG.push({ kind: 'bridge', a: [ax, k.oy + a[1], az], b: [bx, k.oy + b[1], bz], hw }) }
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz)
  k.push((a[0] + b[0]) * 0.5, 0, (a[2] + b[2]) * 0.5, -Math.atan2(dz, dx)) // local +x along bridge
  const X = (t: number) => t * len - len * 0.5
  const Y = (t: number) => a[1] + (b[1] - a[1]) * t + sag * Math.sin(Math.PI * t)
  const slope = (t: number) => Math.atan2(Y(Math.min(1, t + 0.02)) - Y(Math.max(0, t - 0.02)), 0.04 * len)
  const N = Math.max(8, Math.round(len / 0.32))
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N
    k.box(i % 4 === 0 ? M.woodDark : M.woodWarm, X(t), Y(t) - 0.06, 0, len / N - 0.03, 0.06, hw * 2, 0, 0, slope(t))
  }
  const tube = (mat: Mat, f: (t: number) => [number, number, number], r: number) =>
    k.add(mat, taperedTube(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => new THREE.Vector3(...f(i / 14)))), 24, 5, r, r), 0, 0, 0)
  for (const s of [-1, 1]) {
    tube(M.rope, (t) => [X(t), Y(t) - 0.08, s * (hw - 0.08)], 0.03)
    tube(M.rope, (t) => [X(t), Y(t) + 0.88 + 0.08 * Math.sin(Math.PI * t), s * hw], 0.026)
    tube(M.rope, (t) => [X(t), Y(t) + 0.45, s * hw], 0.015)
    for (let d = 0.7; d < len - 0.4; d += 0.85) {
      const t = d / len
      k.cyl(M.rope, X(t), Y(t) - 0.05, s * hw, 0.012, 0.94 + 0.08 * Math.sin(Math.PI * t))
    }
    k.solidSeg(X(0), s * hw, X(1), s * hw, 0.06, Math.min(a[1], b[1]) + sag - 0.1, Math.max(a[1], b[1]) + 1.4) // no lower: stairs pass beneath
  }
  // lanterns at both bridge heads
  for (const e of [0.05, 0.95]) {
    k.box(M.woodDark, X(e), Y(e) - 0.05, hw, 0.1, 1.5, 0.1)
    k.box(M.woodDark, X(e), Y(e) - 0.05, -hw, 0.1, 1.5, 0.1)
    hangLantern(k, X(e), Y(e) + 1.05, hw + 0.12)
  }
  const ux = dx / len, uz = dz / len
  const [ax, az] = k.w(X(0), 0)
  k.surfs.push({
    kind: 'bridge',
    test: (px, pz) => {
      const t = ((px - ax) * ux + (pz - az) * uz) / len
      const v = -(px - ax) * uz + (pz - az) * ux
      return t >= -0.04 && t <= 1.04 && Math.abs(v) <= hw + 0.05 ? k.oy + Y(Math.max(0, Math.min(1, t))) : null
    },
  })
  k.pop()
}

/** Walkable spiral wooden staircase wrapping around an ancient tree trunk from `y0` up to `y1`. */
/**
 * Walkable spiral timber stair wound round a trunk, outside its decks, from `y0` up to `y1`, on stilts to the ground.
 * Rails both sides (solid), open on the inner side where a deck meets it; `land` radians of flat landing at the top.
 */
function spiralStairs(k: Kit, cx: number, cz: number, rIn: number, rOut: number, y0: number, y1: number, a0: number, aSpan: number, o: { land?: number; deckStart?: boolean } = {}) {
  const M = mats(), land = o.land ?? 0, sign = Math.sign(aSpan), absSpan = Math.abs(aSpan)
  const steps = Math.max(10, Math.round(Math.abs(y1 - y0) / 0.2)), rMid = (rIn + rOut) * 0.5
  const nLand = land > 0 ? Math.max(2, Math.round((land * rMid) / 0.45)) : 0, n = steps + nLand
  const [wcx, wcz] = k.w(cx, cz), oy = k.oy
  if (import.meta.env.DEV) STAIR_LOG.push({ kind: 'spiral', c: [wcx, wcz], rIn, rOut, y0: oy + y0, y1: oy + y1, a0, span: aSpan })
  const angAt = (i: number) => (i < steps ? a0 + (i / (steps - 1)) * aSpan : a0 + aSpan + sign * ((i - steps + 1) / nLand) * land)
  const yAt = (i: number) => (i < steps ? y0 + (i / (steps - 1)) * (y1 - y0) : y1)
  const at = (a: number, r: number, h: number): P3 => [cx + Math.cos(a) * r, h, cz + Math.sin(a) * r]
  const open = (y: number) => y1 - y < 0.6 || (!!o.deckStart && y - y0 < 0.6)
  const depth = (absSpan / (steps - 1)) * rMid + 0.06
  for (let i = 0; i < n; i++) {
    const a = angAt(i), y = yAt(i)
    k.box(M.woodWarm, ...at(a, rMid, y - 0.08), rOut - rIn, 0.08, depth, -a)
    k.box(M.woodDark, ...at(a, rMid, y - 0.2), rOut - rIn + 0.1, 0.12, 0.1, -a)
    // stilts to the ground every third tread
    if (i % 3 === 0) for (const r of [rIn + 0.06, rOut - 0.06]) {
      const [x, , z] = at(a, r, 0), g = k.gy(x, z)
      if (y - g > 0.5) k.cyl(M.woodDark, x, g - 0.1, z, 0.07, y - g - 0.1, true)
    }
    for (const [r, side] of [[rOut, 1], [rIn, -1]] as const) {
      const shut = side === 1 || !open(y)
      if (i % 2 === 0 && shut) k.box(M.woodDark, ...at(a, r, y - 0.25), 0.075, 1.2, 0.075, -a)
      if (i === 0) continue
      const pa = angAt(i - 1), py = yAt(i - 1)
      strut(k, M.woodDark, at(pa, r, py - 0.14), at(a, r, y - 0.14), 0.07)
      if (!shut || (side === -1 && open(py))) continue
      strut(k, M.rope, at(pa, r, py + 0.86), at(a, r, y + 0.86), 0.028)
      strut(k, M.rope, at(pa, r, py + 0.45), at(a, r, y + 0.45), 0.018)
      const [x0, , z0] = at(pa, r, 0), [x1, , z1] = at(a, r, 0)
      k.solidSeg(x0, z0, x1, z1, 0.05, Math.min(py, y) - 0.3, Math.max(py, y) + 1.0)
    }
  }
  // one continuous ramp under the treads, flat across the landing
  k.surfs.push({
    kind: 'stairs',
    test: (px, pz) => {
      const dx = px - wcx, dz = pz - wcz, rad = Math.hypot(dx, dz)
      if (rad < rIn - 0.15 || rad > rOut + 0.15) return null
      let da = (Math.atan2(dz, dx) - a0) * sign
      while (da < -0.15) da += Math.PI * 2
      if (da < -0.06 || da > absSpan + land + 0.06) return null
      const t = Math.max(0, Math.min(1, da / absSpan))
      return oy + y0 + t * (y1 - y0)
    },
  })
}

function greatTreeBuild() {
  const k = new Kit(greatTree), M = mats()
  layPaths(k, greatTree)
  k.at(greatTree.cx, 0, greatTree.cz)

  // Add trunk collisions & keep grass off massive root bases
  for (const t of ANCIENT_TREES) {
    const gy = k.gy(t.x, t.z)
    k.solidCirc(t.x, t.z, t.trunkR * 1.15, gy - 0.5, gy + t.height, true)
    k.clearBox(t.x, t.z, t.trunkR * 1.85, t.trunkR * 1.85)
  }

  // ---- Tier 1 & Tier 2 elevated decks, circular drum houses, and rectangular treehouse cabins
  const T = ANCIENT_TREES
  const g0 = k.gy(T[0].x, T[0].z)
  const g1 = k.gy(T[1].x, T[1].z)
  const g2 = k.gy(T[2].x, T[2].z)
  const g3 = k.gy(T[3].x, T[3].z)
  const g4 = k.gy(T[4].x, T[4].z)

  // Elder Heart Tree (center): grand lower platform (y+3.8), upper platform (y+6.8), circular drum house + crown lookout!
  treeDeck(k, 0.0, g0 + 3.8, -2.2, 4.1, 1.65, 10, [Math.PI, -0.49, 1.0, 2.12])
  cabinTreehouse(k, 0.0, g0 + 3.88, -6.1, 0, 3.2, 2.2, 2.1, 'hip', M.plaster, M.cloth, 3.9, 1.65)
  treeDeck(k, 0.0, g0 + 6.9, -2.2, 4.15, 1.5, 10, [Math.PI, 0.71, 2.15])
  roundTreehouse(k, 0.0, g0 + 6.98, -2.2, 2.35, 2.15, [0, 0, 1.45], { roof: M.roofBrown })
  // One helix wound outside the decks: ground → landing at Tier 1's east rail gap → Tier 2, clear of the cabin and every bridge
  const foot = (t: (typeof T)[number], a: number, r: number) => k.gy(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r) + 0.03
  spiralStairs(k, 0.0, -2.2, 4.15, 5.85, foot(T[0], -0.98, 5), g0 + 3.8, -0.98, 1.68, { land: 0.3 })
  spiralStairs(k, 0.0, -2.2, 4.15, 5.85, g0 + 3.8, g0 + 6.9, 1.0, 1.29, { land: 0.26, deckStart: true })

  // West Watch Tree: deck + rectangular thatch cabin + upper watch tower deck + spiral stairs from ground!
  treeDeck(k, T[1].x, g1 + 3.6, T[1].z, 3.4, 1.25, 8, [0.0, 1.35, -0.4])
  cabinTreehouse(k, T[1].x - 3.3, g1 + 3.68, T[1].z, Math.PI / 2, 2.8, 2.1, 2.0, 'thatch', M.earthWall, M.clothOchre, 3.3, 1.25)
  roundTreehouse(k, T[1].x, g1 + 6.7, T[1].z, 1.9, 1.95, [0, 0, 1.1], { roof: M.woodAged, skin: M.earthWall, gallery: 1.5 })
  spiralStairs(k, T[1].x, T[1].z, 3.45, 5.1, foot(T[1], -1.96, 4.3), g1 + 3.6, -1.96, 1.46, { land: 0.25 })

  // South-East Canopy Tree: wide deck + cozy elevated house + upper circular dwelling
  treeDeck(k, T[2].x, g2 + 3.9, T[2].z, 3.5, 1.3, 8, [-2.1, -1.6, 2.8])
  cabinTreehouse(k, T[2].x + 3.3, g2 + 3.98, T[2].z, -Math.PI / 2, 3.0, 2.2, 2.05, 'board', M.plaster, M.clothRed, 3.3, 1.3)
  roundTreehouse(k, T[2].x, g2 + 7.1, T[2].z, 1.85, 1.9, [0, 0, 1.15], { roof: M.thatch, skin: M.earthWall, gallery: 1.5 })

  // North-East Golden Tree: deck + thatched tree cabin
  treeDeck(k, T[3].x, g3 + 4.1, T[3].z, 3.2, 1.15, 8, [2.5, 1.4])
  cabinTreehouse(k, T[3].x + 2.8, g3 + 4.18, T[3].z - 1.2, -0.7, 2.8, 2.0, 1.95, 'thatch', M.woodAged, M.cloth, 3.05, 1.15)

  // South-West Blossom-Crown Tree: deck + circular dwelling overlooking the pond
  treeDeck(k, T[4].x, g4 + 3.4, T[4].z, 3.1, 1.2, 8, [-1.9, -0.9, -0.1])
  roundTreehouse(k, T[4].x - 2.6, g4 + 3.48, T[4].z + 1.4, 1.65, 1.9, [2.6, -1.4, 1.2])

  // ---- Two-tier Aerial Suspension Bridge Network connecting ALL 5 giant trees!
  // Tier 1 loop
  aerialBridge(k, [T[1].x + 2.9, g1 + 3.6, T[1].z], [-3.8, g0 + 3.8, -2.2], 0.65, -0.35) // West ↔ Elder
  aerialBridge(k, [3.6, g0 + 3.8, -4.1], [T[3].x - 2.4, g3 + 4.1, T[3].z + 1.6], 0.62, -0.32) // Elder ↔ NE
  aerialBridge(k, [T[3].x + 0.3, g3 + 4.1, T[3].z + 3.0], [T[2].x - 0.1, g2 + 3.9, T[2].z - 3.3], 0.62, -0.45) // NE ↔ SE
  aerialBridge(k, [T[2].x - 3.3, g2 + 3.9, T[2].z + 0.8], [T[4].x + 2.8, g4 + 3.4, T[4].z - 0.4], 0.62, -0.5) // SE ↔ SW
  aerialBridge(k, [T[4].x - 0.8, g4 + 3.4, T[4].z - 2.8], [T[1].x + 0.7, g1 + 3.6, T[1].z + 3.1], 0.6, -0.35) // SW ↔ West
  aerialBridge(k, [T[4].x + 1.7, g4 + 3.4, T[4].z - 2.2], [-2.1, g0 + 3.8, 1.2], 0.58, -0.38) // SW ↔ Elder
  // Tier 2 high sky-bridges
  aerialBridge(k, [T[1].x + 3.2, g1 + 6.7, T[1].z - 0.2], [-4.1, g0 + 6.9, -2.2], 0.56, -0.48) // West T2 ↔ Elder T2
  aerialBridge(k, [3.11, g0 + 6.9, 0.47], [T[2].x - 2.42, g2 + 7.1, T[2].z - 2.1], 0.56, -0.58) // Elder T2 ↔ SE T2

  // ---- Ground-level forest settlement: cozy cabins, pond footbridge, gardens, benches, lanterns
  const groundHouses: [number, number, number, Parameters<typeof cottage>[1]][] = [
    [-11.2, -9.2, 0.5, { W: 3.4, D: 2.6, H: 2.0, p: 0.3, wall: M.woodWarm, roof: 'thatch', door: 'doma', cloth: M.clothGreen }],
    [11.4, -2.2, -1.7, { W: 3.6, D: 2.7, H: 2.1, p: 0.34, wall: M.plaster, band: M.woodAged, roof: 'hip', door: 'koshi', cloth: M.clothOchre }],
    [2.6, 11.4, 3.0, { W: 3.4, D: 2.5, H: 2.0, p: 0.32, wall: M.earthWall, roof: 'board', door: 'koshi', cloth: M.cloth }],
  ]
  for (const [x, z, ry, o] of groundHouses) {
    site(k, x, z, ry, o.W / 2 + 0.2, o.D / 2 + 0.2)
    cottage(k, o)
    k.pop()
  }
  bridge(k, { kind: 'foot', a: gtl(-0.4, 3.2), b: gtl(3.2, 7.2), arch: 0.25, hw: 0.55, L: greatTree })
  azumaya(k, -1.2, 10.2, 0.3, 2.2, 'pavilion')
  well(k, -10.8, 2.8)
  bucket(k, -10.0, 3.1)
  potted(k, -9.8, -7.9, 1)
  potted(k, 10.0, -1.2, 0.9, true)
  tsukubai(k, 4.4, 3.2, -0.8)
  bench(k, -4.4, 4.2, 0.5, 1.2)
  bench(k, 4.2, -1.8, -0.4, 1.2, true)
  bench(k, -5.8, -4.6, 0.9, 1.1)
  for (const [x, z, s] of [[-11.8, -5.8, 0.8], [-3.2, 0.6, 0.72], [3.6, -1.2, 0.75], [6.4, 2.2, 0.72], [0.4, 7.6, 0.72], [-7.4, 4.2, 0.72], [3.8, -9.2, 0.75]] as const) kasuga(k, x, z, s)
  for (const [x, z] of [[-5.6, 2.0], [6.6, -4.9], [9.2, 1.2], [-2.2, 7.2], [1.4, -7.8]] as const) okiDoro(k, x, z, 0.9)
  fence(k, [[-12.6, -6.8], [-11.0, -4.8], [-8.8, -4.6]], 'bamboo', 901)
  fence(k, [[9.6, -4.8], [10.4, -2.6]], 'wood', 902)
  k.bed(-9.2, -7.2, 0.9, 0.35, 0.5)
  k.bed(9.4, -3.6, 0.8, 0.35, -0.2)
  k.bed(-1.4, 8.6, 1.0, 0.35, 0.1)
  k.bed(4.2, 1.2, 0.8, 0.3, -0.5)

  return k
}

// =================================================================================================
// ISLAND 2 — THE GREAT MOUNTAIN RIVER VILLAGE
// =================================================================================================
/** 3-tier Japanese mountain pagoda perched on the elevated east plateau. */
function pagoda(k: Kit, x: number, z: number) {
  const M = mats()
  const y = k.gy(x, z)
  k.push(x, y, z)
  footing(k, 5.0, 5.0, 0.3)
  footing(k, 4.0, 4.0, 0.6)
  // steps up to the doors, on the side the stairway arrives
  for (let i = 0; i < 3; i++) k.box(M.stone, 0, -0.3, 2.95 - i * 0.28, 1.5, 0.42 + i * 0.16, 0.32)
  railing(k, -2.05, 1.98, -0.85, 1.98, 0.6, 0.6, M.lacquer, false)
  railing(k, 0.85, 1.98, 2.05, 1.98, 0.6, 0.6, M.lacquer, false)
  for (const s of [-1, 1]) railing(k, s * 2.05, -1.98, s * 2.05, 1.98, 0.6, 0.6, M.lacquer, false)
  railing(k, -2.05, -1.98, 2.05, -1.98, 0.6, 0.6, M.lacquer, false)
  let cy = 0.6
  const tiers = [
    { w: 3.1, h: 2.35, rw: 3.15, rh: 1.3 },
    { w: 2.45, h: 1.85, rw: 2.7, rh: 1.15 },
    { w: 1.85, h: 1.6, rw: 2.3, rh: 1.45 },
  ]
  tiers.forEach((tr, ti) => {
    const H = tr.h - 0.34, b = tr.w / 3
    k.box(M.plaster, 0, cy, 0, tr.w - 0.06, H, tr.w - 0.06)
    eachWall(k, 0, 0, tr.w, tr.w, cy, (len, side) => {
      for (let i = 0; i <= 3; i++) k.cyl(M.lacquer, -len / 2 + i * b, 0, 0, 0.085, H)
      for (const h of [0.02, H * 0.62, H - 0.12]) k.box(M.lacquer, 0, h, 0.02, len + 0.1, 0.12, 0.13)
      if (ti === 0 && side === 'front') {
        for (const s of [-1, 1]) { k.box(M.woodDark, s * b * 0.24, 0.12, 0.03, b * 0.46, H * 0.6, 0.06); k.ball(M.gold, s * 0.07, H * 0.36, 0.09, 0.035) }
      } else k.box(M.woodDark, 0, 0.14, 0.01, b - 0.14, H * 0.6, 0.04)
      for (const s of [-1, 1]) koshi(k, s * b, H * 0.24, b - 0.28, H * 0.34, 0.0)
      // three-stepped bracket clusters carry the eaves
      for (let i = 0; i <= 3; i++) for (let j = 0; j < 3; j++) {
        k.box(M.lacquer, -len / 2 + i * b, H + j * 0.1, 0.1 + j * 0.13, 0.14, 0.09, 0.4 + j * 0.1)
        k.box(M.lacquer, -len / 2 + i * b, H + 0.02 + j * 0.1, 0.2 + j * 0.15, 0.34 + j * 0.08, 0.07, 0.1)
      }
      k.box(M.woodDark, 0, H + 0.3, 0.42, len + 1.0, 0.1, 0.12)
    })
    if (ti) {
      const e = tr.w / 2 + 0.34
      k.box(M.woodDark, 0, cy - 0.06, 0, e * 2 + 0.1, 0.08, e * 2 + 0.1)
      for (const [ax, az, bx, bz] of [[-e, e, e, e], [e, e, e, -e], [e, -e, -e, -e], [-e, -e, -e, e]]) railing(k, ax, az, bx, bz, cy, 0.42, M.lacquer, false)
    }
    hipRoof(k, { hw: tr.rw, hd: tr.rw, h: tr.rh, curve: 1.65, lift: 0.36, tile: 0.8, sMin: ti < 2 ? 0.3 : 0 }, 0, cy + tr.h, 0, M.roofGreen, false)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.cyl(M.gold, sx * (tr.rw - 0.05), cy + tr.h - 0.02, sz * (tr.rw - 0.05), 0.045, 0.16) } // wind bells
    cy += tr.h + tr.rh * 0.62
  })
  cy += 0.5
  k.box(M.roofEdgeGreen, 0, cy - 0.22, 0, 0.42, 0.3, 0.42)
  k.ball(M.gold, 0, cy + 0.12, 0, 0.17, 0.11)
  // gilded sōrin spire
  k.cyl(M.gold, 0, cy + 0.1, 0, 0.045, 2.2)
  for (let i = 0; i < 7; i++) k.add(M.gold, CYL, 0, cy + 0.42 + i * 0.17, 0, 0, 0.21 - i * 0.016, 0.03, 0.21 - i * 0.016)
  k.ball(M.gold, 0, cy + 2.32, 0, 0.1, 0.14)
  k.solidBox(0, 0, 2.3, 2.3, -0.5, cy)
  k.clearBox(0, 0, 4.0, 4.0)
  k.pop()
}

/** Climbable straight stone stairway from point A to point B inside the current Kit frame. */
function stoneStair(k: Kit, a: V2, b: V2, hw = 0.85) {
  const M = mats()
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz)
  const ya = k.gy(a[0], a[1]), yb = k.gy(b[0], b[1])
  k.push((a[0] + b[0]) * 0.5, 0, (a[1] + b[1]) * 0.5, -Math.atan2(dz, dx))
  const n = Math.max(8, Math.round(len / 0.32))
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = -len * 0.5 + t * len
    const y = ya + (yb - ya) * t + 0.06
    // the flight stands on its own masonry down to the ground wherever the slope falls away under it
    const g = Math.min(y - 0.6, Math.min(k.gy(x, -hw), k.gy(x, hw)) - 0.2)
    k.box(i % 3 === 0 ? M.stoneMoss : M.stone, x, g, 0, len / n + 0.04, y - 0.05 - g, hw * 2)
    k.box(M.stone, x, y - 0.09, 0, len / n + 0.07, 0.09, hw * 2 + 0.05)
    for (const s of [-1, 1]) k.box(M.stoneMoss, x, g, s * (hw + 0.16), len / n + 0.05, y + 0.45 - g, 0.24)
  }
  for (const s of [-1, 1]) {
    k.box(M.stone, 0, (ya + yb) * 0.5 + 0.5, s * (hw + 0.16), Math.hypot(len, yb - ya), 0.12, 0.32, 0, 0, Math.atan2(yb - ya, len))
    for (const [e, yy] of [[-1, ya], [1, yb]]) {
      k.box(M.stone, (e * len) / 2, yy - 0.4, s * (hw + 0.16), 0.34, 1.05, 0.34)
      k.box(M.stoneMoss, (e * len) / 2, yy + 0.65, s * (hw + 0.16), 0.42, 0.1, 0.42)
    }
    k.solidSeg(-len * 0.5, s * (hw + 0.16), len * 0.5, s * (hw + 0.16), 0.12, Math.min(ya, yb) - 1, Math.max(ya, yb) + 1)
  }
  const ux = dx / len, uz = dz / len
  const [ax, az] = k.w(-len * 0.5, 0)
  if (import.meta.env.DEV) { const [bx, bz] = k.w(len * 0.5, 0); STAIR_LOG.push({ kind: 'stoneStair', a: [ax, k.oy + ya, az], b: [bx, k.oy + yb, bz], hw }) }
  k.surfs.push({
    kind: 'stairs',
    test: (px, pz) => {
      const t = ((px - ax) * ux + (pz - az) * uz) / len
      const v = -(px - ax) * uz + (pz - az) * ux
      return t >= -0.05 && t <= 1.05 && Math.abs(v) <= hw + 0.05 ? k.oy + ya + (yb - ya) * Math.max(0, Math.min(1, t)) + 0.06 : null
    },
  })
  k.clearBox(0, 0, len * 0.5 + 0.2, hw + 0.4)
  k.pop()
}

/** Grand two-storey wooden mountain inn (ryokan) with timber framing, windows & lattices on ALL 4 sides. */
function ryokanInn(k: Kit, x: number, z: number, ry: number) {
  const M = mats()
  site(k, x, z, ry, 3.6, 2.7)
  const W = 5.8, D = 4.0, fl = 0.55, h1 = 2.55, h2 = 2.25
  footing(k, W + 0.2, D + 0.3, fl - 0.16)
  timberWalls(k, { W, D: D - 0.45, z: -0.22, H: h1, y: fl, skin: M.plaster, board: M.charred, boardH: 0.72, rails: [2.02], bays: 4, frontPosts: [-0.85, 0.85] })
  for (let i = 0, n = 20; i < n; i++) k.box(M.woodWarm, -(W + 0.25) / 2 + ((i + 0.5) * (W + 0.25)) / n, fl - 0.1, D / 2 - 0.08, (W + 0.25) / n - 0.015, 0.1, 1.05)
  for (let i = -2; i <= 2; i++) {
    k.box(M.woodDark, i * 1.4, fl - 0.4, D / 2 + 0.36, 0.15, h1 + 0.4, 0.15)
    k.box(M.woodDark, i * 1.4, fl + h1 - 0.3, D / 2 + 0.36, 0.55, 0.12, 0.13)
  }
  k.box(M.woodDark, 0, fl + h1 - 0.18, D / 2 + 0.36, W + 0.2, 0.18, 0.16)
  for (const lx of [-1.7, 0, 1.7]) shoji(k, lx, fl + 0.02, 1.18, 1.98, D / 2 - 0.44)
  // back & side windows/lattices so there are zero blank white walls from ANY angle
  for (const s of [-1, 1]) {
    k.push(s * (W / 2 + 0.02), fl, -0.22, s * Math.PI / 2)
    koshi(k, -0.75, 0.92, 0.95, 0.95, 0.02)
    koshi(k, 0.75, 0.92, 0.95, 0.95, 0.02)
    k.pop()
  }
  k.push(0, fl, -0.22 - (D - 0.45) / 2 - 0.02, Math.PI)
  for (const lx of [-1.6, 0, 1.6]) koshi(k, lx, 0.95, 1.0, 0.92, 0.02)
  k.pop()
  noren(k, M.clothRed, 0, fl + 2.04, 1.32, D / 2 + 0.38)
  stepStone(k, 0, D / 2 + 0.65, fl, 1.85, 0.55)
  // lower eave skirt roof
  roofOver(k, W / 2 + 0.82, D / 2 + 0.82, 1.1, fl + h1, 0.04, M.roof, false, 0.24)
  // upper storey + glowing wrap-around timber framing & balcony overlooking the river
  const y2 = fl + h1 + 0.48
  const W2 = W - 0.9, D2 = D - 1.15
  timberWalls(k, { W: W2, D: D2, z: -0.32, H: h2, y: y2, skin: M.plaster, board: M.woodAged, boardH: 0.5, rails: [], bays: 4, frontPosts: [-0.72, 0.72] })
  for (const lx of [-1.45, 0, 1.45]) {
    shoji(k, lx, y2 + 0.04, 1.05, 1.8, -0.32 + D2 / 2 + 0.03)
    k.push(lx, y2 + 0.55, -0.32 - D2 / 2 - 0.02, Math.PI)
    koshi(k, 0, 0.28, 0.95, 0.95, 0.02)
    k.pop()
  }
  for (const s of [-1, 1]) {
    k.push(s * (W2 / 2 + 0.02), y2, -0.32, s * Math.PI / 2)
    shoji(k, -0.6, 0.56, 0.95, 1.18, 0)
    shoji(k, 0.6, 0.56, 0.95, 1.18, 0)
    k.pop()
  }
  // front balcony deck + dark railing posts
  k.box(M.woodWarm, 0, y2 - 0.06, D / 2 - 0.52, W - 0.55, 0.1, 0.85)
  railing(k, -(W - 0.55) / 2, D / 2 - 0.14, (W - 0.55) / 2, D / 2 - 0.14, y2 + 0.04, 0.7, M.woodDark, false)
  for (const s of [-1, 1]) railing(k, (s * (W - 0.55)) / 2, D / 2 - 0.9, (s * (W - 0.55)) / 2, D / 2 - 0.14, y2 + 0.04, 0.7, M.woodDark, false)
  barrels(k, -W / 2 + 0.75, k.gy(-W / 2 + 0.75, D / 2 + 1.0), D / 2 + 1.0)
  for (const s of [-1, 1]) andon(k, s * 1.15, k.gy(s * 1.15, D / 2 + 1.15), D / 2 + 1.15, 0.8)
  roofOver(k, W / 2 + 0.5, D / 2 + 0.28, 1.8, y2 + h2, -0.32, M.roof, true, 0.3)
  shachi(k, W / 2 + 0.5 - (D / 2 + 0.28) + 0.1, y2 + h2 + 1.83, -0.32, 0.85)
  hangLantern(k, -1.7, fl + 1.88, D / 2 + 0.5)
  hangLantern(k, 1.7, fl + 1.88, D / 2 + 0.5)
  k.solidBox(0, -0.15, W / 2 + 0.18, D / 2 + 0.15, -0.5, y2 + h2)
  k.flat('house', 0, D / 2 + 0.0, W / 2 + 0.1, 0.5, fl)
  k.clearBox(0, 0, W / 2 + 0.7, D / 2 + 0.9)
  k.paintBox(0, 0.4, W / 2 + 0.8, D / 2 + 1.1, 'rgba(130,115,92,0.85)', 0, 8)
  k.pop()
}

type Crag = { x: number; z: number; sx: number; sy: number; sz: number; dy: number; ry: number; moss: number }
/** where bedrock breaks out of the mountain: slabs lying along the contour of every steep face, bedded into it */
const cragSpots = () => once('crags', () => {
  const out: Crag[] = [], r = rng(1310), F = MOUNTAIN_FALLS
  // two jambs hold the main fall
  out.push({ x: -10.0, z: -10.8, sx: 1.3, sy: 1.9, sz: 1.15, dy: -1.3, ry: 0.5, moss: 0.4 }, { x: -6.3, z: -14.2, sx: 1.3, sy: 1.5, sz: 1.2, dy: -0.8, ry: 1.0, moss: 0.4 })
  for (let i = 0; i < 1500 && out.length < 46; i++) {
    const x = -26 + r() * 50, z = -23 + r() * 27, [wx, wz] = mnl(x, z)
    if (radialT(mountain, wx, wz) > 0.95) continue
    const st = steepness(mountain, wx, wz, 0.5)
    if (st < 1.0) continue
    const s = 0.75 + r() * 0.95
    if (out.some((c) => Math.hypot(c.x - x, c.z - z) < (c.sx + s) * 0.95)) continue
    if (pondDist(mountain, wx, wz) < 1.2 || mountain.paths.some((q) => distToPolyline(wx, wz, q.pts) < q.w + s)) continue
    if (mountain.pads!.some((q) => Math.hypot(q.x - wx, q.z - wz) < q.r + s * 0.8)) continue
    if ([F.main, F.west, F.east].some((f) => distToPolyline(wx, wz, [[f.start[0], f.start[2]], f.land]) < f.w1 * 0.5 + s * 1.1) || Math.hypot(F.headPond.x - wx, F.headPond.z - wz) < F.headPond.r + s) continue
    const gx = heightAt(mountain, wx + 0.5, wz) - heightAt(mountain, wx - 0.5, wz), gz = heightAt(mountain, wx, wz + 0.5) - heightAt(mountain, wx, wz - 0.5)
    // long side along the contour, the body sunk into the hill
    const g = Math.hypot(gx, gz), into = s * 0.62 * Math.min(1, g)
    out.push({ x: x + (gx / g) * into, z: z + (gz / g) * into, sx: s * (1.2 + r() * 0.5), sy: s * (0.9 + r() * 0.7), sz: s * 0.95, dy: -s * 0.25 - g * into * 0.8, ry: Math.atan2(gx, gz) + (r() - 0.5) * 0.5, moss: 0.35 + r() * 0.3 })
  }
  return out
})
/** Bedrock, plunge-pool boulders and bank stones of the Mountain River Village (1 draw call). */
function buildMountainRocks() {
  const parts: THREE.BufferGeometry[] = []
  const addCrag = (seed: number, lx: number, lz: number, sx: number, sy: number, sz: number, dy = 0, ry = 0, moss = 0.52) => {
    const g = rockGeometry(seed, sx > 1.6 ? 2 : 1, moss)
    g.scale(sx, sy, sz)
    g.rotateY(ry)
    const [wx, wz] = mnl(lx, lz)
    g.translate(wx, heightAt(mountain, wx, wz) + dy, wz)
    parts.push(g)
  }
  cragSpots().forEach((c, i) => addCrag(400 + i, c.x, c.z, c.sx, c.sy, c.sz, c.dy, c.ry, c.moss))
  // Lower waterfall plunge pool basin boulders (framing the mist & river entry!)
  addCrag(311, -7.8, -8.4, 1.35, 0.95, 1.25, -0.25, 0.8, 0.72)
  addCrag(312, -2.0, -9.2, 1.25, 0.85, 1.15, -0.22, 2.2, 0.72)
  addCrag(313, -7.2, -6.6, 0.95, 0.65, 0.9, -0.18, 1.4, 0.78)
  addCrag(314, -1.6, -6.2, 0.85, 0.58, 0.8, -0.15, 0.3, 0.75)
  // Scattered mossy riverbank boulders along the village river
  const banks: [number, number, number, number][] = [
    [-4.6, -2.0, 0.58, 0.42], [-2.2, 3.8, 0.65, 0.45], [-0.4, 9.6, 0.62, 0.42], [2.4, 15.2, 0.72, 0.48],
    [0.8, -1.4, 0.55, 0.4], [3.6, 4.4, 0.62, 0.44], [6.4, 10.2, 0.58, 0.42], [9.4, 16.0, 0.68, 0.46],
  ]
  banks.forEach(([x, z, r, sy], i) => addCrag(320 + i, x, z, r, sy, r * 0.88, -0.14, i * 1.1, 0.78))
  return mergeGeometries(parts)!
}

let mountainRockCache: THREE.BufferGeometry | undefined
export const getMountainRocks = () => (mountainRockCache ??= buildMountainRocks())

function mountainBuild() {
  const k = new Kit(mountain), M = mats()
  layPaths(k, mountain)
  k.at(mountain.cx, 0, mountain.cz)

  for (const c of [...cragSpots().map((c) => ({ x: c.x, z: c.z, r: Math.min(c.sx, c.sz) * 0.85, h: c.sy * 0.8 + c.dy })), { x: -7.8, z: -8.4, r: 1.1, h: 0.7 }, { x: -2.0, z: -9.2, r: 1.0, h: 0.6 }]) {
    const gy = k.gy(c.x, c.z)
    k.solidCirc(c.x, c.z, c.r, gy - 1, gy + c.h)
  }

  // ---- UPPER LEVEL: Mountain Sanctuary shrine (hokora) + red torii overlooking the headwater pond & waterfall lip!
  {
    site(k, -12.0, -13.6, 0.65, 1.1, 0.9, 0.0)
    footing(k, 1.5, 1.25, 0.35)
    k.box(M.woodWarm, 0, 0.35, 0, 1.15, 0.95, 0.95)
    k.box(M.lacquer, 0, 0.38, 0.49, 0.82, 0.72, 0.04)
    gableRoof(k, M.roofGreen, 0, 1.3, 0, 1.15, 0.95, 0.7, 0.45, 0.32, M.woodDark)
    k.solidBox(0, 0, 0.85, 0.7, -0.5, 2.2)
    k.pop()
    k.push(-10.8, k.gy(-10.8, -12.1), -12.1, 0.65)
    gate(k, 0, 0, 1.8)
    for (const s of [-1, 1]) kasuga(k, s * 1.4, 0.3, 0.78)
    k.pop()
  }

  // ---- 3-Tier Mountain Pagoda on the elevated East Hill Plateau + climbable stone stairway!
  pagoda(k, 15.4, -9.2)
  // the flight runs from the valley floor to the plateau edge (the hill is a cliff between)
  stoneStair(k, [10.09, 0.17], [14.13, -5.9], 0.95)
  k.push(9.59, k.gy(9.59, 0.92), 0.92, -0.59)
  gate(k, 0, 0, 2.1)
  for (const s of [-1, 1]) kasuga(k, s * 1.65, 0.35, 0.85)
  k.pop()

  // ---- LOWER LEVEL: Waterfall Viewing Lookout Deck jutting cleanly near the plunge pool mist
  {
    const x = -0.8, z = -6.6, y = k.gy(x, z) + 0.35
    k.push(x, y, z, -2.45)
    for (let i = 0; i < 13; i++) k.box(M.woodWarm, -1.65 + (i + 0.5) * (3.3 / 13), -0.1, 0, 3.3 / 13 - 0.018, 0.1, 2.3)
    for (const zz of [-0.95, 0, 0.95]) k.box(M.woodDark, 0, -0.28, zz, 3.35, 0.18, 0.14)
    for (const sx of [-1.45, 0, 1.45]) for (const zz of [-0.95, 0.95]) {
      const g = k.gy(sx, zz)
      if (g < -0.25) k.cyl(M.woodDark, sx, g - 0.3, zz, 0.09, -0.2 - g + 0.3, true)
    }
    for (const s of [-1, 1]) {
      railing(k, s * 1.56, -1.04, s * 1.56, 1.06, 0, 0.9, M.woodDark, false)
      k.box(M.woodDark, s * 1.56, 0, 1.06, 0.1, 1.55, 0.1)
      hangLantern(k, s * 1.56, 1.1, 1.18)
    }
    railing(k, -1.56, 1.06, 1.56, 1.06, 0, 0.9, M.woodDark, false)
    k.solidSeg(-1.56, 1.06, 1.56, 1.06, 0.07, -0.2, 1.2)
    k.flat('deck', 0, 0, 1.6, 1.1, 0)
    k.clearBox(0, 0, 1.85, 1.35)
    k.pop()
  }

  // ---- MIDDLE LEVEL: West Bank Traditional Houses (relocated kura onto flat village terrace!)
  const westHomes: [number, number, number, Parameters<typeof cottage>[1]][] = [
    [-10.2, 13.0, 1.45, { W: 4.4, D: 3.3, H: 2.2, p: 0.42, wall: M.earthWall, roof: 'thatch', door: 'doma', cloth: M.cloth }],
    [-10.4, 7.2, 1.32, { W: 4.0, D: 3.0, H: 2.3, p: 0.38, wall: M.plaster, band: M.charred, roof: 'hip', door: 'koshi', cloth: M.clothGreen }],
    [-10.4, 1.2, 1.22, { W: 4.2, D: 3.1, H: 2.2, p: 0.4, wall: M.woodWarm, roof: 'hip', door: 'koshi', cloth: M.clothRed }], // Tea House
    [-14.2, 4.4, 1.28, { W: 3.2, D: 2.5, H: 2.55, p: 0.4, wall: M.plaster, band: M.roofEdge, roof: 'kura', door: 'kura' }], // flat-ground kura!
  ]
  for (const [x, z, ry, o] of westHomes) {
    site(k, x, z, ry, o.W / 2 + 0.3, o.D / 2 + 0.3)
    cottage(k, o)
    k.pop()
  }
  // West Bank accessible front yards, fences, gardens, lanterns, benches
  for (const [x, z, ry] of [[-7.2, 12.2, 1.45], [-7.4, 6.8, 1.32], [-7.4, 1.2, 1.22]] as const) {
    kasuga(k, x, z, 0.72)
    bench(k, x - 0.8, z + 1.15, ry, 1.15, z > 5)
  }
  paved(k, -7.4, 1.4, 1.5, 2.2, 0.2) // Tea house stone patio
  well(k, -14.4, 8.4)
  k.bed(-8.2, 9.4, 0.85, 0.3, 0.2)
  k.bed(-7.8, 3.8, 0.85, 0.3, 0.2)

  // ---- MIDDLE LEVEL: East Bank Grand Ryokan Inn & Traditional Houses (spacious & zero blank walls!)
  ryokanInn(k, 13.8, 0.0, -1.78)
  const eastHomes: [number, number, number, Parameters<typeof cottage>[1]][] = [
    [13.6, 7.6, -1.9, { W: 3.9, D: 2.9, H: 2.1, p: 0.35, wall: M.woodWarm, roof: 'board', door: 'koshi', cloth: M.clothOchre }],
    [14.2, 13.6, -2.05, { W: 4.5, D: 3.3, H: 2.2, p: 0.42, wall: M.earthWall, roof: 'thatch', door: 'doma', cloth: M.cloth }],
    [19.2, 2.4, -1.7, { W: 3.0, D: 2.4, H: 2.55, p: 0.42, wall: M.plaster, band: M.roofEdge, roof: 'kura', door: 'kura' }],
    [8.0, -5.2, -2.35, { W: 3.6, D: 2.6, H: 2.0, p: 0.34, wall: M.woodAged, roof: 'hip', door: 'koshi', cloth: M.clothRed }],
  ]
  for (const [x, z, ry, o] of eastHomes) {
    site(k, x, z, ry, o.W / 2 + 0.3, o.D / 2 + 0.3)
    cottage(k, o)
    k.pop()
  }
  azumaya(k, 4.4, -4.4, -2.2, 2.4, 'pavilion')
  for (const [x, z, ry] of [[10.0, 0.6, -1.78], [10.8, 7.0, -1.9], [11.2, 12.2, -2.05], [6.2, -4.6, -2.35]] as const) {
    kasuga(k, x, z, 0.78)
    bench(k, x + 0.75, z - 1.25, ry, 1.2, z > 5)
  }
  fence(k, [[11.4, 4.4], [15.4, 4.8]], 'bamboo', 921)
  tsukubai(k, 10.8, 3.6, -1.2)
  well(k, 17.4, 12.2)
  paved(k, 10.2, 0.6, 1.65, 2.6, -0.2) // Inn stone forecourt
  k.bed(10.8, 9.4, 0.85, 0.35, -0.25)
  k.bed(9.8, -2.6, 0.9, 0.35, -0.4)

  // the pilgrims' trail: stone risers wherever it climbs, a roofed gate at its foot, a lamp at each turn
  {
    const T = mountain.trail!, r = rng(88)
    let gone = 0
    for (let i = 0; i < T.length - 1; i++) {
      const a = T[i], b = T[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), up = (b[2] - a[2]) / len
      for (; gone < len; gone += up > 0.1 ? 0.5 : 0.95) {
        const t = gone / len, x = a[0] + (b[0] - a[0]) * t - mountain.cx, z = a[1] + (b[1] - a[1]) * t - mountain.cz, ry = Math.atan2(b[0] - a[0], b[1] - a[1])
        k.box(r() < 0.35 ? M.stoneMoss : M.stone, x, k.gy(x, z) - 0.16, z, 1.15 + r() * 0.16, 0.22, up > 0.1 ? 0.2 : 0.42, ry + (r() - 0.5) * 0.12)
      }
      gone -= len
    }
    k.push(12.2, k.gy(12.2, -8.6), -8.6, 0)
    gate(k, 0, 0, 1.9)
    k.pop()
    for (const [x, z] of [[13.9, -13.6], [10.4, -18.0], [3.2, -16.1], [-3.2, -16.4], [-8.2, -19.1], [-14.7, -14.6]] as const) okiDoro(k, x, z, 0.95)
    bench(k, 6.2, -16.0, Math.PI, 1.3, true) // a rest with the whole valley below
  }
  // tea terraces follow the contours of the west hill; a basket waits at the end of a row
  {
    const cx = -19.6, cz = 13.6, r = rng(77)
    for (let j = 0; j < 4; j++) {
      const R = 1.35 + j * 0.98, n = Math.round((R * 6.28) / 0.82), a0 = r() * 6.28
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * 6.283, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, da = Math.atan2(Math.sin(a - 5.9), Math.cos(a - 5.9))
        if (Math.abs(da) < 0.95 / R + 0.05) continue // the pickers' way up
        const y = k.gy(x, z)
        hedge(k, x, y - 0.08, z, 0.5, 0.46 + r() * 0.06, 0.8, -a)
        k.solidCirc(x, z, 0.3, y - 0.4, y + 0.4)
      }
    }
    k.clearBox(cx, cz, 4.7, 4.7)
    const [bx, bz] = [-13.6, 11.9], y = k.gy(bx, bz)
    bench(k, bx, bz, 1.2, 1.2)
    for (const [ox, oz] of [[0.5, 1.0], [0.95, 0.75]]) { k.cyl(M.bamboo, bx + ox, y - 0.05, bz + oz, 0.2, 0.34); leafBall(k, bx + ox, y + 0.3, bz + oz, 0.18, 0.09) }
  }
  // rice sheaves drying on poles beside the east farmhouse
  for (const [x, z, ry] of [[17.4, 16.6, 0.5], [19.0, 15.6, 0.5]] as const) {
    k.push(x, k.gy(x, z), z, ry)
    for (const s of [-1, 1]) for (const t of [-1, 1]) strut(k, M.bamboo, [s * 1.0, -0.15, t * 0.32], [s * 0.98, 1.3, -t * 0.05], 0.03)
    k.bar(M.bamboo, -1.2, 0, 1.2, 0, 1.18, 0.03)
    for (let i = 0; i < 9; i++) for (const t of [-1, 1]) k.box(M.thatch, -0.88 + i * 0.22, 0.52, t * 0.1, 0.17, 0.72, 0.08, 0, t * -0.16)
    k.solidBox(0, 0, 1.2, 0.35, -0.3, 1.3, 0, false)
    k.clearBox(0, 0, 1.3, 0.5)
    k.pop()
  }

  // Riverside lanterns along both promenades
  for (const [x, z] of [[-4.4, -2.0], [-4.0, 3.6], [-2.2, 9.4], [0.8, 14.6], [1.8, -1.4], [5.4, 5.2], [7.8, 10.6], [10.6, 15.2]] as const) {
    okiDoro(k, x, z, 0.9)
  }

  // ---- 4 Cleanly Spaced Varied River Bridges (aligned seamlessly to both curved bank promenades!)
  bridge(k, { kind: 'red', a: mnl(-5.2, -4.6), b: mnl(0.4, -3.4), arch: 1.05, hw: 0.74, L: mountain }) // Upper Red Arched Bridge
  bridge(k, { kind: 'long', a: mnl(-3.2, 1.4), b: mnl(2.6, 2.0), arch: 0.58, hw: 0.86, L: mountain }) // Central Grand Wooden Bridge
  bridge(k, { kind: 'slab', a: mnl(-0.2, 7.2), b: mnl(5.4, 8.2), arch: 0.24, hw: 0.7, L: mountain }) // Lower Granite Slab Bridge
  bridge(k, { kind: 'foot', a: mnl(2.2, 12.8), b: mnl(8.4, 13.8), arch: 0.32, hw: 0.6, L: mountain }) // Rustic Garden Footbridge

  return k
}

// =================================================================================================
// VEGETATION, BAMBOO & ROCKS (rendered via shared instanced systems — zero path/entry blockers!)
// =================================================================================================
type Pl = [Level, (x: number, z: number) => V2]
const GTP: Pl = [greatTree, gtl], MNP: Pl = [mountain, mnl]
const tree = ([L, f]: Pl, kind: TreeKind, x: number, z: number, s = 1, rot = x * 1.3 + z) => ({ kind, L, x: f(x, z)[0], z: f(x, z)[1], s, rot })

export const EXP_TREES = [
  // Great Tree Village: understory maples, pines & blossoms tucked cleanly off roads
  tree(GTP, 'maple', -14.2, 3.0, 0.95), tree(GTP, 'green', -13.0, -4.2, 0.9),
  tree(GTP, 'blossom', 13.6, 8.8, 0.95), tree(GTP, 'pine', 14.2, -8.2, 1.05),
  tree(GTP, 'maple2', 4.4, -14.2, 0.95), tree(GTP, 'green', -6.8, -12.6, 0.9),
  tree(GTP, 'blossom', -10.8, 12.4, 0.85), tree(GTP, 'pine2', 11.2, 12.2, 0.9),
  tree(GTP, 'mapleSmall', -1.8, 13.6, 0.85),

  // Mountain River Village: rich zoned forests — dense upper pines & sakura, balanced village & riverside accents
  tree(MNP, 'blossom', -15.4, 9.8, 1.15), tree(MNP, 'blossom', -15.6, 2.2, 1.05),
  tree(MNP, 'blossom', 18.8, 8.6, 1.1), tree(MNP, 'blossom', 20.0, -5.8, 1.15),
  tree(MNP, 'blossom', 10.8, -13.6, 1.08), tree(MNP, 'blossom', 18.8, -12.6, 1.05),
  tree(MNP, 'blossom', -1.2, -14.2, 1.0), tree(MNP, 'blossom', 6.4, -10.8, 0.95),
  tree(MNP, 'blossom', -16.8, -11.4, 1.12), tree(MNP, 'blossom', -15.8, -19.2, 1.05),
  tree(MNP, 'blossom', 1.8, 16.8, 0.95), tree(MNP, 'blossom', 13.6, 18.0, 0.9),
  // cedars stand dark along the back ridge; pines keep the exposed shoulders
  ...([[-19.8, -9.8, 1.15], [-14.8, -16.4, 1.3], [-20.4, -15.0, 1.2], [-17.4, -17.6, 1.05], [-6.8, -20.6, 1.2], [-10.2, -19.8, 1.05], [2.4, -19.4, 1.25], [5.4, -20.6, 1.0], [10.8, -20.0, 1.2], [14.8, -18.0, 1.05], [-23.0, -7.4, 1.0], [-2.6, -20.6, 1.1]] as const).map(([x, z, s]) => tree(MNP, 'cedar', x, z, s)),
  tree(MNP, 'pine', -24.2, 11.0, 1.15), tree(MNP, 'pine2', -21.2, 4.2, 1.15),
  tree(MNP, 'pine', 22.8, -3.2, 1.18), tree(MNP, 'pine2', 22.2, 10.4, 1.08), tree(MNP, 'pine2', 19.6, -14.8, 1.1),
  // weeping cherries lean over the water
  tree(MNP, 'weeping', 5.2, 0.2, 0.85), tree(MNP, 'weeping', -9.4, -5.6, 0.95),
  tree(MNP, 'cedar', 23.2, 14.8, 0.95), tree(MNP, 'cedar', 21.6, 16.6, 0.8), tree(MNP, 'blossom', 0.6, 20.6, 0.9),
  // Middle village & riverside maples & lush greens
  tree(MNP, 'maple', -14.8, 15.6, 1.02), tree(MNP, 'maple2', 19.4, 14.2, 0.9),
  tree(MNP, 'maple', 20.8, -9.2, 1.02), tree(MNP, 'green', -17.2, -6.4, 1.08),
  tree(MNP, 'green', 8.0, -14.6, 0.95), tree(MNP, 'mapleSmall', -10.8, 17.8, 0.9),
  tree(MNP, 'maple2', -18.6, 1.0, 0.95), tree(MNP, 'green', -15.2, -7.8, 0.98),
  tree(MNP, 'green', 16.8, -1.6, 0.92), tree(MNP, 'mapleSmall', 16.8, 4.8, 0.88),
]

const shrub = ([L, f]: Pl, x: number, z: number, s: number): [Level, number, number, number] => [L, ...f(x, z), s]
export const EXP_SHRUBS: [Level, number, number, number][] = [
  shrub(GTP, -5.2, 11.4, 0.5), shrub(GTP, 6.4, 9.2, 0.48), shrub(GTP, 12.2, 2.2, 0.46), shrub(GTP, -13.4, 0.8, 0.5), shrub(GTP, 1.4, -12.6, 0.48),
  shrub(MNP, -12.6, 14.2, 0.52), shrub(MNP, -13.6, 4.0, 0.48), shrub(MNP, 17.6, 11.4, 0.5), shrub(MNP, 16.4, -2.6, 0.48), shrub(MNP, 12.2, -12.4, 0.48), shrub(MNP, 18.2, -8.2, 0.46), shrub(MNP, -8.2, 16.6, 0.46),
]

const grove = ([L, f]: Pl, x: number, z: number, r: number, n: number): [Level, number, number, number, number] => [L, ...f(x, z), r, n]
export const EXP_GROVES: [Level, number, number, number, number][] = [
  grove(GTP, -13.8, 7.6, 1.8, 22), grove(GTP, 13.6, -5.2, 1.6, 20), grove(GTP, 0.4, -14.2, 1.6, 18),
  grove(MNP, -17.6, 6.6, 2.0, 24), grove(MNP, 21.6, 4.6, 1.9, 22), grove(MNP, 17.4, -15.4, 1.8, 18),
]

const rock = ([L, f]: Pl, x: number, z: number, s: number, sy = 0.7) => ({ L, x: f(x, z)[0], z: f(x, z)[1], s, sy })
export const EXP_ROCKS = [
  rock(GTP, -3.2, 6.0, 0.6, 0.7), rock(GTP, 4.6, 4.4, 0.55, 0.6), rock(GTP, 12.8, 6.0, 0.7, 0.8), rock(GTP, -14.0, -2.2, 0.6, 0.7),
  rock(MNP, -12.9, 17.2, 0.9, 0.9), rock(MNP, -18.2, -1.6, 1.1, 1.0), rock(MNP, 20.6, -0.8, 0.95, 0.85), rock(MNP, 9.8, -12.0, 0.85, 0.9), rock(MNP, 2.2, -11.4, 0.75, 0.8),
]

// ---------- assembly ----------
const out = (k: Kit, L: Level) => (addFeatures(k, L), {
  L, meshes: k.meshes(), solids: k.solids, surfs: k.surfs, clear: k.clear, paints: k.paints, glows: new Float32Array(k.glows), beds: k.beds,
})
let cached: ReturnType<typeof out>[] | undefined
export const expansionBuilds = () => (cached ??= [out(greatTreeBuild(), greatTree), out(mountainBuild(), mountain), ...frontierBuilds(), ...arenaBuilds(), ...dragonBuilds()])
export const expansionOf = (L: Level) => expansionBuilds().find((b) => b.L === L)

for (const L of [greatTree, mountain]) groundBlocks.push({ L, fn: covers(() => expansionOf(L)!.clear) })
