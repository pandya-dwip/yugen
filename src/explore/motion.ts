// Weight for the character being played, laid over what its rig already does. Feet are planted in the world and only
// move by stepping, so starting, stopping, turning on the spot, sidestepping and stairs cannot slide; the hips, trunk and
// head ride on springs driven by real acceleration, so they lead, lag, overshoot and settle. Nothing is allocated per frame.
import * as THREE from 'three'
import { dress, limb, SAM, toRoot } from '../combat/pose'
import { J, mix, smoothstep } from './characters/kit'
import type { NpcRig } from './characters/rig'
import { surfaceAt } from './collision'
import type { SamuraiRig } from './samurai'
import type { CharacterId } from './store'

/** how somebody carries themselves */
interface Gait {
  /** hips lowered, trunk bent, feet apart, height of a step */
  drop: number; lean: number; wide: number; lift: number
  /** springs: how quick (rad/s) and how settled (1 = no overshoot); × lean into speed, turns and the sway of the hips */
  quick: number; calm: number; press: number; sway: number
  /** how fast legs answer (1/s) and how fast the body comes round */
  grip: number; turn: number
  /** a second jump turned head over heels */
  flip?: boolean
}
const PLAIN: Gait = { drop: 0.01, lean: 0, wide: 0.095, lift: 0.1, quick: 12, calm: 0.6, press: 1, sway: 1, grip: 9, turn: 10 }
const GAITS: Partial<Record<CharacterId, Gait>> = {
  samurai: { drop: 0.035, lean: 0.02, wide: 0.135, lift: 0.1, quick: 10.5, calm: 0.62, press: 0.9, sway: 1.15, grip: 7.5, turn: 8.5 },
  rogueNinja: { drop: 0.085, lean: 0.13, wide: 0.085, lift: 0.14, quick: 16, calm: 0.5, press: 1.45, sway: 0.7, grip: 12, turn: 14, flip: true },
  oldMaster: { drop: 0.01, lean: -0.02, wide: 0.075, lift: 0.06, quick: 9, calm: 0.85, press: 0.5, sway: 0.45, grip: 8, turn: 8 },
}
export const gaitOf = (id: CharacterId) => GAITS[id] ?? PLAIN

export interface Going {
  x: number; y: number; z: number; yaw: number; vx: number; vz: number; vy: number
  grounded: boolean; dash: number; t: number; yawRate: number
  /** where it is about to face, relative to now */
  ahead: number
}
interface Foot { x: number; y: number; z: number; yaw: number; fx: number; fy: number; fz: number; fyaw: number; ty: number; u: number; swing: boolean; /** in the air: from the hips */ lx: number; ly: number; lz: number }
const foot = (): Foot => ({ x: 0, y: 0, z: 0, yaw: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, ty: 0, u: 0, swing: false, lx: 0, ly: 0, lz: 0 })
const ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp
const LEAN = 0, ROLL = 1, DROP = 2, HEAD = 3, CHEST = 4, ARMS = 5, PRESS = 6, SIDE = 7, ALOFT = 8
const T = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), E = new THREE.Euler()

export class Motion {
  feet = [foot(), foot()]
  /** what the camera feels of the body's rise and fall */
  dip = 0
  onStep: (x: number, y: number, z: number, speed: number) => void = () => {}
  private v = new Float32Array(9)
  private d = new Float32Array(9)
  private was = new Float32Array(24)
  private pvx = 0
  private pvz = 0
  private px = 1e9
  private pz = 0
  private phase = 0
  private land = 0
  private low = 0
  private tuck = 0
  private turnover = 0
  private air = false

  /** knees bend before the feet leave the ground */
  gather() { this.low = 0.24 }
  spring(second: boolean, id: CharacterId) {
    this.low = 0
    this.d[DROP] = Math.min(this.d[DROP], -2.2)
    this.d[ARMS] -= 9
    if (second) {
      this.tuck = 1
      if (gaitOf(id).flip) this.turnover = 1e-3
    }
  }
  landed(speed: number) {
    this.d[DROP] += Math.min(speed * 0.8, 8.5)
    this.d[LEAN] += Math.min(speed * 0.22, 2.4)
    this.tuck = this.turnover = 0
  }
  private to(i: number, goal: number, w: number, z: number, dt: number) {
    const n = Math.ceil((dt * w) / 0.35), h = dt / n
    for (let k = 0; k < n; k++) (this.d[i] += ((goal - this.v[i]) * w * w - 2 * z * w * this.d[i]) * h), (this.v[i] += this.d[i] * h)
    return this.v[i]
  }
  /** the rig's own landing dip is replaced by the springs here */
  before(r: SamuraiRig | NpcRig) {
    this.land = r.land
    r.land = 0
  }

