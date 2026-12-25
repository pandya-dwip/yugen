// Two destinations at the edge of the world:
//   1. The Grand Village (south-west): the largest planned residential town — a straight main avenue from the
//      sanctuary bridge, a cross avenue and a ring of streets and lanes dividing it into blocks of townhouses,
//      family homes and walled residences, with quarter-parks, ponds, a shrine, a lookout and lamp-lit streets.
//   2. The Hollow Mountain City (north-east): an inverted-cone mountain, narrow at its foot and widening as it rises,
//      hollowed by four stepped C-shaped terraces of houses that wrap a hidden park. A monumental gate leads through
//      its foot into the park; stairs climb from the park to the gate plaza and from terrace to terrace.
import * as THREE from 'three'
import { mergeGeometries } from '../lib/geometry'
import { fbm2, fbm3, noise3, rng, smoothstep } from '../lib/noise'
import { patchRock } from '../lib/rockShader'
import { mats } from './materials'
import { grandVillage, groundBlocks, GV, gvl, hml, HM, hollow, HOLLOW, hollowOuter, type Level, type V2 } from './world'
import { BOX, bench, bridge, fence, gate, inBox, kasuga, Kit, okiDoro, tsukubai, well } from './village'
import { azumaya, cottage, hangLantern, shachi, site, stepStone, type Cottage } from './districts'
import { andon, footing, gableRoof, hedge, hipRoof, kanban, layPaths, leafBall, machiya, potted, railing, strut, yukimi, type Machiya } from './carpentry'
import type { TreeKind } from './placements'
import { addFeatures } from './features'

type P = [number, number]
const TAU = Math.PI * 2

// ---------- shared pieces ----------
/** surface of revolution about local y (ψ = 0 faces +z). Walk the profile with the outside on its left. */
function revolve(prof: P[], a0: number, a1: number, n: number, rough = 0, seed = 0) {
  const pos: number[] = [], idx: number[] = [], m = prof.length
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, s = Math.sin(a), c = Math.cos(a), edge = Math.sin((Math.PI * i) / n)
    for (let j = 0; j < m; j++) {
      const [r0, y] = prof[j], r = r0 + (rough && j > 0 && j < m - 1 ? rough * edge * fbm2(a * 7 + seed, y * 0.5 + seed, 3) : 0)
      pos.push(r * s, y, r * c)
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + 1, c = a + m, d = c + 1
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** a flat (r, y) section standing in the vertical plane at angle a, seen from both sides */
/** a lathe over explicit angles whose vertices are pushed out (along r) by dr(ψ, y); skip(i, j) leaves a quad out */
function lathe(prof: P[], angles: number[], dr: (a: number, y: number) => number, skip?: (i: number, j: number) => boolean) {
  const pos: number[] = [], idx: number[] = [], m = prof.length
  for (const a of angles) for (const [r, y] of prof) { const R = r + dr(a, y); pos.push(R * Math.sin(a), y, R * Math.cos(a)) }
  for (let i = 0; i < angles.length - 1; i++) for (let j = 0; j < m - 1; j++) {
    if (skip?.(i, j)) continue
    const a = i * m + j, b = a + 1, c = a + m, d = c + 1
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}
const steps = (a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a0 + ((a1 - a0) * i) / n)
/** the island bodies' cliff rock, so the mountain reads as part of the same stone: vertex-coloured strata under the rock shader */
let rockMat: THREE.Material | undefined
const ROCK_BEDS = ['#8f8378', '#a89a86', '#776d66', '#b0a088', '#857a70', '#96806a'].map((h) => new THREE.Color(h))
const MOSS = new THREE.Color('#56702f'), GRASS = new THREE.Color('#6d8236'), DEEP = new THREE.Color('#5a6070')
/** add a local-frame piece of mountain to the kit as coloured rock */
export function rockSkin(k: Kit, g: THREE.BufferGeometry, green = true) {
  rockMat ??= patchRock(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { mode: 'radial', center: [hollow.cx, hollow.cz], disp: 0.18, scale: 0.32, moss: 0.55 })
  const n = new THREE.BufferGeometry().setAttribute('position', (g.index ? g.toNonIndexed() : g).attributes.position.clone()).applyMatrix4(k.F)
  n.computeVertexNormals()
  const p = n.attributes.position, nr = n.attributes.normal, cols = new Float32Array(p.count * 3), c = new THREE.Color(), m = ROCK_BEDS.length
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
    const ny = (nr.getY(i) + nr.getY(i + 1) + nr.getY(i + 2)) / 3
    const s = y * 0.85 + (x + z) * 0.05 + noise3(x * 0.35, y * 0.5, z * 0.35) * 1.7, b = Math.floor(s)
    c.copy(ROCK_BEDS[((b % m) + m) % m]).lerp(ROCK_BEDS[(((b + 1) % m) + m) % m], smoothstep(0.72, 1, s - b))
    const wet = noise3(x * 0.5 + 9, y * 0.12, z * 0.5) // damp streaks run down the face
    if (wet > 0.6) c.multiplyScalar(1 - (wet - 0.6) * 1.1)
    if (green && ny > 0.4) c.lerp(noise3(x * 0.6, 3, z * 0.6) > 0.45 ? GRASS : MOSS, Math.min(0.8, (ny - 0.4) * 2.2)) // grass on the ledges
    else c.lerp(MOSS, Math.max(0, noise3(x * 0.7, y * 0.7, z * 0.7) - 0.55) * 1.3)
    if (ny < -0.3) c.lerp(DEEP, (-ny - 0.3) * 0.45)
    c.multiplyScalar(0.92 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.22)
    for (let f = 0; f < 3; f++) c.toArray(cols, (i + f) * 3)
  }
  n.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  if (!k.parts.has(rockMat)) k.parts.set(rockMat, [])
  k.parts.get(rockMat)!.push(n)
}
function cap(poly: P[], a: number) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(poly.map(([r, y]) => new THREE.Vector2(r, y))))
  const p = g.attributes.position, s = Math.sin(a), c = Math.cos(a)
  for (let i = 0; i < p.count; i++) { const r = p.getX(i), y = p.getY(i); p.setXYZ(i, r * s, y, r * c) }
  const back = g.clone()
  back.setIndex(Array.from(g.index!.array).reverse())
  g.computeVertexNormals()
  back.computeVertexNormals()
  return mergeGeometries([g, back])!
}
const P2 = (r: number, a: number): P => [r * Math.sin(a), r * Math.cos(a)]
/** chords of an arc of radius r from a0 to a1, each about `step` long */
function arc(r: number, a0: number, a1: number, step: number, f: (ax: number, az: number, bx: number, bz: number) => void) {
  const n = Math.max(1, Math.ceil((Math.abs(a1 - a0) * r) / step))
  for (let i = 0; i < n; i++) {
    const p = P2(r, a0 + ((a1 - a0) * i) / n), q = P2(r, a0 + ((a1 - a0) * (i + 1)) / n)
    f(p[0], p[1], q[0], q[1])
  }
}
/** a street lamp: stone foot, timber post, paper lamp under a little cap */
export function streetLamp(k: Kit, x: number, z: number) {
  const M = mats(), y = k.gy(x, z)
  k.box(M.stone, x, y - 0.12, z, 0.34, 0.24, 0.34)
  k.box(M.woodDark, x, y, z, 0.11, 1.5, 0.11)
  andon(k, x, y + 1.48, z, 0.52)
  k.box(M.roofEdge, x, y + 2.02, z, 0.44, 0.06, 0.44)
  k.solidCirc(x, z, 0.14, y - 0.2, y + 2.1)
}
/** a family home on its lot (front at local +z after ry): levelled site, house, door step, potted plants, a bed and a low fence */
function home(k: Kit, x: number, z: number, ry: number, o: Cottage, seed: number, yard = true) {
  site(k, x, z, ry, o.W / 2 + 0.3, o.D / 2 + 0.3)
  cottage(k, o)
  const door = o.door === 'doma' ? -0.42 : o.door === 'koshi' ? -0.6 : 0
  stepStone(k, door, o.D / 2 + 0.38, o.p, 0.8, 0.42)
  potted(k, o.W / 2 - 0.35, o.D / 2 + 0.45, 1, seed % 2 === 0)
  if (yard) {
    potted(k, -o.W / 2 + 0.35, o.D / 2 + 0.45, 0.85)
    k.bed(o.W / 2 - 0.85, o.D / 2 + 0.85, 0.5, 0.22)
    const fz = o.D / 2 + 1.2
    fence(k, [[-o.W / 2 - 0.2, fz], [door - 0.62, fz]], seed % 3 === 0 ? 'hedge' : 'bamboo', seed)
    fence(k, [[door + 0.62, fz], [o.W / 2 + 0.2, fz]], seed % 3 === 0 ? 'hedge' : 'bamboo', seed + 1)
  }
  k.pop()
}
/** a two-storey townhouse on its own footing */
function townhouse(k: Kit, x: number, z: number, ry: number, o: Machiya) {
  site(k, x, z, ry, o.W / 2 + 0.15, o.D / 2 + 0.15)
  footing(k, o.W, o.D, o.p)
  const top = machiya(k, o)
  k.solidBox(0, 0, o.W / 2 + 0.12, o.D / 2 + 0.12, -0.6, top)
  k.clearBox(0, 0, o.W / 2 + 0.5, o.D / 2 + 0.6)
  k.paintBox(0, 0.3, o.W / 2 + 0.4, o.D / 2 + 0.6, 'rgba(128,108,78,0.8)', 0, 8)
  k.pop()
  return top
}
/** a vermilion torii across local x at (x, z) */
export function torii(k: Kit, x: number, z: number, w: number, h: number, ry = 0) {
  const M = mats()
  k.push(x, k.gy(x, z), z, ry)
  for (const s of [-1, 1]) {
    k.cyl(M.lacquer, (s * w) / 2, -0.2, 0, 0.17, h + 0.2)
    k.box(M.dark, (s * w) / 2, -0.2, 0, 0.42, 0.45, 0.42)
    k.solidCirc((s * w) / 2, 0, 0.2, -0.5, h)
  }
  k.box(M.lacquer, 0, h * 0.78, 0, w + 0.5, 0.18, 0.22)
  k.box(M.lacquer, 0, h, 0, w + 1.2, 0.2, 0.34)
  k.box(M.dark, 0, h + 0.2, 0, w + 1.35, 0.12, 0.38)
  k.box(M.lacquerDark, 0, h * 0.84, 0.12, 0.5, 0.5, 0.04)
  k.pop()
}

