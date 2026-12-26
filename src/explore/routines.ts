// Daily routines: where each inhabitant spends the day, and the small state machine that walks them through it.
//
// Every person has one `trail` (a polyline checked against the island's collision, offsets from their placement) and
// activities pinned to its nodes, so getting anywhere is just stepping along an index: no path search, no physics.
// To give someone a day: add a Routine under their id.
import * as THREE from 'three'
import { clock } from '../env/time'
import { surfaceAt } from './collision'
import { PRISON_DAYS } from './prison'
import { actOf, setNpcAct, type NpcRig } from './npcs'

type P2 = [number, number]
interface Spot {
  /** trail node to do it at, and the point (same offsets) to face */
  at: number
  face: P2
  /** pose from the character's `acts` or acts.ts; none = the character's own idle */
  act?: string
  /** seat to back into from the node */
  seat?: P2
  /** the pose is seated although it is the plain idle */
  low?: boolean
  /** seconds, before variation */
  secs?: number
}
export interface Routine {
  trail: P2[]
  spots: Record<string, Spot>
  /** spot names for morning, afternoon, evening and night; repeats weigh more */
  day: [string, string, string, string]
  /** walking speed, m/s */
  pace?: number
}

export const ROUTINES: Record<string, Routine> = {
  ...PRISON_DAYS,
  oldMaster: {
    pace: 0.7,
    trail: [[1.6, 0.4], [0, 0], [0, -1.4], [0.2, -2.6], [0.4, -2.8], [-1, -2.6], [-3, -2.6], [-4.2, -2.4], [-4.6, -4], [-4, -6]],
    spots: {
      court: { at: 1, face: [-1, -1.1] },
      pond: { at: 4, face: [-2, -6], act: 'look' },
      bridge: { at: 9, face: [-1, -6], secs: 24 },
      sit: { at: 0, face: [-1, -2], act: 'rest', secs: 40 },
    },
    day: ['court sit pond', 'court court pond bridge', 'bridge sit pond', 'sit'],
  },
  rogueNinja: { // the hideaway is closed in by the deck and the pavilion, so the whole day passes there
    pace: 1.1,
    trail: [[-1.4, -0.4], [0, 0], [0.4, 0.7]],
    spots: {
      shade: { at: 1, face: [2.9, -1] },
      drill: { at: 1, face: [-3, -0.4], act: 'drill', secs: 26 },
      edge: { at: 2, face: [3, 6], act: 'look', secs: 12 },
      crouch: { at: 0, face: [4, -2], act: 'watch', secs: 24 },
      sit: { at: 0, face: [-1, 3], act: 'rest', secs: 26 },
    },
    day: ['drill drill edge', 'shade drill crouch', 'sit shade edge', 'crouch crouch shade edge'],
  },
  resident: {
    pace: 0.95,
    trail: [[-6, -2.2], [-4.6, -1.4], [-3.4, -1.2], [-1.6, -0.6], [-0.6, -0.4], [0.8, -1.4], [2, -1.4], [2.4, -1.8], [1, -5.8]],
    spots: {
      home: { at: 4, face: [-0.1, -1.3] },
      road: { at: 2, face: [-1, -4], act: 'look' },
      bridge: { at: 8, face: [-3, -4.5], secs: 22 },
      west: { at: 0, face: [-8, -4], act: 'look' },
      garden: { at: 4, face: [-0.8, 0.8], act: 'tend', secs: 26 },
      sit: { at: 4, face: [-1, -3], act: 'rest', secs: 50 },
    },
    day: ['home garden road', 'road bridge west home', 'home bridge', 'sit'],
  },
  playfulWanderer: {
    pace: 1.3,
    trail: [[-4.8, -1.2], [-2.6, 0.4], [0, 0], [1.4, -2.6], [0, -4.8], [-0.6, -4.8]],
    spots: {
      hum: { at: 2, face: [-0.78, 0.62] },
      west: { at: 0, face: [-8, -1], act: 'scout' },
      east: { at: 3, face: [5, -3], act: 'look', secs: 9 },
      north: { at: 5, face: [-0.6, -9], secs: 12 },
      sit: { at: 2, face: [1, 4], act: 'rest', secs: 40 },
    },
    day: ['hum east north west', 'hum hum west east north', 'hum east sit', 'sit sit hum'],
  },
  mountainKeeper: {
    pace: 0.9,
    trail: [[0, 0], [3.2, 1.2], [0.8, 2.6], [-1.8, 2], [-5.4, 1.6], [-5.8, 3]],
    spots: {
      lookout: { at: 0, face: [-0.7, -0.7], secs: 24 },
      scout: { at: 0, face: [-3, -4], act: 'scout' },
      path: { at: 1, face: [5, -2], act: 'look' },
      bridge: { at: 3, face: [-3, -3], secs: 20 },
      bank: { at: 5, face: [-2, 6], act: 'look' },
      sit: { at: 0, face: [-4, -4], act: 'rest', secs: 50 },
    },
    day: ['scout bridge path', 'lookout scout bridge bank', 'lookout bridge', 'sit lookout'],
  },
  caretaker: {
    pace: 0.55,
    trail: [[-0.8, -0.2], [0, 0], [1.6, 0], [2.6, 0]],
    spots: {
      basket: { at: 1, face: [-0.33, -0.94] },
      weed: { at: 0, face: [-0.8, -2], act: 'tend', secs: 28 },
      plant: { at: 2, face: [1.2, -2], act: 'tend', secs: 28 },
      rest: { at: 3, face: [1, -2], act: 'rest', secs: 45 },
    },
    day: ['weed plant basket', 'weed basket plant rest', 'basket rest', 'rest'],
  },
  musician: {
    pace: 0.9,
    trail: [[-0.2, -2.8], [-1, -1.4], [0, 0], [1.6, 4.2], [5.8, 5.6]],
    spots: {
      sakura: { at: 2, face: [0.52, 0.85], secs: 32 },
      bridge: { at: 0, face: [-1, -8], secs: 20 },
      pond: { at: 3, face: [2.4, 6.5], secs: 30 },
      pavilion: { at: 4, face: [2, 5.5], act: 'rest', secs: 60 },
    },
    day: ['sakura bridge', 'sakura pond bridge', 'pond pavilion sakura', 'pavilion'],
  },
  monk: {
    pace: 0.6,
    trail: [[3.2, 1.8], [0, 0], [2.8, -1.6], [3.2, -3], [4.2, -3.8], [6, -4.2], [7.4, -4.4]],
    spots: {
      lawn: { at: 1, face: [1.2, 1], act: 'meditate', secs: 45 },
      stand: { at: 1, face: [1.2, 1] },
      stream: { at: 0, face: [6, 1] },
      pond: { at: 2, face: [6, -0.6], secs: 20 },
      shrine: { at: 6, face: [10, -7], secs: 24 },
      sakura: { at: 6, face: [10, -7], act: 'meditate', secs: 50 },
    },
    day: ['lawn lawn sakura', 'stand shrine pond stream', 'shrine sakura pond', 'sakura'],
  },
  merchant: {
    pace: 0.95,
    trail: [[-4, 6.8], [-5, 4.4], [-4, 2], [-3.2, 0], [0, 0], [1.6, 4.8], [5.2, 2.6], [6.2, 2.9]],
    spots: {
      count: { at: 4, face: [2, 0], secs: 22 },
      counter: { at: 2, face: [0, 2], secs: 24 },
      arrange: { at: 2, face: [-2, 2], act: 'arrange', secs: 20 },
      stock: { at: 0, face: [-2, 6.8], act: 'arrange', secs: 20 },
      market: { at: 7, face: [12, 3], act: 'look', secs: 12 },
    },
    day: ['arrange stock count', 'counter arrange count market', 'count stock', 'counter'],
  },
  maiden: {
    pace: 0.8,
    trail: [[-3.4, -7], [-1.6, -2.8], [-2.8, -1.8], [-3.2, -1.4], [-0.6, -0.6], [0, 0], [1.8, -0.2], [3.4, -2]],
    spots: {
      torii: { at: 5, face: [0.93, 0.36] },
      pray: { at: 3, face: [-5, -1.3], act: 'pray', secs: 26 },
      road: { at: 7, face: [8, -3], act: 'look' },
      pond: { at: 0, face: [-4, -9.5], secs: 18 },
      kneel: { at: 3, face: [-5, -1.3], act: 'rest', secs: 50 },
    },
    day: ['pray pond torii', 'torii road pond pray', 'pray torii', 'kneel'],
  },
  apprentice: {
    pace: 1.2,
    trail: [[1, -2.2], [0, 0], [2.2, 1.6], [0.6, 3.4], [0.8, 4]],
    spots: {
      cuts: { at: 1, face: [0.3, 0.95], secs: 24 },
      cuts2: { at: 2, face: [0, 0], secs: 18 },
      gate: { at: 4, face: [2, 8], act: 'stand', secs: 8 },
      pause: { at: 2, face: [6, -2], act: 'stand', secs: 8 },
      rest: { at: 0, face: [0, 2], act: 'rest', secs: 20 },
    },
    day: ['cuts cuts2 cuts pause', 'cuts rest cuts2 gate', 'cuts rest gate rest', 'rest'],
  },
  herbalist: {
    pace: 0.9,
    trail: [[0, 0], [0.6, 2.8], [0.8, 3], [2.8, 5], [-2.2, 5.2]],
    spots: {
      examine: { at: 0, face: [0.2, 1] },
      gather: { at: 0, face: [1, 0.6], act: 'gather', secs: 24 },
      gather2: { at: 3, face: [4, 6], act: 'gather', secs: 24 },
      gather3: { at: 4, face: [-3.4, 6], act: 'gather', secs: 22 },
      stream: { at: 2, face: [4, 1.5], act: 'look' },
      sit: { at: 0, face: [1, 1], act: 'rest', secs: 50 },
    },
    day: ['gather gather2 gather3 examine', 'examine gather2 stream gather3', 'examine stream', 'sit'],
  },
  storyteller: {
    pace: 0.55,
    trail: [[2.6, 3], [-0.5, 0.2], [-0.8, -2.4], [-0.4, -2.6], [0, -4]],
    spots: {
      tell: { at: 1, face: [-1.43, 0.56], seat: [0, 0], low: true, secs: 34 },
      read: { at: 1, face: [-1.43, 0.56], seat: [0, 0], act: 'read', secs: 34 },
      fountain: { at: 0, face: [3, -1], act: 'stand' },
      blossom: { at: 4, face: [0.4, -8], act: 'stand' },
    },
    day: ['read blossom tell', 'tell tell read fountain', 'tell fountain', 'read read tell'],
  },
  fisherman: {
    pace: 0.85,
    trail: [[0.6, -2.4], [0.4, -1.2], [-0.5, 0.1], [-0.6, 1]],
    spots: {
      fish: { at: 2, face: [-1.47, 0.33], seat: [0, 0], low: true, secs: 40 },
      adjust: { at: 2, face: [-1.47, 0.33], seat: [0, 0], act: 'adjust', secs: 12 },
      wash: { at: 3, face: [-2, 0.4], act: 'wash', secs: 14 },
      stretch: { at: 0, face: [-2, -0.6], act: 'stand', secs: 12 },
      doze: { at: 2, face: [-1.47, 0.33], seat: [0, 0], act: 'doze', secs: 50 },
    },
    day: ['stretch adjust fish', 'fish fish adjust wash', 'fish wash doze stretch', 'doze'],
  },
  warrior: {
    pace: 1.1,
    trail: [[8.4, 1], [2.2, 1.4], [1.8, 2.4], [0, 0], [-3.2, 2.4]],
    spots: {
      guard: { at: 3, face: [0.3, 0.95], secs: 20 },
      gate: { at: 2, face: [2.5, -4], secs: 26 },
      kata: { at: 3, face: [-3, -1], act: 'kata', secs: 28 },
      patrol: { at: 0, face: [9, -4], act: 'look', secs: 10 },
      fire: { at: 4, face: [-4.6, 3], act: 'rest', secs: 30 },
    },
    day: ['kata kata guard', 'gate kata patrol guard', 'gate patrol fire', 'gate gate patrol fire'],
  },
  artist: {
    pace: 0.8,
    trail: [[3.6, -1.6], [1.4, -0.8], [0.4, 0.8], [0.6, -0.5], [0, 0]],
    spots: {
      paint: { at: 4, face: [-0.72, 0.7], secs: 34 },
      observe: { at: 3, face: [-0.45, 0.45], act: 'observe', secs: 9 },
      view: { at: 2, face: [-1, 5], act: 'stand', secs: 12 },
      meadow: { at: 0, face: [6, -6], act: 'stand', secs: 14 },
      sit: { at: 1, face: [-1, 2], act: 'rest', secs: 50 },
    },
    day: ['paint paint observe view', 'paint observe view meadow', 'view observe paint', 'sit'],
  },
}

