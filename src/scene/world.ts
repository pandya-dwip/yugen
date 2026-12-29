// Single source of truth for the island layout: shapes, heights and placements.
// Everything that sits on the ground asks heightAt() so props, water and terrain agree.
import { fbm2, fbm3, smoothstep } from '../lib/noise'

export type V2 = [number, number]

/** extents of polylines, see `awayFrom` */
const boxes = new WeakMap<V2[], [number, number, number, number, number]>()

/** per-level vegetation density and colour (each district has its own) */
export interface Veg {
  grass: number
  reeds: number
  flowers: number
  damp: number
  vines?: number
  /** grass hue shift */
  hue?: number
  /** bamboo height: base, random range */
  bamboo?: [number, number]
  /** ground texture tint (rgb multiplier) */
  tint?: [number, number, number]
  /** wildflower colours */
  palette?: string[]
  /** darker, greyer grass and creepers (1 = as elsewhere) */
  shade?: number
}

export interface Basin { pond: { x: number; z: number; r: number }; stream: V2[]; streamWidth: number; seed: number; y: number; depth: number; /** the runnel's end pours over an edge */ lip?: boolean }

export interface Level {
  name: 'upper' | 'lower' | 'village' | 'mansion' | 'dojo' | 'hamlet' | 'sanctuary' | 'spring' | 'greatTree' | 'mountain' | 'grandVillage' | 'hollow' | 'battle' | 'summit' | 'dragon'
  cx: number
  cz: number
  topY: number
  depth: number
  seed: number
  radius: (a: number) => number
  pond: { x: number; z: number; r: number }
  stream: V2[]
  streamWidth: number
  /** how far the stream bed is carved below the lawn (default 0.42) */
  streamDepth?: number
  /** half extent of the square that holds the whole level (scatter, ground texture) */
  span: number
  /** paths painted on the ground and kept free of grass; earth = packed-earth road, no flagstones */
  paths: { pts: V2[]; w: number; earth?: boolean }[]
  /** circles kept free of grass / random props */
  blockers: { x: number; z: number; r: number }[]
  rects: { x: number; z: number; hw: number; hd: number }[]
  veg: Veg
  /** hills and banks raised out of the open ground; they flatten themselves where a path crosses */
  mounds?: { x: number; z: number; r: number; h: number; sx?: number }[]
  /** ground levelled for a building: flat to r, easing back into the slope over `ease` metres; y above topY */
  pads?: { x: number; z: number; r: number; y: number; ease: number }[]
  /** a graded track cut along a slope: x, z, y above topY */
  trail?: [number, number, number][]
  /** small pools with a runnel, each at its own level (y above topY): where the mountain's falls rise and land */
  basins?: Basin[]
  /** sheer pits sunk for underground stairs: an oriented box (local u = dx·c + dz·s), d deep; masonry lines their edges */
  pits?: { x: number; z: number; hw: number; hd: number; c: number; s: number; d: number }[]
  /** a gentle dip (flower valley) carved into the lawn */
  bowl?: { x: number; z: number; r: number; d: number }
}

const TAU = Math.PI * 2

// ---------- shapes ----------
const upperRadius = (a: number) =>
  10.6 + 0.6 * Math.sin(2 * a + 0.5) + 0.45 * Math.sin(3 * a + 2) + 0.25 * Math.sin(5 * a + 1) + 0.12 * Math.sin(9 * a + 3)

const lowerRadius = (a: number) =>
  6.3 + 0.55 * Math.sin(2 * a + 1.2) + 0.35 * Math.sin(3 * a) + 0.2 * Math.sin(5 * a + 2) + 0.1 * Math.sin(8 * a + 1)

/** Radius of a level's rock wall at a given depth below the top: a sheer cliff, then a rounded, undercut belly. */
export const cliffOf = (L: Level) => ({ upper: 0.42, lower: 0.25, summit: 0.58, dragon: 0.5 } as Partial<Record<Level['name'], number>>)[L.name] ?? 0.34
export function bodyRadius(level: Level, a: number, depth: number) {
  const R = level.radius(a)
  const t = Math.min(1, depth / level.depth), cliff = cliffOf(level)
  if (t < cliff) return R * (1 - 0.14 * Math.pow(t / cliff, 1.6))
  const k = (t - cliff) / (1 - cliff)
  return R * 0.86 * Math.pow(1 - k, 0.92)
}

/** Displacement shared by the rock mesh and anything that wants to sit on it: buttresses, gullies and strata shelves. */
export function rockOffset(L: Level, a: number, d: number) {
  const v = d / L.depth, ca = Math.cos(a), sa = Math.sin(a), big = Math.min(1.6, L.span / 12)
  const n = fbm3(ca * 2.2 + L.seed, d * 0.33, sa * 2.2, 4)
  // vertical buttresses with gullies between them; they fade in below the turf so rims stay where they are
  const rib = 1 - Math.abs(fbm3(ca * 4.2 + L.seed * 1.7, d * 0.07, sa * 4.2, 2)) * 2.4
  // hard beds jut out as shelves, soft beds weather back
  const bed = d * 1.05 + n * 1.5 + fbm3(ca * 1.1, 3.3 + L.seed, sa * 1.1, 2) * 1.6, f = bed - Math.floor(bed)
  const shelf = smoothstep(0, 0.16, f) * (1 - smoothstep(0.42, 0.95, f)) - 0.4
  const fade = Math.min(1, d / 1.4)
  return n * (0.35 + 1.1 * v) + (rib * 0.42 * big + shelf * 0.46) * fade * (1 - v * 0.6)
}

/** Hanging spurs: how far the underside reaches below its plain profile at (x, z) — several uneven peaks, never one cone. */
const spurCache = new Map<Level, { x: number; z: number; r: number; h: number }[]>()
export function spurDrop(L: Level, x: number, z: number) {
  let list = spurCache.get(L)
  if (!list) {
    list = []
    const n = Math.round(3 + L.span * 0.3)
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + L.seed, q = Math.sqrt((i + 0.4) / n) * 0.74, R = L.radius(a), h = fbm3(i * 3.7, L.seed, 1.3, 2) * 0.5 + 0.5
      list.push({ x: L.cx + Math.cos(a) * R * q, z: L.cz + Math.sin(a) * R * q, r: R * (0.17 + 0.2 * h) + 0.8, h: L.depth * (0.1 + 0.52 * h * h) * (1.1 - q * 0.6) })
    }
    spurCache.set(L, list)
  }
  let d = 0
  for (const s of list) {
    const dx = x - s.x, dz = z - s.z, q = (Math.hypot(dx * 0.86, dz * 1.12) / s.r) * (1 + 0.42 * fbm2(x * 0.75 + s.r * 9, z * 0.75, 3))
    if (q < 1) d += s.h * Math.pow(1 - q * q, 1.7) * (1 - d / (d + s.h * 2.2))
  }
  return d * (1 + 0.28 * fbm2(x * 0.9 + L.seed, z * 0.9, 3))
}

/** Outer radius of a level's rock body `d` metres below its rim (what the mesh is built from). */
export const wallRadius = (L: Level, a: number, d: number) => bodyRadius(L, a, d) + rockOffset(L, a, d)

// ---------- the village terrace ----------
// A broad, egg-shaped land section joined to the upper island's east rim, 1.6 m lower.
// Layout is written in its own frame: u runs outward from the upper island, v across (+v toward the lower garden).
export const VPHI = -0.45
const VDIST = 24.5, VA = 17, VB = 12.6
export const VDIR: V2 = [Math.cos(VPHI), Math.sin(VPHI)]
const VN: V2 = [-VDIR[1], VDIR[0]]
const VC: V2 = [VDIR[0] * VDIST, VDIR[1] * VDIST]
/** village-local (u, v) → world (x, z) */
export const vl = (u: number, v: number): V2 => [VC[0] + u * VDIR[0] + v * VN[0], VC[1] + u * VDIR[1] + v * VN[1]]
/** world yaw (three.js rotation-y) of a village-local direction: 0 = facing +v */
export const vYaw = (du: number, dv: number) => Math.atan2(du * VDIR[0] + dv * VN[0], du * VDIR[1] + dv * VN[1])
const villageRadius = (a: number) => {
  const t = a - VPHI, c = Math.cos(t), s = Math.sin(t)
  return ((VA * VB) / Math.hypot(VB * c, VA * s)) * (1 + 0.035 * Math.sin(3 * a + 1) + 0.025 * Math.sin(5 * a + 2) + 0.012 * Math.sin(9 * a + 0.5))
}
const VILLAGE_TOP = -1.6
/** stair landing on the upper lawn, just inside the rim where the village stairs leave it */
const VSTAIR_R0 = upperRadius(VPHI) - 0.7
const VSTAIR_TOP: V2 = [VDIR[0] * VSTAIR_R0, VDIR[1] * VSTAIR_R0]

// ---------- water geometry ----------
const WATERFALL_ANGLE = Math.atan2(10, 2.75)
const upperEdge: V2 = [Math.cos(WATERFALL_ANGLE) * upperRadius(WATERFALL_ANGLE), Math.sin(WATERFALL_ANGLE) * upperRadius(WATERFALL_ANGLE)]

export const upper: Level = {
  name: 'upper',
  cx: 0,
  cz: 0,
  topY: 0,
  depth: 17,
  seed: 11,
  span: 11.5,
  radius: upperRadius,
  pond: { x: 1.9, z: 3.7, r: 2.35 },
  stream: [[2.2, 5.4], [2.85, 7.3], upperEdge],
  streamWidth: 0.75,
  paths: [
    { pts: [[-3.2, -0.4], [-2.6, 1.8], [-1.1, 4.6], [0.2, 6.6], [1.1, 7.55]], w: 0.55 },
    { pts: [[4.5, 7.6], [6.4, 6.6], [8.2, 4.6], [9.4, 3.2], [10.7, 2.7]], w: 0.5 },
    { pts: [[-0.6, -0.8], [1.6, -0.2], [3.7, -1.4]], w: 0.4 },
    // past the torii, along the east rim to the village stairs
    { pts: [[10.1, 2.95], [10.25, 0.6], [9.85, -1.9], [VSTAIR_TOP[0], VSTAIR_TOP[1]]], w: 0.45 },
  ],
  blockers: [
    { x: 4.6, z: -2.2, r: 0.9 }, // sakura trunk
    { x: 9.2, z: 3.5, r: 1.3 }, // torii
    { x: 1.1, z: -6.9, r: 2.0 }, // zen gravel
    { x: VSTAIR_TOP[0], z: VSTAIR_TOP[1], r: 1.1 }, // village stair landing
  ],
  rects: [{ x: -3.2, z: -3.7, hw: 4.0, hd: 3.2 }], // house + veranda
  veg: { grass: 8500, reeds: 420, flowers: 1400, damp: 80, vines: 110 },
}

export const WATER_Y_UPPER = upper.topY - 0.12

// Waterfall: ballistic arc from the upper stream lip down to the lower pool.
export const waterfall = (() => {
  const [ex, ez] = upperEdge
  const [mx, mz] = upper.stream[1]
  const dl = Math.hypot(ex - mx, ez - mz)
  const dir: V2 = [(ex - mx) / dl, (ez - mz) / dl]
  return { start: [ex, WATER_Y_UPPER, ez] as [number, number, number], dir, speed: 1.6 }
})()

const LOWER_TOP = -6.6
const fallTime = Math.sqrt((2 * (WATER_Y_UPPER - (LOWER_TOP - 0.12))) / 9.8)
const landing: V2 = [
  waterfall.start[0] + waterfall.dir[0] * waterfall.speed * fallTime,
  waterfall.start[2] + waterfall.dir[1] * waterfall.speed * fallTime,
]
export const WATERFALL_TIME = fallTime

