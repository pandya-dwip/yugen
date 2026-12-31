// How a fighter looks: laid over the walking and idling the rigs already do, and eased in and out, so nothing outside a
// fight changes. A pose is a short row of numbers in character space (see Hold): the hands go to the weapon by two-bone
// IK, on the Samurai's joints as on the roster's, and the feet are planted and step with the ground actually covered.
import * as THREE from 'three'
import { J, mix, smoothstep } from '../explore/characters/kit'
import { boneMatrix, hangSleeves, reach, type NpcRig, type Pose, type Reach } from '../explore/characters/rig'
import { ANKLE, WRIST, type SamuraiRig } from '../explore/samurai'
import { buildArms, type Arms, type Chain } from './arms'
import { RULES, WEAPONS, type Hold, type Move, type Style, type Weapon, type WeaponId } from './data'
import { LOOKS } from './arsenal'
import { reachOf, type Fighter } from './fighter'

type Rig = SamuraiRig | NpcRig
// r 0–2 · d 3–5 · edge 6–8 · l 9–11 · ld 12–14 · twist · lean · crouch · step · roll
// · turn · hop · hips aside · hips ahead · left foot x, z · right foot x, z · raised foot · spin · hips turned · left grip · right grip
const N = 33, HIP = 30, GRIP = 31, SLIDE = 32, TWIST = 15, LEAN = 16, CROUCH = 17, STEP = 18, ROLL = 19, TURN = 20, HOP = 21, SX = 22, SZ = 23, LX = 24, LZ = 25, RX = 26, RZ = 27, UP = 28, SPIN = 29, ROUND = Math.PI * 2
const row = () => new Float32Array(N)
const goal = row(), A = row(), B = row(), C = row(), G1 = row(), G2 = row()

/** a hold as this fighter does it; `leap`: the moment of the cut; `wide`: arms and blade go round with the chest */
function put(o: Float32Array, h: Hold, w: Weapon, s: Style, carry: number, leap = 0, wide = 0) {
  const k = s.stance, y = s.body
  o.set(h.r, 0)
  o.set(h.d, 3)
  o[1] += k.up * carry
  o[2] += k.ahead * carry
  o[4] += k.point * carry
  if (typeof w.grip !== 'number') {
    const t = h.twist ?? 0
    if (h.l || w.grip === 'pair') o.set(h.l ?? w.ready.l!, 9)
    // a hand with nothing to do balances the one that has: out ahead while that one is drawn back, back to the hip as it goes
    else (o[9] = 0.24 + 0.1 * Math.abs(t)), (o[10] = 1.14 - 0.14 * t), (o[11] = 0.2 - 0.42 * t)
    if (y.idle && w.grip === 'free' && !w.heavies[0].fling && carry === 1) o.set(y.idle, 9)
    o.set(h.ld ?? FREED, 12)
    o[10] += k.up * carry
    o[11] += k.ahead * carry
    o[13] += k.point * carry * 0.6
  }
  o[6] = 0; o[7] = -1; o[8] = 0.15
  const tw = Math.max(-1.15, Math.min(1.15, (h.twist ?? 0) * (wide ? 1.4 : 1))), cr = h.crouch ?? 0, f = h.feet, front = 0.17 * k.width + (h.step ?? 0), back = -0.2 * k.width, x = 0.1 + 0.03 * k.width
  o[TWIST] = tw * y.twist + k.twist * carry * 0.5
  o[LEAN] = (h.lean ?? 0) * y.lean + k.lean * (0.4 + 0.6 * carry)
  o[CROUCH] = cr * (cr > 0 ? y.crouch : 1) + k.crouch * 0.4 + y.sink
  o[TURN] = h.turn ?? 0
  o[HOP] = (h.hop ?? 0) * y.hop + y.leap * leap
  o[SX] = (h.sx ?? 0) + y.slip * Math.max(-1, Math.min(1, tw * 2))
  o[SZ] = h.sz ?? 0
  o[LX] = f ? f[0] * y.wide : x
  o[LZ] = f ? f[1] : k.lead > 0 ? front : back
  o[RX] = f ? f[2] * y.wide : -x
  o[RZ] = f ? f[3] : k.lead > 0 ? back : front
  o[UP] = (h.up ?? 0) * y.up
  o[SPIN] = h.spin ?? 0
  o[STEP] = h.step ?? 0
  o[ROLL] = 0
  o[HIP] = o[TWIST] * 0.6
  o[GRIP] = h.grip ?? (typeof w.grip === 'number' ? w.grip : 0)
  o[SLIDE] = h.slide ?? 0
  if (wide) {
    const a = o[TWIST] * 0.62 * wide, cs = Math.cos(a), sn = Math.sin(a)
    for (let i = 0; i < 15; i += 3) if (i !== 6) { const px = o[i], pz = o[i + 2]; (o[i] = px * cs + pz * sn), (o[i + 2] = pz * cs - px * sn) }
  }
}
/** when the visible cut starts and ends (seconds into the attack), so the blade is there when it counts; a gathered one is already wound */
export const cutFrom = (f: Fighter) => f.wind * (f.charge > 0 && f.move === f.weapon.charged ? 0.06 : f.weapon.feel.start)
export const cutTo = (f: Fighter) => f.wind + f.hit * f.weapon.feel.end
const whole = (a: number) => Math.round(a / ROUND) * ROUND
const FREED = [-0.2, 0.6, 0.75]
/** between two poses; what points somewhere swings round rather than shrinking through nothing (by way of overhead, if opposite) */
const blend = (o: Float32Array, a: Float32Array, b: Float32Array, k: number) => {
  for (const i of DIRS) {
    const la = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1, lb = Math.hypot(b[i], b[i + 1], b[i + 2]) || 1
    let x = a[i] / la, y = a[i + 1] / la, z = a[i + 2] / la
    const u = b[i] / lb, v = b[i + 1] / lb, w = b[i + 2] / lb, dot = x * u + y * v + z * w
    if (dot < -0.4) { const p = 0.9 * (-0.4 - dot) * (1 - k); y += p; z += p * 0.3; const l = Math.hypot(x, y, z); (x /= l), (y /= l), (z /= l) }
    const t = Math.acos(Math.max(-1, Math.min(1, x * u + y * v + z * w))), sn = Math.sin(t), p = sn < 1e-3 ? 1 - k : Math.sin((1 - k) * t) / sn, q = sn < 1e-3 ? k : Math.sin(k * t) / sn
    tmp[i] = x * p + u * q; tmp[i + 1] = y * p + v * q; tmp[i + 2] = z * p + w * q
  }
  for (let i = 0; i < N; i++) o[i] = (i >= 3 && i < 9) || (i >= 12 && i < 15) ? tmp[i] : a[i] + (b[i] - a[i]) * k
}
const DIRS = [3, 6, 12], tmp = row()
const out = (u: number) => 1 - (1 - Math.min(1, u)) ** 3
const HURT: Hold = { r: [-0.2, 1.06, 0.26], d: [-0.35, 0.8, 0.35], l: [0.22, 1.1, 0.24], ld: [0.35, 0.8, 0.35], twist: 0.3, lean: -0.24, crouch: 0.07 }
const REEL: Hold = { r: [-0.3, 1.46, 0.2], d: [-0.5, 0.75, -0.45], l: [0.32, 1.4, 0.16], ld: [0.5, 0.75, -0.45], twist: -0.45, lean: -0.24, crouch: 0.08 }
const BROKEN: Hold = { r: [-0.2, 0.86, 0.34], d: [0.1, -0.5, 0.75], l: [0.2, 0.86, 0.32], ld: [-0.1, -0.5, 0.75], twist: -0.15, lean: 0.36, crouch: 0.14 }
const DOWN: Hold = { r: [-0.12, 0.96, 0.4], d: [0.05, -0.92, 0.3], l: [0.14, 0.92, 0.36], ld: [-0.05, -0.92, 0.3], lean: 0.42, crouch: 0.45 }

