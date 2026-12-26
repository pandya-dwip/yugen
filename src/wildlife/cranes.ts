// Red-crowned cranes 丹頂 over the Mountain River: a skein that circles the island on slow wings, and now and then glides
// down to a meadow to walk, feed and dance. They roost on the ground at night and sit out heavy rain there.
import * as THREE from 'three'
import { cameraRay } from '../explore/collision'
import { heightAt, type Level } from '../scene/world'
import { rng } from '../lib/noise'
import { Skin, type V3 } from './beast'
import { C, rings, same, type Row, type Tone } from './fur'
import type { Node } from './habitat'
import type { World } from './herd'
import { FAN, FOLD, HAND, NECK1, NECK2, Puppets, SHIN, SHINR, SKULL, THIGH, THIGHR, TRUNK, WING, wings } from './puppet'

type B3 = [number, number, number]
function crane() {
  const s = new Skin(), white = C('#efeee9'), shade = C('#d5d4d0'), black = C('#1b1a1d'), ash = C('#3a383b'), red = C('#b3231c'), bill = C('#8d8a63'), leg = C('#26252a')
  const T: B3 = [TRUNK, TRUNK, 0], H: B3 = [SKULL, SKULL, 0], body: Tone = [white, white, shade]
  s.loft(rings([
    [0.8, -0.35, 0.02, 0.016, 0.018, body, T], [0.8, -0.27, 0.075, 0.055, 0.065, body, T], [0.795, -0.1, 0.125, 0.09, 0.12, body, T], [0.8, 0.07, 0.12, 0.09, 0.12, body, T], [0.825, 0.18, 0.08, 0.07, 0.085, body, T], [0.845, 0.235, 0.035, 0.035, 0.04, body, T],
  ]), 14, 2)
  // the neck: white at the base and nape, black down the throat
  const nk: Tone = [white, ash, black]
  s.loft(rings([
    [0.83, 0.14, 0.066, 0.06, 0.06, body, [TRUNK, NECK1, 0.3]], [0.91, 0.225, 0.043, 0.041, 0.043, body, [NECK1, NECK2, 0]], [1.0, 0.25, 0.032, 0.031, 0.032, [white, ash, black], [NECK1, NECK2, 0.35]], [1.1, 0.244, 0.0275, 0.027, 0.027, nk, [NECK1, NECK2, 0.9]], [1.2, 0.236, 0.025, 0.025, 0.025, nk, [NECK2, SKULL, 0.1]], [1.285, 0.244, 0.026, 0.025, 0.026, nk, [NECK2, SKULL, 0.8]],
  ]), 10, 3)
  s.loft(rings([
    [1.31, 0.19, 0.012, 0.012, 0.012, same(white), H], [1.314, 0.212, 0.03, 0.026, 0.028, [white, white, black], H], [1.315, 0.243, 0.0335, 0.0285, 0.03, [red, white, black], H], [1.31, 0.273, 0.0255, 0.023, 0.0215, [red, ash, black], H], [1.304, 0.297, 0.015, 0.0135, 0.0125, same(ash), H],
  ]), 10, 2)
  s.loft(rings([[1.303, 0.29, 0.0125, 0.0115, 0.0105, same(bill), H], [1.297, 0.35, 0.008, 0.008, 0.007, same(bill), H], [1.29, 0.43, 0.0022, 0.0022, 0.002, same(bill), H]]), 6, 1)
  for (const q of [1, -1]) {
    s.ball([q * 0.0275, 1.3185, 0.262], [0.004, 0.0055, 0.0058], C('#140b08'), SKULL, 6)
    // folded wing, with the black plumes that hang over the tail
    const f: B3 = [FOLD, FOLD, 0], w: Tone = [white, white, shade], b = same(black)
    s.loft(rings([[0.86, 0.17, 0.016, 0.036, 0.038, w, f, q * 0.075], [0.84, 0.04, 0.032, 0.075, 0.09, w, f, q * 0.108], [0.825, -0.13, 0.03, 0.07, 0.082, w, f, q * 0.1], [0.81, -0.25, 0.028, 0.052, 0.06, [black, ash, white], f, q * 0.075], [0.755, -0.36, 0.03, 0.036, 0.044, b, f, q * 0.05], [0.66, -0.43, 0.022, 0.024, 0.026, b, f, q * 0.034], [0.585, -0.45, 0.005, 0.006, 0.006, b, f, q * 0.026]] as Row[]), 8, 2)
    const t = q > 0 ? THIGH : THIGHR, k = q > 0 ? SHIN : SHINR, l = same(leg)
    s.loft(rings([
      [0.76, -0.04, 0.042, 0.055, 0.055, body, [t, t, 0], q * 0.055], [0.65, -0.035, 0.026, 0.032, 0.032, [white, white, shade], [t, t, 0], q * 0.055], [0.57, -0.03, 0.0125, 0.0135, 0.0135, l, [t, t, 0], q * 0.055], [0.4, -0.025, 0.0085, 0.0085, 0.0085, l, [t, k, 0.1], q * 0.055],
      [0.365, -0.025, 0.013, 0.013, 0.013, l, [t, k, 0.5], q * 0.055], [0.33, -0.024, 0.0085, 0.0085, 0.0085, l, [t, k, 1], q * 0.055], [0.03, -0.012, 0.0085, 0.0085, 0.0085, l, [k, k, 0], q * 0.055], [0.011, 0.0, 0.0115, 0.0115, 0.01, l, [k, k, 0], q * 0.055],
    ] as Row[]), 6, 1)
    for (const a of [-0.55, 0, 0.55]) s.loft([0, 1].map((e) => ({ p: [q * 0.055 + Math.sin(a) * 0.1 * e, 0.009 - e * 0.004, Math.cos(a) * 0.1 * e] as V3, r: [0.0075 - e * 0.005, 0.0065 - e * 0.004, 0.006 - e * 0.004] as V3, c: l, b: [k, k, 0] as B3 })), 4, 1)
  }
  s.sheet([[-0.3, 0.05], [-0.37, 0.07], [-0.43, 0.055]].map(([z, w]) => [-1, 0, 1].map((x) => ({ p: [x * w, 0.815 + (z + 0.3) * 0.2 + (x ? 0 : 0.01), z] as V3, c: white, b: [FAN, FAN, 0] as B3 }))))
  // white wings, their trailing half and tips black
  const inner = [white, white, white, black, black], outer = [white, white, ash, black], tip = [black, black, black, black]
  const five = (c: THREE.Color[]) => (c.length === 5 ? c : [c[0], c[1], c[1], c[2], c[3]])
  wings(s, [[0.08, 0.875, 0.13, 0.4, inner], [0.28, 0.9, 0.17, 0.42, inner], [0.5, 0.905, 0.2, 0.4, inner], [0.72, 0.9, 0.19, 0.36, five(outer)], [0.92, 0.895, 0.14, 0.29, five(outer)], [1.04, 0.89, 0.09, 0.2, five(tip)]], 0.52)
  // the spread fingers at the wing's end
  for (const q of [1, -1]) for (let i = 0; i < 5; i++) {
    const a = 0.02 + i * 0.24, x0 = 1.02 - i * 0.012, z0 = 0.085 - i * 0.042, L = 0.3 - i * 0.022, b: B3 = [q > 0 ? HAND : HAND + 2, HAND, 0]
    s.sheet([0, 0.5, 1].map((e) => [-1, 1].map((v) => ({ p: [q * (x0 + Math.cos(a) * L * e), 0.89 + e * 0.03, z0 - Math.sin(a) * L * e + v * (0.023 - e * 0.013)] as V3, c: black, b }))))
  }
  return s
}