const LOWER_CX = 2.4, LOWER_CZ = 11.6
const TRICKLE_ANGLE = 0.12
const lowerEdge: V2 = [LOWER_CX + Math.cos(TRICKLE_ANGLE) * lowerRadius(TRICKLE_ANGLE), LOWER_CZ + Math.sin(TRICKLE_ANGLE) * lowerRadius(TRICKLE_ANGLE)]

// Stone stairs descending along the cliff from the torii to the lower garden.
export const STAIRS = { a0: 0.24, a1: 0.98, steps: 30 }
/** the cliff stairs' rope rail stands this far out from the step centre line (steps run from the cliff to just inside it) */
export const STAIR_RAIL = 1.55

export const lower: Level = {
  name: 'lower',
  cx: LOWER_CX,
  cz: LOWER_CZ,
  topY: LOWER_TOP,
  depth: 7.5,
  seed: 23,
  span: 11.5,
  radius: lowerRadius,
  pond: { x: landing[0], z: landing[1] + 0.25, r: 1.75 },
  stream: [[landing[0] + 1.2, landing[1] + 0.6], [5.6, 13.1], lowerEdge],
  streamWidth: 0.5,
  paths: [
    { pts: [[5.6, 8.3], [6.0, 10.2], [5.3, 12.0], [4.7, 13.0], [3.0, 14.4], [1.2, 14.6]], w: 0.4 },
  ],
  blockers: [
    { x: 1.25, z: 12.2, r: 0.7 }, // tsukubai
  ],
  rects: [
    { x: -0.7, z: 14.3, hw: 1.9, hd: 1.7 }, // hut
    { x: 3.9, z: 16.2, hw: 1.6, hd: 1.3 }, // vegetable beds
  ],
  veg: { grass: 2600, reeds: 200, flowers: 700, damp: 170, vines: 60, bamboo: [0.55, 0.2] },
}

export const WATER_Y_LOWER = lower.topY - 0.12

// river: born under the upper cliff (a cascade spills onto it), widens into a pool, falls off the far rim
const riverEnd = (() => {
  const [x, z] = vl(17, -2.6), a = Math.atan2(z - VC[1], x - VC[0]), R = villageRadius(a)
  return [VC[0] + Math.cos(a) * R, VC[1] + Math.sin(a) * R] as V2
})()
export const village: Level = {
  name: 'village',
  cx: VC[0],
  cz: VC[1],
  topY: VILLAGE_TOP,
  depth: 12,
  seed: 37,
  span: 18,
  radius: villageRadius,
  pond: { x: vl(-0.5, -1.0)[0], z: vl(-0.5, -1.0)[1], r: 2.7 },
  stream: [vl(-15.8, -3.0), vl(-11.5, -3.3), vl(-8.0, -2.4), vl(-4.8, -1.4), vl(-0.5, -1.0), vl(3.4, -0.4), vl(6.8, 0.7), vl(10.2, -0.2), vl(13.2, -1.7), riverEnd],
  streamWidth: 1.25,
  streamDepth: 0.85,
  paths: [
    // main road along the south bank, from the stairs to the far terrace houses
    { pts: [vl(-10.6, 0.1), vl(-8.4, 1.5), vl(-5.5, 2.6), vl(-2.5, 3.0), vl(0.5, 3.2), vl(3.5, 3.7), vl(6.8, 3.6), vl(9.8, 2.9), vl(12.8, 1.8)], w: 0.75, earth: true },
    // north lane linking the three bridges
    { pts: [vl(-7.65, -4.7), vl(-5.0, -5.1), vl(-2.0, -5.4), vl(0.2, -5.4), vl(3.2, -5.0), vl(5.6, -3.6), vl(7.2, -2.2), vl(9.4, -2.9), vl(11.9, -3.3)], w: 0.6, earth: true },
    { pts: [vl(-7.95, 1.1), vl(-7.95, -0.2)], w: 0.45, earth: true },
  ],
  blockers: [],
  rects: [],
  veg: { grass: 11000, reeds: 700, flowers: 1700, damp: 160, vines: 150, bamboo: [0.6, 0.3] },
}
export const WATER_Y_VILLAGE = village.topY - 0.12
export const waterY = (L: Level) => L.topY - 0.12
// ======================= the archipelago (Milestone 5) =======================
// Five landmasses around the old sanctuary — the mansion estate west, the training grounds north, the hamlet
// south, the scenic sanctuary (with its spring crag) south-west. Each is laid out in its own axis-aligned frame
// (offsets from its centre). Bridge end points are fixed here so paths, collision and geometry agree.
const superR = (a: number, A: number, B: number, n: number) => Math.pow(Math.pow(Math.abs(Math.cos(a)) / A, n) + Math.pow(Math.abs(Math.sin(a)) / B, n), -1 / n)
const frame = (c: V2) => (x: number, z: number): V2 => [c[0] + x, c[1] + z]
const veg = (grass: number, reeds: number, flowers: number, damp: number, more: Partial<Level['veg']> = {}) => ({ grass, reeds, flowers, damp, ...more })
/** point `inset` metres inside a level's rim at angle a */
export const rimPoint = (L: Level, a: number, inset = 0): V2 => {
  const R = L.radius(a) - inset
  return [L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R]
}
/** walking from `from` straight toward the centre of L: the point `inset` metres inside its rim */
export function inward(L: Level, from: V2, inset: number): V2 {
  const dx = L.cx - from[0], dz = L.cz - from[1], len = Math.hypot(dx, dz)
  let lo = 0, hi = len
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2, x = from[0] + (dx / len) * m, z = from[1] + (dz / len) * m
    if (Math.hypot(x - L.cx, z - L.cz) > L.radius(Math.atan2(z - L.cz, x - L.cx)) - inset) lo = m
    else hi = m
  }
  return [from[0] + (dx / len) * hi, from[1] + (dz / len) * hi]
}
const level = (o: Omit<Level, 'blockers' | 'rects' | 'paths'> & { paths?: Level['paths'] }): Level => ({ paths: [], blockers: [], rects: [], ...o })

/** the C-shaped mansion estate: main hall on the west, wings north and south, the court opening east */
export const ml = frame([-34.5, 1.5])
export const mansion = level({
  name: 'mansion', cx: ml(0, 0)[0], cz: ml(0, 0)[1], topY: -0.8, depth: 14, seed: 53, span: 18.5,
  radius: (a) => superR(a, 17, 15.5, 3.2) * (1 + 0.025 * Math.sin(3 * a + 0.7) + 0.02 * Math.sin(5 * a + 2.1) + 0.01 * Math.sin(11 * a)),
  pond: { x: ml(1.2, -0.6)[0], z: ml(1.2, -0.6)[1], r: 2.3 },
  stream: [ml(-4.4, -6.2), ml(-3.0, -4.6), ml(-1.5, -2.6), ml(-0.4, -1.6)],
  streamWidth: 0.42,
  streamDepth: 0.55,
  bowl: { x: ml(1.2, -0.4)[0], z: ml(1.2, -0.4)[1], r: 7, d: 0.35 },
  veg: veg(7500, 240, 2600, 70, { hue: 0.012, vines: 150, tint: [0.98, 1.05, 0.95], palette: ['#f6b7cc', '#fff6ee', '#e88aa9', '#c9b3f0', '#ffd8e4'] }),
})

/** the samurai training grounds: a faceted plateau, a little higher than the sanctuary */
export const dl = frame([-1, -28])
const hexR = (a: number) => {
  const h = Math.PI / 3, f = ((((a + 0.25) % h) + h) % h) - h / 2
  return 0.6 / Math.cos(f) + 0.4
}
export const dojo = level({
  name: 'dojo', cx: dl(0, 0)[0], cz: dl(0, 0)[1], topY: 0.8, depth: 12, seed: 61, span: 12.6,
  radius: (a) => 10.6 * hexR(a) * (1 + 0.03 * Math.sin(2 * a + 1) + 0.02 * Math.sin(5 * a + 0.5)),
  pond: { x: dl(7.3, 0.5)[0], z: dl(7.3, 0.5)[1], r: 1.0 },
  stream: [],
  streamWidth: 0.5,
  veg: veg(4000, 50, 260, 30, { hue: -0.03, vines: 110, tint: [1.07, 1.02, 0.84], bamboo: [0.85, 0.45], palette: ['#fff6e6', '#f4c2d2', '#ffe08a'] }),
})

/** the hamlet: a soft, irregular island well below the sanctuary */
export const hl = frame([5, 31])
const HAMLET_TOP = -4.0
const hamletRadius = (a: number) => 9.4 + 0.9 * Math.sin(2 * a + 2.2) + 0.6 * Math.sin(3 * a + 0.5) + 0.3 * Math.sin(5 * a + 1.6) + 0.12 * Math.sin(9 * a)
const hamletEnd = (() => {
  const a = Math.atan2(7.6, 2.3)
  return [hl(0, 0)[0] + Math.cos(a) * hamletRadius(a), hl(0, 0)[1] + Math.sin(a) * hamletRadius(a)] as V2
})()
export const hamlet = level({
  name: 'hamlet', cx: hl(0, 0)[0], cz: hl(0, 0)[1], topY: HAMLET_TOP, depth: 9, seed: 71, span: 12,
  radius: hamletRadius,
  pond: { x: hl(0.6, 1.6)[0], z: hl(0.6, 1.6)[1], r: 1.45 },
  stream: [hl(1.6, 2.6), hl(2.3, 4.6), hl(2.2, 6.6), hamletEnd],
  streamWidth: 0.5,
  streamDepth: 0.5,
  veg: veg(4600, 300, 1300, 120, { hue: 0.004, vines: 110, palette: ['#ffd75e', '#ff9b6b', '#fff6e8', '#f4a3bd', '#b9d36a'] }),
})

/** the spring crag: a small high islet on the sanctuary's south-west shoulder, feeding its waterfall */
export const spl = frame([-27.6, 37.5])
export const spring = level({
  name: 'spring', cx: spl(0, 0)[0], cz: spl(0, 0)[1], topY: 2.6, depth: 10, seed: 97, span: 5.6,
  radius: (a) => 4.3 + 0.35 * Math.sin(2 * a + 1) + 0.25 * Math.sin(3 * a + 2) + 0.1 * Math.sin(7 * a),
  pond: { x: spl(-0.8, 0.1)[0], z: spl(-0.8, 0.1)[1], r: 0.85 },
  stream: [],
  streamWidth: 0.42,
  veg: veg(850, 40, 220, 70, { hue: 0.035, vines: 90 }),
})
spring.stream = [spl(0.0, -0.3), spl(1.7, -0.9), rimPoint(spring, -0.42)]
/** the spring's fall: ballistic arc from the crag's lip into the sanctuary pond */
export const SPRING_FALL = (() => {
  const [ex, ez] = spring.stream[2], [mx, mz] = spring.stream[1], l = Math.hypot(ex - mx, ez - mz)
  const dir: V2 = [(ex - mx) / l, (ez - mz) / l]
  const time = Math.sqrt((2 * (spring.topY - -2.0)) / 9.8), speed = 1.6
  return { start: [ex, spring.topY - 0.12, ez] as [number, number, number], dir, speed, time, land: [ex + dir[0] * speed * time, ez + dir[1] * speed * time] as V2 }
})()