/** the attack as it stands at `t`: wound up, cutting, or running out and coming back */
function swing(o: Float32Array, f: Fighter, m: Move, t: number) {
  const w = f.weapon, s = f.style, cut = cutFrom(f), end = cutTo(f), feel = w.feel, wide = m.arc > 0.8 && !m.fling ? 1 : 0
  if (t < cut) return put(o, m.from, w, s, 0, 0, wide), edge(o, m)
  put(B, m.via, w, s, 0, 1, wide)
  put(C, m.to, w, s, 0, 0, wide)
  if (t < end) {
    const u = (t - cut) / (end - cut), k = (u * u * (3 - 2 * u) * 0.5 + u * 0.5) ** (feel.snap * s.body.snap)
    put(A, m.from, w, s, 0, 0, wide)
    for (let i = 0; i < N; i++) o[i] = (1 - k) ** 2 * A[i] + 2 * k * (1 - k) * (2 * B[i] - (A[i] + C[i]) / 2) + k * k * C[i]
    return edge(o, m)
  }
  // the blow runs out a little past where it struck and is held there, balanced: the next one starts from that; only
  // if none comes does the weapon make its own gesture and go back to rest. Turns already made are not unmade.
  const v = (t - end) / (f.dur - end), q = HELD + (1 - HELD) * feel.peak, on = 0.14 * out(v / HELD)
  C.forEach((x, i) => { A[i] = i < TURN ? x + (x - B[i]) * on * (i < TWIST ? 0.7 : 1) : x })
  A[CROUCH] = C[CROUCH] + 0.02 * out(v / HELD)
  edge(A, m)
  if (v < HELD) return o.set(A)
  put(C, w.settle, w, s, 0.4)
  put(B, w.ready, w, s, 1)
  C[TURN] += whole(A[TURN]); B[TURN] += whole(A[TURN])
  C[SPIN] += whole(A[SPIN]); B[SPIN] += whole(C[SPIN])
  if (v < q) blend(o, A, C, smoothstep(0, 1, (v - HELD) / (q - HELD)))
  else blend(o, C, B, smoothstep(0, 1, (v - q) / (1 - q)))
}
/** share of the recovery the follow-through is held for: up to where the next attack may begin */
const HELD = 0.42

