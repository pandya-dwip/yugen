// The deer's day: graze, look about, walk a little, lie down in the warm hours; heads up when someone comes, gone when they
// come closer. Every choice is a dice roll over a short table; all movement follows the checked walks of habitat.ts.
import * as THREE from 'three'
import { heightAt, type Level } from '../scene/world'
import { rng } from '../lib/noise'
import { Beast, N, type Pose } from './beast'
import { DEER, deerGeometry, deerMaterial, deerPose, EASE, RUN, STRIDE, WALK, type Act } from './deer'
import type { Node } from './habitat'

/** weights for: graze, look, stand, walk, rest */
const CHOICE: [Act, number, number][] = [['graze', 9, 9], ['look', 3, 3], ['stand', 4, 5], ['walk', 0, 0], ['rest', 16, 18]]
const DAWN = [6, 2, 1, 5, 0.6], NOON = [3, 1.5, 1.5, 2, 4], NIGHT = [1, 1, 1, 0.8, 8]
/** draw distance, and the distance past which the light shape and a slower beat are enough */
const SIGHT = 95, NEAR = 16
const ease = (k: number) => k * k * (3 - 2 * k)

interface Deer {
  b: Beast; geo: [THREE.BufferGeometry, THREE.BufferGeometry]; size: number; seed: number
  x: number; z: number; yaw: number; tilt: number; act: Act; left: number; t: number; phase: number; v: number
  at: number; go: number; from: Pose; now: Pose; fade: number; look: number; wait: number; fear: number
}
export interface World { hour: number; rain: number; px: number; pz: number; pv: number }