/** the scenic sanctuary: a long teardrop stretching toward its crag */
export const sl = frame([-22, 32.5])
const sanctRadius = (a: number) => 10 + 1.6 * Math.cos(a - 2.4) + 0.7 * Math.sin(2 * a + 0.9) + 0.4 * Math.sin(3 * a + 0.2) + 0.2 * Math.sin(7 * a + 1)
const SPOND: V2 = [SPRING_FALL.land[0] + SPRING_FALL.dir[0] * 0.35, SPRING_FALL.land[1] + SPRING_FALL.dir[1] * 0.35]
export const sanctuary = level({
  name: 'sanctuary', cx: sl(0, 0)[0], cz: sl(0, 0)[1], topY: -2.0, depth: 14, seed: 83, span: 13.6,
  radius: sanctRadius,
  pond: { x: SPOND[0], z: SPOND[1], r: 2.1 },
  stream: [],
  streamWidth: 0.6,
  streamDepth: 0.6,
  bowl: { x: SPOND[0], z: SPOND[1], r: 6.5, d: 0.3 },
  veg: veg(6000, 420, 2400, 320, { hue: 0.03, vines: 230, tint: [0.93, 1.03, 1.0], bamboo: [0.8, 0.45], palette: ['#fffaf0', '#b9a3f0', '#9fd3ff', '#f4a3bd', '#e3f0ff'] }),
})
{
  const a = Math.atan2(5.9, 6.4)
  sanctuary.stream = [sl(1.8, 3.6), sl(3.0, 4.6), sl(4.6, 5.4), sl(6.4, 5.9), [sl(0, 0)[0] + Math.cos(a) * sanctRadius(a), sl(0, 0)[1] + Math.sin(a) * sanctRadius(a)]]
}

export const LEVELS = [upper, lower, village, mansion, dojo, hamlet, spring, sanctuary]

/** Bridges between islands: deck end points (each ~1.3 m inside its rim) and the two levels. */
export interface Link { a: V2; b: V2; La: Level; Lb: Level }
const link = (La: Level, a: V2, Lb: Level, b?: V2): Link => ({ La, a, Lb, b: b ?? inward(Lb, a, 1.3) })

// ======================= World Expansion: Great Tree Village & Mountain River Village =======================
/** Island 1: The Great Tree Village — broad mossy forest island crowned by 5 colossal ancient trees. */
export const gtl = frame([55, 16])
const gtRadius = (a: number) =>
  19.2 + 1.1 * Math.sin(2 * a + 0.4) + 0.75 * Math.sin(3 * a + 1.8) + 0.35 * Math.sin(5 * a + 0.9) + 0.14 * Math.sin(9 * a + 1.2)
const gtOut = (() => {
  const a = 0.85
  return [gtl(0, 0)[0] + Math.cos(a) * gtRadius(a), gtl(0, 0)[1] + Math.sin(a) * gtRadius(a)] as V2
})()
export const greatTree = level({
  name: 'greatTree', cx: gtl(0, 0)[0], cz: gtl(0, 0)[1], topY: -1.2, depth: 16, seed: 109, span: 22.5,
  radius: gtRadius,
  pond: { x: gtl(1.4, 5.2)[0], z: gtl(1.4, 5.2)[1], r: 2.6 },
  stream: [gtl(3.1, 6.8), gtl(6.2, 9.8), gtl(9.6, 12.6), gtOut],
  streamWidth: 0.6,
  streamDepth: 0.55,
  bowl: { x: gtl(1.2, 5.0)[0], z: gtl(1.2, 5.0)[1], r: 7.5, d: 0.32 },
  veg: veg(13000, 320, 1600, 220, { hue: 0.025, vines: 220, tint: [0.9, 1.04, 0.9], bamboo: [0.95, 0.55], palette: ['#fffaf0', '#b8e89e', '#ffe694', '#f6b8cc', '#a9d9ff'] }),
})

/** Island 2: The Great Mountain River Village — largest island, towering mountain amphitheater & central river. */
export const mnl = frame([-48, -48])
const mtnRadius = (a: number) =>
  superR(a, 29, 25.5, 2.8) * (1 + 0.04 * Math.sin(3 * a + 1.1) + 0.03 * Math.sin(5 * a + 2.2) + 0.015 * Math.sin(7 * a + 0.6))
const mtnOut = (() => {
  const a = Math.atan2(20.5, 9.8)
  return [mnl(0, 0)[0] + Math.cos(a) * mtnRadius(a), mnl(0, 0)[1] + Math.sin(a) * mtnRadius(a)] as V2
})()
export const mountain = level({
  name: 'mountain', cx: mnl(0, 0)[0], cz: mnl(0, 0)[1], topY: -0.2, depth: 22, seed: 131, span: 31.5,
  radius: mtnRadius,
  pond: { x: mnl(-5.0, -8.5)[0], z: mnl(-5.0, -8.5)[1], r: 3.1 }, // deep waterfall plunge pool
  stream: [mnl(-5.0, -8.5), mnl(-2.6, -4.0), mnl(-1.9, -1.1), mnl(-0.3, 1.7), mnl(1.8, 4.4), mnl(2.6, 7.7), mnl(3.3, 10.7), mnl(5.3, 13.3), mnl(7.9, 16.2), mnl(8.4, 18.8), mtnOut],
  streamWidth: 2.05,
  streamDepth: 1.15,
  veg: veg(18000, 420, 2200, 260, { hue: 0.008, vines: 260, tint: [0.97, 1.03, 0.96], bamboo: [0.85, 0.5], palette: ['#f8c0d2', '#fff8f2', '#e99ab4', '#ffd876', '#b8d69a'] }),
})

/** Mountain waterfall system: huge main cascade + 2 flanking cliffside cascades + rim outflow. */
export const MOUNTAIN_FALLS = (() => {
  const baseY = mountain.topY - 0.12
  const mk = (sx: number, sz: number, sy: number, ex: number, ez: number, w0: number, w1: number, speed = 2.0) => {
    const dx = ex - sx, dz = ez - sz, len = Math.hypot(dx, dz)
    const dir: V2 = [dx / len, dz / len]
    const time = Math.sqrt(Math.max(0.05, (2 * (sy - baseY)) / 9.8))
    return { start: [sx, sy, sz] as [number, number, number], dir, speed, time, w0, w1, land: [sx + dir[0] * speed * time, sz + dir[1] * speed * time] as V2 }
  }
  const mainStart = mnl(-8.4, -12.6)
  const mainEnd = mnl(-4.8, -8.2)
  const westStart = mnl(-15.0, -2.6)
  const westEnd = mnl(-9.6, -1.5)
  const eastStart = mnl(3.2, -12.4)
  const eastEnd = mnl(1.2, -8.2)
  return {
    main: mk(mainStart[0], mainStart[1], mountain.topY + 11.95, mainEnd[0], mainEnd[1], 2.5, 3.4, 2.25),
    west: mk(westStart[0], westStart[1], mountain.topY + 7.5, westEnd[0], westEnd[1], 0.85, 1.4, 1.7),
    east: mk(eastStart[0], eastStart[1], mountain.topY + 6.5, eastEnd[0], eastEnd[1], 0.8, 1.25, 1.6),
    headPond: { x: mnl(-8.8, -15.2)[0], y: mountain.topY + 11.92, z: mnl(-8.8, -15.2)[1], r: 2.1 },
  }
})()

{
  const F = MOUNTAIN_FALLS, back = (f: typeof F.west, d: number): V2 => [f.start[0] - f.dir[0] * d, f.start[2] - f.dir[1] * d]
  const spring = (f: typeof F.west, seed: number): Basin => ({ pond: { x: back(f, 1.5)[0], z: back(f, 1.5)[1], r: 0.95 }, stream: [back(f, 1.5), [f.start[0], f.start[2]]], streamWidth: f.w0 * 0.62, seed, y: f.start[1] - mountain.topY, depth: 0.4, lip: true })
  mountain.basins = [
    { pond: F.headPond, stream: [[F.headPond.x, F.headPond.z], [F.main.start[0], F.main.start[2]]], streamWidth: 1.3, seed: 3, y: 11.92, depth: 0.6, lip: true },
    spring(F.west, 5), spring(F.east, 9),
    { pond: { x: F.west.land[0], z: F.west.land[1], r: 1.25 }, stream: [F.west.land, [F.west.land[0] + 0.6, F.west.land[1] + 0.5]], streamWidth: 0.7, seed: 11, y: -0.12, depth: 0.5 },
    // the east cascade runs on into the plunge pool
    { pond: { x: F.east.land[0], z: F.east.land[1], r: 1.15 }, stream: [F.east.land, mnl(0.4, -9.9), mnl(-1.4, -9.6), mnl(-3.4, -8.9)], streamWidth: 0.6, seed: 13, y: -0.12, depth: 0.5 },
  ]
}

// ======================= The Grand Village (south-west) & The Hollow Mountain City (north-east) =======================
/** a frame turned so local u runs along `dir` and v 90° to its left; `yaw` is the matching Kit yaw (local x = u, z = v) */
const turned = (c: V2, dir: V2) => {
  const l = Math.hypot(dir[0], dir[1]), U: V2 = [dir[0] / l, dir[1] / l]
  return { f: (u: number, v: number): V2 => [c[0] + u * U[0] - v * U[1], c[1] + u * U[1] + v * U[0]], yaw: Math.atan2(-U[1], U[0]), ang: Math.atan2(U[1], U[0]) }
}
/** where the rope bridge leaves the scenic sanctuary's clear west rim for the Grand Village, which lies straight out from it */
const GV_A = rimPoint(sanctuary, 3.0, 1.3)
const GV_C: V2 = [sanctuary.cx + Math.cos(3.0) * 50, sanctuary.cz + Math.sin(3.0) * 50]
/** Grand Village frame: u runs east along the main avenue toward the bridge, v across it */
export const GV = turned(GV_C, [GV_A[0] - GV_C[0], GV_A[1] - GV_C[1]])
export const gvl = GV.f
export const grandVillage = level({
  name: 'grandVillage', cx: GV_C[0], cz: GV_C[1], topY: -2.4, depth: 15, seed: 151, span: 30,
  radius: (a) => superR(a - GV.ang, 27, 23, 4) * (1 + 0.012 * Math.sin(3 * a + 0.4) + 0.008 * Math.sin(5 * a + 1.3) + 0.004 * Math.sin(11 * a)),
  pond: { x: gvl(-6.4, 5.6)[0], z: gvl(-6.4, 5.6)[1], r: 2.2 },
  stream: [],
  streamWidth: 0.3,
  veg: veg(26000, 380, 2800, 170, { hue: 0.012, vines: 210, tint: [1.0, 1.03, 0.95], bamboo: [0.72, 0.35], palette: ['#ffd1dc', '#fff6e8', '#f6a8c0', '#ffe08a', '#c9b6ff'] }),
})
{
  const pool = (p: V2, r: number, seed: number): Basin => ({ pond: { x: p[0], z: p[1], r }, stream: [p, [p[0] + 0.25, p[1] + 0.2]], streamWidth: 0.25, seed, y: -0.12, depth: 0.55 })
  grandVillage.basins = [pool(gvl(6.4, -5.6), 2.0, 3), pool(gvl(0, 18.6), 1.5, 5), pool(gvl(-21.2, -7.8), 1.3, 7)]
}

