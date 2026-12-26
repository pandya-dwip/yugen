// A group of four-legged animals and how it spends its day. What a species looks like, does and fears is a `Species`
// (deer.ts, fox.ts, cat.ts, macaque.ts); everything here is common to all. Every choice is a dice roll over a short
// table; all movement follows the checked walks of habitat.ts.
import * as THREE from 'three'
import { heightAt, type Level } from '../scene/world'
import { rng } from '../lib/noise'
import { Beast, N, type Frame, type Pose } from './beast'
import type { Node } from './habitat'

export interface Look { /** near and far shape */ geo: [THREE.BufferGeometry, THREE.BufferGeometry]; mat: THREE.Material; size: number }
export interface Species {
  frame: Frame
  /** radius of a ball round the whole animal, height of its middle, half its length on the ground */
  reach: number; tall: number; arm: number
  /** draw distance, and the distance past which the light shape and a slower beat are enough */
  sight: number; near: number
  who: (i: number, r: () => number) => Look
  /** what it picks from: act, shortest time, how much longer at most; `day` gives a weight for each at this hour */
  choice: [string, number, number][]
  day: (hour: number) => number[]
  pose: (p: Pose, act: string, t: number, phase: number, look: number, seed: number) => void
  /** seconds taken to ease into each act */
  ease: Record<string, number>
  walk: number; run: number; turn: number; stride: { walk: number; run: number }
  /** what it does on arriving; acts it only leaves for someone really close */
  idle: string; low: string[]
  /** metres at which it looks up, leaves, and leaves when the player is running */
  wary: [number, number, number]
  /** seconds it watches somebody before it slips away */
  patience?: number
  /** walks up to people */
  friendly?: boolean
  dispose: () => void
}
const ease = (k: number) => k * k * (3 - 2 * k)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

interface Animal {
  b: Beast; geo: Look['geo']; size: number; seed: number
  x: number; z: number; yaw: number; tilt: number; act: string; left: number; t: number; phase: number; v: number
  at: number; go: number; from: Pose; now: Pose; fade: number; look: number; wait: number; fear: number
  /** where it turns to while it stays put (NaN: as it stands), how long it has been watching, whether the pose has been worked out yet */
  face: number; seen: number; inView: boolean
}
/** the hour, the weather, and where the player is and how fast (NaN when nobody is walking about) */
export interface World { hour: number; rain: number; snow: number; px: number; py: number; pz: number; pv: number }