  apply(r: SamuraiRig | NpcRig, id: CharacterId, s: Going, dt: number) {
    r.land = this.land * Math.exp(-dt * 6)
    const g = gaitOf(id), npc = 'def' in r, nr = r as NpcRig, sr = r as SamuraiRig, b = npc ? nr.bones : null, sc = r.root.scale.x
    const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw), speed = Math.hypot(s.vx, s.vz), run = smoothstep(2.3, 4.4, speed), move = smoothstep(0.15, 0.9, speed), walk = move * (1 - run), dash = s.dash
    const side = s.vx * cos - s.vz * sin, ahead = s.vx * sin + s.vz * cos
    const rate = clamp((r.phase - this.phase) / (Math.PI * 2) / Math.max(dt, 1e-4), 0.2, 5), idt = 1 / Math.max(dt, 1 / 120)
    this.phase = r.phase
    const ph = r.phase, sn = Math.sin(ph), cs = Math.cos(ph)

    // ---- springs
    const ax = (s.vx - this.pvx) * idt, az = (s.vz - this.pvz) * idt, push = dash > 0.05 || !s.grounded ? 0 : 1
    this.pvx = s.vx
    this.pvz = s.vz
    const w = g.quick, z = g.calm
    const lean = this.to(LEAN, clamp((ax * sin + az * cos) * 0.013 * push, -0.26, 0.24) * g.press, w, z, dt)
    const roll = this.to(ROLL, clamp(-(ax * cos - az * sin) * 0.011 * push - s.yawRate * 0.012 * Math.min(speed, 5) * push, -0.24, 0.24) * g.press, w, z, dt)
    if (this.low > 0) this.low = s.grounded ? this.low : 0
    const drop = this.to(DROP, s.grounded ? g.drop + this.low + 0.03 * run : 0, this.low ? 34 : w * 1.15, z * 0.85, dt)
    const headY = this.to(HEAD, clamp(s.ahead * 0.55, -0.7, 0.7), w * 1.5, 0.9, dt), chestY = this.to(CHEST, clamp(s.ahead * 0.28, -0.4, 0.4), w * 1.1, 0.75, dt)
    const rise = s.grounded ? 0 : smoothstep(0, 4.5, s.vy), fall = s.grounded ? 0 : smoothstep(-0.5, -6, s.vy), arms = this.to(ARMS, s.grounded ? 0 : rise * -1 + fall * 0.9, 11, 0.55, dt)
    const hipX = this.to(SIDE, -cs * 0.024 * walk * g.sway + (1 - move) * Math.sin(s.t * 0.55) * 0.014 * g.sway, 14, 0.9, dt)
    const press = this.to(PRESS, clamp(ahead * 0.006, -0.04, 0.05), w, z, dt), aloft = this.to(ALOFT, s.grounded ? 0 : 1, 24, 1, dt)
    this.dip = clamp(drop - g.drop, -0.08, 0.34)

