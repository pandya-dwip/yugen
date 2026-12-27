// The lamps that fill the dark between the buildings' own lanterns: stone tōrō in the temples and gardens, wooden posts
// with a paper lamp in the villages. They are placed last, against the finished collision world: wherever no other light
// is near, beside a path, a wall or a pond, or out on the lawn, but never in a way, a doorway or on anyone's rounds.
import * as THREE from 'three'
import { surfaceAt, world, type Solid } from '../explore/collision'
import { NPC_PLACEMENTS } from '../explore/Inhabitants'
import { ROUTINES } from '../explore/routines'
import { rng } from '../lib/noise'
import type { Inst } from '../lib/lod'
import { arenaBuilds } from './arena'
import { homesBuild } from './Architecture'
import { andon } from './carpentry'
import { districtsBuild } from './districts'
import { dragonBuilds } from './dragonHail'
import { expansionBuilds } from './expansion'
import { SHOPS } from './features'
import { frontierBuilds } from './frontier'
import { mats } from './materials'
import { kasuga, Kit, villageBuild } from './village'
import { awayFrom, distToPolyline, dragonHail, heightAt, isFree, LEVELS, pondDist, radialT, TRAVEL, waterY, type Level, type V2 } from './world'

const WOODEN = new Set<Level['name']>(['lower', 'village', 'hamlet', 'greatTree', 'grandVillage', 'hollow'])
/** no two lights closer than this */
const GAP = 5, GAP_SMALL = 3.9, GAP_DRAGON = 9
const STONE = 0.72

/** distance from a point to a solid's side, seen from above */
function gapTo(o: Solid, x: number, z: number) {
  if (o.k === 'c' || o.k === 'o') return Math.hypot(x - o.x, z - o.z) - o.r
  if (o.k === 'b') {
    const dx = x - o.x, dz = z - o.z
    return Math.hypot(Math.max(0, Math.abs(dx * o.c + dz * o.s) - o.hw), Math.max(0, Math.abs(-dx * o.s + dz * o.c) - o.hd))
  }
  const ex = o.bx - o.ax, ez = o.bz - o.az, t = Math.min(1, Math.max(0, ((x - o.ax) * ex + (z - o.az) * ez) / (ex * ex + ez * ez)))
  return Math.hypot(x - o.ax - ex * t, z - o.az - ez * t) - o.r
}

function place(L: Level, lit: number[], trails: V2[][], out: { stone: Inst[]; wood: Inst[] }) {
  const r = rng(L.seed + 4100), gap = L === dragonHail ? GAP_DRAGON : L.span < 14 ? GAP_SMALL : GAP, wooden = WOODEN.has(L.name), STEP = L.span < 14 ? 0.5 : 1.3 // crowded little islands are searched more closely
  const near = world().solids.filter((o) => (o.k === 's' ? Math.hypot(o.ax - L.cx, o.az - L.cz) : Math.hypot(o.x - L.cx, o.z - L.cz)) < L.span * 1.5 + 8)
  const spots: { x: number; z: number; rank: number }[] = []
  // beside the paths first, by turns on either side
  for (const p of L.paths) for (let i = 0, side = 1; i < p.pts.length - 1; i++) {
    const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1], len = Math.hypot(bx - ax, bz - az) || 1
    for (let d = 0; d < len; d += STEP, side = -side) for (const s of [side, -side])
      spots.push({ x: ax + ((bx - ax) * d) / len - ((bz - az) / len) * s * (p.w + 0.42), z: az + ((bz - az) * d) / len + ((bx - ax) / len) * s * (p.w + 0.42), rank: 0 })
  }
  // then everywhere else, in no visible order
  const n = Math.ceil(L.span / STEP) + 1, grid: typeof spots = []
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) grid.push({ x: L.cx + (i + r() * 0.8) * STEP, z: L.cz + (j + r() * 0.8) * STEP, rank: 1 + r() })
  spots.push(...grid.sort((a, b) => a.rank - b.rank))
  for (const { x, z, rank } of spots) {
    if (radialT(L, x, z) > 0.94) continue
    const g = heightAt(L, x, z)
    let dark = true
    for (let i = 0; i < lit.length && dark; i += 4) dark = Math.abs(lit[i + 1] - g - 1) > 4 || Math.hypot(lit[i] - x, lit[i + 2] - z) > gap
    if (!dark) continue
    if (L.paths.some((p) => !awayFrom(x, z, p.pts, p.w + 0.4) && distToPolyline(x, z, p.pts) < p.w + 0.38)) continue
    if (trails.some((t) => distToPolyline(x, z, t) < 1)) continue
    if (SHOPS.some((s) => Math.hypot(s.x - x, s.z - z) < 2.4) || TRAVEL.some((s) => Math.hypot(s.x - x, s.z - z) < 2)) continue
    // the floor here, level all round: no steps, ramps, rims or water
    const y = surfaceAt(x, z, g + 3).h
    if (y < g - 0.3 || y < waterY(L) + 0.02) continue
    let side = Infinity, tight = false, roofed = false
    for (const o of near) {
      if (roofed) break
      const d = gapTo(o, x, z)
      if (o.k !== 'o' && o.y1 > y + 2.4 && o.y0 < y + 9 && d < 0.15) roofed = true
      if (o.k !== 'o' && o.walk !== false && o.y0 < y + 1.7 && o.y1 > y + 0.1) (side = Math.min(side, d)), (tight ||= d > 0.55 && d < 1.05)
    }
    // hard against something or well clear of it: nobody gets stuck in between
    if (roofed || tight || side < 0.24) continue
    // paved courts keep their middle open
    if (rank && side > 0.5 && !isFree(L, x, z, 0.4) && pondDist(L, x, z) > 1.5) continue
    let level = true
    for (let k = 0; k < 8 && level; k++) {
      const a = (k * Math.PI) / 4, px = x + Math.cos(a) * 0.8, pz = z + Math.sin(a) * 0.8
      level = Math.abs(surfaceAt(px, pz, y + 2.2).h - y) < 0.3
    }
    if (!level) continue
    out[wooden ? 'wood' : 'stone'].push({ x, y, z, ry: r() * 0.6 })
    lit.push(x, y + (wooden ? 1.62 : 1.55 * STONE), z, 1.05)
    world().solids.push({ k: 'c', x, z, r: wooden ? 0.13 : 0.22, y0: y - 0.3, y1: y + 1.9 })
  }
}