const palette = () => {
  const M = mats()
  return { walls: [M.plaster, M.woodWarm, M.earthWall, M.woodAged, M.plaster], cloths: [M.cloth, M.clothRed, M.clothOchre, M.clothGreen], tiles: [M.roof, M.roofBrown, M.roofGreen] }
}

// =================================================================================================
// ISLAND 1 — THE GRAND VILLAGE (local x = u along the main avenue toward the bridge, z = v across it)
// =================================================================================================
function grandVillageBuild() {
  const k = new Kit(grandVillage), M = mats(), C = palette()
  const at = () => k.at(grandVillage.cx, 0, grandVillage.cz, GV.yaw)
  layPaths(k, grandVillage)
  // facing: local +z of a building turned toward (du, dv)
  const face = (du: number, dv: number) => Math.atan2(du, dv)
  const N = face(0, -1), S = face(0, 1), E = face(1, 0), Wf = face(-1, 0) // faces −v, +v, +u, −u

  // ---- the two pond bridges (they set their own frame)
  bridge(k, { kind: 'red', a: gvl(-6.4, 2.9), b: gvl(-6.4, 8.3), arch: 0.6, hw: 0.55, L: grandVillage })
  bridge(k, { kind: 'slab', a: gvl(6.4, -3.1), b: gvl(6.4, -8.1), arch: 0.16, hw: 0.5, L: grandVillage })
  at()

  // ---- main-street townhouses: two rows of three facing the main avenue (shops on the corners)
  const ups: Machiya['upper'][] = ['mushiko', 'slat', 'shoji']
  for (const sv of [1, -1]) for (let i = 0; i < 3; i++) {
    const u = sv * (3.6 + i * 3.15), seed = i + (sv > 0 ? 0 : 3)
    townhouse(k, u, sv * 4.1, sv > 0 ? N : S, {
      W: 3.0, D: 4.2, p: 0.3, H1: 2.45, H2: 1.6, roofH: 1.25,
      skin: [M.plaster, M.earthWall, M.woodAged][seed % 3], board: seed % 2 ? M.woodAged : M.charred, cloth: C.cloths[seed % 4], tiles: C.tiles[seed % 3],
      door: (i % 2 ? 1 : -1) as 1 | -1, upper: ups[seed % 3], shop: i !== 1,
    })
    if (i !== 1) {
      // a shop sign on a post at the shop's corner
      const x = u + 0.9, z = sv * 1.72, y = k.gy(x, z)
      k.box(M.woodDark, x, y, z, 0.08, 1.9, 0.08)
      kanban(k, x, y + 1.85, z + sv * 0.05, 0.7)
    }
  }
  // back gardens behind the townhouses: a hedge, a well, a shrub border
  for (const sv of [1, -1]) {
    for (const u of [3.4, 6.6, 9.8]) hedge(k, sv * u, k.gy(sv * u, sv * 8.9), sv * 8.9, 2.6, 0.75, 0.55, 0)
    well(k, sv * 6.6, sv * 7.5)
    k.bed(sv * 3.6, sv * 7.2, 0.7, 0.28)
    k.bed(sv * 9.8, sv * 7.2, 0.7, 0.28)
  }

  // ---- family homes: four along each of the north and south streets, two on each side of the avenue's east and west ends
  const roofs: Cottage['roof'][] = ['hip', 'board', 'thatch', 'hip', 'board', 'kura']
  const doors: Cottage['door'][] = ['koshi', 'doma', 'doma', 'koshi', 'koshi', 'kura']
  let seed = 0
  const fam = (u: number, v: number, ry: number, W: number, D: number) => {
    const i = seed++, roof = roofs[i % roofs.length]
    home(k, u, v, ry, { W, D, H: roof === 'kura' ? 2.5 : 2.2, p: 0.4, wall: roof === 'kura' ? M.plaster : C.walls[i % 5], band: roof === 'kura' ? M.roofEdge : i % 2 ? M.charred : undefined, roof, door: doors[i % doors.length], cloth: C.cloths[i % 4] }, 30 + i)
  }
  for (const sv of [1, -1]) for (const u of [-8.6, -3.6, 3.6, 8.6]) fam(sv * u, sv * 14.3, sv > 0 ? N : S, Math.abs(u) > 5 ? 4.0 : 3.7, 3.1)
  for (const sv of [1, -1]) {
    fam(17.2, sv * 5.2, Wf, 3.9, 3.0)
    fam(-17.2, sv * 5.2, E, 3.9, 3.0)
  }

  // ---- four walled residences, one in each corner block: a big hip-roofed house, its storehouse, a roofed gate
  for (const su of [1, -1]) for (const sv of [1, -1]) {
    const i = seed++
    home(k, su * 17.3, sv * 13.9, sv > 0 ? N : S, { W: 5.4, D: 3.8, H: 2.5, p: 0.55, wall: [M.plaster, M.woodWarm][i % 2], band: M.charred, roof: 'hip', door: 'koshi', cloth: C.cloths[i % 4] }, 40 + i, false)
    home(k, su * 14.7, sv * 17.4, su > 0 ? Wf : E, { W: 2.6, D: 2.2, H: 2.4, p: 0.42, wall: M.plaster, band: M.roofEdge, roof: 'kura', door: 'kura' }, 50 + i, false)
    // plaster garden walls along the two streets, broken by a roofed gate before the door
    const z = sv * 11.75, x = su * 13.75, gx = su * 17.3 + (sv > 0 ? 0.6 : -0.6)
    fence(k, [[su * 13.75, z], [gx - su * 1.0, z]], 'wall', 60 + i)
    fence(k, [[gx + su * 1.0, z], [su * 20.6, z]], 'wall', 61 + i)
    fence(k, [[x, z], [x, sv * 15.9]], 'wall', 62 + i)
    gate(k, gx, z, 1.6, true)
    kasuga(k, su * 15.4, sv * 16.0, 0.6)
    tsukubai(k, su * 18.2, sv * 16.8, 0)
    potted(k, su * 19.6, sv * 12.4, 1.1, true)
  }

  // ---- the central crossing: a great stone lantern ringed by low lanterns; corner lanterns of the ring streets
  kasuga(k, 0, 0, 1.25)
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    okiDoro(k, a * 1.15, b * 1.15, 0.8)
    kasuga(k, a * 11.3, b * 9.3, 0.7)
  }
  // street lamps along the avenues and streets, kerbs along the main avenue
  for (const u of [-17, -7, 7, 17]) for (const sv of [1, -1]) streetLamp(k, u, sv * 1.3)
  for (const v of [-13.5, -7, 7, 13.5]) for (const su of [1, -1]) streetLamp(k, su * 1.2, v)
  for (const u of [-6.2, 6.2, -17, 17]) for (const sv of [1, -1]) streetLamp(k, u, sv * 11.35)
  {
    const r = rng(1512)
    for (const sv of [1, -1]) for (let u = -20.6; u < 21.2; u += 0.68) {
      if (Math.abs(u) < 1.7 || Math.abs(Math.abs(u) - 12.5) < 1.25) continue
      k.box(r() < 0.25 ? M.stoneMoss : M.stone, u, k.gy(u, sv * 1.56) - 0.06, sv * 1.56, 0.62, 0.12, 0.2, 0, 0, (r() - 0.5) * 0.04)
    }
  }

  // ---- village entrance at the bridge: roofed gate over the avenue, sakura either side, a notice board
  k.push(21.6, 0, 0, Math.PI / 2)
  gate(k, 0, 0, 3.4, true)
  k.pop()
  for (const sv of [1, -1]) kasuga(k, 22.6, sv * 2.4, 0.85)
  {
    const x = 19.8, z = 2.3, y = k.gy(x, z)
    for (const s of [-1, 1]) k.box(M.woodDark, x + s * 0.55, y, z, 0.09, 1.7, 0.09)
    k.box(M.woodPale, x, y + 0.9, z, 1.3, 0.62, 0.05, Math.PI / 2 + 0.25)
    k.box(M.roofEdge, x, y + 1.62, z, 1.5, 0.06, 0.32, Math.PI / 2 + 0.25)
    k.solidBox(x, z, 0.75, 0.12, y, y + 1.8, Math.PI / 2 + 0.25)
  }

  // ---- north-west quarter-park round the village pond, south-east park round its twin
  for (const s of [1, -1]) {
    bench(k, -s * 9.3, s * 8.9, s > 0 ? 2.6 : -0.54, 1.3)
    bench(k, -s * 3.4, s * 9.1, s > 0 ? 3.4 : 0.26, 1.3, true)
    kasuga(k, -s * 10.1, s * 2.7, 0.7)
    kasuga(k, -s * 2.4, s * 2.3, 0.6)
    yukimi(k, -s * 8.6, s * 4.6, 0.8, s)
    for (const [u, v] of [[-9.4, 6.8], [-3.2, 6.4], [-5.0, 9.4], [-8.0, 9.3]] as const) k.bed(s * u, s * v, 0.6, 0.25, s * 0.4)
  }
  azumaya(k, 3.0, -5.8, Math.PI / 2, 2.3, 'pavilion')

  // ---- north pond garden, south lookout, west shrine
  bench(k, -2.7, 18.6, Math.PI / 2, 1.2)
  bench(k, 2.7, 18.6, -Math.PI / 2, 1.2)
  kasuga(k, 0, 21.0, 0.6)
  azumaya(k, 0, -18.6, 0, 2.6, 'pavilion')
  bench(k, -2.6, -17.6, Math.PI / 2, 1.1, true)
  bench(k, 2.6, -17.6, -Math.PI / 2, 1.1, true)
  {
    // a small hokora on a stone plinth closing the main avenue, a torii before it, a basin pool to one side
    const x = -22.8, z = 0, y = k.gy(x, z)
    k.push(x, y, z, E)
    k.box(M.stone, 0, -0.3, 0, 1.6, 0.8, 1.4)
    k.box(M.woodWarm, 0, 0.5, 0, 1.0, 0.9, 0.8)
    k.box(M.lacquer, 0, 0.5, 0.41, 0.8, 0.75, 0.02)
    gableRoof(k, M.roof, 0, 1.4, 0, 1.0, 0.8, 0.5, 0.32, 0.22)
    k.solidBox(0, 0, 0.85, 0.75, -0.5, 2.0)
    k.pop()
    torii(k, -20.4, 0, 2.6, 3.0, E)
    for (const sv of [1, -1]) kasuga(k, -21.6, sv * 1.6, 0.6)
    tsukubai(k, -19.6, -9.0, 0.4)
  }
  return k
}