/** hours at which morning, afternoon, evening and night begin */
const PARTS = [5, 11, 17.6, 20.5]
const partOf = (h: number) => { for (let i = 3; i >= 0; i--) if (h >= PARTS[i]) return i; return 3 }
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const { damp, clamp, smoothstep } = THREE.MathUtils

export interface Life {
  rig: NpcRig
  def: Routine
  home: THREE.Vector3
  homeYaw: number
  /** personal clock error (hours), so a village never changes shift in unison */
  late: number
  part: number
  spot: string
  /** what is happening: at the spot, walking there, or turning to face it */
  doing: 'spot' | 'walk' | 'turn'
  left: number
  /** last trail node passed */
  node: number
  yaw: number
  speed: number
  yawRate: number
  /** ground height being eased to, and metres until it is sampled again */
  ground: number
  sample: number
  /** 0 beside the seat → 1 on it */
  slide: number
  /** pose must be refreshed even though nobody saw it change */
  stale: boolean
  solid?: { x: number; z: number; y0: number; y1: number }
}

export const spotOf = (l: Life) => l.def.spots[l.spot]
/** Seated or on the ground: the body stays put in conversation. */
export const isLow = (l: Life) => l.doing === 'spot' && !!(spotOf(l).low || l.rig.act?.low)
const yawAt = (l: Life, s: Spot) => { const [x, z] = l.def.trail[s.at]; return Math.atan2(s.face[0] - x, s.face[1] - z) }