/** what the state asks for, into `goal`; returns how much of it to show over the pose it came from */
function aim(f: Fighter, time: number, side: number, ahead: number): number {
  const w = f.weapon, s = f.style, t = f.t
  if (f.state === 'attack' && f.move) {
    // from the ground up: feet and hips set off first, the chest after them, then the hands, and the blade's point last
    const m = f.move, cut = cutFrom(f), lead = Math.min(0.055, cut * 0.35) * (f.heavy ? 1.3 : 1)
    swing(goal, f, m, t)
    swing(G1, f, m, t + lead)
    swing(G2, f, m, t + lead * 0.5)
    for (let i = TWIST; i < N; i++) if (i !== SPIN && i !== GRIP && i !== SLIDE && i !== HOP) goal[i] = (i === TWIST || i === LEAN || i === TURN ? G2 : G1)[i]
    if (t < cut) {
      // winding up, then coiled a touch further just before it goes
      goal[HIP] *= 1 + 0.15 * smoothstep(0.5, 1, t / cut)
      steer(f, 1)
      return out(t / (cut * 0.95))
    }
    steer(f, 1 - smoothstep(0.5, 1, (t - cut) / (f.dur - cut)))
    return 1
  }
  if (f.state === 'guard') {
    put(goal, w.block, w, s, 0.25)
    // what it stops is felt through the arms
    const hit = Math.min(1, Math.hypot(f.vx, f.vz) / 3)
    goal[2] -= 0.09 * hit
    goal[11] -= 0.09 * hit
    goal[LEAN] -= 0.18 * hit
    goal[SZ] -= 0.13 * hit
    goal[CROUCH] += 0.07 * hit
    // a parry turns the other's weapon off its line and steps into the gap
    const p = f.counter > 0 ? (RULES.counterTime - f.counter) / 0.3 : 1
    if (p < 1) {
      const u = Math.sin(Math.PI * p)
      goal[0] -= 0.2 * u; goal[1] += 0.1 * u; goal[2] += 0.13 * u
      goal[3] -= 0.8 * u; goal[5] += 0.5 * u
      goal[TWIST] -= 0.5 * u; goal[SZ] += 0.14 * u; goal[LEAN] += 0.1 * u; goal[LZ] += 0.16 * u
    }
    return out(t / 0.09)
  }
  if (f.state === 'charge' && f.move) {
    // drawn back and down a little further as it fills, then held, taut
    put(goal, f.move.from, w, s, 0)
    edge(goal, f.move)
    const c = f.charge, shake = Math.sin(time * 46) * 0.0035 * c * c
    goal[TWIST] *= 1 + 0.12 * c
    goal[CROUCH] += 0.05 * c
    if (f.move.whirl) goal[SPIN] += f.move.whirl * (t < 1 ? 0.3 * t + 0.5 * t * t : 0.8 + 1.3 * (t - 1))
    goal[0] += shake
    goal[1] += shake - 0.03 * c
    return out(t / 0.4)
  }
  if (f.state === 'hurt') {
    put(goal, HURT, w, s, 0)
    // turned the way the blow went, and thrown much further by a heavy one
    const n = f.force, far = n ? 1 + 0.45 * n : 0.65, air = Math.sin(Math.PI * Math.min(1, t / (f.dur * 0.6)))
    goal[TWIST] *= f.side * far
    goal[ROLL] = 0.12 * f.side * far
    goal[SZ] = -0.08 * far
    if (f.react === 'fold') (goal[LEAN] = 0.42 * far), (goal[CROUCH] = 0.1 * far), (goal[2] += 0.08), (goal[1] -= 0.12)
    else if (f.react === 'lift') (goal[LEAN] = -0.3 * far), (goal[CROUCH] = 0), (goal[HOP] = (0.04 + 0.16 * n) * air), (goal[1] += 0.18)
    else if (f.react === 'slam') (goal[LEAN] = 0.36 * far), (goal[CROUCH] = 0.15 * far), (goal[LX] += 0.06), (goal[RX] -= 0.06)
    else (goal[TURN] = f.side * 0.55 * far), (goal[LEAN] = -0.14 * far), (goal[SX] = f.side * 0.1 * far)
    if (n > 1) goal[HOP] += 0.2 * (n - 1) * air
    // from behind it throws them forward, from the side it folds them over that side
    const c = Math.cos(f.from), sd = Math.sin(f.from)
    if (c < 0.3) (goal[LEAN] = Math.abs(goal[LEAN]) * (c < -0.3 ? 1 : 0.4)), (goal[SZ] *= -1)
    goal[ROLL] -= sd * 0.28 * far
    goal[SX] -= sd * 0.12 * far
    // and a step to catch the balance
    const step = Math.sin(Math.PI * Math.min(1, t / f.dur)) * (0.1 + 0.12 * n)
    goal[f.side > 0 ? LZ : RZ] -= step * (c < -0.3 ? -1 : 1)
    const k = smoothstep(0.4, 1, t / f.dur)
    put(A, w.ready, w, s, 1)
    blend(goal, goal, A, k)
    return out(t / 0.08)
  }
  if (f.state === 'parried' || f.state === 'broken') {
    put(goal, f.state === 'broken' ? BROKEN : REEL, w, s, 0)
    put(A, w.ready, w, s, 1)
    // the knees go, the head follows, one foot after the other looks for the ground
    const v = 1 - smoothstep(0.5, 0.95, t / f.dur), reel = Math.sin(t * 9) * v, hard = f.state === 'broken' ? 1 : 0.55
    goal[SX] += reel * 0.13 * hard
    goal[ROLL] += reel * 0.2 * hard
    goal[LEAN] += Math.cos(t * 7) * 0.1 * v * hard
    goal[LZ] -= Math.max(0, reel) * 0.26 * hard
    goal[RZ] -= Math.max(0, -reel) * 0.26 * hard + 0.12 * v
    blend(goal, goal, A, smoothstep(0.7, 1, t / f.dur))
    return out(t / 0.13)
  }
  if (f.state === 'down') {
    put(goal, DOWN, w, s, 0)
    return smoothstep(0, 0.8, t)
  }
  put(goal, w.ready, w, s, 1)
  if (f.state === 'dodge') {
    const k = 1 - smoothstep(RULES.dodge.time * 0.5, f.dur, t)
    const [about, off, low] = w.feel.evade, way = side < -0.3 ? -1 : 1
    goal[TURN] += Math.abs(about) > 6 ? about * way * smoothstep(0, RULES.dodge.time, t) : about * way * k
    goal[HOP] += (off + s.body.leap) * Math.sin(Math.PI * Math.min(1, t / RULES.dodge.time))
    goal[CROUCH] += (0.12 + low) * k
    goal[LEAN] += 0.3 * k * ahead
    goal[ROLL] = -0.3 * k * side
    // aside: off the near foot, over the far one; back: a spring away with the chest pulled clear; ahead: down and under
    goal[side > 0 ? LX : RX] += side * 0.26 * k
    goal[SX] += side * 0.16 * k
    goal[LZ] += ahead * 0.24 * k
    goal[RZ] -= ahead * 0.24 * k
    if (ahead < -0.3) (goal[LEAN] -= 0.12 * k), (goal[HOP] += 0.07 * Math.sin(Math.PI * Math.min(1, t / RULES.dodge.time))), (goal[2] += 0.08 * k)
    if (ahead > 0.3) (goal[CROUCH] += 0.12 * k), (goal[1] -= 0.1 * k)
    return out(t / 0.09)
  }
  const br = Math.sin(time * 1.9)
  goal[1] += br * 0.006
  goal[10] += br * 0.006
  goal[LEAN] += br * 0.008
  const [ix, iy, hz] = w.feel.idle, a = Math.sin(time * hz) * ix, b = Math.sin(time * hz * 1.37 + 1) * iy
  goal[3] += a; goal[4] += b
  goal[12] -= b; goal[13] += a
  goal[SX] += Math.sin(time * hz * 0.6) * w.feel.sway
  goal[CROUCH] += Math.abs(Math.sin(time * 4.6)) * s.body.bounce
  return out(t / 0.22)
}
/** carried by the way the fighter is going: into it, away behind the blade, or round to the side */
function steer(f: Fighter, k: number) {
  const a = f.ahead * k, d = f.aside * k
  goal[LEAN] += 0.12 * a
  goal[SZ] += 0.07 * a
  goal[SX] += 0.1 * d
  goal[ROLL] -= 0.12 * d
  goal[LX] += Math.max(0, d) * 0.12
  goal[RX] += Math.min(0, d) * 0.12
  if (a < 0) { const q = goal[LZ]; (goal[LZ] += (goal[RZ] - q) * -a * 0.7), (goal[RZ] += (q - goal[RZ]) * -a * 0.7) } // falling back changes feet
}
function edge(o: Float32Array, m: { from: Hold; to: Hold }) {
  const x = m.to.d[0] - m.from.d[0], y = m.to.d[1] - m.from.d[1], z = m.to.d[2] - m.from.d[2]
  if (x * x + y * y + z * z < 0.1) return // a thrust keeps the edge down
  o[6] = x; o[7] = y; o[8] = z
}