interface Leg { p: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]; T: number }
type Act = 'stand' | 'look' | 'peck' | 'walk' | 'dance' | 'sleep' | 'preen'
interface Crane {
  mode: 'loop' | 'legs' | 'ground'; u: number; legs: Leg[]; t: number; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; pitch: number; roll: number
  at: number; go: number; act: Act; left: number; clock: number; seed: number; size: number; phase: number; beat: number; A: Float32Array; down: number; v: number
}
interface Spot { n: Node; y: number; dir: number }
const SPEED = 8.5, SIGHT = 190, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const tmp = new THREE.Vector3(), next = new THREE.Vector3()

export class Cranes {
  puppets: Puppets
  all: Crane[] = []
  spots: Spot[] = []
  private r = rng(1919)
  private left = 25
  private ball = new THREE.Sphere(new THREE.Vector3(), 2.5)
  /** `top`: height the circling birds must clear */
  constructor(public L: Level, private nodes: Node[], n: number, private top: number) {
    const { r } = this
    this.puppets = new Puppets({
      skins: [crane()], shadow: true,
      pivots: { [NECK1]: [0, 0.85, 0.17], [NECK2]: [0, 1.03, 0.25], [SKULL]: [0, 1.29, 0.243], [WING]: [0.08, 0.875, 0.04], [HAND]: [0.52, 0.905, 0.05], [THIGH]: [0.055, 0.74, -0.035], [SHIN]: [0.055, 0.365, -0.025], [FAN]: [0, 0.815, -0.3] },
      paint: 'col *= 0.9 + 0.14 * bn(vec2(vRest.x * 26.0 + vRest.y * 14.0, vRest.z * 60.0));',
    }, n)
    // a landing needs a clear way in: the free direction with the most open sky, at about 25 degrees
    nodes.forEach((n) => {
      const y = heightAt(L, n.x, n.z), a0 = Math.atan2(n.x - L.cx, n.z - L.cz)
      for (let k = 0; k < 12; k++) {
        const dir = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, c = Math.cos(0.44)
        if (cameraRay(n.x, y + 0.9, n.z, Math.sin(dir) * c, Math.sin(0.44), Math.cos(dir) * c, 34, 1.1) < 33.9) continue
        this.spots.push({ n, y, dir })
        return
      }
    })
    for (let i = 0; i < n; i++) {
      const c: Crane = { mode: 'loop', u: 2 - i * 0.12, legs: [], t: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, at: -1, go: -1, act: 'stand', left: 0, clock: r() * 30, seed: r(), size: 0.95 + r() * 0.1, phase: 0, beat: r() * 6, A: new Float32Array(12), down: 0, v: 0 }
      this.loop(c.u, i, c.pos)
      this.all.push(c)
    }
  }
  /** the round they fly: a loop with a slow wave in it, each bird a little outside and behind the one before */
  private loop(u: number, i: number, out: THREE.Vector3) {
    const L = this.L, R = L.span * 0.86 + 5 * Math.sin(2 * u + 1) + 2.5 * Math.sin(3 * u) + i * 1.5
    return out.set(L.cx + Math.cos(u) * R, this.top + 4 + 2.4 * Math.sin(2 * u + 0.6) + i * 0.35, L.cz + Math.sin(u) * R * 0.92)
  }
  private tangent(u: number, i: number, out: THREE.Vector3) {
    this.loop(u + 0.02, i, out).sub(this.loop(u - 0.02, i, tmp))
    return out.normalize().multiplyScalar(SPEED)
  }
  /** a smooth stretch of flight between two places and headings */
  private leg(a: THREE.Vector3, va: THREE.Vector3, b: THREE.Vector3, vb: THREE.Vector3, speed: number): Leg {
    const T = (a.distanceTo(b) * 1.08) / speed
    return { p: [a.clone(), va.clone().multiplyScalar(T), b.clone(), vb.clone().multiplyScalar(T)], T }
  }
  private land(c: Crane, s: number) {
    const { n, y, dir } = this.spots[s], d = new THREE.Vector3(Math.sin(dir), 0, Math.cos(dir)), g = new THREE.Vector3(n.x, y, n.z)
    const gate = g.clone().addScaledVector(d, 30).setY(y + 14.2), into = d.clone().multiplyScalar(-SPEED * 0.9).setY(-SPEED * 0.4)
    c.legs = [this.leg(c.pos, c.vel, gate, into, SPEED), this.leg(gate, into, g, d.clone().multiplyScalar(-1.2).setY(-0.5), 5.6)]
    n.by = this.all.indexOf(c)
    c.at = s; c.mode = 'legs'; c.t = 0; c.down = 0
  }
  private leave(c: Crane) {
    const i = this.all.indexOf(c), { n, dir } = this.spots[c.at], d = new THREE.Vector3(Math.sin(dir), 0, Math.cos(dir))
    if (c.go >= 0) this.spots[c.go].n.by = -1
    n.by = -1
    const up = d.clone().multiplyScalar(SPEED * 0.86).setY(SPEED * 0.42), gate = c.pos.clone().addScaledVector(d, 30).setY(c.pos.y + 14.2)
    // joins the round where it passes nearest ahead
    let u = 0, best = Infinity
    for (let k = 0; k < 40; k++) { const w = (k / 40) * Math.PI * 2, q = this.loop(w, i, next).distanceTo(gate); this.tangent(w, i, tmp2); if (q + (tmp2.dot(d) < 0 ? 18 : 0) < best && q > 8) (best = q + (tmp2.dot(d) < 0 ? 18 : 0)), (u = w) }
    const join = this.loop(u, i, new THREE.Vector3()), along = this.tangent(u, i, new THREE.Vector3())
    c.legs = [this.leg(c.pos, d.clone().multiplyScalar(1.6).setY(1), gate, up, 6), this.leg(gate, up, join, along, SPEED)]
    c.u = u; c.at = c.go = -1; c.mode = 'legs'; c.t = 0; c.down = 0
  }
  update(dt: number, cam: THREE.Vector3, frustum: THREE.Frustum, w: World) {
    const { r, puppets: P, all, spots } = this
    P.begin()
    if (Math.hypot(cam.x - this.L.cx, cam.y - this.L.topY, cam.z - this.L.cz) > SIGHT) return P.end()
    const roost = w.hour < 5 || w.hour > 19.3 || w.rain > 0.4 || w.snow > 0.7, want = roost ? all.length : 2, down = all.filter((c) => c.at >= 0).length
    this.left -= dt
    if (this.left < 0) {
      // one bird at a time decides
      const free = spots.map((_, i) => i).filter((i) => spots[i].n.by < 0 && !(Math.hypot(spots[i].n.x - w.px, spots[i].n.z - w.pz) < 14))
      if (down < want && free.length) {
        const c = all.find((c) => c.mode === 'loop'), mate = all.find((o) => o.mode === 'ground')
        // near one already down, if there is one
        free.sort((a, b) => (mate ? Math.hypot(spots[a].n.x - mate.pos.x, spots[a].n.z - mate.pos.z) - Math.hypot(spots[b].n.x - mate.pos.x, spots[b].n.z - mate.pos.z) : 0))
        if (c) this.land(c, free[mate ? 0 : Math.floor(r() * free.length)])
        this.left = roost ? 5 : 7
      } else if (!roost) {
        const c = all.filter((c) => c.mode === 'ground')
        if (c.length && c.every((c) => c.down > 50)) this.leave(c[0]), (this.left = c.length > 1 ? 2.5 : 45)
        else this.left = 5
      } else this.left = 5
    }
    all.forEach((c, i) => {
      c.clock += dt; c.down += dt
      const A = c.A, aim = pose
      aim.fill(0)
      let flap = 0
      if (c.mode !== 'ground') {
        if (c.mode === 'loop') {
          const { x, y, z } = c.pos
          this.tangent(c.u, i, next)
          c.u += (SPEED * dt) / Math.max(1, this.loop(c.u + 0.01, i, tmp).distanceTo(this.loop(c.u, i, tmp2)) * 100)
          this.loop(c.u, i, next)
          c.pos.lerp(next, Math.min(1, dt * 1.5))
          c.vel.set(c.pos.x - x, c.pos.y - y, c.pos.z - z).divideScalar(Math.max(dt, 1e-4))
        } else {
          const l = c.legs[0], [a, va, b, vb] = l.p
          c.t = Math.min(1, c.t + dt / l.T)
          const t = c.t, t2 = t * t, t3 = t2 * t
          c.pos.copy(a).multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(va, t3 - 2 * t2 + t).addScaledVector(b, -2 * t3 + 3 * t2).addScaledVector(vb, t3 - t2)
          c.vel.copy(a).multiplyScalar(6 * t2 - 6 * t).addScaledVector(va, 3 * t2 - 4 * t + 1).addScaledVector(b, -6 * t2 + 6 * t).addScaledVector(vb, 3 * t2 - 2 * t).divideScalar(l.T)
          if (t >= 1) {
            c.legs.shift(); c.t = 0
            if (!c.legs.length) {
              if (c.at >= 0) (c.mode = 'ground'), (c.act = 'look'), (c.left = 3), (c.down = 0), (c.v = 0)
              else c.mode = 'loop'
            }
          }
        }
        const landing = c.at >= 0 && c.legs.length === 1 ? Math.max(0, (c.t - 0.72) / 0.28) : 0, rising = c.at < 0 && c.legs.length === 2 ? Math.max(0, 1 - c.t / 0.3) : 0
        const flat = Math.hypot(c.vel.x, c.vel.z), off = flat > 0.3 ? wrap(Math.atan2(c.vel.x, c.vel.z) - c.yaw) : 0
        c.yaw += off * Math.min(1, dt * 4)
        c.roll += (THREE.MathUtils.clamp((off / Math.max(dt, 0.004)) * -0.02, -0.5, 0.5) * (1 - landing) - c.roll) * Math.min(1, dt * 2)
        c.pitch += (-Math.atan2(c.vel.y, Math.max(1, flat)) * 0.7 - landing * 0.55 - rising * 0.35 - c.pitch) * Math.min(1, dt * 4)
        // a few slow beats, then a long glide; hard beats to rise and to brake
        const work = rising > 0 || landing > 0 || c.vel.y > 1.2 ? 1 : c.at >= 0 ? 0 : Math.sin(c.clock * 0.42 + c.seed * 9 + i) > -0.2 ? 0.8 : 0
        c.beat += dt * (6.6 + (rising + landing) * 4)
        flap = work
        A[4] = 0.12 + (A[7] = 0) + this.ease(c, work, dt) * Math.sin(c.beat) * 0.58
        A[5] = 0.06 + this.power(c) * Math.sin(c.beat - 0.95) * 0.42
        A[6] += (0 - A[6]) * Math.min(1, dt * 7)
        const out = 1 - Math.max(landing, rising)
        aim[0] = 1.02 * out; aim[1] = 0.32 * out; aim[2] = -1.22 * out; aim[8] = aim[9] = -landing * 0.35; aim[10] = 1 - Math.min(1, landing * 1.6 + rising); aim[11] = landing * 0.6
      } else {
        const s = spots[c.at], near = Math.hypot(c.pos.x - w.px, c.pos.z - w.pz)
        c.left -= dt
        if (near < 5.5 || (near < 9 && w.pv > 3.5)) return this.leave(c), this.show(c, i, cam, frustum)
        const mate = all.find((o) => o !== c && o.mode === 'ground' && o.pos.distanceTo(c.pos) < 6)
        if (c.go >= 0) {
          const g = spots[c.go], dx = g.n.x - c.pos.x, dz = g.n.z - c.pos.z, far = Math.hypot(dx, dz), off = wrap(Math.atan2(dx, dz) - c.yaw)
          c.yaw += THREE.MathUtils.clamp(off * 3, -1.6, 1.6) * dt
          c.v += ((Math.abs(off) < 0.7 ? 0.5 : 0) - c.v) * Math.min(1, dt * 2)
          const step = Math.min(far, c.v * dt)
          if (far > 0.02) (c.pos.x += (dx / far) * step), (c.pos.z += (dz / far) * step)
          c.phase += step * 5.6
          c.pos.y += (heightAt(this.L, c.pos.x, c.pos.z) - c.pos.y) * Math.min(1, dt * 8)
          const a = Math.sin(c.phase)
          aim[8] = a * 0.42; aim[9] = -a * 0.42; aim[0] = Math.sin(c.phase * 2) * 0.06; aim[2] = -aim[0]
          if (far < 0.04) (s.n.by = -1), (c.at = c.go), (c.go = -1), (c.act = r() < 0.6 ? 'peck' : 'look'), (c.left = 4 + r() * 5)
        } else {
          if (c.left < 0) {
            const k = r(), open = spots.map((_, i) => i).filter((i) => i !== c.at && spots[i].n.by < 0 && s.n.to.includes(this.nodes.indexOf(spots[i].n)))
            if (roost && w.rain < 0.4) (c.act = 'sleep'), (c.left = 30)
            else if (k < 0.3 && open.length) (c.go = open[Math.floor(r() * open.length)]), (spots[c.go].n.by = i), (c.act = 'walk')
            else if (k < 0.45 && mate && mate.go < 0 && !roost) { c.act = mate.act = 'dance'; c.left = mate.left = 8 + r() * 4 }
            else (c.act = k < 0.7 ? 'peck' : k < 0.85 ? 'look' : 'preen'), (c.left = 5 + r() * 6)
          }
          c.pos.y += (s.y - c.pos.y) * Math.min(1, dt * 8)
          const q = Math.sin(c.clock * 0.6 + c.seed * 8)
          if (c.act === 'peck') { const d = 0.5 + 0.5 * Math.sin(c.clock * 1.5); aim[0] = 1.35 + d * 0.2; aim[1] = 0.55; aim[2] = -0.35 + d * 0.15; aim[3] = q * 0.3 }
          else if (c.act === 'sleep') { aim[0] = -0.7; aim[1] = -0.9; aim[2] = 1.25; aim[3] = 2.6; aim[8] = -0.9 } // on one leg, bill in its back
          else if (c.act === 'preen') { const n = Math.sin(c.clock * 6) * 0.08; aim[0] = 0.5; aim[1] = 0.8 + n; aim[2] = 0.7; aim[3] = 1.9 }
          else if (c.act === 'dance' && mate) {
            c.yaw += wrap(Math.atan2(mate.pos.x - c.pos.x, mate.pos.z - c.pos.z) - c.yaw) * Math.min(1, dt * 2)
            const b = Math.abs(Math.sin(c.clock * 2.6)), hop = Math.max(0, Math.sin(c.clock * 2.6 + c.seed * 3))
            c.pos.y = s.y + hop * hop * 0.42; aim[0] = -0.2 + b * 0.75; aim[1] = b * 0.4; aim[2] = -b * 0.7 - 0.15; aim[8] = -hop * 0.5; aim[9] = -hop * 0.25
            A[4] = 0.28 + Math.sin(c.clock * 5.2) * 0.34; A[5] = 0.08 + Math.sin(c.clock * 5.2 - 0.8) * 0.25; flap = 1
          } else { aim[3] = q * (c.act === 'look' ? 1 : 0.4); aim[2] = 0.05 }
        }
        A[6] += ((flap ? 0 : 1) - A[6]) * Math.min(1, dt * 3.5)
        if (!flap) (A[4] += (0.5 - A[4]) * Math.min(1, dt * 3)), (A[5] += (-0.4 - A[5]) * Math.min(1, dt * 3))
        c.pitch *= 1 - Math.min(1, dt * 5); c.roll *= 1 - Math.min(1, dt * 5)
      }
      const e = Math.min(1, dt * 3.4)
      for (let k = 0; k < 12; k++) if (k < 4 || k > 7) A[k] += (aim[k] - A[k]) * (c.act === 'walk' && c.mode === 'ground' && (k === 8 || k === 9) ? Math.min(1, dt * 14) : e)
      this.show(c, i, cam, frustum)
    })
    P.end()
  }
  private strength = new WeakMap<Crane, number>()
  private power(c: Crane) { return this.strength.get(c) ?? 0 }
  private ease(c: Crane, to: number, dt: number) { const k = this.power(c) + (to - this.power(c)) * Math.min(1, dt * 2.2); this.strength.set(c, k); return k }
  private show(c: Crane, _i: number, _cam: THREE.Vector3, frustum: THREE.Frustum) {
    this.ball.center.copy(c.pos)
    if (!frustum.intersectsSphere(this.ball)) return
    const A = c.A, air = c.mode !== 'ground', s = c.size
    // in flight the body hangs from the wings, so it turns about its middle, not its feet
    const h = 0.8 * s, up = air ? Math.cos(c.pitch) * h : h, dy = air ? h - up : 0, fz = air ? -Math.sin(c.pitch) * h : 0
    this.puppets.put(c.pos.x + Math.sin(c.yaw) * fz, c.pos.y + dy + (air ? 0 : -0.004), c.pos.z + Math.cos(c.yaw) * fz, c.yaw, c.pitch, c.roll, s, 0, A[0], A[1], A[2], A[3], A[4], A[5], A[6], A[7], A[8], A[9], A[10], A[11])
  }
}
const tmp2 = new THREE.Vector3(), pose = new Float32Array(12)
