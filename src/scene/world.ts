// Single source of truth for the island layout: shapes, heights and placements.
// Everything that sits on the ground asks heightAt() so props, water and terrain agree.
import { fbm2, fbm3, smoothstep } from '../lib/noise'

export type V2 = [number, number]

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
}

export interface Level {
  name: 'upper' | 'lower' | 'village' | 'mansion' | 'dojo' | 'hamlet' | 'sanctuary' | 'spring' | 'greatTree' | 'mountain'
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
  /** a gentle dip (flower valley) carved into the lawn */
  bowl?: { x: number; z: number; r: number; d: number }
}

const TAU = Math.PI * 2

// ---------- shapes ----------
const upperRadius = (a: number) =>
  10.6 + 0.6 * Math.sin(2 * a + 0.5) + 0.45 * Math.sin(3 * a + 2) + 0.25 * Math.sin(5 * a + 1) + 0.12 * Math.sin(9 * a + 3)

const lowerRadius = (a: number) =>
  6.3 + 0.55 * Math.sin(2 * a + 1.2) + 0.35 * Math.sin(3 * a) + 0.2 * Math.sin(5 * a + 2) + 0.1 * Math.sin(8 * a + 1)

/** Radius of the upper body's rock wall at a given depth below the top (cliff, then taper). */
export function bodyRadius(level: Level, a: number, depth: number) {
  const R = level.radius(a)
  const t = Math.min(1, depth / level.depth)
  const cliff = ({ upper: 0.42, lower: 0.25 } as Partial<Record<Level['name'], number>>)[level.name] ?? 0.34
  if (t < cliff) return R * (1 - 0.14 * Math.pow(t / cliff, 1.6))
  const k = (t - cliff) / (1 - cliff)
  return R * 0.86 * Math.pow(1 - k, 1.25)
}

/** Displacement shared by the rock mesh and anything that wants to sit on it. */
export function rockOffset(L: Level, a: number, d: number) {
  const v = d / L.depth
  const n = fbm3(Math.cos(a) * 2.2 + L.seed, d * 0.33, Math.sin(a) * 2.2, 4)
  const strata = 0.22 * Math.sin(d * 2.4 + n * 3)
  return n * (0.35 + 1.1 * v) + strata * (1 - v)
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
  veg: { grass: 34000, reeds: 420, flowers: 1400, damp: 80, vines: 110 },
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
  veg: { grass: 9000, reeds: 200, flowers: 700, damp: 170, vines: 60, bamboo: [0.55, 0.2] },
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
  veg: { grass: 36000, reeds: 700, flowers: 1700, damp: 160, vines: 150, bamboo: [0.6, 0.3] },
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
  veg: veg(12000, 240, 2600, 70, { hue: 0.012, vines: 150, tint: [0.98, 1.05, 0.95], palette: ['#f6b7cc', '#fff6ee', '#e88aa9', '#c9b3f0', '#ffd8e4'] }),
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
  veg: veg(6000, 50, 260, 30, { hue: -0.03, vines: 110, tint: [1.07, 1.02, 0.84], bamboo: [0.85, 0.45], palette: ['#fff6e6', '#f4c2d2', '#ffe08a'] }),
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
  veg: veg(11000, 300, 1300, 120, { hue: 0.004, vines: 110, palette: ['#ffd75e', '#ff9b6b', '#fff6e8', '#f4a3bd', '#b9d36a'] }),
})