/** one lamp's shape, a mesh per material */
function shape(build: (k: Kit) => void) {
  const k = new Kit()
  k.at(0, 0, 0)
  k.ground = () => 0
  build(k)
  return k.meshes()
}
/** a wooden post with a paper lamp under a little hat */
function post(k: Kit) {
  const M = mats()
  k.box(M.stone, 0, -0.2, 0, 0.3, 0.28, 0.3)
  k.box(M.woodDark, 0, 0, 0, 0.11, 1.34, 0.11)
  k.push(0, 0, 0)
  andon(k, 0, 1.3, 0, 0.6)
  k.pop()
  k.box(M.woodDark, 0, 1.9, 0, 0.42, 0.05, 0.42)
}

let cache: { fields: { mat: THREE.Material; geo: THREE.BufferGeometry; items: Inst[] }[]; lights: Float32Array; dragon: Float32Array } | undefined
/** the added lamps, and every light of the world: x, y, z, size */
export function lampsBuild() {
  if (cache) return cache
  const own = [villageBuild(), ...districtsBuild(), ...frontierBuilds(), ...arenaBuilds(), ...dragonBuilds(), ...expansionBuilds(), homesBuild()]
  const lit = [...new Set<object>(own)].flatMap((b) => [...(b as { glows: ArrayLike<number> }).glows as number[]])
  const trails = NPC_PLACEMENTS.map((n): V2[] => { const t = ROUTINES[n.id]?.trail ?? [[0, 0]]; return (t.length > 1 ? t : [t[0], [t[0][0] + 0.01, t[0][1]]]).map(([x, z]): V2 => [n.x + x, n.z + z]) })
  const out: { stone: Inst[]; wood: Inst[] } = { stone: [], wood: [] }
  for (const L of LEVELS) place(L, lit, trails, out)
  const fields = ([[out.stone, shape((k) => kasuga(k, 0, 0, STONE))], [out.wood, shape(post)]] as const).flatMap(([items, meshes]) => meshes.map((m) => ({ mat: m.mat, geo: m.geo, items })))
  // Dragon Hail's fires light their surroundings through a map of their own
  const here: number[] = [], there: number[] = []
  for (let i = 0; i < lit.length; i += 4) (radialT(dragonHail, lit[i], lit[i + 2]) < 1.15 ? there : here).push(...lit.slice(i, i + 4))
  return (cache = { fields, lights: new Float32Array(here), dragon: new Float32Array(there) })
}