// ---------- joints ----------
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Vector3(), P = new THREE.Vector3(), F = new THREE.Vector3()
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new THREE.Vector3(), EU = new THREE.Euler()
/** joint → character space, whatever kind of object the joints are */
export function toRoot(o: THREE.Object3D, root: THREE.Object3D, m: THREE.Matrix4) {
  o.updateMatrix()
  m.copy(o.matrix)
  for (let p = o.parent; p && p !== root; p = p.parent) (p.updateMatrix(), m.premultiply(p.matrix))
  return m
}
/** Two-bone limb whose bones run down -Y. `fold` −1: an elbow (folds forward), 1: a knee. Target and pole in character space. */
export function limb(root: THREE.Object3D, a: THREE.Object3D, b: THREE.Object3D, la: number, lb: number, to: THREE.Vector3, pole: THREE.Vector3, fold: 1 | -1) {
  toRoot(a.parent!, root, M).invert()
  T.copy(to).applyMatrix4(M).sub(a.position)
  E.copy(pole).transformDirection(M)
  const len = Math.min(Math.max(T.length(), 0.12), (la + lb) * 0.9995)
  T.normalize()
  const along = (la * la - lb * lb + len * len) / (2 * len), h = Math.sqrt(Math.max(0, la * la - along * along))
  E.addScaledVector(T, -E.dot(T)).normalize().multiplyScalar(h).addScaledVector(T, along)
  Y.copy(E).multiplyScalar(-1 / la)
  T.multiplyScalar(len).sub(E).multiplyScalar(1 / lb)
  Z.copy(T).addScaledVector(Y, -T.dot(Y)).multiplyScalar(-fold)
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).addScaledVector(Y, -Y.z)
  Z.normalize()
  X.crossVectors(Y, Z)
  a.quaternion.setFromRotationMatrix(M2.makeBasis(X, Y, Z))
  b.quaternion.setFromAxisAngle(X.set(1, 0, 0), fold * Math.acos(THREE.MathUtils.clamp(-T.dot(Y), -1, 1)))
}

const hold: { to: [number, number, number]; world: true; pole: [number, number, number]; fingers: [number, number, number]; thumb: [number, number, number] } & Reach = { to: [0, 0, 0], world: true, pole: [0, 0, 0], fingers: [0, 0, 1], thumb: [0, 1, 0] }
export const SAM = { hip: 0.92, thigh: 0.47, shin: 0.45, upper: 0.295, fore: 0.3124 }