/** where the arched sky bridge leaves the residential village (a clear stretch of its north-east rim) for the Hollow Mountain */
const HM_A = rimPoint(village, -0.54, 1.2)
const HM_C: V2 = [village.cx + Math.cos(-0.54) * 51, village.cz + Math.sin(-0.54) * 51]
/** Hollow Mountain frame: local +z faces the mountain's open front (toward the village bridge), x across it */
export const HM = (() => {
  const dx = HM_A[0] - HM_C[0], dz = HM_A[1] - HM_C[1], l = Math.hypot(dx, dz), yaw = Math.atan2(dx / l, dz / l), c = Math.cos(yaw), s = Math.sin(yaw)
  return { yaw, f: (x: number, z: number): V2 => [HM_C[0] + x * c + z * s, HM_C[1] - x * s + z * c] }
})()
export const hml = HM.f
/**
 * The mountain city, in its own frame (y from the park floor): an inverted cone, narrow at the foot and widening
 * upward, hollowed by stepped C-shaped terraces open to the front. Terrace t (1–4) runs from r = R0 + (t−1)·W to
 * R0 + t·W (the crown to the cone) at height t·H; |ψ| < gap is the open front, |ψ| < slot the gate passage.
 */
export const HOLLOW = { R0: 8.5, W: 5, H: 4.6, gap: 0.55, slot: 0.2, base: 12, flare: 1.0, lintel: 3.6, floor: 0.3 }
export const hollowOuter = (y: number) => HOLLOW.base + HOLLOW.flare * y
export const hollow = level({
  name: 'hollow', cx: HM_C[0], cz: HM_C[1], topY: -0.8, depth: 18, seed: 167, span: 25,
  radius: (a) => 22 + 0.9 * Math.sin(2 * a + 1.1) + 0.6 * Math.sin(3 * a + 0.3) + 0.3 * Math.sin(5 * a + 2.0) + 0.1 * Math.sin(9 * a),
  pond: { x: HM_C[0], z: HM_C[1], r: 1.8 }, // the park fountain's pool
  stream: [],
  streamWidth: 0.3,
  pads: [{ x: HM_C[0], z: HM_C[1], r: 12.5, y: HOLLOW.floor, ease: 3 }],
  veg: veg(17000, 240, 2200, 260, { hue: 0.022, vines: 260, tint: [0.93, 1.05, 0.92], bamboo: [0.9, 0.5], palette: ['#f8c0d2', '#fffaf2', '#ffd876', '#b8e0ff', '#e99ab4'] }),
})
hollow.basins = [
  // the pool under the little fall from the first terrace, at the back of the park
  { pond: { x: hml(0, -7.75)[0], z: hml(0, -7.75)[1], r: 0.95 }, stream: [hml(0, -7.75), hml(0.3, -7.3)], streamWidth: 0.2, seed: 3, y: 0.12, depth: 0.42 },
  { pond: { x: hml(9.6, -11.8)[0], z: hml(9.6, -11.8)[1], r: 1.6 }, stream: [hml(9.6, -11.8), hml(9.9, -11.4)], streamWidth: 0.25, seed: 5, y: -0.12, depth: 0.55 },
]
/** water features: the first-terrace spring falling into the park, and the fountain's four spouts */
export const HOLLOW_FALLS = (() => {
  const P = hollow.topY + HOLLOW.floor
  const dirOf = (a: V2, b: V2): V2 => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l] }
  const s = hml(0, -8.45)
  const out = [{ start: [s[0], P + HOLLOW.H - 0.04, s[1]] as [number, number, number], dir: dirOf(s, hml(0, -7)), speed: 0.55, time: Math.sqrt((2 * (HOLLOW.H - 0.16)) / 9.8), w0: 0.5, w1: 0.8, land: hml(0, -7.9) }]
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2), p = hml(0.3 * Math.cos(a), 0.3 * Math.sin(a))
    out.push({ start: [p[0], P + 1.15, p[1]], dir: dirOf(hml(0, 0), p), speed: 0.75, time: Math.sqrt((2 * 1.55) / 9.8), w0: 0.12, w1: 0.22, land: p })
  }
  return out
})()

// ======================= The Grand Battle Island (south of the Great Tree) =======================
// Two layers: the broad lower field holds the Fortress Arena and the Open Arena either side of a central grand
// staircase, which climbs a sheer 12 m cliff to the summit mesa and the Celestial Arena.
/** where the stone arch leaves the Great Tree's clear south rim; the island lies straight out from it */
const BI_A = rimPoint(greatTree, 1.5, 1.3)
const BI_C: V2 = [rimPoint(greatTree, 1.5)[0], rimPoint(greatTree, 1.5)[1] + 43]
/** Battle Island frame: local +z faces the Great Tree (the front, where the bridge lands), x across it */
export const BI = { yaw: Math.PI, f: (x: number, z: number): V2 => [BI_C[0] - x, BI_C[1] - z] }
export const bil = BI.f
/** the summit stands on the back of the lower field: its frame is the island's, moved 40 m back */
export const SUMMIT_Z = -40
export const sml = (x: number, z: number) => bil(x, z + SUMMIT_Z)
const at2 = (p: V2) => ({ x: p[0], z: p[1] })
export const battle = level({
  name: 'battle', cx: BI_C[0], cz: BI_C[1], topY: -1.0, depth: 22, seed: 181, span: 52,
  radius: (a) => superR(a, 50, 33, 4) * (1 + 0.012 * Math.sin(3 * a + 0.7) + 0.008 * Math.sin(5 * a + 1.9) + 0.004 * Math.sin(11 * a)),
  pond: { ...at2(bil(-27, 26)), r: 2.8 }, // the fortress garden pond
  stream: [],
  streamWidth: 0.3,
  pads: [
    { ...at2(bil(-27, 6.25)), r: 21.5, y: 0.25, ease: 4 }, // the fortress
    { ...at2(bil(27, 3)), r: 15.5, y: 0.2, ease: 4 }, // the open arena
    { ...at2(bil(0, 19)), r: 8, y: 0.2, ease: 4 }, // the plaza at the foot of the stairs
  ],
  veg: veg(18000, 260, 2200, 140, { hue: 0.01, vines: 280, tint: [0.98, 1.04, 0.94], bamboo: [0.85, 0.4], palette: ['#ffd1dc', '#fff6e8', '#f6a8c0', '#ffe08a', '#d8c4ff'] }),
})
export const summit = level({
  name: 'summit', cx: sml(0, 0)[0], cz: sml(0, 0)[1], topY: 11.0, depth: 30, seed: 191, span: 28,
  radius: (a) => 26 * (1 + 0.016 * Math.sin(3 * a + 0.5) + 0.01 * Math.sin(5 * a + 2.0) + 0.005 * Math.sin(9 * a + 1)),
  pond: { ...at2(sml(-14.0, 16.8)), r: 1.5 }, // the garden pool left of the Gate of Heaven
  stream: [],
  streamWidth: 0.3,
  pads: [{ ...at2(sml(0, 0)), r: 21.5, y: 0.3, ease: 3 }],
  veg: veg(3000, 60, 800, 30, { hue: 0.006, vines: 220, tint: [0.97, 1.03, 0.95], palette: ['#ffd1dc', '#fff6e8', '#f6a8c0', '#ffe08a'] }),
})
/** the summit's twin falls, either side of the grand staircase, dropping 12 m into pools on the lower field */
export const BATTLE_FALLS = ([-1, 1] as const).map((s) => {
  const land = bil(s * 12.5, -13.0), a = Math.atan2(land[1] - summit.cz, land[0] - summit.cx), lip = rimPoint(summit, a, 0.1)
  const dir: V2 = [Math.cos(a), Math.sin(a)], y0 = summit.topY - 0.12, y1 = battle.topY - 0.12, time = Math.sqrt((2 * (y0 - y1)) / 9.8)
  const speed = Math.hypot(land[0] - lip[0], land[1] - lip[1]) / time
  return { start: [lip[0], y0, lip[1]] as [number, number, number], dir, speed, time, w0: 1.1, w1: 1.9, land, spring: rimPoint(summit, a, 3.6), side: s }
})
summit.basins = BATTLE_FALLS.map((f, i) => ({ pond: { ...at2(f.spring), r: 1.3 }, stream: [f.spring, [f.start[0], f.start[2]]] as V2[], streamWidth: 0.6, seed: 3 + i, y: -0.12, depth: 0.45, lip: true }))
battle.basins = [
  ...BATTLE_FALLS.map((f, i) => ({ pond: { ...at2(f.land), r: 2.3 }, stream: [f.land, bil(f.side * 9.6, -12.2)] as V2[], streamWidth: 0.55, seed: 7 + i, y: -0.12, depth: 0.6 })),
  { pond: { ...at2(bil(30.5, 24.5)), r: 1.7 }, stream: [bil(30.5, 24.5), bil(30.8, 25.0)], streamWidth: 0.25, seed: 11, y: -0.12, depth: 0.5 },
]
// ======================= Dragon Hail Island (far below the Battle Island, out over the cloud sea) =======================
// A prison fortress chained to the Battle Island. The great chain you can walk leaves the corner of the fortress garden
// and hangs down to the prison road; everything on the island is laid out in its own frame, +z facing that chain.
/** the descent: u metres out along the chain from the garden's corner, v across it */
const DH_O = bil(-41, 25), DH_DIR: V2 = [0.8, -0.6]
export const chainAxis = (u: number, v = 0): V2 => [DH_O[0] + u * DH_DIR[0] - v * DH_DIR[1], DH_O[1] + u * DH_DIR[1] + v * DH_DIR[0]]
/** where the axis crosses the Battle Island's rim */
const DH_RIM = (() => { let u = 0; while (radialT(battle, ...chainAxis(u)) < 1) u += 0.05; return u })()
const DH_ANG = Math.atan2(-DH_DIR[1], -DH_DIR[0])
const dhRadius = (a: number) => superR(a - DH_ANG, 45, 44, 2.6) * (1 + 0.026 * Math.sin(3 * a + 0.9) + 0.022 * Math.sin(5 * a + 2.2) + 0.016 * Math.sin(9 * a + 1) + 0.008 * Math.sin(17 * a))
/**
 * The walkable chain, as a hanging curve from the stone landing on the Battle Island (a) to the prison landing (b).
 * u0/u1: distance along `chainAxis`; hw: half width of the deck; sag: how far its middle hangs below the straight line.
 */
