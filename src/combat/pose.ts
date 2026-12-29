// How a fighter looks: laid over the walking and idling the rigs already do, and eased in and out, so nothing outside a
// fight changes. A pose is a short row of numbers in character space (see Hold): the hands go to the weapon by two-bone
// IK, on the Samurai's joints as on the roster's, and the feet are planted and step with the ground actually covered.
import * as THREE from 'three'
import { J, mix, smoothstep } from '../explore/characters/kit'
import { boneMatrix, hangSleeves, reach, type NpcRig, type Pose, type Reach } from '../explore/characters/rig'
import type { SamuraiRig } from '../explore/samurai'
import { buildArms, type Arms } from './arms'
import { RULES, WEAPONS, type Hold, type Style, type Weapon, type WeaponId } from './data'
import type { Fighter } from './fighter'

type Rig = SamuraiRig | NpcRig
// r 0–2 · d 3–5 · edge 6–8 · l 9–11 · ld 12–14 · twist · lean · crouch · step · roll
const N = 20, TWIST = 15, LEAN = 16, CROUCH = 17, STEP = 18, ROLL = 19
const row = () => new Float32Array(N)
const goal = row(), A = row(), B = row(), C = row()

function put(o: Float32Array, h: Hold, w: Weapon, s: Style, carry: number) {
  const k = s.stance
  o.set(h.r, 0)
  o.set(h.d, 3)
  o[1] += k.up * carry
  o[2] += k.ahead * carry
  o[4] += k.point * carry
  if (w.grip === 'pair') {
    o.set(h.l!, 9)
    o.set(h.ld!, 12)
    o[10] += k.up * carry
    o[11] += k.ahead * carry
    o[13] += k.point * carry * 0.6
  }
  o[6] = 0; o[7] = -1; o[8] = 0.15
  o[TWIST] = (h.twist ?? 0) + k.twist * carry
  o[LEAN] = (h.lean ?? 0) + k.lean * (0.4 + 0.6 * carry)
  o[CROUCH] = (h.crouch ?? 0) + k.crouch * (0.5 + 0.5 * carry)
  o[STEP] = h.step ?? 0
  o[ROLL] = 0
}
const blend = (o: Float32Array, a: Float32Array, b: Float32Array, k: number) => { for (let i = 0; i < N; i++) o[i] = a[i] + (b[i] - a[i]) * k }
const out = (u: number) => 1 - (1 - Math.min(1, u)) ** 3
const HURT: Hold = { r: [-0.2, 1.06, 0.26], d: [-0.35, 0.8, 0.35], l: [0.22, 1.1, 0.24], ld: [0.35, 0.8, 0.35], twist: 0.3, lean: -0.24, crouch: 0.07 }
const REEL: Hold = { r: [-0.3, 1.46, 0.2], d: [-0.5, 0.75, -0.45], l: [0.32, 1.4, 0.16], ld: [0.5, 0.75, -0.45], twist: -0.45, lean: -0.24, crouch: 0.08 }
const BROKEN: Hold = { r: [-0.2, 0.86, 0.34], d: [0.1, -0.5, 0.75], l: [0.2, 0.86, 0.32], ld: [-0.1, -0.5, 0.75], twist: -0.15, lean: 0.36, crouch: 0.14 }
const DOWN: Hold = { r: [-0.12, 0.96, 0.4], d: [0.05, -0.92, 0.3], l: [0.14, 0.92, 0.36], ld: [-0.05, -0.92, 0.3], lean: 0.42, crouch: 0.45 }