/** the spring crag: a small high islet on the sanctuary's south-west shoulder, feeding its waterfall */
export const spl = frame([-27.6, 37.5])
export const spring = level({
  name: 'spring', cx: spl(0, 0)[0], cz: spl(0, 0)[1], topY: 2.6, depth: 10, seed: 97, span: 5.6,
  radius: (a) => 4.3 + 0.35 * Math.sin(2 * a + 1) + 0.25 * Math.sin(3 * a + 2) + 0.1 * Math.sin(7 * a),
  pond: { x: spl(-0.8, 0.1)[0], z: spl(-0.8, 0.1)[1], r: 0.85 },
  stream: [],
  streamWidth: 0.42,
  veg: veg(1300, 40, 220, 70, { hue: 0.035, vines: 90 }),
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
  veg: veg(13000, 420, 2400, 320, { hue: 0.03, vines: 230, tint: [0.93, 1.03, 1.0], bamboo: [0.8, 0.45], palette: ['#fffaf0', '#b9a3f0', '#9fd3ff', '#f4a3bd', '#e3f0ff'] }),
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
  veg: veg(11000, 320, 1600, 220, { hue: 0.025, vines: 220, tint: [0.9, 1.04, 0.9], bamboo: [0.95, 0.55], palette: ['#fffaf0', '#b8e89e', '#ffe694', '#f6b8cc', '#a9d9ff'] }),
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
  stream: [mnl(-5.0, -8.5), mnl(-2.6, -3.5), mnl(0.1, 1.8), mnl(2.5, 7.2), mnl(5.4, 13.0), mnl(8.2, 18.8), mtnOut],
  streamWidth: 2.05,
  streamDepth: 1.15,
  veg: veg(14000, 420, 2200, 260, { hue: 0.008, vines: 260, tint: [0.97, 1.03, 0.96], bamboo: [0.85, 0.5], palette: ['#f8c0d2', '#fff8f2', '#e99ab4', '#ffd876', '#b8d69a'] }),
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
    headPond: { x: mnl(-9.2, -13.8)[0], y: mountain.topY + 11.92, z: mnl(-9.2, -13.8)[1], r: 3.0 },
  }
})()

/** World free-camera bounds shared by App.tsx and Explorer.tsx. */
export const WORLD_BOUNDS = {
  min: [-92, -65, -92] as [number, number, number],
  max: [90, 95, 68] as [number, number, number],
}

LEVELS.push(greatTree, mountain)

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
  dojo.paths.push({ pts: [dl(-4.8, 2.6), dl(-7.8, 0.2), L_.mountainDojo.a], w: 0.5, earth: true })

  // The Great Tree Village: organic mossy paths weaving between all 5 ancient trees and the pond
  greatTree.paths.push(
    { pts: [L_.greatTree.b, gtl(-8.6, -12.8), gtl(-7.6, -7.2), gtl(-6.0, -2.6), gtl(-2.8, 0.4), gtl(0.2, 2.2)], w: 0.65 },
    { pts: [gtl(-2.8, 0.4), gtl(-5.2, 4.6), gtl(-2.4, 8.2), gtl(2.4, 8.6)], w: 0.55 },
    { pts: [gtl(-2.8, 0.4), gtl(3.4, -1.0), gtl(6.6, -3.4), gtl(10.2, -3.0)], w: 0.55 },
    { pts: [gtl(3.4, -1.0), gtl(6.2, 2.4), gtl(9.8, 4.0)], w: 0.55 },
    { pts: [gtl(-6.0, -2.6), gtl(-9.4, 2.2), gtl(-8.6, 6.2)], w: 0.48 },
    { pts: [gtl(3.4, -1.0), gtl(2.6, -6.4), gtl(4.6, -10.0)], w: 0.48 },
  )

  // The Great Mountain River Village: organically curved walking promenades along BOTH banks & bridges
  mountain.paths.push(
    // West bank riverside promenade (curves gently along the west bank from south bridge to plunge pool lookout)
    { pts: [L_.mountain.b, mnl(-5.6, 17.6), mnl(-5.2, 13.4), mnl(-5.8, 9.8), mnl(-5.8, 6.2), mnl(-6.6, 2.2), mnl(-7.4, -1.8), mnl(-7.2, -4.6), mnl(-4.2, -6.2)], w: 0.72 },
    // East bank riverside promenade (connects eastern cottages, ryokan courtyard, pavilion, and pagoda stairs)
    { pts: [L_.mountainDojo.b, mnl(16.6, 6.4), mnl(11.6, 11.4), mnl(10.4, 7.6), mnl(9.2, 3.8), mnl(8.6, 0.6), mnl(7.8, -2.6), mnl(5.4, -5.6), mnl(1.8, -6.4)], w: 0.72 },
    // West bank back garden lane linking west cottages & kura
    { pts: [mnl(-6.6, 2.2), mnl(-10.2, 4.2), mnl(-11.0, 7.6), mnl(-8.4, 11.0), mnl(-5.2, 13.4)], w: 0.48, earth: true },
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
function distToSeg(px: number, pz: number, a: V2, b: V2) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t)
}
export function distToPolyline(x: number, z: number, pts: V2[]) {
  let d = Infinity
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distToSeg(x, z, pts[i], pts[i + 1]))
  return d
}