export const CHAIN = (() => {
  const u0 = DH_RIM + 2.6, u1 = u0 + 74
  return { u0, u1, a: chainAxis(u0), b: chainAxis(u1), ya: -0.5, yb: -27.0, sag: 2.6, hw: 2 }
})()
/** deck height of the walkable chain at t∈[0, 1] */
export const chainY = (t: number) => CHAIN.ya + (CHAIN.yb - CHAIN.ya) * t - CHAIN.sag * 4 * t * (1 - t)
const DH_C = chainAxis(CHAIN.u1 - 2.4 + dhRadius(DH_ANG))
/** Dragon Hail frame: local +z faces the chain landing, x across it */
export const DH = (() => {
  const yaw = Math.atan2(-DH_DIR[0], -DH_DIR[1]), c = Math.cos(yaw), s = Math.sin(yaw)
  return { yaw, ang: DH_ANG, rim: dhRadius(DH_ANG), f: (x: number, z: number): V2 => [DH_C[0] + x * c + z * s, DH_C[1] - x * s + z * c] }
})()
export const dhl = DH.f
/** sunken stairs to the dungeons (local centre, half width across, half length along the flight, yaw of the frame whose −z runs down it) */
export const DUNGEONS = [
  { x: 0, z: 5.1, hw: 1.9, hd: 3.9, ry: 0, d: 3.0 }, // under the dragon's head, into the keep's foundation
  { x: 15.4, z: -22, hw: 1.5, hd: 3.5, ry: -Math.PI / 2, d: 2.6 }, // the back yard
]
export const dragonHail = level({
  name: 'dragon', cx: DH_C[0], cz: DH_C[1], topY: -28, depth: 27, seed: 211, span: 52,
  radius: dhRadius,
  pond: { ...at2(dhl(-25.5, 31)), r: 2.4 },
  stream: [],
  streamWidth: 0.95,
  pads: [
    { ...at2(dhl(0, -5.5)), r: 34, y: 0.5, ease: 3.5 }, // the prison and its yards
    ...[27, 33, 39].map((z) => ({ ...at2(dhl(0, z)), r: 5.5, y: 0.5, ease: 3 })), // the road from the chain
    ...[-1, 1].map((s) => ({ ...at2(dhl(s * 37.4, 14.5)), r: 3.6, y: 1.5, ease: 4 })), // the lookouts
  ],
  pits: DUNGEONS.map((p) => ({ ...at2(dhl(p.x, p.z)), hw: p.hw, hd: p.hd, c: Math.cos(-DH.yaw - p.ry), s: Math.sin(-DH.yaw - p.ry), d: p.d })),
  veg: veg(9000, 120, 160, 260, { hue: 0.03, vines: 420, tint: [0.62, 0.62, 0.68], palette: ['#b6a6d8', '#8f3a4a', '#d9d4e4'], shade: 0.62 }),
})
{
  // two streams leave the front of the island, either side of the road, and fall away into the clouds
  const spill = (p: V2): V2 => rimPoint(dragonHail, Math.atan2(p[1] - DH_C[1], p[0] - DH_C[0]), 0.1)
  const p = dhl(-25.5, 31), q = dhl(27, 30)
  dragonHail.stream = [p, spill(p)]
  dragonHail.basins = [{ pond: { ...at2(q), r: 2 }, stream: [q, spill(q)], streamWidth: 0.8, seed: 5, y: -0.1, depth: 0.5, lip: true }]
  battle.paths.push({ pts: [bil(-38.5, 23), bil(-39.8, 24.1), chainAxis(0), chainAxis(DH_RIM - 0.4)], w: 1.2 })
  const d = dhl, ring = (a0: number, a1: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; const r = superR(a, 36.5, 36, 3.2); return d(r * Math.sin(a), r * Math.cos(a) - 0.5) })
  dragonHail.paths.push(
    { pts: [d(0, DH.rim - 3), d(0, 17)], w: 2.6, earth: true },
    { pts: [d(-1.5, 27.5), d(-10, 26.4), d(-21, 24.4), ...ring(-1.02, -Math.PI, 22)], w: 1.1, earth: true },
    { pts: [d(1.5, 27.5), d(10, 26.4), d(21, 24.4), ...ring(1.02, Math.PI, 22)], w: 1.1, earth: true },
  )
}
/** the second stream's fall (the first follows the level's own stream) */
export const DRAGON_FALL = (() => {
  const [p, e] = dragonHail.basins![0].stream, l = Math.hypot(e[0] - p[0], e[1] - p[1])
  return { start: [e[0], dragonHail.topY - 0.1, e[1]] as [number, number, number], dir: [(e[0] - p[0]) / l, (e[1] - p[1]) / l] as V2 }
})()

/** named travel spots for the island picker */
export const TRAVEL = [
  { name: 'The Grand Village', x: gvl(18.5, 0)[0], z: gvl(18.5, 0)[1], yaw: Math.atan2(gvl(10, 0)[0] - gvl(18.5, 0)[0], gvl(10, 0)[1] - gvl(18.5, 0)[1]) },
  { name: 'The Hollow Mountain', x: hml(0, 19)[0], z: hml(0, 19)[1], yaw: Math.atan2(hml(0, 10)[0] - hml(0, 19)[0], hml(0, 10)[1] - hml(0, 19)[1]) },
  { name: 'Battle Island', x: bil(0, 29)[0], z: bil(0, 29)[1], yaw: Math.atan2(bil(0, 20)[0] - bil(0, 29)[0], bil(0, 20)[1] - bil(0, 29)[1]) },
  { name: 'Vermilion Court', x: bil(16.8, 3)[0], z: bil(16.8, 3)[1], yaw: Math.atan2(bil(27, 3)[0] - bil(16.8, 3)[0], bil(27, 3)[1] - bil(16.8, 3)[1]) },
  { name: 'Celestial Arena', x: sml(0, 24.5)[0], z: sml(0, 24.5)[1], yaw: Math.atan2(sml(0, 16)[0] - sml(0, 24.5)[0], sml(0, 16)[1] - sml(0, 24.5)[1]) },
  { name: 'Dragon Hail Island', x: dhl(0, DH.rim - 6)[0], z: dhl(0, DH.rim - 6)[1], yaw: Math.atan2(DH_DIR[0], DH_DIR[1]) },
]

/** World free-camera bounds shared by App.tsx and Explorer.tsx. */
export const WORLD_BOUNDS = {
  min: [-108, -65, -92] as [number, number, number],
  max: [240, 95, 152] as [number, number, number],
}

LEVELS.push(greatTree, mountain, grandVillage, hollow, battle, summit, dragonHail)
// building the world asks for these outlines millions of times: read them from a fine table (within a tenth of a millimetre)
for (const L of LEVELS) {
  const N = 4096, f = L.radius, t = new Float64Array(N + 1).map((_, i) => f((i / N) * TAU))
  L.radius = (a) => {
    const u = a * (N / TAU), k = Math.floor(u), i = k & (N - 1) // N is a power of two: wraps either way round
    return t[i] + (t[i + 1] - t[i]) * (u - k)
  }
}

export const LINKS = {
  /** rope suspension bridge: the sanctuary's west lawn to the mansion approach */
  mansion: link(upper, [-9.5, 1.5], mansion, ml(15.6, 0)),
  /** stone arch: the sanctuary's north rim to the training grounds */
  dojo: link(upper, [3.1, -7.9], dojo),
  /** elevated wooden walkway: the village's north-west corner to the training grounds */
  walk: link(village, vl(-9.6, -9.4), dojo),
  /** vermilion arched bridge: the mansion's south lawn to the scenic sanctuary */
  arch: link(mansion, ml(5.6, 14.0), sanctuary),
  /** long rope bridge over open cloud: the sanctuary to the hamlet */
  rope: link(sanctuary, sl(8.0, -0.6), hamlet),
  /** stepped stone bridge: the lower garden down… up to the hamlet */
  steps: link(lower, [6.6, 14.8], hamlet),
  /** long rope suspension bridge: straight off the village's open east road to The Great Tree Village */
  greatTree: link(village, rimPoint(village, -0.30, 1.2), greatTree),
  /** long rope suspension bridge: the mansion's north-west rim to The Great Mountain River Village */
  mountain: link(mansion, rimPoint(mansion, -1.84, 1.3), mountain),
  /** long arched sky bridge: the dojo's west rim to The Great Mountain River Village */
  mountainDojo: link(dojo, rimPoint(dojo, -2.74, 1.3), mountain),
  /** long rope bridge over the clouds: the scenic sanctuary's west rim to the Grand Village's main avenue */
  grandVillage: link(sanctuary, GV_A, grandVillage),
  /** vermilion sky bridge: the village's north-east rim to the Hollow Mountain's open front */
  hollow: link(village, HM_A, hollow),
  /** great stone arch: the Great Tree's south rim to the front of the Battle Island */
  battle: link(greatTree, BI_A, battle),
}
const L_ = LINKS
const toLocal = (L: Level, p: V2): V2 => [p[0] - L.cx, p[1] - L.cz]
{
  // paths from the old world to the new bridges
  upper.paths.push(
    { pts: [[-2.75, 1.2], [-4.4, 1.75], [-6.4, 1.9], [-8.2, 1.7], L_.mansion.a], w: 0.45 },
    { pts: [[3.7, -1.4], [3.2, -3.4], [3.4, -5.6], [3.2, -7.0], L_.dojo.a], w: 0.4 },
  )
  village.paths.push({ pts: [vl(-7.65, -4.7), vl(-8.6, -6.6), vl(-9.3, -8.3), L_.walk.a], w: 0.5, earth: true })
  lower.paths.push({ pts: [[3.0, 14.4], [4.4, 14.0], [5.8, 14.0], L_.steps.a], w: 0.4 })

  // mansion: a grand flagstone approach to the gate, the garden paths of the court, a lane around the south wing
  mansion.paths.push(
    { pts: [L_.mansion.b, ml(12.4, 0.1), ml(9.4, 0)], w: 0.7 },
    { pts: [ml(7.7, 0), ml(5.6, 1.3), ml(3.6, 2.9), ml(1.0, 3.25), ml(-1.4, 2.95), ml(-3.2, 1.6), ml(-4.2, 0)], w: 0.45 },
    { pts: [ml(5.6, 1.3), ml(4.6, -1.1), ml(3.9, -3.5), ml(2.2, -4.8), ml(0.2, -5.0), ml(-1.1, -4.45)], w: 0.45 },
    { pts: [ml(-3.3, -2.8), ml(-4.3, -1.4), ml(-4.2, 0)], w: 0.45 },
    { pts: [ml(3.9, -3.5), ml(5.0, -4.4)], w: 0.4 },
    { pts: [ml(5.6, 1.3), ml(5.3, 3.3)], w: 0.4 },
    { pts: [ml(9.4, 0), ml(10.9, 1.8), ml(11.2, 5.4), ml(10.6, 9.8), ml(8.8, 12.8), L_.arch.a], w: 0.45, earth: true },
    { pts: [ml(9.4, 0), ml(10.9, -1.8), ml(11.2, -5.4), ml(10.4, -9.8), ml(8.2, -13.2), ml(3, -13.9), ml(-4, -13.8)], w: 0.4, earth: true },
  )
  // training grounds: from both bridges to the practice yard, and out to the archery range
  const dB = toLocal(dojo, L_.dojo.b), wB = toLocal(dojo, L_.walk.b)
  dojo.paths.push(
    { pts: [L_.dojo.b, dl(dB[0] * 0.6 + 0.5, dB[1] * 0.6 + 2.5), dl(0.4, 5.4), dl(0.0, 4.2)], w: 0.55 },
    { pts: [L_.walk.b, dl(wB[0] * 0.5 + 2.4, wB[1] * 0.5 + 1.4), dl(4.4, 2.6)], w: 0.5 },
    { pts: [dl(-4.8, 2.6), dl(-6.4, 3.6), dl(-7.4, 4.2)], w: 0.45 },
  )
  // hamlet: narrow earth lanes winding between the houses
  const rB = toLocal(hamlet, L_.rope.b), sB = toLocal(hamlet, L_.steps.b)
  hamlet.paths.push(
    { pts: [L_.rope.b, hl(rB[0] + 1.7, rB[1] + 0.9), hl(-3.4, -0.2), hl(-1.0, -0.9), hl(1.6, -0.6), hl(3.8, 0.4), hl(6.0, -0.4)], w: 0.45, earth: true },
    { pts: [hl(-1.0, -0.9), hl(-1.5, -3.2), hl((sB[0] - 0.8) / 2, (sB[1] - 5.2) / 2 - 0.4), L_.steps.b], w: 0.45, earth: true },
    { pts: [hl(-3.4, -0.2), hl(-3.6, 2.4), hl(-2.6, 4.2)], w: 0.4, earth: true },
    { pts: [hl(3.8, 0.4), hl(4.6, 2.4), hl(4.4, 3.6)], w: 0.4, earth: true },
  )
  // sanctuary: natural stone paths from the arch bridge to the pond, the rope bridge and the cloud terrace
  sanctuary.paths.push(
    { pts: [L_.arch.b, sl(-2.6, -5.1), sl(-1.6, -2.9), sl(0, -1.9)], w: 0.5 },
    { pts: [sl(0, -1.9), sl(2.6, -1.6), sl(5.4, -0.9), L_.rope.a], w: 0.5 },
    { pts: [sl(0, -1.9), sl(-3.0, -2.1), sl(-6.4, -1.5), sl(-9.6, -0.6)], w: 0.5 },
    { pts: [sl(5.4, -0.9), sl(5.6, 1.9), sl(5.0, 4.1)], w: 0.4 },
  )
  // connections from existing islands to the two expansion islands
  village.paths.push({ pts: [vl(12.8, 1.8), vl(14.3, 2.1), L_.greatTree.a], w: 0.65, earth: true })
  mansion.paths.push({ pts: [ml(-4, -13.8), ml(-5.0, -14.2), L_.mountain.a], w: 0.5, earth: true })
  dojo.paths.push({ pts: [dl(-4.8, 2.6), dl(-7.4, 1.6), dl(-9.0, 0.0), dl(-9.35, -2.0), L_.mountainDojo.a], w: 0.5, earth: true })

  // The Great Tree Village: organic mossy paths weaving between all 5 ancient trees and the pond
  greatTree.paths.push(
    { pts: [L_.greatTree.b, gtl(-8.6, -12.8), gtl(-7.6, -7.2), gtl(-6.0, -2.6), gtl(-2.8, 0.4), gtl(0.2, 2.2)], w: 0.65 },
    { pts: [gtl(-2.8, 0.4), gtl(-5.2, 4.6), gtl(-2.4, 8.2), gtl(2.4, 8.6)], w: 0.55 },
    { pts: [gtl(-2.8, 0.4), gtl(3.4, -1.0), gtl(6.6, -3.4), gtl(10.2, -3.0)], w: 0.55 },
    { pts: [gtl(3.4, -1.0), gtl(5.8, 0.9), gtl(8.4, 1.7), gtl(10.8, 2.6)], w: 0.55 },
    { pts: [gtl(-6.0, -2.6), gtl(-9.4, 2.2), gtl(-8.6, 6.2)], w: 0.48 },
    { pts: [gtl(3.4, -1.0), gtl(2.6, -6.4), gtl(4.6, -10.0)], w: 0.48 },
  )

  // The Great Mountain River Village: organically curved walking promenades along BOTH banks & bridges
  mountain.paths.push(
    // West bank riverside promenade (curves gently along the west bank from south bridge to plunge pool lookout)
    { pts: [L_.mountain.b, mnl(-5.6, 17.6), mnl(-5.2, 13.4), mnl(-5.8, 9.8), mnl(-5.8, 6.2), mnl(-6.6, 2.2), mnl(-7.4, -1.8), mnl(-7.2, -4.6), mnl(-4.2, -6.2)], w: 0.72 },
    // East bank riverside promenade (connects eastern cottages, ryokan courtyard, pavilion, and pagoda stairs)
    { pts: [L_.mountainDojo.b, mnl(21.4, 10.4), mnl(17.6, 10.3), mnl(14.4, 10.5), mnl(11.6, 11.4), mnl(10.4, 7.6), mnl(9.2, 3.8), mnl(8.6, 0.6), mnl(7.8, -2.6), mnl(5.4, -5.6), mnl(1.8, -6.4)], w: 0.72 },
    // West bank back garden lane linking west cottages & kura
    { pts: [mnl(-6.3, 4.3), mnl(-9.4, 4.3), mnl(-12.2, 4.9), mnl(-12.9, 7.4), mnl(-12.4, 9.8), mnl(-9.6, 10.3), mnl(-5.8, 10.4)], w: 0.48, earth: true },
    // up to the tea terraces on the west hill
    { pts: [mnl(-12.4, 9.8), mnl(-13.8, 10.8), mnl(-15.6, 12.1)], w: 0.38, earth: true },
    // East bank lane climbing gently to the pagoda stairway foot
    { pts: [mnl(8.6, 0.6), mnl(11.8, -1.8), mnl(13.4, -4.8)], w: 0.56 },
    // Curved bridge connectors aligned cleanly to all 4 spaced river bridges
    { pts: [mnl(-7.2, -4.6), mnl(-5.2, -4.6)], w: 0.62 },
    { pts: [mnl(0.4, -3.4), mnl(5.4, -5.6)], w: 0.62 },
    { pts: [mnl(-6.6, 2.2), mnl(-3.2, 1.4)], w: 0.68 },
    { pts: [mnl(2.6, 2.0), mnl(8.6, 0.6)], w: 0.68 },
    { pts: [mnl(-5.8, 6.2), mnl(-0.2, 7.2)], w: 0.62 },
    { pts: [mnl(5.4, 8.2), mnl(10.4, 7.6)], w: 0.62 },
    { pts: [mnl(-5.2, 13.4), mnl(2.2, 12.8)], w: 0.6 },
    { pts: [mnl(8.4, 13.8), mnl(11.6, 11.4)], w: 0.6 },
  )
}