/** One fighter's body: which weapon it carries, how far into the fight it is, and the pose it is passing through. */
export class Stage {
  /** 0–1: how much of the fight shows, and how much of its footwork */
  w = 0
  legs = 0
  private weapon: WeaponId | null = null
  private arms: Arms | null = null
  private cur = row()
  private from = row()
  private next = row()
  private vel = row()
  private key = -1
  private fresh = true
  /** each foot stands on its own spot in the world until the body has gone on without it, then steps (u: 0–1 through a step) */
  private feet = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, fx: 0, fz: 0, fy: 0, u: 1, dur: 0.2, high: 0, wx: 0, wz: 0, off: 0 }))
  private px = 0
  private pz = 0
  private base: THREE.Vector3[]
  private joints: THREE.Object3D[] = []
  private was: Float32Array
  private p: Pose
  rig: Rig
  constructor(rig: Rig) {
    this.rig = rig
    const b = 'def' in rig ? rig.bones : null
    this.joints = b ? ['spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'pelvis', 'body', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR'].map((n) => b[n])
      : [(rig as SamuraiRig).torso, (rig as SamuraiRig).head, (rig as SamuraiRig).armL.sh, (rig as SamuraiRig).armL.el, (rig as SamuraiRig).armL.ha, (rig as SamuraiRig).armR.sh, (rig as SamuraiRig).armR.el, (rig as SamuraiRig).armR.ha,
        (rig as SamuraiRig).pelvis, (rig as SamuraiRig).body, (rig as SamuraiRig).legL.hip, (rig as SamuraiRig).legL.knee, (rig as SamuraiRig).legL.an, (rig as SamuraiRig).legR.hip, (rig as SamuraiRig).legR.knee, (rig as SamuraiRig).legR.an]
    this.was = new Float32Array(this.joints.length * 4 + 3)
    this.base = [this.shoulder('L').position.clone(), this.shoulder('R').position.clone()]
    this.p = { r: rig as NpcRig, b: b ?? {}, t: 0, ph: 0, sn: 0, run: 0, speed: 0 }
  }
  private shoulder(K: 'L' | 'R') { return 'def' in this.rig ? this.rig.bones['sh' + K] : K === 'L' ? this.rig.armL.sh : this.rig.armR.sh }
  /** still showing something of a fight */
  get busy() { return !!this.weapon }
  /** take up a weapon; whatever the character usually carries is put away meanwhile */
  arm(id: WeaponId | null) {
    if (this.arms) this.rig.root.remove(...this.held())
    this.arms?.chain?.links.dispose()
    this.arms = null
    this.weapon = id
    this.fresh = true
    if (id) {
      this.arms = buildArms(id)
      this.rig.root.add(...this.held())
      this.show(false)
    }
    this.own(!id)
    if (!id && !('def' in this.rig)) flat(this.rig)
    if (!id) (this.shoulder('L').position.copy(this.base[0]), this.shoulder('R').position.copy(this.base[1]))
  }
  private held() {
    const a = this.arms!
    return [a.right, ...(a.left ? [a.left] : []), ...(a.chain ? [a.chain.links, a.chain.weight] : [])]
  }
  /** the part of weapon k (0 right, 1 left or the chain) that draws the ribbon, in the world; false if there is none */
  span(k: number, f: Fighter, lo: THREE.Vector3, hi: THREE.Vector3) {
    const a = this.arms, fling = !!f.move?.fling
    if (!a || (k && !a.left && !a.chain)) return false
    this.rig.root.updateMatrix()
    if (k && a.chain) {
      lo.set(this.cur[9], this.cur[10], this.cur[11]).lerp(a.chain.at, 0.72).applyMatrix4(this.rig.root.matrix)
      hi.copy(a.chain.at).applyMatrix4(this.rig.root.matrix)
      return fling
    }
    const g = k ? a.left! : a.right, e = LOOKS[f.id].edge, s = f.move?.butt ? -1 : 1
    lo.set(0, e[0] * s, 0).applyQuaternion(g.quaternion).add(g.position).applyMatrix4(this.rig.root.matrix)
    hi.set(0, e[1] * s, 0).applyQuaternion(g.quaternion).add(g.position).applyMatrix4(this.rig.root.matrix)
    return !fling
  }
  /** where the weight is: turning by the hand, whirled overhead while winding up, flung to where the blow lands, hauled back */
  private sling(f: Fighter, c: Chain, bx: number, y: number, z: number, time: number, dt: number) {
    const x = this.cur[9] + bx, m = f.move, v = F
    y += this.cur[10]
    z += this.cur[11]
    let k = 1 - Math.exp(-16 * dt)
    if (m?.fling && (f.state === 'attack' || f.state === 'charge')) {
      const w = cutFrom(f), end = cutTo(f), turn = this.cur[TURN], [a0, a1] = m.fling, full = reachOf(f) * 0.96
      if (f.state === 'charge' || f.t < w) {
        const a = time * (13 + 9 * f.charge), r = 0.5 + 0.3 * f.charge
        v.set(x * 0.5 + Math.cos(a) * r, Math.max(1.98, y + 0.3), z * 0.5 + Math.sin(a) * r)
      } else {
        const u = Math.min(1, (f.t - w) / (end - w)), a = (a0 + (a1 - a0) * u) * (Math.PI / 180) - turn, back = smoothstep(0.05, 0.75, (f.t - end) / f.rest)
        const r = mix(full * (a0 === a1 ? out(u * 1.15) : Math.min(1, 0.45 + u * 2.2)), 0.45, back)
        v.set(Math.sin(a) * r, mix(1.24, 0.85, back), Math.cos(a) * r)
        k = 1 - Math.exp(-70 * dt)
      }
    } else if (f.state === 'ready' || f.state === 'guard' || f.state === 'attack') v.set(x + 0.1, y - 0.06 + Math.sin(time * 8) * 0.3, z + Math.cos(time * 8) * 0.3)
    else v.set(x + 0.04, Math.max(0.05, y - 0.55), z)
    c.at.lerp(v, k)
    c.string(x, y, z, dt)
  }
  private show(on: boolean) {
    if (!this.arms) return
    for (const o of this.held()) o.visible = on
  }
  private own(on: boolean) {
    if (!('def' in this.rig)) this.rig.katana.visible = on
    else for (const n of ['staff', 'pole']) this.rig.bones[n]?.scale.setScalar(on ? 1 : 1e-4)
  }

  /**
   * After the rig has been animated for this frame. `side, ahead`: ground speed to the left and forward (m/s);
   * `free`: feet left to the ordinary animation (running, in the air). f = null lets go of the fight.
   */
  apply(f: Fighter | null, side: number, ahead: number, free: boolean, time: number, dt: number) {
    if (!this.weapon) return
    const k = (rate: number) => 1 - Math.exp(-rate * dt)
    this.w = f ? Math.min(1, this.w + dt / 0.3) : Math.max(0, this.w - dt / 0.35)
    if (!f && this.w <= 0) return this.arm(null)
    this.legs += ((free ? 0 : 1) - this.legs) * k(12)
    if (f) {
      const speed = Math.hypot(side, ahead), key = f.serial * 16 + ['ready', 'attack', 'guard', 'dodge', 'hurt', 'parried', 'broken', 'down', 'charge'].indexOf(f.state)
      if (key !== this.key) {
        this.from.set(this.cur)
        for (const i of [TURN, SPIN]) {
          const n = whole(this.from[i])
          this.from[i] -= n
          this.next[i] -= n
          this.cur[i] -= n
        }
        this.key = key
      }
      const show = aim(f, time, speed > 0.3 ? side / speed : 0, speed > 0.3 ? ahead / speed : 0)
      if (this.fresh) (this.from.set(goal), this.cur.set(goal), this.vel.fill(0))
      this.fresh = false
      blend(this.next, this.from, goal, show)
      this.follow(f, dt)
    }
    this.show(this.w > 0.35)
    // turns and leaps move the whole figure; its place and heading are set afresh every frame by whoever walks it
    const all = smoothstep(0, 1, this.w)
    this.rig.root.rotation.y += this.cur[TURN] * all
    this.rig.root.position.y += Math.max(0, this.cur[HOP]) * all
    this.body(side, ahead, all, f?.style.stance.width ?? 1, (f?.style.body.quick ?? 1) * (f?.state === 'attack' || f?.state === 'dodge' ? 1.35 : 1), dt)
    const b = 'def' in this.rig ? this.rig.bones.body : this.rig.body
    if (f && this.arms?.chain) this.sling(f, this.arms.chain, b.position.x, b.position.y, b.position.z, time, dt)
  }

  /** The body goes after the pose on springs, so it arrives late, carries past and settles instead of stopping dead: hips
   *  and feet lightly, the trunk most. The weapon hand is held close to its path, closest while it cuts. */
  private follow(f: Fighter, dt: number) {
    const cut = f.state === 'attack' && f.t > cutFrom(f) && f.t < cutTo(f), q = f.style.body.quick, n = Math.ceil(dt / 0.006), h = dt / n
    for (let i = 0; i < N; i++) {
      const arm = i < TWIST, foot = i >= LX && i <= UP
      const w = i === TURN || i === SPIN || i === HOP || i >= GRIP ? 75 : (arm ? (cut ? 95 : 52) : foot || i === HIP ? 50 : i === TWIST ? 46 : 27) * q, z = arm || i >= GRIP ? 0.85 : foot || i === HIP ? 0.9 : i === TWIST ? 0.75 : 0.55
      const goal = this.next[i]
      for (let k = 0; k < n; k++) (this.vel[i] += ((goal - this.cur[i]) * w * w - 2 * z * w * this.vel[i]) * h), (this.cur[i] += this.vel[i] * h)
    }
    for (const i of DIRS) { const l = Math.hypot(this.cur[i], this.cur[i + 1], this.cur[i + 2]); if (l > 0.2) (this.cur[i] /= l), (this.cur[i + 1] /= l), (this.cur[i + 2] /= l) }
  }
  private keep() {
    if (!('def' in this.rig)) flat(this.rig)
    let i = 0
    for (const j of this.joints) (j.quaternion.toArray(this.was, i), (i += 4))
    const b = 'def' in this.rig ? this.rig.bones.body : this.rig.body
    b.position.toArray(this.was, i)
  }
  /** let the ordinary pose of joints a..b show through by 1 − k */
  private ease(a: number, b: number, k: number) {
    if (k < 1) for (let i = a; i < b; i++) (Q.fromArray(this.was, i * 4), this.joints[i].quaternion.copy(Q.slerp(this.joints[i].quaternion, k)))
  }

  private body(side: number, ahead: number, w: number, width: number, quick: number, dt: number) {
    const c = this.cur, npc = 'def' in this.rig, r = this.rig, root = r.root
    this.keep()
    const n = this.joints.length, top = npc ? 10 : 8 // upper joints first, then pelvis, body and legs
    const nb = npc ? (r as NpcRig).bones : null, sr = r as SamuraiRig
    const body = nb ? nb.body : sr.body, pelvis = nb ? nb.pelvis : sr.pelvis

    // ---- feet: planted in the world; whichever is furthest from where the stance wants it steps there, one at a time
    const speed = Math.hypot(side, ahead), kneel = smoothstep(0.24, 0.42, c[CROUCH]) * smoothstep(0.24, 0.36, Math.abs(c[LZ] - c[RZ])), lead = c[LZ] >= c[RZ] ? 1 : -1
    const hipY = npc ? J.hipY : SAM.hip, thigh = npc ? J.hipY - J.kneeY : SAM.thigh, shin = npc ? J.kneeY - J.ankY : ANKLE
    const ank = npc ? J.ankY + (r as NpcRig).lift : SAM.shin - ANKLE, hipX = npc ? J.hipX : 0.102, bz = c[STEP] * 0.45 + c[SZ], bx = c[SX]
    const yaw = root.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw), sc = root.scale.x, rx = root.position.x, rz = root.position.z, F2 = this.feet
    const moved = Math.hypot(rx - this.px, rz - this.pz), go = moved < 0.6 ? 0.085 / Math.max(dt, 1e-3) : 0, vx = (rx - this.px) * go, vz = (rz - this.pz) * go
    const loose = c[HOP] > 0.03 || this.legs < 0.4 || moved > 0.6 || w < 0.1
    this.px = rx
    this.pz = rz
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, f = F2[i], ox = c[i ? RX : LX], oz = c[i ? RZ : LZ]
      f.wx = rx + (ox * cs + oz * sn) * sc + vx
      f.wz = rz + (oz * cs - ox * sn) * sc + vz
      f.off = Math.hypot(f.wx - f.x, f.wz - f.z)
      const turned = Math.abs(Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)))
      if (f.u >= 1 && turned > 0.6) f.off = Math.max(f.off, turned * 0.16)
      if (loose || Math.max(0, c[UP] * s) > 0.04) (f.x = f.wx), (f.z = f.wz), (f.yaw = yaw), (f.u = 1), (f.off = 0)
    }
    let y = (npc ? (r as NpcRig).lift : 0) - 0.03 - c[CROUCH]
    const ch = Math.cos(c[HIP]) * hipX, sh = Math.sin(c[HIP]) * hipX
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, front = s === lead, f = F2[i], o = F2[1 - i], foot = i ? footR : footL
      if (f.u >= 1 && f.off > 0.075 && (o.u > 0.75 ? f.off >= o.off || o.u < 1 : f.off > 0.4)) {
        f.fx = f.x; f.fz = f.z; f.fy = f.yaw; f.u = 0
        f.dur = Math.max(0.09, 0.23 - 0.22 * f.off - 0.02 * speed) / quick
        f.high = Math.min(0.11, 0.03 + 0.13 * f.off)
      }
      let up = 0
      if (f.u < 1) {
        f.u = Math.min(1, f.u + dt / f.dur)
        const k = smoothstep(0, 1, f.u)
        f.x = mix(f.fx, f.wx, k); f.z = mix(f.fz, f.wz, k)
        f.yaw = f.fy + Math.atan2(Math.sin(yaw - f.fy), Math.cos(yaw - f.fy)) * k
        up = f.high * Math.sin(Math.PI * f.u)
      }
      let dx = (f.x - rx) / sc, dz = (f.z - rz) / sc
      const raised = Math.max(0, c[UP] * s), hx = bx + s * ch, hz = bz - s * sh
      let lx = dx * cs - dz * sn, lz = dx * sn + dz * cs
      // never further from its hip than the leg can stand: past that the heel is dragged along
      const far = Math.hypot(lx - hx, lz - hz)
      if (far > 0.64) {
        lx = hx + ((lx - hx) * 0.64) / far; lz = hz + ((lz - hz) * 0.64) / far
        f.x = rx + (lx * cs + lz * sn) * sc; f.z = rz + (lz * cs - lx * sn) * sc
      }
      foot.set(lx, ank + up + raised + Math.max(0, c[HOP]) * 0.25, lz + raised * 0.35)
      if (!front && kneel) foot.set(mix(foot.x, s * 0.11, kneel), mix(foot.y, ank + 0.035, kneel), mix(foot.z, Math.min(foot.z, -0.36), kneel))
      dx = foot.x - hx; dz = foot.z - hz
      y = Math.min(y, foot.y + Math.sqrt(Math.max(0.05, ((thigh + shin) * 0.995) ** 2 - dx * dx - dz * dz)) - hipY)
    }
    body.position.set(bx, y, bz)
    body.quaternion.setFromEuler(EU.set(0, c[HIP], c[ROLL] * 0.6, 'YXZ'))
    EU.order = 'XYZ'
    pelvis.quaternion.setFromEuler(EU.set(c[LEAN] * 0.25, 0, 0))
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, front = s === lead, K = i ? 'R' : 'L', kn = front ? 0 : kneel, f = F2[i], pt = Math.atan2(Math.sin(f.yaw - yaw), Math.cos(f.yaw - yaw)) + s * (front ? 0.1 : 0.5) * (1 - kn)
      P.set(Math.sin(pt * 0.8) + s * 0.12 * width, -kn * 1.6, Math.cos(pt * 0.8))
      const foot = i ? footR : footL
      {
        const g = i ? sr.legR : sr.legL, an = nb ? nb['an' + K] : g.an
        limb(root, nb ? nb['hip' + K] : g.hip, nb ? nb['kn' + K] : g.knee, thigh, shin, foot, P, 1)
        // soles flat, toes a little out; a kneeling foot rests on its toes
        toRoot(an.parent!, root, M).decompose(S, Q, X)
        an.quaternion.copy(Q.invert()).multiply(Q2.setFromEuler(EU.set(kn * 1.15 + (f.u < 1 ? 0.35 * Math.sin(Math.PI * f.u) : 0), pt, 0, 'YXZ')))
        EU.order = 'XYZ'
      }
    }
    const lw = w * this.legs
    this.ease(top, n, lw)
    if (lw < 1) body.position.lerp(S.fromArray(this.was, n * 4), 1 - lw)

    // ---- trunk, with the eyes kept on the other
    const tw = c[TWIST] - c[HIP], ln = c[LEAN], rl = c[ROLL], face = c[TWIST]
    if (nb) {
      nb.spine.quaternion.setFromEuler(EU.set(ln * 0.55, tw * 0.5, rl * 0.3))
      nb.chest.quaternion.setFromEuler(EU.set(ln * 0.45, tw * 0.6, rl * 0.2))
      nb.neck.quaternion.setFromEuler(EU.set(-ln * 0.35, -face * 0.4, -rl * 0.4))
      nb.head.quaternion.setFromEuler(EU.set(-ln * 0.35 + kneel * 0.3, -face * 0.48, -rl * 0.4))
    } else {
      sr.torso.quaternion.setFromEuler(EU.set(ln, tw, rl * 0.5))
      sr.head.quaternion.setFromEuler(EU.set(-ln * 0.65 + kneel * 0.3, -face * 0.8, -rl * 0.5))
    }

    // ---- hands on the weapon, the weapon in the hands
    const own = typeof WEAPONS[this.weapon!].grip !== 'number', left = this.arms!.left, right = this.arms!.right, d = this.dir
    this.aimed()
    const R = GR.set(c[0], c[1], c[2]).add(body.position), L = GL.set(c[9], c[10], c[11]).add(body.position)
    // over the head, not through it
    for (const v of own ? [R, L] : [R]) {
      T.set(bx, y + (npc ? 1.6 : 1.64) - 0.12 * Math.abs(ln), bz + 0.04 + 0.62 * Math.sin(ln))
      T.subVectors(v, T)
      const near = T.length()
      if (near < 0.27) T.y > 0 || T.z > 0 ? (v.z += (0.27 - near) * 0.9, v.y += (0.27 - near) * 0.6) : v.addScaledVector(T, (0.27 - near) / near)
    }
    if (!own) this.grasp(R, L, D.set(d[3], d[4], d[5]).normalize(), c[GRIP])
    this.hand('R', R, 3, w)
    this.ease(top - 3, top, w)
    this.carry(right, 'R', 3)
    right.position.addScaledVector(Y.set(0, 1, 0).applyQuaternion(right.quaternion), -c[SLIDE])
    // the other goes to where the shaft really is
    if (!own) L.set(0, c[SLIDE] - this.held2, 0).applyQuaternion(right.quaternion).add(right.position)
    this.hand('L', L, own ? 12 : 3, w)
    this.ease(top - 6, top - 3, w)
    if (own && left) this.carry(left, 'L', 12)
    this.ease(0, top - 6, w)
    if (nb) hangSleeves(nb, speed, 0)
    else dress(sr)
  }

  /** how far below the right hand the left one has hold just now */
  private held2 = 0
  /** Both hands have to reach: the left slides up the shaft, and failing that the weapon comes in to where it can. */
  private grasp(R: THREE.Vector3, L: THREE.Vector3, d: THREE.Vector3, g: number) {
    const max = 'def' in this.rig ? 0.575 : 0.6, sL = SL.copy(this.base[0]).applyMatrix4(toRoot(this.shoulder('L').parent!, this.rig.root, M)), sR = SR.copy(this.base[1]).applyMatrix4(M)
    for (let n = 0; n < 5; n++) {
      const far = T.copy(R).sub(sR).length()
      if (far > max) R.copy(sR).addScaledVector(T, max / far)
      T.copy(R).sub(sL)
      const t = T.dot(d), disc = t * t - T.lengthSq() + max * max
      if (disc >= 0 && t + Math.sqrt(disc) >= Math.min(g, 0.13)) { g = Math.min(g, t + Math.sqrt(disc)); if (T.addScaledVector(d, -g).length() <= max + 0.004) break }
      L.copy(R).addScaledVector(d, -g)
      T.copy(sL).sub(L)
      const e = T.length() - max
      if (e < 0.004) break
      R.addScaledVector(T, (e + 0.004) / T.length())
    }
    this.held2 = g
  }
  private dir = row()
  /** the weapons' directions, with any turning of them in the hands */
  private aimed() {
    const c = this.cur, d = this.dir, a = c[SPIN], ax = this.weapon ? WEAPONS[this.weapon].feel.axis : 0, i = (ax + 1) % 3, j = (ax + 2) % 3
    d.set(c)
    if (Math.abs(a) < 1e-3) return
    const cs = Math.cos(a), sn = Math.sin(a)
    for (const o of [3, 12]) (d[o + i] = c[o + i] * cs - c[o + j] * sn), (d[o + j] = c[o + i] * sn + c[o + j] * cs)
  }
  /** bring a hand to a grip on a shaft pointing along dir[at..]: shoulder forward, elbow out as the arm rises, wrist to suit */
  private hand(K: 'L' | 'R', to: THREE.Vector3, at: number, w: number) {
    const c = this.dir, s = K === 'L' ? 1 : -1, nr = 'def' in this.rig ? this.rig : null, npc = !!nr, sh = this.shoulder(K), root = this.rig.root, back = this.weapon === 'tanto' ? -1 : 1
    sh.position.copy(this.base[K === 'L' ? 0 : 1])
    X.copy(to).applyMatrix4(toRoot(sh.parent!, root, M).invert()).sub(sh.position)
    const far = X.length()
    sh.position.addScaledVector(X, (Math.max(0, Math.min(0.055, (far - 0.36) * 0.28)) * w) / far)
    const high = smoothstep(1.2, 1.62, to.y - (nr ? nr.bones.body : (this.rig as SamuraiRig).body).position.y)
    P.set(s * (0.75 + 0.5 * high), -1 + 0.95 * high, -0.35 + 0.5 * high)
    // the hand goes on in the line of the arm as far as the shaft lying across the palm allows
    Y.set(c[at], c[at + 1], c[at + 2]).normalize()
    X.setFromMatrixPosition(toRoot(sh, root, M))
    X.subVectors(to, X).normalize()
    X.addScaledVector(Y, -X.dot(Y))
    if (X.lengthSq() < 0.02) X.set(0, -1, 0.3).addScaledVector(Y, -(-Y.y + 0.3 * Y.z))
    X.normalize()
    if (!npc) {
      const a = K === 'L' ? (this.rig as SamuraiRig).armL : (this.rig as SamuraiRig).armR
      FI.copy(X)
      TH.copy(Y).multiplyScalar(back)
      limb(root, a.sh, a.el, SAM.upper, WRIST, F.copy(to).addScaledVector(FI, -0.062), P, -1)
      Q.setFromRotationMatrix(toRoot(a.el, root, M)).invert()
      Y.copy(FI).multiplyScalar(-1)
      X.crossVectors(Y, TH)
      a.ha.quaternion.setFromRotationMatrix(M2.makeBasis(X, Y, TH)).premultiply(Q)
      return
    }
    X.toArray(hold.fingers)
    Y.multiplyScalar(back).toArray(hold.thumb)
    hold.to[0] = to.x - X.x * 0.07
    hold.to[1] = to.y - X.y * 0.07
    hold.to[2] = to.z - X.z * 0.07
    P.toArray(hold.pole)
    reach(this.p, K, hold)
  }
  private carry(g: THREE.Group, K: 'L' | 'R', at: number) {
    const c = this.dir, r = this.rig, s = K === 'L' ? -1 : 1
    if ('def' in r) g.position.set(s * 0.028, -0.07, 0.004).applyMatrix4(boneMatrix(r.bones['ha' + K], M))
    else g.position.set(0, -0.062, 0).applyMatrix4(toRoot((K === 'L' ? r.armL : r.armR).ha, r.root, M))
    Y.set(c[at], c[at + 1], c[at + 2]).normalize()
    Z.set(c[6], c[7], c[8])
    Z.addScaledVector(Y, -Z.dot(Y))
    if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1).addScaledVector(Y, -Y.z)
    Z.normalize()
    X.crossVectors(Y, Z)
    g.quaternion.setFromRotationMatrix(M2.makeBasis(X, Y, Z))
  }
}
const GR = new THREE.Vector3(), GL = new THREE.Vector3(), D = new THREE.Vector3(), SL = new THREE.Vector3(), SR = new THREE.Vector3(), FI = new THREE.Vector3(), TH = new THREE.Vector3()
const footL = new THREE.Vector3(), footR = new THREE.Vector3()

/** the everyday Samurai leaves wrists and ankles alone */
const flat = (r: SamuraiRig) => { for (const o of [r.armL.ha, r.armR.ha, r.legL.an, r.legR.an]) o.quaternion.identity() }
/** the Samurai's shoulder guards and skirt plates follow the limbs under them */
export function dress(r: SamuraiRig) {
  const c = THREE.MathUtils.clamp
  r.sodeL.rotation.set(c(r.armL.sh.rotation.x * 0.35, -0.6, 0.3), 0, 0.12 + c(r.armL.sh.rotation.z * 0.45, -0.1, 0.6))
  r.sodeR.rotation.set(c(r.armR.sh.rotation.x * 0.35, -0.6, 0.3), 0, -0.12 + c(r.armR.sh.rotation.z * 0.45, -0.6, 0.1))
  const l = r.legL.hip.rotation.x, q = r.legR.hip.rotation.x
  ;[-l, -q, 0.1, 0.1, l, q].forEach((v, i) => { r.kusazuri[i].g.rotation.x = r.kusazuri[i].baseRx - c(v, 0, 1.3) * 0.85 })
}