export function pondDist(L: Level, x: number, z: number) {
  const dx = x - L.pond.x, dz = z - L.pond.z
  const a = Math.atan2(dz, dx)
  const wobble = 1 + 0.13 * Math.sin(3 * a + 1) + 0.07 * Math.sin(5 * a + 2)
  return Math.hypot(dx * 0.92, dz * 1.06) / (L.pond.r * wobble)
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
    mtn = mtn * (1 - plat) + 11.95 * plat
    // Carve natural recessed amphitheater drop straight into the waterfall plunge basin
    const poolCut = smoothstep(6.8, 3.2, Math.hypot(lx + 4.8, lz + 8.2))
    mtn *= 1 - poolCut * 0.98
    h += Math.max(mtn, pagHill)
    // Level pagoda summit so the 3-tier foundation sits cleanly
    const pagFlat = smoothstep(4.5, 3.1, pagR)
    if (pagFlat > 0) h = h * (1 - pagFlat) + (L.topY + 5.15) * pagFlat
  }
  const pond = 0.8 * smoothstep(1.0, 0.3, pondDist(L, x, z))
  const sd = distToPolyline(x, z, L.stream)
  const stream = (L.streamDepth ?? 0.42) * smoothstep(L.streamWidth, L.streamWidth * 0.3, sd)
  h -= Math.max(pond, stream)
  if (L.bowl) h -= L.bowl.d * smoothstep(L.bowl.r, 0, Math.hypot(x - L.bowl.x, z - L.bowl.z))
  return h
}

/** Set by the builders: footprints, yards and paving that keep grass and scatter away (L unset = any level). */
export const groundBlocks: { L?: Level; fn: (x: number, z: number) => boolean }[] = []

/** Is a ground spot free for grass / scattered props? */
export function isFree(L: Level, x: number, z: number, margin = 0.3) {
  if (radialT(L, x, z) > 1 - margin / 8) return false
  if (pondDist(L, x, z) < 1.12) return false
  if (distToPolyline(x, z, L.stream) < L.streamWidth + 0.15) return false
  for (const p of L.paths) if (distToPolyline(x, z, p.pts) < p.w * 0.9) return false
  for (const b of L.blockers) if (Math.hypot(x - b.x, z - b.z) < b.r) return false
  for (const r of L.rects) if (Math.abs(x - r.x) < r.hw && Math.abs(z - r.z) < r.hd) return false
  // the upper island hides the back of the lower ledge — no point growing grass there
  if (L.name === 'lower' && radialT(upper, x, z) < 0.93) return false
  // ground tucked under a higher island (village under the sanctuary rim, the sanctuary under its spring crag)
  if (L !== upper && L !== lower) for (const H of LEVELS) if (H.topY > L.topY && radialT(H, x, z) < 1.0) return false
  for (const b of groundBlocks) if ((!b.L || b.L === L) && b.fn(x, z)) return false
  return true
}

export const angleOf = (x: number, z: number) => ((Math.atan2(z, x) % TAU) + TAU) % TAU

/** Centre line of the cliff stairs at t∈[0,1]: angle, radius from the upper centre, and step-top height. */
let stairTop: number | undefined
export function stairAt(t: number) {
  const top = (stairTop ??= heightAt(upper, Math.cos(STAIRS.a0) * 10.5, Math.sin(STAIRS.a0) * 10.5))
  const drop = top - lower.topY - 0.05
  const a = STAIRS.a0 + (STAIRS.a1 - STAIRS.a0) * t
  const d = t * drop + 0.2
  return { a, r: wallRadius(upper, a, d) + 0.35, y: top - t * drop - 0.08 }
}