{
  // ---- Grand Village: a planned grid — main avenue to the bridge, a cross avenue, a ring of streets and lanes
  const g = gvl, G = grandVillage
  const into = (L: Level, p: V2, d: number): V2 => { const dx = L.cx - p[0], dz = L.cz - p[1], l = Math.hypot(dx, dz); return [p[0] + (dx / l) * d, p[1] + (dz / l) * d] }
  sanctuary.paths.push({ pts: [L_.grandVillage.a, into(sanctuary, L_.grandVillage.a, 3.2)], w: 0.6, earth: true })
  village.paths.push({ pts: [L_.hollow.a, into(village, L_.hollow.a, 3.0)], w: 0.65, earth: true })
  G.paths.push(
    { pts: [g(-21, 0), L_.grandVillage.b], w: 3.0, earth: true },
    { pts: [g(0, -15.6), g(0, 15.6)], w: 2.8, earth: true },
    { pts: [g(-20.5, 10.5), g(20.5, 10.5)], w: 2.0, earth: true },
    { pts: [g(-20.5, -10.5), g(20.5, -10.5)], w: 2.0, earth: true },
    { pts: [g(12.5, -17.2), g(12.5, 17.2)], w: 1.9, earth: true },
    { pts: [g(-12.5, -17.2), g(-12.5, 17.2)], w: 1.9, earth: true },
    // garden walks of flagstones: round the two quarter-parks, to the north pond, the south lookout and the west shrine pool
    { pts: [g(-1.6, 3.0), g(-3.8, 2.7), g(-6.4, 2.6), g(-9.2, 3.3), g(-10.4, 5.6), g(-9.6, 8.0), g(-6.4, 8.9), g(-3.4, 8.4), g(-1.6, 7.4)], w: 0.7 },
    { pts: [g(1.6, -3.0), g(3.8, -2.7), g(6.4, -2.7), g(9.2, -3.3), g(10.4, -5.6), g(9.6, -8.0), g(6.4, -8.9), g(3.4, -8.4), g(1.6, -7.4)], w: 0.7 },
    { pts: [g(0, 15.4), g(-1.4, 16.6), g(-1.9, 18.6), g(-0.8, 20.2), g(1.0, 20.2), g(1.9, 18.6), g(1.4, 16.6), g(0, 15.4)], w: 0.7 },
    { pts: [g(0, -15.4), g(0, -17.6)], w: 1.2 },
    { pts: [g(-20.0, -1.6), g(-20.6, -4.8), g(-21.0, -6.1)], w: 0.7 },
  )
  // ---- Hollow Mountain: approach and gate passage, the park's loop round the fountain and its spokes, a ring round the foot
  const h = hml, H = hollow, ring = (r: number, a0: number, a1: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return h(r * Math.sin(a), r * Math.cos(a)) })
  H.paths.push(
    { pts: [L_.hollow.b, h(0, 16.4)], w: 1.5, earth: true },
    { pts: [h(0, 16.4), h(0, 8.0), h(0, 4.6)], w: 2.2 },
    { pts: ring(4.2, 0, Math.PI * 2, 24), w: 0.9 },
    { pts: [h(-4.1, 1.0), h(-5.6, 1.3), h(-6.9, 1.5)], w: 0.8 },
    { pts: [h(4.1, 1.0), h(5.6, 1.3), h(6.9, 1.5)], w: 0.8 },
    { pts: [h(0, -4.2), h(0, -6.6)], w: 0.8 },
    { pts: ring(17.6, 0.32, Math.PI * 2 - 0.32, 30), w: 1.1, earth: true },
    { pts: [h(0, 16.4), ...ring(17.6, 0.32, 0.32, 0)], w: 1.1, earth: true },
    { pts: [h(0, 16.4), ...ring(17.6, -0.32, -0.32, 0)], w: 1.1, earth: true },
  )
}

{
  // ---- Battle Island: the bridge road to the plaza, roads round the stair to both arena gates, walks round the arenas
  const b = bil, s = sml, B = battle, S = summit
  const ring = (f: typeof bil, cx: number, cz: number, r: number, a0: number, a1: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return f(cx + r * Math.sin(a), cz + r * Math.cos(a)) })
  greatTree.paths.push({ pts: [gtl(2.4, 8.6), gtl(2.2, 12.6), gtl(1.6, 16.2), L_.battle.a], w: 0.8 })
  B.paths.push(
    { pts: [L_.battle.b, b(0, 24), b(0, 21)], w: 3.4, earth: true },
    { pts: [b(-3.5, 19.5), b(-6.8, 14.5), b(-7.6, 9.0), b(-8.6, 6.25), b(-11.2, 6.25)], w: 2.6, earth: true },
    { pts: [b(3.5, 19.5), b(6.8, 14.5), b(7.4, 8.0), b(9.0, 3.0), b(12.6, 3.0)], w: 2.6, earth: true },
    // round the open arena, the fortress garden and down to the waterfall pools
    { pts: ring(b, 27, 3, 18.6, -Math.PI * 0.42, Math.PI * 0.3, 24), w: 1.0 },
    { pts: ring(b, 27, 3, 18.6, Math.PI * 0.7, Math.PI * 1.42, 24), w: 1.0 },
    { pts: [b(-7.6, 9.0), b(-7.4, -2.0), b(-8.2, -8.0), b(-8.4, -10.2)], w: 1.0 },
    { pts: [b(7.4, 8.0), b(7.4, -2.0), b(8.2, -8.0), b(8.4, -10.2)], w: 1.0 },
    { pts: [b(-6.8, 14.5), b(-6.6, 20.0), b(-8.0, 24.0), b(-18.0, 24.2), b(-24.4, 23.0), b(-27.0, 22.8)], w: 0.8 },
    { pts: [b(-27.0, 29.3), b(-31.6, 28.8), b(-36.0, 26.0), b(-38.5, 23.0)], w: 0.8 },
  )
  // ---- the summit: the arrival terrace to the great gate, the processional way to the arena, a walk round the rim
  S.paths.push(
    { pts: [s(0, 26), s(0, 16.6)], w: 3.2 },
    { pts: ring(s, 0, 0, 24.2, 0.62, Math.PI * 2 - 0.62, 46), w: 1.2, earth: true },
  )
}

/**
 * Stone stairs from the upper rim down to the village, straight out along VDIR (radius from the upper centre):
 * a landing slab reaches past the cliff's bulges, then the flight descends onto the village lawn.
 */