// =================================================================================================
// ISLAND 2 — THE HOLLOW MOUNTAIN CITY (local: +z faces the open front, y from the park floor)
// =================================================================================================
const PF = hollow.topY + HOLLOW.floor
function hollowBuild() {
  const k = new Kit(hollow), M = mats(), C = palette()
  const { R0, W, H, gap, slot, lintel } = HOLLOW
  const rr = (n: number) => R0 + n * W // 8.5, 13.5, 18.5, 23.5
  const hh = (n: number) => n * H // 4.6 … 18.4
  const top = hollowOuter(hh(4)), B = -0.9, plazaR = hollowOuter(H)
  layPaths(k, hollow)
  const at = () => k.at(hollow.cx, PF, hollow.cz, HM.yaw)
  at()
  const inv = k.F.clone().invert(), v3 = new THREE.Vector3()
  const local = (x: number, z: number) => { v3.set(x, 0, z).applyMatrix4(inv); return v3 }
  const seg = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number) => k.solidSeg(ax, az, bx, bz, 0.1, y0, y1)
  const arcSeg = (r: number, a0: number, a1: number, y0: number, y1: number) => arc(r, a0, a1, 1.4, (ax, az, bx, bz) => seg(ax, az, bx, bz, y0, y1))
  const C0 = gap, C1 = TAU - gap

  // ---------- the rock: an inverted cone hollowed into stepped C-shaped terraces ----------
  const wall = (r: number, yTop: number, yBot: number, n: number): P[] => Array.from({ length: n + 1 }, (_, i) => [r, yTop + ((yBot - yTop) * i) / n])
  // the skin: one rugged lathe all the way round (the front closed over the stairs), broken only by the gate passage.
  // Buttresses and gullies wander round it and every ~2.3 m a stratum steps in, leaving a grassy ledge.
  const crag = (a: number, y: number) => {
    const ca = Math.cos(a) * 3.2, sa = Math.sin(a) * 3.2, n = fbm3(ca, y * 0.16, sa), g = fbm3(ca * 2.6, y * 0.05, sa * 2.6, 3)
    const band = (y + n * 2.8 + g * 1.4) / 2.6, bi = Math.floor(band)
    const ledge = smoothstep(0.5, 1, band - bi) * Math.min(1, Math.max(0, 0.25 + fbm3(ca * 1.7, bi * 1.3, sa * 1.7) * 1.8)) // strata come and go
    const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
    const fade = smoothstep(0.4, 4, y) * (1 - smoothstep(hh(4) - 2.2, hh(4), y)) * (1 - (1 - smoothstep(slot, slot + 0.14, off)) * (1 - smoothstep(lintel, lintel + 1.4, y)))
    return fade * Math.max(0, 0.55 + 0.9 * n + 1.6 * Math.max(0, g - 0.2) + 1.0 * ledge)
  }
  const nLow = 8, nHigh = 40, nSlot = 4
  const skinProf: P[] = [...steps(B, lintel, nLow), ...steps(lintel, hh(4), nHigh).slice(1)].map((y) => [hollowOuter(y), y])
  rockSkin(k, lathe(skinProf, [...steps(-slot, slot, nSlot), ...steps(slot, TAU - slot, 180).slice(1)], crag, (i, j) => i < nSlot && j < nLow))
  // inside the closed front: the skin's inner face, thin at the plaza and thickening to a rim at the crown
  const rin = (y: number) => hollowOuter(y) - (0.8 * (y - H)) / (hh(4) - H)
  const pit = (a: number, y: number) => -Math.sin((Math.PI * (y - H)) / (hh(4) - H)) * Math.cos((Math.PI * a) / (2 * gap)) * Math.max(0, 0.2 + fbm3(Math.cos(a) * 9, y * 0.35, Math.sin(a) * 9) * 0.9)
  rockSkin(k, lathe(steps(hh(4), H, 22).map((y) => [rin(y), y]), steps(-gap, gap, 36), pit), false)
  rockSkin(k, lathe([[top, hh(4)], [rin(hh(4)), hh(4)]], steps(-gap, gap, 36), () => 0))
  // the terrace back walls, scarred into the rock
  const scar = (seed: number) => (a: number, y: number) => {
    const e = smoothstep(C0, C0 + 0.12, a) * smoothstep(C1, C1 - 0.12, a), t = Math.sin(Math.PI * Math.min(1, Math.max(0, (y - Math.floor(y / H) * H) / H)))
    return e * Math.max(0, fbm3(Math.cos(a) * 4 + seed, y * 0.3, Math.sin(a) * 4) * 0.7 + 0.15) * (y < 0.05 ? 0 : t)
  }
  for (let n = 0; n < 4; n++) {
    rockSkin(k, lathe(wall(rr(n), hh(n + 1), n === 0 ? B : hh(n), 8), steps(C0, C1, 150), scar(n * 5)))
    k.add(n === 3 ? M.stoneMoss : M.paving, revolve([[n === 3 ? top : rr(n + 1), hh(n + 1)], [rr(n), hh(n + 1)]], C0, C1, 84), 0, 0, 0)
  }
  // the front plug under the gate plaza, with the gate passage through it
  for (const [p0, p1] of [[slot, gap], [-gap, -slot]]) {
    k.add(M.paving, revolve([[plazaR, H], [R0, H]], p0, p1, 6), 0, 0, 0)
    rockSkin(k, revolve(wall(R0, H, B, 5), p0, p1, 6, 0.2, 7))
  }
  k.add(M.paving, revolve([[plazaR, H], [R0, H]], -slot, slot, 6), 0, 0, 0)
  rockSkin(k, revolve([[R0, H], [R0, lintel], [hollowOuter(lintel), lintel]], -slot, slot, 6))
  const section: P[] = [[R0, B], [hollowOuter(B), B], [top, hh(4)], [rr(3), hh(4)], [rr(3), hh(3)], [rr(2), hh(3)], [rr(2), hh(2)], [rr(1), hh(2)], [rr(1), hh(1)], [R0, hh(1)]]
  for (const a of [gap, -gap]) rockSkin(k, cap(section, a))
  for (const a of [slot, -slot]) rockSkin(k, cap([[R0, B], [hollowOuter(B), B], [hollowOuter(lintel), lintel], [R0, lintel]], a))

  // ---------- walkable floors: the terraces and the gate plaza (one test in polar form) ----------
  k.surfs.push({ kind: 'stone', test: (x, z) => {
    const p = local(x, z), r = Math.hypot(p.x, p.z), a = Math.abs(Math.atan2(p.x, p.z))
    if (r >= 6.5 && r <= 8.9 && a >= 0.19 && a <= 0.44) return PF + H // the park stairs' top landings
    if (r < R0 || r > top) return null
    if (a < gap) return r <= plazaR ? PF + H : null
    return PF + Math.min(4, Math.floor((r - R0) / W) + 1) * H
  } })
  // walls and parapets
  arcSeg(R0, C0, C1, -2, H + 1)
  for (const m of [1, -1]) arcSeg(R0, m * 0.53, m * gap, -2, H + 1)
  arcSeg(R0, -slot, slot, lintel + 0.1, H + 1)
  for (let t = 1; t <= 3; t++) arcSeg(rr(t), C0, C1, hh(t) - 2, hh(t + 1) + 1)
  arcSeg(top - 0.3, C0, C1, hh(4) - 1, hh(4) + 1)
  arcSeg(plazaR - 0.25, -gap, gap, H - 1, H + 1)
  arcSeg(13.0, slot, TAU - slot, -2, 3)
  for (const m of [1, -1]) seg(m * R0 * Math.sin(slot), R0 * Math.cos(slot), m * 16.1 * Math.sin(slot), 16.1 * Math.cos(slot), -2, lintel)
  k.solidBox(0, (R0 + hollowOuter(lintel)) / 2, 2.9, (hollowOuter(lintel) - R0) / 2, lintel, H, 0, true, false) // the passage ceiling holds the camera down

  // ---------- stairs: two flights from the park up to the gate plaza; three flights in the opening, terrace to terrace ----------
  const FL = [
    { m: 1, t: 1, s0: 8.8, s1r: 10.0, s1: 16.9 },
    { m: -1, t: 2, s0: 13.8, s1r: 15.2, s1: 21.9 },
    { m: 1, t: 3, s0: 18.8, s1r: 20.2, s1: 28.8 },
  ] as const
  const sg = Math.sin(gap), cg = Math.cos(gap)
  for (const f of FL) {
    const { m, t, s0, s1r, s1 } = f, yb = hh(t), yt = hh(t + 1), L0 = s1r - s0, Lr = s1 - s0, Le = Lr + 1.5, hw = 0.82
    const run = Lr - L0, slopeA = Math.atan2(yt - yb, run), len = Math.hypot(run, yt - yb), yAt = (z: number) => yb + (yt - yb) * Math.min(1, Math.max(0, (z - L0) / run))
    k.push(m * (s0 * sg - 0.85 * cg), 0, s0 * cg + 0.85 * sg, m * gap) // local z out along the opening, x = +m toward the rock face
    // the landings reach over the terrace edge so nothing is left between them and the floor they serve
    k.flat('stairs', m * 0.25, L0 / 2, hw + 0.25, L0 / 2, yb)
    k.ramp('stairs', 0, hw, L0, yb, Lr, yt)
    k.flat('stairs', m * 0.25, Lr + 0.75, hw + 0.25, 0.75, yt)
    const n = Math.round((yt - yb) / 0.23)
    for (let i = 0; i < n; i++) k.box(M.woodWarm, 0, yb + ((i + 1) * (yt - yb)) / n - 0.07, L0 + ((i + 0.5) * run) / n, hw * 2, 0.07, run / n + 0.02)
    k.box(M.woodWarm, m * 0.1, yb - 0.1, L0 / 2, hw * 2 + 0.2, 0.1, L0)
    k.box(M.woodWarm, m * 0.1, yt - 0.1, Lr + 0.75, hw * 2 + 0.2, 0.1, 1.5)
    for (const sx of [-1, 1]) k.add(M.woodDark, BOX, sx * (hw + 0.05), (yb + yt) / 2 - 0.18, (L0 + Lr) / 2, 0, 0.1, 0.34, len, -slopeA)
    // handrails: the open side all the way (but the plaza flight's foot), the rock side only where it climbs
    const rail = (x: number, z0: number, z1: number) => {
      if (z1 - z0 < 0.1) return
      for (let z = z0; z <= z1 + 0.01; z += Math.max(0.6, (z1 - z0) / Math.max(1, Math.round((z1 - z0) / 1.1)))) k.box(M.woodDark, x, yAt(z) - 0.05, z, 0.07, 0.98, 0.07)
      k.add(M.woodDark, BOX, x, (yAt(z0) + yAt(z1)) / 2 + 0.95, (z0 + z1) / 2, 0, 0.06, 0.06, Math.hypot(z1 - z0, yAt(z1) - yAt(z0)), -Math.atan2(yAt(z1) - yAt(z0), z1 - z0))
    }
    const g0 = t === 1 ? L0 : 0
    rail(-m * (hw + 0.05), g0, L0)
    rail(-m * (hw + 0.05), L0, Lr)
    rail(-m * (hw + 0.05), Lr, Le)
    rail(m * (hw + 0.05), L0, Lr)
    k.solidSeg(-m * (hw + 0.08), g0, -m * (hw + 0.08), Le, 0.08, yb - 3, yt + 1)
    k.solidSeg(m * (hw + 0.08), L0, m * (hw + 0.08), Lr, 0.08, yb - 3, yt + 1)
    k.solidSeg(-hw, Le, hw, Le, 0.08, yt - 3, yt + 1)
    if (t > 1) k.solidSeg(-hw, 0, hw, 0, 0.08, yb - 3, yb + 1)
    // carried on posts down to the plaza, or on struts braced into the rock
    for (let z = L0 + 0.8; z < Lr; z += 1.7) {
      if (t === 1 && s0 + z < plazaR - 0.3) for (const sx of [-1, 1]) k.box(M.woodDark, sx * hw, yb, z, 0.14, yAt(z) - yb - 0.2, 0.14)
      else strut(k, M.woodDark, [m * 0.55, yAt(z) - 0.32, z], [m * 0.98, yAt(z) - 2.1, z - 1.1], 0.06)
    }
    hangLantern(k, -m * (hw + 0.25), yt + 0.85, Lr + 0.4)
    k.pop()
  }
  // the openings in the terrace ends where the flights land or leave, and the ends' rails
  const openings: Record<string, [number, number][]> = {}
  for (const f of FL) {
    if (f.t > 1) (openings[`${f.m}:${f.t}`] ??= []).push([f.s0, f.s1r])
    ;(openings[`${f.m}:${f.t + 1}`] ??= []).push([f.s1, f.s1 + 1.5])
  }
  for (const m of [1, -1]) for (const [t, a, b] of [[2, rr(1), rr(2)], [3, rr(2), rr(3)], [4, rr(3), top - 0.3]] as const) {
    const cuts = (openings[`${m}:${t}`] ?? []).slice().sort((p, q) => p[0] - q[0])
    let s = a
    const piece = (s0: number, s1: number, open: boolean) => {
      if (s1 - s0 < 0.05) return
      seg(m * s0 * sg, s0 * cg, m * s1 * sg, s1 * cg, H - 1, open ? hh(t) - 0.05 : hh(t) + 1)
      if (!open) railing(k, m * (s0 + 0.1) * sg + m * 0.12 * cg, (s0 + 0.1) * cg - 0.12 * sg, m * (s1 - 0.1) * sg + m * 0.12 * cg, (s1 - 0.1) * cg - 0.12 * sg, hh(t), 0.85, M.woodDark, false)
    }
    for (const [o0, o1] of cuts) { piece(s, o0, false); piece(o0, o1, true); s = o1 }
    piece(s, b, false)
  }

  // the park stairs: solid stone flights against the bowl wall, either side of the gate's inner mouth
  for (const m of [1, -1]) {
    // (centre pulled in off the wall so the flight is the standard 1.7 m between its rails)
    const A = P2(7.57, m * 1.35), Bp = P2(7.57, m * 0.42), len = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]), hw = 0.85
    k.push(A[0], 0, A[1], Math.atan2(Bp[0] - A[0], Bp[1] - A[1]))
    k.ramp('stairs', 0, hw, 0, 0, len, H)
    k.flat('stairs', 0, len + 0.5, hw, 0.5, H) // top landing in the flight's own frame: no gap at its inner corner
    const n = 20
    for (let i = 0; i < n; i++) k.box(i % 5 === 2 ? M.stoneMoss : M.stone, 0, -0.35, ((i + 0.5) * len) / n, hw * 2, 0.35 + ((i + 1) * H) / n, len / n + 0.02)
    for (const sx of [-1, 1]) {
      k.solidSeg(sx * (hw + 0.08), 0.55, sx * (hw + 0.08), len, 0.08, -2, H + 1)
      for (let i = 2; i <= n; i += 3) k.box(M.woodDark, sx * (hw + 0.05), ((i * H) / n) - 0.05, ((i - 0.5) * len) / n, 0.07, 0.95, 0.07)
      k.add(M.woodDark, BOX, sx * (hw + 0.05), H / 2 + 0.9, len / 2 + 0.2, 0, 0.06, 0.06, Math.hypot(len - 0.4, H), -Math.atan2(H, len - 0.4))
    }
    k.clearBox(0, len / 2, hw + 0.25, len / 2 + 0.3)
    k.pop()
    const [a0, a1] = m > 0 ? [0.19, 0.53] : [-0.53, -0.19]
    k.add(M.paving, revolve([[R0, H], [6.8, H]], a0, a1, 4), 0, 0, 0)
    k.add(M.stone, revolve([[6.8, H], [6.8, B]], a0, a1, 4), 0, 0, 0)
    for (const a of [a0, a1]) k.add(M.stone, cap([[6.8, B], [R0, B], [R0, H], [6.8, H]], a), 0, 0, 0)
    const l0 = m > 0 ? 0.19 : -0.4, l1 = m > 0 ? 0.4 : -0.19
    arcSeg(6.8, l0, l1, -2, H + 1)
    seg(m * 6.8 * Math.sin(0.19), 6.8 * Math.cos(0.19), m * R0 * Math.sin(0.19), R0 * Math.cos(0.19), -2, H + 1)
    arc(6.86, l0, l1, 2, (ax, az, bx, bz) => railing(k, ax, az, bx, bz, H, 0.85, M.woodDark, false))
  }

  // ---------- the monumental gate at the foot ----------
  k.push(0, 0, 16.05)
  {
    const g0 = Math.min(k.gy(-3, 0), k.gy(3, 0)) - 0.05
    for (const sx of [-1, 1]) {
      k.box(M.stone, sx * 2.85, g0 - 0.25, 0, 0.9, 0.5, 0.9)
      k.box(M.lacquerDark, sx * 2.85, g0, 0, 0.52, 3.45, 0.52)
      k.solidCirc(sx * 2.85, 0, 0.36, g0 - 0.3, g0 + 3.6)
      // a great door leaf standing open against the passage wall, studded in gold
      k.push(sx * 2.58, g0, -0.1, -sx * 1.45)
      k.box(M.woodAged, -sx * 1.25, 0.05, 0, 2.4, 3.0, 0.14)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) k.ball(M.gold, -sx * (0.45 + i * 0.8), 0.5 + j * 0.7, 0.09, 0.05, 0.05)
      k.solidBox(-sx * 1.25, 0, 1.25, 0.1, -0.2, 3.1)
      k.pop()
      kasuga(k, sx * 4.3, 1.9, 1.05)
      hangLantern(k, sx * 2.3, g0 + 2.45, 0.42)
    }
    k.solidBox(0, 0, 3.8, 0.45, g0 + 2.55, g0 + 5.4, 0, true, false) // the beams and roof stop the camera, not the walker
    k.box(M.woodDark, 0, g0 + 2.7, 0, 6.4, 0.28, 0.34)
    k.box(M.lacquerDark, 0, g0 + 3.25, 0, 7.2, 0.3, 0.52)
    k.box(M.dark, 0, g0 + 3.55, 0, 7.5, 0.1, 0.56)
    k.box(M.gold, 0, g0 + 1.86, 0.2, 1.46, 0.66, 0.04)
    k.box(M.lacquerDark, 0, g0 + 1.9, 0.22, 1.32, 0.56, 0.04)
    k.push(0, g0 + 3.62, 0.35)
    gableRoof(k, M.roof, 0, 0, 0, 7.4, 2.4, 1.2, 0.6, 0.35)
    k.pop()
    for (const sx of [-1, 1]) shachi(k, sx * 3.55, g0 + 4.95, 0.35, 0.9)
  }
  k.pop()
  for (const z of [10.2, 12.6, 15.0]) for (const sx of [-1, 1]) hangLantern(k, sx * (z * Math.sin(slot) - 0.35), lintel - 0.75, z)
  torii(k, 0, 18.9, 3.0, 3.4)
  for (const sx of [-1, 1]) kasuga(k, sx * 2.3, 17.4, 0.75)

  // ---------- the hidden park: fountain, lanterns, seats, beds ----------
  {
    const r = rng(1671)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU, [x, z] = P2(2.0, a)
      k.box(i % 4 ? M.stone : M.stoneMoss, x, -0.32, z, 0.4, 0.5 + r() * 0.04, 0.72, a + Math.PI / 2)
    }
    k.cyl(M.stone, 0, -0.9, 0, 0.36, 1.7)
    k.cyl(M.stone, 0, 0.8, 0, 0.75, 0.14)
    k.cyl(M.basinWater, 0, 0.9, 0, 0.66, 0.025)
    k.cyl(M.stone, 0, 0.9, 0, 0.2, 0.42)
    k.ball(M.stone, 0, 1.36, 0, 0.16, 0.12)
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (Math.PI / 2), [x, z] = P2(0.27, a); k.box(M.metal, x, 1.08, z, 0.08, 0.06, 0.12, a) }
    k.solidCirc(0, 0, 2.25, -1, 1.2)
    k.clearBox(0, 0, 2.4, 2.4)
    for (const a of [0.8, 2.35, -0.8, -2.35]) { const [x, z] = P2(4.95, a); kasuga(k, x, z, 0.62) }
    for (const a of [1.57, -1.57, 3.14]) { const [x, z] = P2(3.25, a); bench(k, x, z, a + Math.PI, 1.2, true) }
    yukimi(k, 1.5, 2.6, 0.7, 0.3)
    for (const a of [1.2, -1.2, 2.6, -2.6, 0.45, -0.45]) { const [x, z] = P2(5.4, a); k.bed(x, z, 0.65, 0.28, a) }
    // the spring on the first terrace that feeds the little fall at the back of the park
    k.box(M.stone, 0, H - 0.02, -10.9, 0.8, 0.14, 4.8)
    k.box(M.basinWater, 0, H + 0.09, -10.9, 0.44, 0.04, 4.7)
    k.box(M.bamboo, 0, H + 0.9, -13.25, 0.1, 0.1, 0.5)
    k.ground = () => PF + H
    tsukubai(k, 0.9, -12.9, 0)
    k.ground = undefined
  }

  // ---------- life on the terraces ----------
  type Spec = { psi: number; o: Cottage } | { psi: number; mo: Machiya }
  const terrace = (t: number, back: number, list: Spec[], lamps: number[], bushes: number[]) => {
    k.ground = () => PF + hh(t)
    for (const s of list) {
      const D = 'o' in s ? s.o.D : s.mo.D, rc = back - 0.2 - D / 2, [x, z] = P2(rc, s.psi), ry = s.psi + Math.PI
      if ('o' in s) home(k, x, z, ry, s.o, Math.round(s.psi * 10), false)
      else townhouse(k, x, z, ry, s.mo)
    }
    for (const a of lamps) { const [x, z] = P2(rr(t - 1) + 0.3, a); andon(k, x, hh(t), z, 0.62); k.solidCirc(x, z, 0.2, hh(t), hh(t) + 0.7) }
    for (const a of bushes) {
      const [x, z] = P2(back - 0.75, a)
      leafBall(k, x, hh(t) + 0.35, z, 0.55, 0.45)
      leafBall(k, x * 0.97, hh(t) + 0.25, z * 0.97, 0.38, 0.32)
      potted(k, ...P2(rr(t - 1) + 0.32, a + 0.04), 1.1, t % 2 === 0)
    }
    // the rail along the terrace's inner lip (a gap where the spring spills over on the first)
    arc(rr(t - 1) + 0.1, C0, C1, 2.1, (ax, az, bx, bz) => { if (t !== 1 || Math.hypot((ax + bx) / 2, (az + bz) / 2 + rr(0)) > 1.25) railing(k, ax, az, bx, bz, hh(t), 0.85, M.woodDark, false) })
  }
  const cot = (W: number, roof: Cottage['roof'], wall: THREE.Material, i: number, p = 0.3, H2 = 2.05, D = 2.4): Cottage => ({
    W, D, H: H2, p, wall: roof === 'kura' ? M.plaster : wall, band: roof === 'kura' ? M.roofEdge : i % 2 ? M.charred : M.woodAged, roof, door: roof === 'kura' ? 'kura' : i % 2 ? 'koshi' : 'doma', cloth: C.cloths[i % 4],
  })
  // first terrace: small homes built into the wall
  terrace(1, rr(1), [
    { psi: 1.0, o: cot(3.4, 'board', M.earthWall, 0) }, { psi: 1.5, o: cot(3.2, 'thatch', M.woodAged, 1) }, { psi: 2.0, o: cot(3.0, 'kura', M.plaster, 2) }, { psi: 2.55, o: cot(3.4, 'hip', M.woodWarm, 3) },
    { psi: -1.0, o: cot(3.4, 'hip', M.plaster, 4) }, { psi: -1.5, o: cot(3.2, 'board', M.woodWarm, 5) }, { psi: -2.0, o: cot(3.4, 'thatch', M.earthWall, 6) }, { psi: -2.55, o: cot(3.0, 'kura', M.plaster, 7) },
  ], [0.75, 1.25, 1.75, 2.28, 2.85, -0.75, -1.25, -1.75, -2.28, -2.85], [1.25, 1.75, 2.28, -1.25, -1.75, -2.28])
  // second terrace: two-storey townhouses with balconies, among hip-roofed homes
  const mo = (W: number, i: number, upper: Machiya['upper']): Machiya => ({ W, D: 2.5, p: 0.25, H1: 2.25, H2: 1.45, roofH: 0.95, skin: [M.plaster, M.earthWall, M.woodAged][i % 3], board: i % 2 ? M.charred : M.woodAged, cloth: C.cloths[i % 4], tiles: C.tiles[i % 3], door: (i % 2 ? 1 : -1) as 1 | -1, upper, shop: i % 3 === 0 })
  terrace(2, rr(2), [
    { psi: 1.0, mo: mo(3.2, 0, 'shoji') }, { psi: 1.38, o: cot(3.8, 'hip', M.woodWarm, 1, 0.35, 2.15, 2.4) }, { psi: 1.78, mo: mo(3.2, 2, 'shoji') }, { psi: 2.2, o: cot(3.6, 'board', M.plaster, 3, 0.35, 2.1, 2.4) }, { psi: 2.62, mo: mo(3.4, 4, 'mushiko') },
    { psi: -1.0, mo: mo(3.2, 5, 'shoji') }, { psi: -1.38, o: cot(3.8, 'hip', M.plaster, 6, 0.35, 2.15, 2.4) }, { psi: -1.78, mo: mo(3.2, 7, 'slat') }, { psi: -2.2, o: cot(3.6, 'thatch', M.woodAged, 8, 0.35, 2.0, 2.4) }, { psi: -2.62, mo: mo(3.4, 9, 'shoji') },
  ], [0.8, 1.58, 2.4, 2.95, -0.8, -1.58, -2.4, -2.95], [1.19, 2.0, 2.85, -1.19, -2.0, -2.85])
  // third terrace: raised homes on tall stone footings, a platform before each
  const raised = (W: number, roof: Cottage['roof'], wall: THREE.Material, i: number) => cot(W, roof, wall, i, 0.75, 2.1, 2.4)
  terrace(3, rr(3), [
    { psi: 0.95, o: raised(3.8, 'hip', M.woodWarm, 0) }, { psi: 1.33, o: raised(3.6, 'board', M.earthWall, 1) }, { psi: 1.72, o: raised(4.0, 'hip', M.plaster, 2) }, { psi: 2.12, o: raised(3.4, 'kura', M.plaster, 3) }, { psi: 2.55, o: raised(3.8, 'thatch', M.woodAged, 4) },
    { psi: -0.95, o: raised(3.8, 'board', M.plaster, 5) }, { psi: -1.33, o: raised(3.6, 'hip', M.woodWarm, 6) }, { psi: -1.72, o: raised(4.0, 'thatch', M.earthWall, 7) }, { psi: -2.12, o: raised(3.4, 'hip', M.woodAged, 8) }, { psi: -2.55, o: raised(3.8, 'kura', M.plaster, 9) },
  ], [0.72, 1.53, 2.33, 2.95, -0.72, -1.53, -2.33, -2.95], [1.14, 1.92, 2.8, -1.14, -1.92, -2.8])
  // the crown, open to the sky: tall townhouses and large residences round the summit pagoda
  const big = (i: number): Cottage => ({ W: 5.0, D: 3.4, H: 2.5, p: 0.5, wall: [M.plaster, M.woodWarm][i % 2], band: M.charred, roof: 'hip', door: 'koshi', cloth: C.cloths[i % 4] })
  const tall = (i: number): Machiya => ({ ...mo(3.4, i, i % 2 ? 'shoji' : 'mushiko'), D: 3.6, H1: 2.5, H2: 1.8, roofH: 1.3 })
  terrace(4, top - 1.2, [
    { psi: 0.88, mo: tall(0) }, { psi: 1.2, o: big(1) }, { psi: 1.55, mo: tall(2) }, { psi: 1.88, o: big(3) }, { psi: 2.25, mo: tall(4) },
    { psi: -0.88, mo: tall(5) }, { psi: -1.2, o: big(6) }, { psi: -1.55, mo: tall(7) }, { psi: -1.88, o: big(8) }, { psi: -2.25, mo: tall(9) },
  ], [0.72, 1.37, 2.05, 2.5, 2.9, -0.72, -1.37, -2.05, -2.5, -2.9], [1.39, 2.45, -1.39, -2.45])
  // the summit pagoda at the back of the crown, facing down into the bowl
  {
    const [x, z] = P2(27.0, Math.PI)
    k.push(x, hh(4), z, 0)
    footing(k, 4.0, 4.0, 0.45)
    let y = 0.45
    for (let i = 0; i < 3; i++) {
      const s = 3.2 - i * 0.55, hgt = i ? 1.35 : 1.8
      k.box(i ? M.woodWarm : M.plaster, 0, y, 0, s, hgt, s)
      for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(M.lacquerDark, (px * s) / 2, y, (pz * s) / 2, 0.16, hgt, 0.16)
      k.box(M.lacquer, 0, y + 0.1, s / 2 + 0.01, s * 0.4, hgt * 0.7, 0.04)
      y += hgt
      hipRoof(k, { hw: s / 2 + 0.85, hd: s / 2 + 0.85, h: 0.75, curve: 1.5, lift: 0.22, tile: 0.5 }, 0, y, 0, M.roof)
      y += 0.62
    }
    k.cyl(M.gold, 0, y, 0, 0.07, 1.6)
    for (let i = 0; i < 5; i++) k.cyl(M.gold, 0, y + 0.35 + i * 0.22, 0, 0.16, 0.05)
    k.solidBox(0, 0, 2.2, 2.2, -0.5, y + 1)
    k.glow(0, 1.2, 2.2, 1.0)
    k.pop()
    for (const sx of [-1, 1]) kasuga(k, x + sx * 3.2, z + 3.0, 0.8)
    torii(k, x, z + 2.8, 2.6, 3.0)
  }
  // crown parapet and the gate plaza's own parapet and lookout pavilion
  arc(top - 0.3, C0, C1, 1.6, (ax, az, bx, bz) => k.box(M.stone, (ax + bx) / 2, hh(4) - 0.05, (az + bz) / 2, 0.36, 0.72, Math.hypot(bx - ax, bz - az) + 0.05, Math.atan2(bx - ax, bz - az)))
  k.ground = () => PF + H
  arc(plazaR - 0.25, -gap, gap, 1.6, (ax, az, bx, bz) => k.box(M.stone, (ax + bx) / 2, H - 0.05, (az + bz) / 2, 0.36, 0.72, Math.hypot(bx - ax, bz - az) + 0.05, Math.atan2(bx - ax, bz - az)))
  arc(R0 + 0.1, -slot, slot, 1.2, (ax, az, bx, bz) => railing(k, ax, az, bx, bz, H, 0.85, M.woodDark, false))
  azumaya(k, 0, 12.7, 0, 2.8, 'pavilion')
  for (const sx of [-1, 1]) kasuga(k, sx * 2.8, 10.0, 0.7)
  k.ground = undefined

  // the outskirts: lanterns on the ring path, a bench by the pond
  for (const a of [1.0, 2.0, 2.9, -1.0, -2.0, -2.9]) { const [x, z] = P2(18.6, a); kasuga(k, x, z, 0.62) }
  bench(k, 8.0, -14.2, -0.6, 1.3, true)
  return k
}