/** what the state asks for, into `goal`; returns how much of it to show over the pose it came from */
function aim(f: Fighter, time: number, side: number, ahead: number): number {
  const w = f.weapon, s = f.style, t = f.t
  if (f.state === 'attack' && f.move) {
    const m = f.move, cut = f.wind * 0.78, end = f.wind + f.hit * 0.85
    if (t < cut) {
      put(goal, m.from, w, s, 0)
      edge(goal, m)
      return out(t / (cut * 0.95))
    }
    if (t < end) {
      const u = (t - cut) / (end - cut), k = u * u * (3 - 2 * u) * 0.5 + u * 0.5
      put(A, m.from, w, s, 0)
      put(B, m.via, w, s, 0)
      put(C, m.to, w, s, 0)
      for (let i = 0; i < N; i++) goal[i] = (1 - k) ** 2 * A[i] + 2 * k * (1 - k) * (2 * B[i] - (A[i] + C[i]) / 2) + k * k * C[i]
      edge(goal, m)
      return 1
    }
    put(A, m.to, w, s, 0)
    edge(A, m)
    put(B, w.ready, w, s, 1)
    blend(goal, A, B, smoothstep(0.3, 1, (t - end) / (f.dur - end)))
    return 1
  }
  if (f.state === 'guard') {
    put(goal, w.block, w, s, 0.25)
    return out(t / 0.09)
  }
  if (f.state === 'hurt') {
    put(goal, HURT, w, s, 0)
    const k = smoothstep(0.4, 1, t / f.dur)
    put(A, w.ready, w, s, 1)
    blend(goal, goal, A, k)
    return out(t / 0.08)
  }
  if (f.state === 'parried' || f.state === 'broken') {
    put(goal, f.state === 'broken' ? BROKEN : REEL, w, s, 0)
    put(A, w.ready, w, s, 1)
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
    goal[CROUCH] += 0.17 * k
    goal[LEAN] += 0.3 * k * ahead
    goal[ROLL] = -0.3 * k * side
    return out(t / 0.09)
  }
  const br = Math.sin(time * 1.9)
  goal[1] += br * 0.006
  goal[10] += br * 0.006
  goal[LEAN] += br * 0.008
  return out(t / 0.22)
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
function toRoot(o: THREE.Object3D, root: THREE.Object3D, m: THREE.Matrix4) {
  o.updateMatrix()
  m.copy(o.matrix)
  for (let p = o.parent; p && p !== root; p = p.parent) (p.updateMatrix(), m.premultiply(p.matrix))
  return m
}
/** Two-bone limb whose bones run down -Y. `fold` −1: an elbow (folds forward), 1: a knee. Target and pole in character space. */
function limb(root: THREE.Object3D, a: THREE.Object3D, b: THREE.Object3D, la: number, lb: number, to: THREE.Vector3, pole: THREE.Vector3, fold: 1 | -1) {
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
const SAM = { hip: 0.92, thigh: 0.47, shin: 0.45, upper: 0.295, fore: 0.3124 }

/** One fighter's body: which weapon it carries, how far into the fight it is, and the pose it is passing through. */
export class Stage {
  /** 0–1: how much of the fight shows, and how much of its footwork */
  w = 0
  legs = 0
  private weapon: WeaponId | null = null
  private arms: Arms | null = null
  private cur = row()
  private from = row()
  private key = -1
  private fresh = true
  private gait = 0
  private go = 0
  private joints: THREE.Object3D[] = []
  private was: Float32Array
  private p: Pose
  rig: Rig
  constructor(rig: Rig) {
    this.rig = rig
    const b = 'def' in rig ? rig.bones : null
    this.joints = b ? ['spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'pelvis', 'body', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR'].map((n) => b[n])
      : [(rig as SamuraiRig).torso, (rig as SamuraiRig).head, (rig as SamuraiRig).armL.sh, (rig as SamuraiRig).armL.el, (rig as SamuraiRig).armR.sh, (rig as SamuraiRig).armR.el,
        (rig as SamuraiRig).pelvis, (rig as SamuraiRig).body, (rig as SamuraiRig).legL.hip, (rig as SamuraiRig).legL.knee, (rig as SamuraiRig).legR.hip, (rig as SamuraiRig).legR.knee]
    this.was = new Float32Array(this.joints.length * 4 + 3)
    this.p = { r: rig as NpcRig, b: b ?? {}, t: 0, ph: 0, sn: 0, run: 0, speed: 0 }
  }
  /** still showing something of a fight */
  get busy() { return !!this.weapon }
  /** take up a weapon; whatever the character usually carries is put away meanwhile */
  arm(id: WeaponId | null) {
    if (this.arms) this.rig.root.remove(this.arms.right, ...(this.arms.left ? [this.arms.left] : []))
    this.arms = null
    this.weapon = id
    this.fresh = true
    if (id) {
      this.arms = buildArms(id)
      this.rig.root.add(this.arms.right, ...(this.arms.left ? [this.arms.left] : []))
      this.show(false)
    }
    this.own(!id)
  }
  private show(on: boolean) {
    if (!this.arms) return
    this.arms.right.visible = on
    if (this.arms.left) this.arms.left.visible = on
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
      const speed = Math.hypot(side, ahead), key = f.serial * 16 + ['ready', 'attack', 'guard', 'dodge', 'hurt', 'parried', 'broken', 'down'].indexOf(f.state)
      if (key !== this.key) {
        this.from.set(this.cur)
        this.key = key
      }
      const show = aim(f, time, speed > 0.3 ? side / speed : 0, speed > 0.3 ? ahead / speed : 0)
      if (this.fresh) this.from.set(goal)
      this.fresh = false
      blend(this.cur, this.from, goal, show)
    }
    this.show(this.w > 0.35)
    this.body(side, ahead, smoothstep(0, 1, this.w), f?.style.stance.lead ?? -1, f?.style.stance.width ?? 1, dt)
  }

  private keep() {
    let i = 0
    for (const j of this.joints) (j.quaternion.toArray(this.was, i), (i += 4))
    const b = 'def' in this.rig ? this.rig.bones.body : this.rig.body
    b.position.toArray(this.was, i)
  }
  /** let the ordinary pose of joints a..b show through by 1 − k */
  private ease(a: number, b: number, k: number) {
    if (k < 1) for (let i = a; i < b; i++) (Q.fromArray(this.was, i * 4), this.joints[i].quaternion.copy(Q.slerp(this.joints[i].quaternion, k)))
  }

  private body(side: number, ahead: number, w: number, lead: number, width: number, dt: number) {
    const c = this.cur, npc = 'def' in this.rig, r = this.rig, root = r.root
    this.keep()
    const n = this.joints.length, top = npc ? 10 : 6 // upper joints first, then pelvis, body and legs
    const nb = npc ? (r as NpcRig).bones : null, sr = r as SamuraiRig
    const body = nb ? nb.body : sr.body, pelvis = nb ? nb.pelvis : sr.pelvis

    // ---- feet: planted apart, each stepping over exactly the ground it is carried along
    const speed = Math.hypot(side, ahead), kneel = smoothstep(0.24, 0.42, c[CROUCH])
    this.go += ((speed > 0.15 ? 1 : 0) - this.go) * (1 - Math.exp(-12 * dt))
    const stride = Math.min(1.05, 0.34 + 0.13 * speed), m = this.go
    this.gait = (this.gait + (speed / (2 * stride)) * dt) % 1
    const hipY = npc ? J.hipY : SAM.hip, thigh = npc ? J.hipY - J.kneeY : SAM.thigh, shin = npc ? J.kneeY - J.ankY : SAM.shin
    const ank = npc ? J.ankY + (r as NpcRig).lift : 0, hipX = npc ? J.hipX : 0.102, bz = c[STEP] * 0.45
    let y = (npc ? (r as NpcRig).lift : 0) - 0.03 - c[CROUCH]
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, front = s === lead, u = (this.gait + i * 0.5) % 1
      const off = (u < 0.5 ? 0.5 - 2 * u : -0.5 + smoothstep(0, 1, 2 * u - 1)) * stride * m, lift = u < 0.5 ? 0 : 0.085 * Math.sin(Math.PI * (2 * u - 1)) * m
      const hx = speed > 0.01 ? side / speed : 0, hz = speed > 0.01 ? ahead / speed : 0, apart = (1 - 0.45 * m) * width
      const foot = i ? footR : footL
      foot.set(s * (0.1 + 0.03 * apart) + hx * off, ank + lift, (front ? 0.17 * apart + c[STEP] : -0.2 * apart) + hz * off)
      if (!front && kneel) foot.set(mix(foot.x, s * 0.11, kneel), mix(foot.y, ank + 0.035, kneel), mix(foot.z, -0.36, kneel))
      // never stand further apart than the legs are long
      const dx = foot.x - s * hipX, dz = foot.z - bz
      y = Math.min(y, foot.y + Math.sqrt(Math.max(0.05, ((thigh + shin) * 0.995) ** 2 - dx * dx - dz * dz)) - hipY)
    }
    body.position.set(0, y, bz)
    body.quaternion.setFromEuler(EU.set(0, 0, c[ROLL] * 0.6))
    pelvis.quaternion.setFromEuler(EU.set(0, c[TWIST] * 0.25, 0))
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, front = s === lead, K = i ? 'R' : 'L', kn = front ? 0 : kneel
      P.set(s * 0.28 * width, -kn * 1.6, 1)
      const foot = i ? footR : footL
      if (nb) {
        limb(root, nb['hip' + K], nb['kn' + K], thigh, shin, foot, P, 1)
        // soles flat, toes a little out; a kneeling foot rests on its toes
        const an = nb['an' + K]
        toRoot(an.parent!, root, M).decompose(S, Q, X)
        an.quaternion.copy(Q.invert()).multiply(Q2.setFromEuler(EU.set(kn * 1.15, s * (front ? 0.12 : 0.55) * (1 - kn), 0, 'YXZ')))
        EU.order = 'XYZ'
      } else limb(root, i ? sr.legR.hip : sr.legL.hip, i ? sr.legR.knee : sr.legL.knee, thigh, shin, foot, P, 1)
    }
    const lw = w * this.legs
    this.ease(top, n, lw)
    if (lw < 1) body.position.lerp(S.fromArray(this.was, n * 4), 1 - lw)

    // ---- trunk, with the eyes kept on the other
    const tw = c[TWIST], ln = c[LEAN], rl = c[ROLL]
    if (nb) {
      nb.spine.quaternion.setFromEuler(EU.set(ln * 0.55, tw * 0.35, rl * 0.3))
      nb.chest.quaternion.setFromEuler(EU.set(ln * 0.45, tw * 0.4, rl * 0.2))
      nb.neck.quaternion.setFromEuler(EU.set(-ln * 0.35, -tw * 0.4, -rl * 0.4))
      nb.head.quaternion.setFromEuler(EU.set(-ln * 0.35 + kneel * 0.3, -tw * 0.45, -rl * 0.4))
    } else {
      sr.torso.quaternion.setFromEuler(EU.set(ln, tw * 0.8, rl * 0.5))
      sr.head.quaternion.setFromEuler(EU.set(-ln * 0.65 + kneel * 0.3, -tw * 0.75, -rl * 0.5))
    }

    // ---- hands on the weapon, the weapon in the hands
    const pair = !!this.arms?.left
    this.hand('R', c[0], c[1] + body.position.y, c[2] + body.position.z, 3)
    if (pair) this.hand('L', c[9], c[10] + body.position.y, c[11] + body.position.z, 12)
    this.ease(top - (npc ? 3 : 2), top, w)
    const right = this.arms!.right
    this.carry(right, 'R', 3)
    if (pair) {
      this.ease(npc ? 4 : 2, npc ? 7 : 4, w)
      this.carry(this.arms!.left!, 'L', 12)
    } else {
      // the left hand goes to where the shaft really is
      F.set(0, -(WEAPONS[this.weapon!].grip as number), 0).applyQuaternion(right.quaternion).add(right.position)
      this.hand('L', F.x, F.y, F.z, 3)
      this.ease(npc ? 4 : 2, npc ? 7 : 4, w)
    }
    this.ease(0, npc ? 4 : 2, w)
    if (nb) hangSleeves(nb, speed, 0)
    else dress(sr)
  }

  /** bring a hand to a grip at (x, y, z) on a shaft pointing along cur[at..] */
  private hand(K: 'L' | 'R', x: number, y: number, z: number, at: number) {
    const c = this.cur, s = K === 'L' ? 1 : -1
    if (!('def' in this.rig)) {
      const a = K === 'L' ? this.rig.armL : this.rig.armR
      limb(this.rig.root, a.sh, a.el, SAM.upper, SAM.fore, F.set(x, y, z), P.set(s * 0.6, -1, -0.35), -1)
      return
    }
    // the hand goes on in the line of the arm as far as the shaft lying across the palm allows
    Y.set(c[at], c[at + 1], c[at + 2]).normalize()
    boneMatrix(this.rig.bones['sh' + K], M)
    X.set(x - M.elements[12], y - M.elements[13], z - M.elements[14]).normalize()
    X.addScaledVector(Y, -X.dot(Y))
    if (X.lengthSq() < 0.02) X.set(0, -1, 0.3).addScaledVector(Y, -(-Y.y + 0.3 * Y.z))
    X.normalize()
    X.toArray(hold.fingers)
    Y.toArray(hold.thumb)
    hold.to[0] = x - X.x * 0.07
    hold.to[1] = y - X.y * 0.07
    hold.to[2] = z - X.z * 0.07
    hold.pole[0] = s * 0.6
    hold.pole[1] = -1
    hold.pole[2] = -0.35
    reach(this.p, K, hold)
  }
  private carry(g: THREE.Group, K: 'L' | 'R', at: number) {
    const c = this.cur, r = this.rig, s = K === 'L' ? -1 : 1
    if ('def' in r) g.position.set(s * 0.028, -0.07, 0.004).applyMatrix4(boneMatrix(r.bones['ha' + K], M))
    else g.position.set(0, -0.312, 0.016).applyMatrix4(toRoot((K === 'L' ? r.armL : r.armR).el, r.root, M))
    Y.set(c[at], c[at + 1], c[at + 2]).normalize()
    Z.set(c[6], c[7], c[8])
    Z.addScaledVector(Y, -Z.dot(Y))
    if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1).addScaledVector(Y, -Y.z)
    Z.normalize()
    X.crossVectors(Y, Z)
    g.quaternion.setFromRotationMatrix(M2.makeBasis(X, Y, Z))
  }
}
const footL = new THREE.Vector3(), footR = new THREE.Vector3()

/** the Samurai's shoulder guards and skirt plates follow the limbs under them */
function dress(r: SamuraiRig) {
  const c = THREE.MathUtils.clamp
  r.sodeL.rotation.set(c(r.armL.sh.rotation.x * 0.35, -0.6, 0.3), 0, 0.12 + c(r.armL.sh.rotation.z * 0.45, -0.1, 0.6))
  r.sodeR.rotation.set(c(r.armR.sh.rotation.x * 0.35, -0.6, 0.3), 0, -0.12 + c(r.armR.sh.rotation.z * 0.45, -0.6, 0.1))
  const l = r.legL.hip.rotation.x, q = r.legR.hip.rotation.x
  ;[-l, -q, 0.1, 0.1, l, q].forEach((v, i) => { r.kusazuri[i].g.rotation.x = r.kusazuri[i].baseRx - c(v, 0, 1.3) * 0.85 })
}