export class Herd {
  heads: Animal[] = []
  group = new THREE.Group()
  private next: Pose = new Float32Array(N)
  private r: () => number
  constructor(public L: Level, public nodes: Node[], n: number, public S: Species, seed: number, private i0: number) {
    const r = (this.r = rng(seed)), open = nodes.filter((q) => q.y === undefined && !q.den).length
    for (let i = 0; i < Math.min(n, Math.ceil(open / 2)); i++) {
      const { geo, mat, size } = S.who(i, r), at = (i * 5 + 1) % open
      const free = nodes[at].by < 0 ? at : nodes.findIndex((q) => q.by < 0)
      const b = new Beast(S.frame, geo[0], mat, S.reach)
      b.root.scale.setScalar(size)
      nodes[free].by = i
      this.heads.push({ b, geo, size, seed: r(), x: nodes[free].x, z: nodes[free].z, yaw: r() * 6.28, tilt: 0, act: S.idle, left: r() * 8, t: r() * 50, phase: 0, v: 0, at: free, go: -1, from: new Float32Array(N), now: new Float32Array(N), fade: 1, look: 0, wait: 0, fear: 0, face: NaN, seen: 0, inView: false })
      this.group.add(b.root)
    }
    this.group.matrixAutoUpdate = false
    // some twenty bones each: only the animals in view are worked out, in `update`, not all of them on every frame
    this.group.updateMatrixWorld = () => {}
  }
  private set(d: Animal, act: string, left: number) {
    d.left = left
    if (d.act === act) return
    d.from.set(d.now)
    d.fade = 0
    d.act = act
    d.face = NaN
  }
  private walkTo(d: Animal, i: number, act: 'walk' | 'run') {
    this.nodes[d.at].by = -1
    this.nodes[i].by = this.heads.indexOf(d)
    d.go = i
    this.set(d, act, 99)
  }
  /** whoever sits at arm's length and has time for company */
  private pal(d: Animal) {
    const p = this.nodes[d.at].pal, m = p === undefined ? undefined : this.heads[this.nodes[p].by]
    return m && m.go < 0 && m.act !== 'alert' ? m : undefined
  }
  private decide(d: Animal, w: World) {
    const { r, S, nodes } = this, day = S.day(w.hour), damp = w.rain > 0.3 ? 0.4 : 1
    const weight = (i: number) => day[i] * (S.choice[i][0] === 'walk' ? damp : 1)
    let sum = 0
    for (let i = 0; i < day.length; i++) sum += weight(i)
    let k = r() * sum, i = 0
    while (i < day.length - 1 && (k -= weight(i)) > 0) i++
    const [act, base, more] = S.choice[i], near = Math.hypot(d.x - w.px, d.z - w.pz)
    const open = nodes[d.at].to.filter((j) => nodes[j].by < 0)
    if (S.friendly && near > 1.6 && near < 8 && w.pv < 3 && r() < 0.5) {
      // over to whoever is standing about, unless they are the other way
      let best = -1, far = near - 0.5
      for (const j of open) { const q = Math.hypot(nodes[j].x - w.px, nodes[j].z - w.pz); if (q < far && q > 0.7) (far = q), (best = j) }
      if (best >= 0) return this.walkTo(d, best, 'walk')
    }
    if (act === 'groom' || act === 'play') {
      const m = this.pal(d)
      if (!m) return this.set(d, S.idle, base + r() * more)
      const left = base + r() * more, to = Math.atan2(m.x - d.x, m.z - d.z)
      this.set(d, act, left)
      this.set(m, act === 'groom' ? 'groomed' : 'play', left)
      d.face = to
      m.face = act === 'groom' ? to + 0.5 : to + Math.PI
      return
    }
    if (act !== 'walk') return this.set(d, act, base + r() * more)
    // company draws: a free seat beside somebody is the first choice
    const beside = open.filter((j) => { const p = nodes[j].pal; return p !== undefined && nodes[p].by >= 0 && this.heads[nodes[p].by] !== d }), list = beside.length && r() < 0.7 ? beside : open
    if (list.length) this.walkTo(d, list[Math.floor(r() * list.length)], 'walk')
    else this.set(d, S.idle, 5 + r() * 5)
  }
  /** the open neighbour that leads furthest from the player, if any gains ground; a shrub to hide in is better still */
  private flee(d: Animal, w: World, act: 'walk' | 'run') {
    const here = Math.hypot(d.x - w.px, d.z - w.pz)
    let best = -1, far = here + 0.8
    for (const j of this.nodes[d.at].to) {
      const n = this.nodes[j], q = Math.hypot(n.x - w.px, n.z - w.pz) + (n.den ? 4 : 0)
      if (n.by < 0 && q > far) (far = q), (best = j)
    }
    if (best >= 0) this.walkTo(d, best, act)
    return best >= 0
  }
  /** how far onto a rock or into a shrub it is, 0-1 */
  private into(n: Node, x: number, z: number) {
    const r = n.r ?? 0.4
    return ease(THREE.MathUtils.clamp((r * 1.15 + 0.1 - Math.hypot(x - n.x, z - n.z)) / (r * 0.75 + 0.1), 0, 1))
  }
  private floor(d: Animal, x: number, z: number) {
    const g = heightAt(this.L, x, z), a = this.nodes[d.at], b = d.go < 0 ? a : this.nodes[d.go]
    return Math.max(a.y === undefined ? g : g + (a.y - g) * this.into(a, x, z), b.y === undefined ? g : g + (b.y - g) * this.into(b, x, z))
  }
  update(dt: number, cam: THREE.Vector3, frustum: THREE.Frustum, frame: number, w: World) {
    const { S, nodes } = this
    for (let i = 0; i < this.heads.length; i++) {
      const d = this.heads[i], dist = Math.hypot(d.x - cam.x, d.b.root.position.y - cam.y, d.z - cam.z), gone = d.act === 'hide'
      const root = d.b.root, was = d.inView
      ball.center.set(d.x, root.position.y + S.tall, d.z)
      ball.radius = S.reach + 2.75 // its shadow counts too
      d.inView = dist < S.sight && frustum.intersectsSphere(ball)
      root.visible = d.inView && !(gone && d.fade === 1)
      if (dist > S.sight) continue
      // far ones think and move every third or sixth frame, in turn
      d.wait += dt
      const beat = dist < S.near ? 1 : dist < 40 ? 2 : 5
      if ((frame + i + this.i0) % beat && (was || !d.inView)) continue
      const step = Math.min(0.2, d.wait)
      d.wait = 0
      d.t += step
      d.left -= step
      d.fear = Math.max(0, d.fear - step)
      const px = w.px - d.x, pz = w.pz - d.z, near = Math.hypot(px, pz) // NaN when nobody is walking: every test below is then false
      const low = S.low.includes(d.act)
      if (gone) {
        if (near < 9) d.left = Math.max(d.left, 3) // stays in the leaves while somebody is about
      } else if (near < S.wary[1] || (near < S.wary[2] && w.pv > 3.5)) {
        if (d.act !== 'run' && d.fear <= 0 && !(d.go >= 0 && d.act === 'walk')) {
          if (!this.flee(d, w, 'run')) this.set(d, 'alert', 1.5)
          d.fear = 0.5
        } else if (d.act === 'walk') this.set(d, 'run', 99)
      } else if (near < S.wary[0] && d.go < 0 && (!low || near < S.wary[0] * 0.67)) {
        this.set(d, 'alert', 1.8 + d.seed * 1.5)
        d.seen += step
        if (S.patience && d.seen > S.patience * (0.7 + d.seed * 0.6) && this.flee(d, w, 'walk')) d.seen = 0
      } else d.seen = Math.max(0, d.seen - step * 0.5)
      if (d.go >= 0) {
        const n = nodes[d.go], dx = n.x - d.x, dz = n.z - d.z, left = Math.hypot(dx, dz), run = d.act === 'run'
        const off = wrap(Math.atan2(dx, dz) - d.yaw), rate = run ? 9 : S.turn
        d.yaw += THREE.MathUtils.clamp(off * 6, -rate, rate) * step
        let want = (run ? S.run : S.walk) * d.size * Math.max(0.12, Math.cos(Math.min(1.5, Math.abs(off)))) * (run ? 1 : Math.min(1, 0.35 + left))
        if (S.friendly && near < 0.75 && px * dx + pz * dz > 0) want = 0 // somebody's feet are in the way
        d.v += (want - d.v) * Math.min(1, step * (run ? 6 : want ? 3 : 9))
        const go = Math.min(left, d.v * step)
        if (left > 0.05) (d.x += (dx / left) * go), (d.z += (dz / left) * go)
        d.phase += (go * (run ? S.stride.run : S.stride.walk)) / d.size
        if (left < 0.06) {
          d.at = d.go
          d.go = -1
          if (n.den) this.set(d, 'hide', 12 + d.seed * 18)
          else if (!(near < S.wary[0] * 1.2 && !S.friendly && this.flee(d, w, run ? 'run' : 'walk'))) this.set(d, run ? 'alert' : S.idle, run ? 2.5 + d.seed * 2 : 5 + d.seed * 6)
        }
      } else {
        d.v = 0
        if ((d.act === 'groom' || d.act === 'groomed' || d.act === 'play') && !this.pal(d)) d.left = 0
        if (d.left <= 0) {
          const out = gone ? nodes[d.at].to.filter((j) => nodes[j].by < 0) : []
          if (gone) out.length ? this.walkTo(d, out[Math.floor(this.r() * out.length)], 'walk') : (d.left = 4)
          else this.decide(d, w)
        }
        if (d.face === d.face) d.yaw += THREE.MathUtils.clamp(wrap(d.face - d.yaw) * 4, -2.5, 2.5) * step
      }
      // eyes on whoever is near, as far as the neck turns; then the body follows
      const to = near < Math.min(14, S.wary[0] * 1.6 + 3) ? wrap(Math.atan2(px, pz) - d.yaw) : 0
      if (d.act === 'alert' && Math.abs(to) > 1.5) d.yaw += Math.sign(to) * step * 1.6
      d.look += (THREE.MathUtils.clamp(to, -1.5, 1.5) - d.look) * Math.min(1, step * 6)
      const s = Math.sin(d.yaw) * S.arm, c = Math.cos(d.yaw) * S.arm
      const a = nodes[d.at], b = d.go < 0 ? a : nodes[d.go]
      let y = this.floor(d, d.x, d.z)
      if (d.go >= 0 || root.position.y === 0) d.tilt = b.y !== undefined && d.go < 0 ? 0 : Math.atan2(this.floor(d, d.x - s, d.z - c) - this.floor(d, d.x + s, d.z + c), S.arm * 2)
      else if (a.y !== undefined) d.tilt *= 1 - Math.min(1, step * 6)
      if (a.den || b.den) y -= 0.16 * Math.max(a.den ? this.into(a, d.x, d.z) : 0, b.den ? this.into(b, d.x, d.z) : 0)
      root.position.set(d.x, y - 0.015, d.z)
      root.rotation.set(0, d.yaw, 0)
      d.b.mesh.rotation.x = d.tilt
      if (d.fade < 1) d.fade = Math.min(1, d.fade + step / S.ease[d.act])
      if (!d.inView) continue
      const mesh = d.b.mesh, geo = d.geo[dist < S.near ? 0 : 1]
      if (mesh.geometry !== geo) mesh.geometry = geo
      mesh.castShadow = dist < Math.min(24, S.sight * 0.4)
      S.pose(this.next, d.act, d.t, d.phase, d.look, d.seed)
      const k = ease(d.fade)
      for (let q = 0; q < N; q++) d.now[q] = k < 1 ? d.from[q] + (this.next[q] - d.from[q]) * k : this.next[q]
      d.b.apply(d.now)
      root.updateMatrixWorld(true)
    }
  }
}
const ball = new THREE.Sphere()