export class Herd {
  deer: Deer[] = []
  group = new THREE.Group()
  private next: Pose = new Float32Array(N)
  private r: () => number
  constructor(public L: Level, public nodes: Node[], n: number, kit: ReturnType<typeof deerKit>, seed: number, private i0: number) {
    const r = (this.r = rng(seed))
    for (let i = 0; i < Math.min(n, Math.ceil(nodes.length / 2)); i++) {
      const stag = i === 0, fawn = i === 2, at = (i * 5 + 1) % nodes.length, geo = stag ? kit.stag : kit.hind
      const free = nodes[at].by < 0 ? at : nodes.findIndex((q) => q.by < 0), size = fawn ? 0.62 : stag ? 1.08 : 0.9 + r() * 0.1
      const b = new Beast(DEER, geo[0], kit.mats[fawn ? 2 : stag ? 0 : 1], 1.25)
      b.root.scale.setScalar(size)
      nodes[free].by = i
      this.deer.push({ b, geo, size, seed: r(), x: nodes[free].x, z: nodes[free].z, yaw: r() * 6.28, tilt: 0, act: 'graze', left: r() * 8, t: r() * 50, phase: 0, v: 0, at: free, go: -1, from: new Float32Array(N), now: new Float32Array(N), fade: 1, look: 0, wait: 0, fear: 0 })
      this.group.add(b.root)
    }
    this.group.matrixAutoUpdate = false
  }
  private set(d: Deer, act: Act, left: number) {
    d.left = left
    if (d.act === act) return
    d.from.set(d.now)
    d.fade = 0
    d.act = act
  }
  private walkTo(d: Deer, i: number, act: 'walk' | 'run') {
    this.nodes[d.at].by = -1
    this.nodes[i].by = this.deer.indexOf(d)
    d.go = i
    this.set(d, act, 99)
  }
  private decide(d: Deer, w: World) {
    const { r } = this, h = w.hour, day = h > 20.5 || h < 4.8 ? NIGHT : h > 10.5 && h < 15.5 ? NOON : DAWN
    let sum = 0
    for (let i = 0; i < 5; i++) sum += day[i] * (w.rain > 0.3 && i === 3 ? 0.4 : 1)
    let k = r() * sum, i = 0
    while (i < 4 && (k -= day[i] * (w.rain > 0.3 && i === 3 ? 0.4 : 1)) > 0) i++
    const [act, base, more] = CHOICE[i]
    if (act !== 'walk') return this.set(d, act, base + r() * more)
    const open = this.nodes[d.at].to.filter((j) => this.nodes[j].by < 0)
    if (open.length) this.walkTo(d, open[Math.floor(r() * open.length)], 'walk')
    else this.set(d, 'graze', 5 + r() * 5)
  }
  /** the open neighbour that leads furthest from the player, if any gains ground */
  private flee(d: Deer, w: World) {
    const here = Math.hypot(d.x - w.px, d.z - w.pz)
    let best = -1, far = here + 0.8
    for (const j of this.nodes[d.at].to) {
      const n = this.nodes[j], q = Math.hypot(n.x - w.px, n.z - w.pz)
      if (n.by < 0 && q > far) (far = q), (best = j)
    }
    if (best >= 0) this.walkTo(d, best, 'run')
    return best >= 0
  }
  update(dt: number, cam: THREE.Vector3, frustum: THREE.Frustum, frame: number, w: World) {
    for (let i = 0; i < this.deer.length; i++) {
      const d = this.deer[i], dist = Math.hypot(d.x - cam.x, d.b.root.position.y - cam.y, d.z - cam.z)
      d.b.root.visible = dist < SIGHT
      if (dist > SIGHT) continue
      // far ones think and move every third or sixth frame, in turn
      d.wait += dt
      const beat = dist < NEAR ? 1 : dist < 40 ? 2 : 5
      if ((frame + i + this.i0) % beat) continue
      const step = Math.min(0.2, d.wait)
      d.wait = 0
      d.t += step
      d.left -= step
      d.fear = Math.max(0, d.fear - step)
      const px = w.px - d.x, pz = w.pz - d.z, near = Math.hypot(px, pz) // NaN when nobody is walking: every test below is then false
      if (near < 3.6 || (near < 6.5 && w.pv > 3.5)) {
        if (d.act !== 'run' && d.fear <= 0 && !(d.go >= 0 && d.act === 'walk')) {
          if (!this.flee(d, w)) this.set(d, 'alert', 1.5)
          d.fear = 0.5
        } else if (d.act === 'walk') this.set(d, 'run', 99)
      } else if (near < 9 && d.go < 0 && (d.act !== 'rest' || near < 6)) this.set(d, 'alert', 1.8 + d.seed * 1.5)
      if (d.go >= 0) {
        const n = this.nodes[d.go], dx = n.x - d.x, dz = n.z - d.z, left = Math.hypot(dx, dz), run = d.act === 'run'
        const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - d.yaw), Math.cos(Math.atan2(dx, dz) - d.yaw)), rate = run ? 9 : 2.4
        d.yaw += THREE.MathUtils.clamp(off * 6, -rate, rate) * step
        const want = (run ? RUN * d.size : WALK * d.size) * Math.max(0.12, Math.cos(Math.min(1.5, Math.abs(off)))) * (run ? 1 : Math.min(1, 0.35 + left))
        d.v += (want - d.v) * Math.min(1, step * (run ? 6 : 3))
        const go = Math.min(left, d.v * step)
        if (left > 0.05) (d.x += (dx / left) * go), (d.z += (dz / left) * go)
        d.phase += (go * (run ? STRIDE.run : STRIDE.walk)) / d.size
        if (left < 0.06) {
          d.at = d.go
          d.go = -1
          if (!(near < 11 && this.flee(d, w))) this.set(d, run ? 'alert' : 'graze', run ? 2.5 + d.seed * 2 : 5 + d.seed * 6)
        }
      } else {
        d.v = 0
        if (d.left <= 0) this.decide(d, w)
      }
      // eyes on whoever is near, as far as the neck turns; then the body follows
      const to = near < 14 ? Math.atan2(Math.sin(Math.atan2(px, pz) - d.yaw), Math.cos(Math.atan2(px, pz) - d.yaw)) : 0
      if (d.act === 'alert' && Math.abs(to) > 1.5) d.yaw += Math.sign(to) * step * 1.6
      d.look += (THREE.MathUtils.clamp(to, -1.5, 1.5) - d.look) * Math.min(1, step * 6)
      const root = d.b.root, s = Math.sin(d.yaw), c = Math.cos(d.yaw), y = heightAt(this.L, d.x, d.z)
      if (d.go >= 0 || root.position.y === 0) d.tilt = Math.atan2(heightAt(this.L, d.x - s * 0.4, d.z - c * 0.4) - heightAt(this.L, d.x + s * 0.4, d.z + c * 0.4), 0.8)
      root.position.set(d.x, y - 0.015, d.z)
      root.rotation.set(0, d.yaw, 0)
      d.b.mesh.rotation.x = d.tilt
      if (d.fade < 1) d.fade = Math.min(1, d.fade + step / EASE[d.act])
      ball.center.set(d.x, y + 0.7, d.z)
      ball.radius = 4 // its shadow counts too
      if (!frustum.intersectsSphere(ball)) continue
      const mesh = d.b.mesh, geo = d.geo[dist < NEAR ? 0 : 1]
      if (mesh.geometry !== geo) mesh.geometry = geo
      mesh.castShadow = dist < 45
      deerPose(this.next, d.act, d.t, d.phase, d.look, d.seed)
      const k = ease(d.fade)
      for (let q = 0; q < N; q++) d.now[q] = k < 1 ? d.from[q] + (this.next[q] - d.from[q]) * k : this.next[q]
      d.b.apply(d.now)
    }
  }
}
const ball = new THREE.Sphere()

/** shapes and coats shared by every herd: [near, far] */
export function deerKit() {
  const pair = (stag: boolean): [THREE.BufferGeometry, THREE.BufferGeometry] => [deerGeometry(stag, true), deerGeometry(stag, false)]
  const kit = { stag: pair(true), hind: pair(false), mats: [deerMaterial('#d8c4b6', 0.7), deerMaterial('#ffffff', 0.9), deerMaterial('#ffe9d6', 1)] }
  return { ...kit, dispose: () => [...kit.stag, ...kit.hind, ...kit.mats].forEach((x) => x.dispose()) }
}