export function makeLife(rig: NpcRig, y0: number): Life {
  const l: Life = {
    rig, def: ROUTINES[rig.id], home: rig.root.position.clone(), homeYaw: rig.root.rotation.y, late: (Math.random() - 0.5) * 0.7,
    part: -1, spot: '', doing: 'spot', left: 0, node: 0, yaw: 0, speed: 0, yawRate: 0, ground: y0, sample: 0, slide: 0, stale: true,
  }
  // furniture stays behind when its owner gets up, so the figure's bounds must reach it from anywhere on the trail
  if (rig.bones.ground) {
    const far = Math.max(...l.def.trail.map(([x, z]) => Math.hypot(x, z)))
    for (const o of rig.far ? [...rig.near, rig.far] : rig.near) o.boundingSphere!.radius = (rig.def.bound ?? 1.6) + far
  }
  return l
}

function choose(l: Life) {
  const list = l.def.day[l.part].split(' '), other = list.filter((s) => s !== l.spot)
  const from = other.length ? other : list
  return from[Math.floor(Math.random() * from.length)]
}
const stay = (l: Life) => (spotOf(l).secs ?? 15) * (0.7 + Math.random() * 0.6)
function settle(l: Life) {
  l.doing = 'spot'
  l.left = stay(l)
  const s = spotOf(l)
  setNpcAct(l.rig, s.act ? actOf(l.rig.def, s.act) : undefined)
}
/** Straight to the spot: only for someone nobody can see. */
function appear(l: Life) {
  const s = spotOf(l), [x, z] = s.seat ?? l.def.trail[s.at], p = l.rig.root.position
  l.node = s.at
  l.speed = l.yawRate = 0
  l.yaw = l.rig.root.rotation.y = yawAt(l, s)
  p.x = l.home.x + x
  p.z = l.home.z + z
  p.y = l.ground = heightNear(l, p.x, p.z, s.seat ? l.home.y : Infinity)
  settle(l)
  l.slide = 1
  l.rig.fade = 0
  l.stale = true
}
/** Ground under a trail point: near the present height while walking, near home level after a jump. */
function heightNear(l: Life, x: number, z: number, from: number) {
  const h = surfaceAt(x, z, (from === Infinity ? l.home.y + 0.9 : from) + 0.45).h
  return Number.isFinite(h) ? h : l.home.y
}