export const VSTAIRS = (() => {
  let lip = 0
  for (let d = 0.1; d <= 2.2; d += 0.1) lip = Math.max(lip, wallRadius(upper, VPHI, d))
  lip += 0.45
  const r1 = lip + 3.4
  const yTop = heightAt(upper, ...VSTAIR_TOP) + 0.12
  const yBot = heightAt(village, VDIR[0] * r1, VDIR[1] * r1) + 0.02
  return { r0: VSTAIR_R0, lip, r1, yTop, yBot, hw: 0.85 }
})()
/** height of the stair walking surface at radius r (from the upper centre) */
export const vStairY = (r: number) => {
  const s = VSTAIRS
  if (r <= s.lip) return s.yTop
  return s.yTop + (s.yBot - s.yTop) * Math.min(1, (r - s.lip) / (s.r1 - s.lip))
}

// ---------- queries ----------
export function distToPolyline(x: number, z: number, pts: V2[]) {
  // called millions of times while the world is built: no allocation, one square root
  let best = Infinity
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, px = x - ax, pz = z - az
    let t = (px * dx + pz * dz) / (dx * dx + dz * dz)
    t = t < 0 ? 0 : t > 1 ? 1 : t
    const ex = px - dx * t, ez = pz - dz * t, d = ex * ex + ez * ez
    if (d < best) best = d
  }
  return Math.sqrt(best)
}

/** is (x, z) surely further than `m` from the line? Settles most questions without looking at its points */
export function awayFrom(x: number, z: number, pts: V2[], m: number) {
  let b = boxes.get(pts)
  if (!b || b[4] !== pts.length) {
    b = [Infinity, -Infinity, Infinity, -Infinity, pts.length]
    for (const p of pts) (b[0] = Math.min(b[0], p[0])), (b[1] = Math.max(b[1], p[0])), (b[2] = Math.min(b[2], p[1])), (b[3] = Math.max(b[3], p[1]))
    boxes.set(pts, b)
  }
  return x < b[0] - m || x > b[1] + m || z < b[2] - m || z > b[3] + m
}

export function pondDist(L: Pick<Level, 'pond'>, x: number, z: number) {
  const dx = x - L.pond.x, dz = z - L.pond.z
  const a = Math.atan2(dz, dx)
  const wobble = 1 + 0.13 * Math.sin(3 * a + 1) + 0.07 * Math.sin(5 * a + 2)
  return Math.hypot(dx * 0.92, dz * 1.06) / (L.pond.r * wobble)
}

/** distance to the stream's middle, wandering a little so that the banks swell and pinch */
export function streamDist(L: Pick<Level, 'stream' | 'streamWidth' | 'seed'>, x: number, z: number) {
  const d = distToPolyline(x, z, L.stream)
  return d < L.streamWidth * 2 ? d + L.streamWidth * 0.3 * fbm2(x * 0.45 + L.seed, z * 0.45 + 7, 2) * smoothstep(0.2, 0.8, d / L.streamWidth) : d
}

/** 0 at centre, 1 at the rim. */
export function radialT(L: Level, x: number, z: number) {
  const dx = x - L.cx, dz = z - L.cz
  return Math.hypot(dx, dz) / L.radius(Math.atan2(dz, dx))
}

export function heightAt(L: Level, x: number, z: number) {
  const t = radialT(L, x, z)
  let h = L.topY + 0.12 + 0.22 * (1 - Math.min(1, t * t)) + 0.13 * fbm2(x * 0.17 + L.seed, z * 0.17, 3)
  if (L.name === 'mountain') {
    const lx = x - L.cx, lz = z - L.cz
    // Sculpted 3-level Japanese mountain amphitheater:
    //   Upper peaks/sanctuary (nw/n), terraced green village valley (center), recessed waterfall basin
    const back = (-lx * 0.36 - lz * 0.93) / 26
    const ridgeN = fbm2(lx * 0.11 + 7.2, lz * 0.11 + 3.1, 4) * 0.5 + 0.5
    const ridgeFine = fbm2(lx * 0.28 + 19, lz * 0.28 + 5, 3) * 0.5 + 0.5
    // Organic sculpted twin ridges rather than a uniform ramp
    const peakW = Math.pow(smoothstep(14.5, 2.0, Math.hypot(lx + 16.5, lz + 13.5)), 1.25) * (14.8 + ridgeN * 3.8 + ridgeFine * 1.4)
    const peakE = Math.pow(smoothstep(13.5, 1.5, Math.hypot(lx - 8.5, lz + 17.5)), 1.3) * (13.2 + ridgeN * 3.4 + ridgeFine * 1.3)
    const wall = Math.pow(smoothstep(0.12, 0.78, back), 1.55) * (9.5 + ridgeN * 5.2 + ridgeFine * 1.5)
    // Secondary west mountain ridge feeding the side cascade
    const westPeak = Math.pow(smoothstep(12.0, 2.5, Math.hypot(lx + 18.8, lz + 2.8)), 1.35) * (8.6 + ridgeN * 2.2)
    // High sanctuary headwater plateau behind the main waterfall lip (flat enough for a pond & shrine!)
    const plat = smoothstep(5.8, 2.4, Math.hypot(lx + 9.2, lz + 13.8))
    // Keep the central village valley lush, broad & comfortable along both riverbanks
    const valley = smoothstep(16.0, 6.2, Math.hypot(lx - 1.8, lz - 5.2)) * smoothstep(-8.8, -3.2, lz)
    // Elevated pagoda hill plateau at (+15.4, -9.2) rising cleanly to +5.1 m
    const pagR = Math.hypot(lx - 15.4, lz + 9.2)
    const pagHill = smoothstep(8.8, 4.0, pagR) * 5.05
    let mtn = Math.max(wall, peakW, peakE, westPeak) * (1 - valley * 0.94)
    // the rock breaks along its beds: sheer risers between narrow green ledges, never the same height twice
    if (mtn > 0.6) {
      const bed = 2.5, u = mtn / bed + fbm2(lx * 0.13 + 41, lz * 0.13 + 17, 3) * 0.7, k = Math.floor(u)
      const st = mtn + (k + smoothstep(0.34, 0.8, u - k) - u) * bed
      mtn += (st - mtn) * 0.82 * smoothstep(0.6, 2.2, mtn)
    }
    mtn = mtn * (1 - plat) + 11.95 * plat
    // Carve natural recessed amphitheater drop straight into the waterfall plunge basin
    const poolCut = smoothstep(6.8, 3.2, Math.hypot(lx + 4.8, lz + 8.2))
    mtn *= 1 - poolCut * 0.98
    h += Math.max(mtn, pagHill)
    // Level pagoda summit so the 3-tier foundation sits cleanly
    const pagFlat = smoothstep(4.5, 3.1, pagR)
    if (pagFlat > 0) h = h * (1 - pagFlat) + (L.topY + 5.15) * pagFlat
  }
  if (L.pads) for (const p of L.pads) {
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < p.r + p.ease) h += (L.topY + p.y - h) * smoothstep(p.r + p.ease, p.r, d)
  }
  if (L.trail && Math.abs(z - L.cz + 12) < 9) {
    let best = 2.3, y = 0
    for (let i = 0; i < L.trail.length - 1; i++) {
      const a = L.trail[i], b = L.trail[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
      const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
      if (d < best) (best = d), (y = a[2] + (b[2] - a[2]) * t)
    }
    if (best < 2.3) h += (L.topY + y - h) * smoothstep(2.3, 0.85, best)
  }
  if (L.basins) {
    // the side cascades fall clear of the rock: the face is cut back behind their arcs
    for (const f of [MOUNTAIN_FALLS.west, MOUNTAIN_FALLS.east]) {
      const px = x - f.start[0], pz = z - f.start[2], s = px * f.dir[0] + pz * f.dir[1], v = Math.abs(pz * f.dir[0] - px * f.dir[1]), w = f.w1 * 0.5
      if (s < 0 || s > f.speed * f.time + 1.2 || v > w + 1.5) continue
      const cut = Math.max(L.topY + 0.1, f.start[1] - 0.45 - 4.9 * (s / f.speed) ** 2 - smoothstep(0, 0.5, s) * 0.5)
      if (h > cut) h += (cut - h) * smoothstep(w + 1.5, w + 0.35, v)
    }
    for (const b of L.basins) {
      if (Math.abs(x - b.pond.x) > 9 || Math.abs(z - b.pond.z) > 9) continue
      const d = Math.min(pondDist(b, x, z), streamDist(b, x, z) / b.streamWidth), y = L.topY + b.y
      if (d > 1.7) continue
      const e = b.stream[b.stream.length - 1], q = b.stream[b.stream.length - 2]
      if (b.lip && (x - e[0]) * (e[0] - q[0]) + (z - e[1]) * (e[1] - q[1]) > 0) continue
      if (d > 0.95) h = Math.max(h, y + 0.1 - Math.max(0, d - 1.3) * 1.5) // a bank all round
      h += (y - b.depth - h) * smoothstep(1.05, 0.55, d)
    }
  }
  // past these distances nothing below depends on the water any more
  const wx = (x - L.pond.x) * 0.92, wz = (z - L.pond.z) * 1.06, dry = L.pond.r * 2.4
  const wd = wx * wx + wz * wz > dry * dry ? Infinity : pondDist(L, x, z)
  const sd = awayFrom(x, z, L.stream, L.streamWidth * 1.2 + 1.7) ? Infinity : streamDist(L, x, z)
  if (L.mounds) {
    let m = 0, rough = 0
    for (const q of L.mounds) {
      const dx = x - q.x, dz = z - q.z
      if (Math.abs(dx) >= q.r || Math.abs(dz) >= q.r) continue
      const d = Math.hypot(dx, dz)
      if (d < q.r) m += q.h * smoothstep(q.r, q.r * 0.12, d) * (rough ||= 0.82 + 0.36 * fbm2(x * 0.55 + 3, z * 0.55, 2))
    }
    if (m > 0.02) {
      let k = smoothstep(1.05, 1.9, wd) * smoothstep(L.streamWidth, L.streamWidth + 1.6, sd)
      for (const p of L.paths) if (!awayFrom(x, z, p.pts, p.w + 1.9)) k = Math.min(k, 0.12 + 0.88 * smoothstep(p.w * 0.8, p.w + 1.9, distToPolyline(x, z, p.pts)))
      h += m * k
    }
  }
  // the rim is worn: bitten back and sagging in places, but whole where water leaves it
  if (t > 0.86) {
    const bite = fbm2(x * 0.42 + L.seed * 2, z * 0.42, 3) * 0.5 + 0.5
    h -= smoothstep(0.88, 1.0, t) * (0.08 + 0.55 * bite * bite) * smoothstep(L.streamWidth * 1.2, L.streamWidth * 1.2 + 1.5, sd)
  }
  const pond = 0.8 * smoothstep(1.02, 0.52, wd)
  const stream = (L.streamDepth ?? 0.42) * smoothstep(L.streamWidth, L.streamWidth * 0.3, sd)
  h -= Math.max(pond, stream)
  if (L.pits) for (const p of L.pits) {
    const dx = x - p.x, dz = z - p.z, o = Math.max(Math.abs(dx * p.c + dz * p.s) - p.hw, Math.abs(-dx * p.s + dz * p.c) - p.hd)
    if (o < 1) h -= p.d * smoothstep(1, 0.45, o)
  }
  if (L.bowl) h -= L.bowl.d * smoothstep(L.bowl.r, 0, Math.hypot(x - L.bowl.x, z - L.bowl.z))
  return h
}

/** rise over run of the ground */
export const steepness = (L: Level, x: number, z: number, e = 0.22) =>
  Math.hypot(heightAt(L, x + e, z) - heightAt(L, x - e, z), heightAt(L, x, z + e) - heightAt(L, x, z - e)) / (2 * e)