    // ---- feet
    const far = Math.hypot(s.x - this.px, s.z - this.pz) > 1.2 || dash > 0.4, duty = mix(0.62, 0.27, run)
    this.px = s.x
    this.pz = s.z
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], o = this.feet[1 - i], k = i ? -1 : 1, wide = g.wide * (1 - 0.35 * run), split = (1 - move) * (i ? -0.045 : 0.045) * (1 + g.drop * 6)
      const hx = s.x + cos * wide * k + sin * split, hz = s.z - sin * wide * k + cos * split
      if (far) (f.x = hx), (f.z = hz), (f.y = s.y), (f.yaw = s.yaw), (f.swing = false)
      if (!s.grounded) {
        // off the ground: pushing away and trailing, drawn up at the top, reaching for the ground on the way down
        const top = 1 - rise - fall, lead = i ? 0 : 1, tk = this.tuck
        const lz = rise * (lead ? 0.1 : -0.3) + top * (lead ? 0.3 : -0.16) + fall * (lead ? 0.2 : -0.08) + clamp(ahead, -5, 7) * (0.035 * fall - 0.03 * rise)
        const ly = rise * (lead ? 0.16 : -0.05) + top * (lead ? 0.42 : 0.24) + fall * (lead ? 0.1 : 0.03) + tk * (1 - fall) * 0.24
        const c = 1 - Math.exp(-(this.air ? 13 : 40) * dt)
        f.lx += (k * (wide + 0.03 * fall) - clamp(side, -4, 4) * 0.03 * rise - f.lx) * c
        f.ly += (ly - f.ly) * c
        f.lz += (lz - f.lz) * c
        f.x = s.x + cos * f.lx + sin * f.lz
        f.z = s.z - sin * f.lx + cos * f.lz
        f.y = s.y + f.ly
        f.yaw = s.yaw
        f.swing = false
        continue
      }
      if (this.air) f.y = f.ty = surfaceAt(f.x, f.z, s.y + 0.5).h
      const frac = (((ph + i * Math.PI) / (Math.PI * 2) - (1 - duty) / 2) % 1 + 1) % 1, go = speed > 0.35, off = Math.hypot(f.x - hx, f.z - hz)
      if (!f.swing && (go ? frac >= duty : !o.swing && (off > 0.1 || Math.abs(ang(f.yaw - s.yaw)) > 0.42))) {
        f.swing = true
        f.u = 0
        f.fx = f.x
        f.fy = f.y
        f.fz = f.z
        f.fyaw = f.yaw
        f.ty = 1e9
      }
      if (f.swing) {
        const u0 = f.u
        f.u = go ? (frac < duty ? 1 : Math.max(f.u, (frac - duty) / (1 - duty))) : f.u + dt / 0.24
        const u = Math.min(1, f.u), rest = go ? ((1 - u) * (1 - duty) + duty / 2) / rate : 0.04, e = u * u * (3 - 2 * u)
        const tx = hx + clamp(s.vx * rest, -1.6, 1.6), tz = hz + clamp(s.vz * rest, -1.6, 1.6)
        if (f.ty === 1e9 || (u0 < 0.6 && u >= 0.6) || u >= 1) {
          const at = surfaceAt(tx, tz, s.y + 0.55).h
          f.ty = at > s.y - 0.55 ? at : s.y
        }
        f.x = mix(f.fx, tx, e)
        f.z = mix(f.fz, tz, e)
        f.y = mix(f.fy, f.ty, e) + Math.sin(Math.PI * u) * (go ? g.lift + 0.12 * run : g.lift * 0.6) + Math.max(0, f.ty - f.fy) * 0.5 * Math.sin(Math.PI * u)
        f.yaw = f.fyaw + ang(s.yaw - f.fyaw) * e
        if (u >= 1) {
          f.swing = false
          f.y = f.ty
          this.onStep(f.x, f.y, f.z, speed)
        }
      } else if (off > 0.66) (f.x += (hx - f.x) * (1 - 0.66 / off)), (f.z += (hz - f.z) * (1 - 0.66 / off)) // pushed or carried: never left behind
      if (Math.abs(f.y - s.y) > 0.6) f.y = s.y
      f.lx = k * wide
      f.lz = clamp((f.x - s.x) * sin + (f.z - s.z) * cos, -0.6, 0.6)
      f.ly = f.y - s.y
    }
    this.air = !s.grounded

    // ---- hips: carried over the legs, never further from a planted foot than the leg is long
    const body = b ? b.body : sr.body, pelvis = b ? b.pelvis : sr.pelvis, hipY = npc ? J.hipY : SAM.hip, thigh = npc ? J.hipY - J.kneeY : SAM.thigh, shin = npc ? J.kneeY - J.ankY : SAM.shin, hipW = npc ? J.hipX : 0.102, lift = npc ? nr.lift : 0
    let y = lift - Math.max(-0.05, drop) + Math.cos(2 * ph) * (0.016 * walk - 0.036 * run) * (1 - aloft) - 0.012 * move
    const loc = (f: Foot) => {
      const dx = (f.x - s.x) / sc, dz = (f.z - s.z) / sc
      T.set(dx * cos - dz * sin, (f.y - s.y) / sc, dx * sin + dz * cos)
      // the heel comes up as the foot is left behind
      const back = s.grounded && !f.swing ? smoothstep(0.12, 0.6, -T.z) : f.swing ? 1 - smoothstep(0, 0.75, f.u) : 0
      T.y += back * 0.1 * move
      return back
    }
    const least = y - (npc ? 0.16 * Math.min(1, 1 / sc) : 0.07) // a long stride leaves the heel, not the hips, to give way
    for (let i = 0; i < 2; i++) {
      loc(this.feet[i])
      if (this.feet[i].swing || !s.grounded) continue
      const dx = T.x - hipX - (i ? -hipW : hipW), dz = T.z - press
      y = Math.min(y, T.y + lift + Math.sqrt(Math.max(0.12, ((thigh + shin) * 0.996) ** 2 - dx * dx - dz * dz)) - hipY + (npc ? J.ankY : 0))
    }
    y = Math.max(y, least)
    const legs = b ? [b.hipL, b.knL, b.anL, b.hipR, b.knR, b.anR] : [sr.legL.hip, sr.legL.knee, sr.legR.hip, sr.legR.knee], keep = 1 - smoothstep(0.02, 0.6, dash)
    legs.forEach((j, i) => j.quaternion.toArray(this.was, i * 4))
    body.position.x = hipX * keep
    body.position.y = mix(lift, y, keep)
    body.position.z += press * keep
    body.rotation.x += (lean * (0.45 - 0.2 * run) + rise * 0.05) * keep
    body.rotation.z += roll * 0.5 * keep
    pelvis.rotation.set(lean * 0.2, -(npc ? 0.1 : 0.06) * sn * move + chestY * 0.3, -cs * 0.05 * walk * g.sway)
    if (this.turnover > 0) {
      this.turnover = Math.min(1, this.turnover + dt / 0.5)
      const a = smoothstep(0, 1, this.turnover) * Math.PI * 2, h = 0.95
      body.rotation.x += a
      body.position.y += h * (1 - Math.cos(a))
      body.position.z -= h * Math.sin(a)
    }
    if (keep > 0) {
      const over = this.turnover > 0 && this.turnover < 1
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], K = i ? 'R' : 'L', back = loc(f), out = ang(f.yaw - s.yaw) + (i ? -0.12 : 0.12) * (1 - run)
        T.y += lift + (npc ? J.ankY : 0)
        P.set(Math.sin(out) + (i ? -0.1 : 0.1), 0, 1)
        if (over) { // legs turn with the body
          T.set(T.x, 0.34, 0.3).applyQuaternion(body.quaternion).add(body.position)
          P.applyQuaternion(body.quaternion)
        }
        limb(r.root, b ? b['hip' + K] : i ? sr.legR.hip : sr.legL.hip, b ? b['kn' + K] : i ? sr.legR.knee : sr.legL.knee, thigh, shin, T, P, 1)
        if (b && !over) {
          const toe = s.grounded ? back * mix(0.75, 1.05, run) * move - (f.swing ? 0.3 * smoothstep(0.6, 1, f.u) * move : 0) : 0.55 - 0.45 * fall
          toRoot(b['an' + K].parent!, r.root, M).decompose(V, Q, S)
          b['an' + K].quaternion.copy(Q.invert()).multiply(Q2.setFromEuler(E.set(toe, out, 0, 'YXZ')))
        }
      }
      if (keep < 1) legs.forEach((j, i) => (Q.fromArray(this.was, i * 4), j.quaternion.copy(Q.slerp(j.quaternion, keep))))
    }

    // ---- trunk, head and arms: the eyes go first, the shoulders follow, the hips last
    const bend = lean * (0.7 - 0.35 * run) - (npc ? 0 : 0.12 * run) + g.lean * (1 - 0.4 * run) + this.low * 1.3 + rise * -0.08 + fall * 0.16 + Math.max(0, this.dip) * 0.9, held = npc && !!nr.def.move
    const live = keep * (this.turnover > 0 && this.turnover < 1 ? 0.3 : 1)
    if (b) {
      // hands holding something planted keep it: those bodies move as one
      const n = held ? 0.35 : 1
      b.spine.rotation.x += bend * 0.5 * n * live
      b.chest.rotation.x += bend * 0.35 * n * live
      b.chest.rotation.y += chestY * 0.7 * n * live
      b.spine.rotation.z += roll * 0.4 * n * live
      b.neck.rotation.y += headY * 0.4 * live
      b.head.rotation.y += (headY * 0.6 - chestY * 0.4) * live
      b.head.rotation.x -= bend * 0.6 * live
      b.head.rotation.z -= roll * 0.55 * live
      if (!held) for (let i = 0; i < 2; i++) {
        const K = i ? 'R' : 'L', k = i ? -1 : 1
        b['sh' + K].rotation.x += (Math.min(0, arms) * (i ? 0.7 : 1.05) + this.low * 3.2 + lean * -0.8) * live
        b['sh' + K].rotation.z += k * (Math.max(0, arms) * 0.75 + this.dip * 0.7 + Math.max(0, -arms) * 0.12) * live
        b['el' + K].rotation.x -= (Math.abs(arms) * 0.45 + this.dip * 0.8) * live
      }
    } else {
      sr.torso.rotation.x += bend * live
      sr.torso.rotation.y += chestY * 0.8 * live
      sr.torso.rotation.z += roll * 0.5 * live
      sr.head.rotation.x -= bend * 0.6 * live
      sr.head.rotation.y += headY * live
      sr.head.rotation.z -= roll * 0.6 * live
      sr.armL.sh.rotation.x += (Math.min(0, arms) * 0.75 + this.low * 2) * live
      sr.armR.sh.rotation.x += (Math.min(0, arms) * 0.4 + this.low * 2.4 - lean * 0.6) * live
      sr.armL.sh.rotation.z += (Math.max(0, arms) * 0.45 + this.dip * 0.5) * live
      sr.armR.sh.rotation.z -= (Math.max(0, arms) * 0.45 + this.dip * 0.5) * live
      dress(sr)
    }
  }
}