/**
 * Advance one inhabitant. `hidden`: out of everyone's sight, so they may simply be where they ought to be.
 * `held`: a visitor is close, so whatever they were doing waits.
 */
export function live(l: Life, dt: number, hidden: boolean, held: boolean) {
  const { rig, def } = l, pos = rig.root.position, part = partOf((clock.current + l.late + 24) % 24)
  if (part !== l.part) {
    const first = l.part < 0
    l.part = part
    // finish up in one's own time
    if (first || !def.day[part].split(' ').includes(l.spot)) l.left = first || hidden ? 0 : Math.min(l.left, Math.random() * 8)
    if (first) return (l.spot = choose(l)), appear(l)
  }
  l.yawRate = 0
  if (l.doing === 'spot') {
    const s = spotOf(l)
    if (s.seat && l.slide < 1) { // back onto the seat while the pose blends
      l.slide = Math.min(1, l.slide + dt / 0.9)
      const k = smoothstep(l.slide, 0, 1), n = def.trail[s.at]
      pos.x = l.home.x + n[0] + (s.seat[0] - n[0]) * k
      pos.z = l.home.z + n[1] + (s.seat[1] - n[1]) * k
      pos.y = l.ground + (l.home.y - l.ground) * k
    }
    if (held || (l.left -= dt) > 0) return
    const next = choose(l), was = s
    if (next === l.spot) return void (l.left = stay(l))
    l.spot = next
    if (hidden) return appear(l)
    const to = spotOf(l)
    if (to.at === was.at && !!to.seat === !!was.seat && Math.abs(turn(yawAt(l, to), l.yaw)) < 0.05) return settle(l)
    l.doing = 'walk'
    if (was.seat) (l.slide = 0), (l.ground = l.home.y)
    setNpcAct(rig, actOf(rig.def, 'stand') ?? undefined)
    return
  }
  const s = spotOf(l)
  if (hidden) return appear(l)
  if (l.doing === 'turn') {
    l.speed = damp(l.speed, 0, 8, dt)
    if (held) return
    const d = turn(rig.root.rotation.y, (l.yaw = yawAt(l, s))), step = clamp(d * 4, -2.2, 2.2) * dt
    rig.root.rotation.y += step
    // small steps on the spot
    l.speed = Math.max(l.speed, Math.min(0.3, Math.abs(d) * 0.5))
    if (Math.abs(d) < 0.04) (l.speed = 0), settle(l)
    return
  }
  // walking: ease off for a visitor, for corners and before the stop
  const [tx, tz] = def.trail[l.node], dx = l.home.x + tx - pos.x, dz = l.home.z + tz - pos.z, dist = Math.hypot(dx, dz), last = l.node === s.at
  if (dist < (last ? 0.04 : 0.2)) {
    if (last) (l.doing = 'turn'), (l.slide = 0)
    else l.node += Math.sign(s.at - l.node)
    return
  }
  const err = turn(rig.root.rotation.y, Math.atan2(dx, dz)), pace = def.pace ?? 0.9
  const want = held ? 0 : pace * Math.max(0, Math.cos(err)) ** 2 * (last ? Math.min(1, 0.2 + dist * 1.6) : 1)
  l.speed = damp(l.speed, want, held ? 9 : 4, dt)
  if (held && l.speed < 0.02) l.speed = 0
  if (!held) {
    const step = clamp(err * 5, -2.8, 2.8) * dt
    rig.root.rotation.y += step
    l.yaw = rig.root.rotation.y
    l.yawRate = step / Math.max(dt, 1e-3)
  }
  const go = Math.min(l.speed * dt, dist)
  pos.x += (dx / dist) * go
  pos.z += (dz / dist) * go
  if ((l.sample -= go) <= 0) {
    l.sample = 0.12
    const a = Math.min(0.15, dist)
    l.ground = heightNear(l, pos.x + (dx / dist) * a, pos.z + (dz / dist) * a, pos.y)
  }
  pos.y = damp(pos.y, l.ground, 9, dt)
}

/** Stool, tub or easel: hold the root-level bone where the furniture was set down. Runs after posing. */
export function pinFurniture(l: Life) {
  const g = l.rig.bones.ground
  if (!g) return
  const { position: p, rotation, scale } = l.rig.root, a = -rotation.y, x = l.home.x - p.x, z = l.home.z - p.z
  g.position.set((x * Math.cos(a) + z * Math.sin(a)) / scale.x, (l.home.y - p.y) / scale.x, (z * Math.cos(a) - x * Math.sin(a)) / scale.x)
  g.quaternion.setFromAxisAngle(UP, l.homeYaw + a)
}
const UP = new THREE.Vector3(0, 1, 0)