// paths are walked in curves: every bend is rounded through its corner point
const curved = <T extends number[]>(pts: T[]): T[] => {
  if (pts.length < 3) return pts
  const out: T[] = [pts[0]], at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]
  for (let i = 0; i < pts.length - 1; i++) {
    const p = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.min(4, Math.ceil(Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) / 0.8))
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      out.push(p[0].map((_, a) => {
        const m0 = (p[2][a] - p[0][a]) * 0.4, m1 = (p[3][a] - p[1][a]) * 0.4
        return (2 * t3 - 3 * t2 + 1) * p[1][a] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * p[2][a] + (t3 - t2) * m1
      }) as T)
    }
  }
  return out
}
for (const L of LEVELS) for (const p of L.paths) p.pts = curved(p.pts)

// the pilgrims' trail: from the pagoda terrace up through the cedars of the back ridge to the shrine at the headwater
mountain.trail = curved(([
  [12.2, -7.6, 5.1], [12.3, -10.2, 5.4], [13.0, -13.0, 6.3], [12.2, -16.0, 7.5], [8.6, -17.4, 8.8], [4.0, -17.3, 10.0], [-0.8, -17.0, 11.1], [-5.6, -18.0, 11.9], [-10.4, -18.0, 12.1], [-13.4, -16.0, 12.1], [-13.9, -13.6, 12.1], [-12.6, -11.6, 12.05],
] as [number, number, number][]).map(([x, z, y]) => [...mnl(x, z), y] as [number, number, number]))
mountain.paths.push({ pts: mountain.trail.map(([x, z]) => [x, z] as V2), w: 0.5, earth: true })

lower.pads = [{ x: 3.9, z: 16.2, r: 1.8, y: 0.2, ease: 0.9 }]
// the mountain village stands on levelled terraces, and its falls leave from notches in the ledges
mountain.pads = ([
  [-10.4, 1.2, 2.7, 0.35, 1.5], [-14.2, 4.4, 2.2, 0.75, 1.5], [13.8, 0.0, 3.9, 0.32, 1.7], [19.2, 2.4, 2.1, 0.4, 1.5], [8.0, -5.2, 2.3, 0.36, 1.3],
  [4.4, -4.4, 1.9, 0.33, 1.0], [-11.8, -13.2, 2.0, 12.05, 0.9],
] as const).map(([x, z, r, y, ease]) => ({ x: mnl(x, z)[0], z: mnl(x, z)[1], r, y, ease }))

/** Relief of each island, kept to ground that nothing is built on. */
const rise = (L: Level, f: (x: number, z: number) => V2, list: [number, number, number, number][]) => {
  L.mounds = list.map(([x, z, r, h]) => ({ x: f(x, z)[0], z: f(x, z)[1], r, h }))
}
rise(upper, (x, z) => [x, z], [[-8.2, -5.2, 3.6, 0.9], [6.4, -6.6, 3.8, 1.05], [-1.4, -9.0, 2.6, 0.7], [-8.2, 5.0, 3.4, 0.7], [-4.6, 8.0, 3.0, 0.55], [7.2, 1.2, 2.2, 0.4], [4.8, -2.4, 2.6, 0.35]])
rise(lower, (x, z) => [x, z], [[-3.2, 12.0, 2.4, 0.7], [-2.6, 16.6, 2.0, 0.5], [6.8, 16.0, 1.9, 0.5]])
rise(village, vl, [[-12.2, 5.4, 3.6, 0.9], [-12.0, -6.6, 3.2, 0.7], [13.6, -5.4, 3.0, 0.8], [13.4, 5.4, 3.0, 0.8], [-1.4, 11.0, 2.0, 0.45], [5.0, 10.6, 2.2, 0.5], [-0.8, -11.4, 1.8, 0.4]])
rise(mansion, ml, [[-14.8, -5.6, 3.4, 1.0], [-14.6, 5.8, 3.4, 1.0], [13.8, 7.2, 3.8, 1.1], [13.8, -7.4, 3.8, 1.0], [-3.0, 14.4, 2.2, 0.5], [-2.4, 5.4, 1.7, 0.35]])
rise(dojo, dl, [[-8.6, -5.8, 2.6, 0.8], [9.0, -2.4, 2.4, 0.5], [2.0, -9.4, 2.4, 0.6], [8.4, 4.8, 2.6, 0.6], [-2.6, 9.0, 1.9, 0.4]])
rise(hamlet, hl, [[-8.6, -2.6, 2.4, 0.7], [8.4, 0.6, 2.2, 0.6], [4.0, 7.6, 2.4, 0.6], [-8.0, 6.6, 2.0, 0.45]])
rise(sanctuary, sl, [[-7.6, -4.8, 3.4, 1.2], [-1.2, -7.4, 2.4, 0.7], [7.0, -5.2, 2.4, 0.7], [7.6, 3.2, 2.2, 0.6], [-2.6, 7.4, 2.6, 0.7], [-10.2, 3.6, 2.6, 0.8], [2.2, 7.8, 1.8, 0.35]])
rise(spring, spl, [[-2.4, 1.6, 2.2, 0.9], [2.2, 1.4, 1.8, 0.6], [-1.2, -2.6, 1.8, 0.5]])
rise(greatTree, gtl, [[-15.0, -3.6, 5.0, 1.7], [14.6, -9.2, 5.4, 2.0], [5.0, -14.8, 4.4, 1.4], [15.2, 7.4, 5.2, 1.8], [-14.2, 9.4, 5.4, 1.9], [-1.0, 15.4, 4.4, 1.3], [-6.6, -14.4, 3.2, 0.8], [0.0, -3.0, 5.6, 0.35]])
rise(battle, bil, [[47.0, -5.0, 6.0, 5.5], [47.0, 9.5, 5.5, 4.5], [37.0, -20.0, 6.0, 4.2], [40.0, 24.0, 5.5, 3.6], [-44.5, -18.0, 6.0, 2.2], [-15.0, 28.5, 4.0, 1.2], [17.0, 27.5, 4.5, 1.4]])
rise(summit, sml, [[-21.0, -9.0, 3.4, 0.7], [21.0, -9.0, 3.4, 0.7], [-21.5, 13.0, 3.0, 0.6], [21.5, 13.0, 3.0, 0.6]])
rise(dragonHail, dhl, [
  [-20, -42, 7, 7.5], [-8, -45, 6, 5.5], [5, -44.5, 6.5, 8.5], [18, -43, 7, 6.5], [31, -35.5, 7, 7], [-32, -34.5, 7.5, 8.5], [41.5, -24, 6.5, 2.8], [-42.5, -22, 6.5, 3.1],
  [45, -9, 5.5, 2.4], [-44.5, -6, 6, 2.7], [45, 3, 4.5, 1.9], [-44.5, 5, 4, 2.5], [34, 29, 5, 2.2], [-34.5, 28, 4.5, 1.9], [13, 41, 5.5, 3.4], [-13.5, 41, 5.5, 3], [15, 33, 4, 1.4], [-14, 33.5, 3.6, 1.2],
])
rise(grandVillage, gvl, [[-8.6, 7.4, 2.6, 0.5], [8.6, -7.4, 2.6, 0.5], [-22.0, 9.0, 3.2, 0.7], [22.0, -9.0, 3.0, 0.6], [-4.4, 20.6, 2.4, 0.5], [4.4, -20.6, 2.4, 0.5]])
rise(hollow, hml, [[-15.6, 9.6, 3.4, 0.9], [15.8, 8.6, 3.2, 0.8], [-18.4, -6.0, 3.0, 0.7], [17.2, -3.0, 2.6, 0.6], [-6.0, -19.4, 2.6, 0.6], [8.0, -19.0, 2.4, 0.5]])
rise(mountain, mnl, [[-19.6, 13.6, 7.0, 2.6], [-21.4, 6.0, 5.0, 2.0], [22.6, 9.6, 6.0, 2.3], [-12.2, 19.0, 4.6, 1.4], [16.8, 18.6, 5.0, 1.7], [23.2, 1.2, 5.0, 2.0]])

/** thin walkable things the follow camera must not dip into: true = this point is blocked */
export const camBlocks: ((x: number, y: number, z: number) => boolean)[] = []
/** Set by the builders: footprints, yards and paving that keep grass and scatter away (L unset = any level). */
export const groundBlocks: { L?: Level; fn: (x: number, z: number) => boolean }[] = []

/** Is a ground spot free for grass / scattered props? */
export const isFree = (L: Level, x: number, z: number, margin = 0.3) => isOpen(L, x, z, margin) && !covered(L, x, z)
/** taken by a building */
export function covered(L: Level, x: number, z: number) {
  for (const b of groundBlocks) if ((!b.L || b.L === L) && b.fn(x, z)) return true
  return false
}
/** free as far as the terrain goes: water, paths, rims and rock, but not buildings */
export function isOpen(L: Level, x: number, z: number, margin = 0.3) {
  if (radialT(L, x, z) > 1 - margin / 8) return false
  if (pondDist(L, x, z) < 1.12) return false
  if (!awayFrom(x, z, L.stream, L.streamWidth * 1.4 + 0.2) && streamDist(L, x, z) < L.streamWidth + 0.15) return false
  if (L.basins) for (const b of L.basins) if (pondDist(b, x, z) < 1.12 || distToPolyline(x, z, b.stream) < b.streamWidth + 0.15) return false
  // nothing roots on the mountain's bare rock faces
  if (L.name === 'mountain' && steepness(L, x, z) > 0.95) return false
  for (const p of L.paths) if (!awayFrom(x, z, p.pts, p.w * 0.9) && distToPolyline(x, z, p.pts) < p.w * 0.9) return false
  for (const b of L.blockers) if (Math.hypot(x - b.x, z - b.z) < b.r) return false
  for (const r of L.rects) if (Math.abs(x - r.x) < r.hw && Math.abs(z - r.z) < r.hd) return false
  // the upper island hides the back of the lower ledge — no point growing grass there
  if (L.name === 'lower' && radialT(upper, x, z) < 0.93) return false
  // ground tucked under a higher island (village under the sanctuary rim, the sanctuary under its spring crag)
  if (L !== upper && L !== lower) for (const H of LEVELS) if (H.topY > L.topY && Math.abs(x - H.cx) < H.span * 1.3 && Math.abs(z - H.cz) < H.span * 1.3 && radialT(H, x, z) < 1.0) return false
  return true
}

export const angleOf = (x: number, z: number) => ((Math.atan2(z, x) % TAU) + TAU) % TAU

/** Centre line of the cliff stairs at t∈[0,1]: angle, radius from the upper centre, and step-top height. */
let stairTop: number | undefined
export function stairAt(t: number) {
  const top = (stairTop ??= heightAt(upper, Math.cos(STAIRS.a0) * 10.5, Math.sin(STAIRS.a0) * 10.5))
  const drop = top - lower.topY - 0.05
  const a = STAIRS.a0 + (STAIRS.a1 - STAIRS.a0) * t
  const d = t * drop + 0.2, y = top - t * drop - 0.08
  // keep clear of the wall where it bulges at the walker's feet (the rim height varies round the island)
  const R = upper.radius(a), rim = heightAt(upper, upper.cx + Math.cos(a) * R, upper.cz + Math.sin(a) * R) - 0.22
  const foot = wallRadius(upper, a, Math.max(0.05, Math.min(upper.depth, rim - y)))
  return { a, r: Math.max(wallRadius(upper, a, d), foot) + 0.35, y }
}