// =================================================================================================
// VEGETATION & ROCKS (shared instanced systems)
// =================================================================================================
type Pl = [Level, (x: number, z: number) => V2]
const GVP: Pl = [grandVillage, gvl], HMP: Pl = [hollow, hml]
const tree = ([L, f]: Pl, kind: TreeKind, x: number, z: number, s = 1, y?: number) => ({ kind, L, x: f(x, z)[0], z: f(x, z)[1], s, rot: x * 1.3 + z, y })
const ring = (r: number, a: number): P => P2(r, a)
const ht = (t: number) => PF + t * HOLLOW.H
export const FR_TREES = [
  // Grand Village: the quarter-parks mirror each other; sakura at the gate; cedars behind the shrine; garden trees
  ...([1, -1] as const).flatMap((s) => [
    tree(GVP, 'blossom', -s * 10.0, s * 7.7, 0.95), tree(GVP, 'maple', -s * 2.8, s * 4.4, 0.8), tree(GVP, 'weeping', -s * 9.0, s * 3.4, 0.8),
    tree(GVP, 'mapleSmall', s * 6.1, s * 18.0, 0.75), tree(GVP, 'mapleSmall', -s * 6.1, s * 18.0, 0.7), tree(GVP, 'green', s * 10.4, s * 7.6, 0.72),
    tree(GVP, 'blossom', 21.0, s * 4.4, 0.85), tree(GVP, 'cedar', -22.6, s * 3.9, 0.9), tree(GVP, 'maple2', s * 20.4, s * 16.4, 0.75), tree(GVP, 'maple2', -s * 20.4, s * 16.4, 0.75),
  ]),
  tree(GVP, 'pine', -3.2, 20.0, 0.85), tree(GVP, 'blossom', 3.2, 20.0, 0.85), tree(GVP, 'blossom', -3.4, -19.8, 0.8), tree(GVP, 'pine2', 3.4, -19.8, 0.85),
  tree(GVP, 'green', -17.4, -9.2, 0.75), tree(GVP, 'green', 17.4, 9.2, 0.75),
  // Hollow Mountain: a dense little forest round the fountain, sakura and pines on the crown, maples at the terrace ends,
  // pines in the opening and small trees round the rim (the overhang leaves room only near the edge)
  ...[1.75, -1.75, 2.85, -2.85].map((a, i) => tree(HMP, (['green', 'blossom', 'weeping', 'maple'] as const)[i], ...ring(6.0, a), 0.74, PF)),
  ...[0.85, -0.85, 2.25, -2.25].map((a, i) => tree(HMP, (['mapleSmall', 'blossom', 'green', 'mapleSmall'] as const)[i], ...ring(2.95, a), 0.62, PF)),
  ...[1.02, -1.02, 1.7, -1.7, 2.08, -2.08, 2.6, -2.6].map((a, i) => tree(HMP, i % 3 === 2 ? 'pine2' : 'blossom', ...ring(27.6, a), 0.8, ht(4))),
  tree(HMP, 'mapleSmall', ...ring(20.6, 0.72), 0.65, ht(3)), tree(HMP, 'mapleSmall', ...ring(20.6, -0.72), 0.65, ht(3)),
  tree(HMP, 'pine', ...ring(20.0, 0.34), 0.95), tree(HMP, 'blossom', ...ring(20.4, -0.36), 0.9),
  ...[1.3, 2.1, 2.7, -1.3, -2.1, -2.7].map((a, i) => tree(HMP, (['green', 'maple2', 'pine2'] as const)[i % 3], ...ring(20.8, a), 0.7)),
]
const shrub = ([L, f]: Pl, x: number, z: number, s: number): [Level, number, number, number] => [L, ...f(x, z), s]
export const FR_SHRUBS: [Level, number, number, number][] = [
  ...([1, -1] as const).flatMap((s) => [shrub(GVP, -s * 4.6, s * 9.0, 0.42), shrub(GVP, -s * 10.6, s * 4.8, 0.45), shrub(GVP, s * 2.4, s * 8.0, 0.36), shrub(GVP, s * 12.0, s * 8.0, 0.4), shrub(GVP, -s * 15.4, s * 2.6, 0.4)]),
  ...[1.2, -1.2, 2.5, -2.5].map((a) => shrub(HMP, ...ring(3.0, a), 0.34)),
  ...[2.05, -2.05, 2.55, -2.55].map((a) => shrub(HMP, ...ring(6.9, a), 0.4)),
  ...[0.55, -0.55, 1.6, -1.6, 2.0, -2.4].map((a) => shrub(HMP, ...ring(15.0, a), 0.5)),
]
const grove = ([L, f]: Pl, x: number, z: number, r: number, n: number): [Level, number, number, number, number] => [L, ...f(x, z), r, n]
export const FR_GROVES: [Level, number, number, number, number][] = [
  grove(GVP, -21.6, 8.6, 1.6, 18), grove(GVP, 21.6, -8.6, 1.6, 18), grove(GVP, -23.4, -6.8, 1.3, 14),
  grove(HMP, ...ring(6.3, 2.32), 1.0, 14), grove(HMP, ...ring(6.3, -2.32), 1.0, 14), grove(HMP, ...ring(19.6, 1.65), 1.4, 16), grove(HMP, ...ring(19.6, -1.65), 1.4, 16),
]
const rock = ([L, f]: Pl, x: number, z: number, s: number, sy = 0.7) => ({ L, x: f(x, z)[0], z: f(x, z)[1], s, sy })
export const FR_ROCKS = [
  rock(GVP, -9.0, 6.6, 0.5, 0.6), rock(GVP, 9.0, -6.6, 0.5, 0.6), rock(GVP, -1.4, 18.2, 0.42, 0.55), rock(GVP, -20.0, -9.4, 0.45, 0.6), rock(GVP, 8.6, -2.6, 0.35, 0.5),
  rock(HMP, 1.2, -7.2, 0.45, 0.6), rock(HMP, -1.1, -7.0, 0.38, 0.55), rock(HMP, 11.5, -10.9, 0.6, 0.7), rock(HMP, 8.2, -10.4, 0.45, 0.6), rock(HMP, -6.0, 19.6, 0.7, 0.75), rock(HMP, 8.8, 18.2, 0.6, 0.7),
]

// ---------- assembly ----------
const out = (k: Kit, L: Level) => (addFeatures(k, L), {
  L, meshes: k.meshes(), solids: k.solids, surfs: k.surfs, clear: k.clear, paints: k.paints, glows: new Float32Array(k.glows), beds: k.beds,
})
let cached: ReturnType<typeof out>[] | undefined
export const frontierBuilds = () => (cached ??= [out(grandVillageBuild(), grandVillage), out(hollowBuild(), hollow)])
for (const L of [grandVillage, hollow]) groundBlocks.push({ L, fn: (x, z) => frontierBuilds().find((b) => b.L === L)!.clear.some((b) => inBox(b, x, z)) })
{
  // nothing grows inside the mountain's foot
  const c = Math.cos(HM.yaw), s = Math.sin(HM.yaw)
  groundBlocks.push({ L: hollow, fn: (x, z) => { const dx = x - hollow.cx, dz = z - hollow.cz, lx = dx * c - dz * s, lz = dx * s + dz * c, r = Math.hypot(lx, lz); return r > 8.2 && r < 13.4 && Math.abs(Math.atan2(lx, lz)) > HOLLOW.slot - 0.02 } })
}
