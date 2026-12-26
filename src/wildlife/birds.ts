// Small birds: tree sparrows 雀, white-eyes 目白 and tits 四十雀. Each flock keeps to one island: it sits along a roof ridge,
// a fence or a branch, drops to the grass to peck, and is off again when somebody comes near.
import * as THREE from 'three'
import { cameraRay } from '../explore/collision'
import { heightAt, type Level } from '../scene/world'
import { rng } from '../lib/noise'
import { chirp } from '../env/weatherAudio'
import { Skin, type V3 } from './beast'
import { C, rings, same, type Row, type Tone } from './fur'
import type { World } from './herd'
import { FAN, FOLD, NECK1, Puppets, SKULL, THIGH, THIGHR, TRUNK, WING, HAND, wings } from './puppet'

interface Plumage { cap: string; cheek: string; back: string; belly: string; bib: string; wing: string; bar: string; beak: string; tail: string }
const PLUMAGE: Plumage[] = [
  { cap: '#7a4128', cheek: '#e9e1d2', back: '#8a6440', belly: '#cfc0a6', bib: '#2a211c', wing: '#6e4c30', bar: '#d8c6a4', beak: '#2a2420', tail: '#5c4632' }, // tree sparrow
  { cap: '#7f8f2c', cheek: '#8f9c34', back: '#7c8c30', belly: '#d9d6c4', bib: '#d6c43c', wing: '#66752c', bar: '#8f9c4a', beak: '#3a3a36', tail: '#5a6628' }, // white-eye
  { cap: '#17181c', cheek: '#f0eee6', back: '#7e8f86', belly: '#dcd8cc', bib: '#17181c', wing: '#4d5a66', bar: '#e6e6e0', beak: '#1c1c1e', tail: '#4a5662' }, // tit
]
function songbird(P: Plumage, i: number) {
  const s = new Skin(), k = (h: string) => C(h), cap = k(P.cap), cheek = k(P.cheek), back = k(P.back), belly = k(P.belly), bib = k(P.bib), leg = same(k('#6d4f3e'))
  const T: [number, number, number] = [TRUNK, TRUNK, 0], coat: Tone = [back, back.clone().lerp(belly, 0.45), belly], H: [number, number, number] = [SKULL, SKULL, 0]
  s.loft(rings([
    [0.05, -0.056, 0.007, 0.006, 0.006, coat, T], [0.052, -0.04, 0.018, 0.015, 0.018, coat, T], [0.055, -0.014, 0.028, 0.026, 0.028, coat, T], [0.062, 0.012, 0.03, 0.027, 0.031, coat, T], [0.073, 0.03, 0.025, 0.024, 0.026, [back, belly, bib], T], [0.083, 0.038, 0.012, 0.012, 0.012, [back, belly, bib], T],
  ]), 9, 2)
  s.loft(rings([
    [0.093, 0.0, 0.008, 0.008, 0.008, same(cap), H], [0.094, 0.011, 0.021, 0.019, 0.02, [cap, i ? cheek : cap, cheek], H], [0.095, 0.027, 0.0235, 0.0205, 0.022, [cap, cheek, i === 1 ? bib : cheek], H], [0.092, 0.042, 0.017, 0.015, 0.017, [cap, cheek, bib], H], [0.089, 0.05, 0.008, 0.007, 0.008, [cap, bib, bib], H],
  ]), 9, 2)
  s.loft(rings([[0.0895, 0.047, 0.0058, 0.005, 0.005, same(k(P.beak)), H], [0.087, 0.058, 0.0032, 0.003, 0.0026, same(k(P.beak)), H], [0.085, 0.067, 0.0006, 0.0006, 0.0006, same(k(P.beak)), H]]), 5, 1)
  for (const q of [1, -1]) {
    s.ball([q * 0.0188, 0.0965, 0.0345], [0.003, 0.0052, 0.0054], i === 1 ? k('#f6f4ec') : i ? cap : cheek, SKULL, 7) // the white-eye's ring; every plumage must have the same points
    s.ball([q * 0.0205, 0.0965, 0.0352], [0.0028, 0.0034, 0.0036], k('#0a0808'), SKULL, 6)
    s.loft(rings([
      [0.08, 0.026, 0.004, 0.008, 0.008, same(back), [FOLD, FOLD, 0], q * 0.021], [0.068, 0.002, 0.0065, 0.018, 0.017, [k(P.wing), k(P.wing), k(P.bar)], [FOLD, FOLD, 0], q * 0.0285], [0.055, -0.03, 0.005, 0.013, 0.012, [k(P.wing), k(P.wing), k(P.bar)], [FOLD, FOLD, 0], q * 0.021], [0.044, -0.07, 0.0015, 0.004, 0.004, same(k(P.wing)), [FOLD, FOLD, 0], q * 0.008],
    ] as Row[]), 6, 2)
    const th = q > 0 ? THIGH : THIGHR
    s.loft(rings([[0.044, 0.004, 0.007, 0.008, 0.008, coat, [th, th, 0], q * 0.011], [0.026, 0.0, 0.0022, 0.0022, 0.0022, leg, [th, th, 0], q * 0.0125], [0.004, 0.007, 0.0018, 0.0018, 0.0018, leg, [th, th, 0], q * 0.0135], [0.001, 0.022, 0.0035, 0.001, 0.001, leg, [th, th, 0], q * 0.0145]] as Row[]), 4, 1)
  }
  const tail = k(P.tail), tb: [number, number, number] = [FAN, FAN, 0]
  s.sheet([[-0.045, 0.011], [-0.08, 0.013], [-0.118, 0.018]].map(([z, w]) => [-1, 0, 1].map((x) => ({ p: [x * w, 0.05 + (z + 0.045) * 0.22 + (x ? 0 : 0.003), z] as V3, c: tail, b: tb }))))
  const w = [k(P.back), k(P.bar), k(P.wing), k(P.wing)]
  wings(s, [[0.018, 0.078, 0.026, 0.05, w], [0.05, 0.081, 0.032, 0.055, w], [0.08, 0.081, 0.028, 0.05, w], [0.115, 0.08, 0.012, 0.034, w], [0.132, 0.079, -0.006, 0.012, w]], 0.05)
  return s
}

interface Bird {
  x: number; y: number; z: number; yaw: number; kind: number; size: number; seed: number; t: number
  /** in the air: 0-1 along an arc from a to b, lasting `long` seconds; -1 when sitting; `wait` runs before it takes off */
  fly: number; long: number; wait: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number; lift: number
  ground: boolean; hop: number; hx: number; hz: number; left: number; look: number; peck: number; to: number
}
interface Flock { L: Level; perches: V3[]; lawn: [number, number][]; birds: Bird[]; left: number; x: number; y: number; z: number; calm: number }
const SIGHT = 55, MOVING = 5
const ease = (k: number) => k * k * (3 - 2 * k)

export class Birds {
  puppets: Puppets
  flocks: Flock[] = []
  private r = rng(7117)
  private song = 3
  constructor(max: number) {
    this.puppets = new Puppets({
      skins: PLUMAGE.map(songbird), tuck: true,
      pivots: { [NECK1]: [0, 0.08, 0.026], 2: [0, 0.084, 0.024], [SKULL]: [0, 0.088, 0.02], [WING]: [0.02, 0.078, 0.012], [HAND]: [0.055, 0.081, 0.01], [THIGH]: [0.011, 0.04, 0.004], [FAN]: [0, 0.051, -0.045] },
      paint: 'col *= 0.86 + 0.26 * bn(vRest.xz * 260.0 + vRest.y * 120.0);',
    }, max)
  }
  add(L: Level, perches: V3[], lawn: [number, number][], n: number, kinds: number[]) {
    if (!perches.length) return
    const { r } = this, f: Flock = { L, perches, lawn, birds: [], left: 4 + r() * 10, x: 0, y: 0, z: 0, calm: 0 }
    const seats = this.seats(f, n, NaN, NaN)
    for (let i = 0; i < n; i++) {
      const [x, y, z] = seats[i % seats.length]
      f.birds.push({ x, y, z, yaw: r() * 6.28, kind: kinds[i % kinds.length], size: 1.18 + r() * 0.16, seed: r(), t: r() * 40, fly: -1, long: 1, wait: 0, ax: x, ay: y, az: z, bx: x, by: y, bz: z, lift: 0, ground: false, hop: 0, hx: x, hz: z, left: r() * 5, look: 0, peck: 0, to: r() * 6 })
    }
    this.settle(f)
    this.flocks.push(f)
  }
  /** places for n birds close together: along a roof, or on the grass; away from (px, pz) */
  private seats(f: Flock, n: number, px: number, pz: number): V3[] {
    const { r } = this, far = (x: number, z: number) => !(Math.hypot(x - px, z - pz) < 9)
    if (f.lawn.length && r() < 0.38 && f.calm === 0) for (let k = 0; k < 8; k++) {
      const [x, z] = f.lawn[Math.floor(r() * f.lawn.length)]
      if (!far(x, z)) continue
      return Array.from({ length: n }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * 1.3, gx = x + Math.cos(a) * d, gz = z + Math.sin(a) * d; return [gx, heightAt(f.L, gx, gz), gz] as V3 })
    }
    let c = f.perches[0]
    for (let k = 0; k < 8; k++) { c = f.perches[Math.floor(r() * f.perches.length)]; if (far(c[0], c[2])) break }
    const out: V3[] = []
    for (const p of f.perches.filter((p) => Math.hypot(p[0] - c[0], p[2] - c[2]) < 5).sort((a, b) => Math.hypot(a[0] - c[0], (a[1] - c[1]) * 2, a[2] - c[2]) - Math.hypot(b[0] - c[0], (b[1] - c[1]) * 2, b[2] - c[2]))) {
      if (out.length < n && !out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.24)) out.push(p)
    }
    return out
  }
  private settle(f: Flock) {
    f.x = f.y = f.z = 0
    for (const b of f.birds) (f.x += b.bx / f.birds.length), (f.y += b.by / f.birds.length), (f.z += b.bz / f.birds.length)
  }
  /** everyone (or a few) up and over to a new place */
  private off(f: Flock, w: World, scared: boolean) {
    const { r } = this
    let seats: V3[] = []
    for (let k = 0; k < 5; k++) {
      seats = this.seats(f, f.birds.length, w.px, w.pz)
      // a way through the air without a house in it
      const s = seats[0], d = Math.hypot(s[0] - f.x, s[1] - f.y, s[2] - f.z)
      if (d < 0.5) continue
      if (cameraRay(f.x, f.y + 0.8, f.z, (s[0] - f.x) / d, (s[1] - f.y) / d, (s[2] - f.z) / d, d, 0.05) > d - 1.6) break
    }
    const some = !scared && seats.length > 3 && r() < 0.5
    f.birds.forEach((b, i) => {
      if (b.fly >= 0 || (some && i % 3)) return
      const s = seats[i % seats.length], extra = i >= seats.length ? 0.16 : 0, d = Math.hypot(s[0] - b.x, s[1] - b.y, s[2] - b.z)
      if (extra) return // no room there: stays with the others until the next move
      b.ax = b.x; b.ay = b.y; b.az = b.z
      b.bx = s[0]; b.by = s[1]; b.bz = s[2]
      b.lift = 0.5 + d * 0.13 + r() * 0.5
      b.long = 0.7 + d / (scared ? 7.5 : 5.5)
      b.wait = scared ? r() * 0.35 : r() * 2.2
      b.fly = 0
      b.to = Math.atan2(b.bx - b.ax, b.bz - b.az)
    })
    this.settle(f)
  }
  update(dt: number, cam: THREE.Vector3, frustum: THREE.Frustum, w: World) {
    const { r, puppets: P } = this, night = w.hour < 5.2 || w.hour > 18.6, poor = w.rain > 0.25
    P.begin()
    let moving = 0
    for (const f of this.flocks) for (const b of f.birds) if (b.fly >= 0) moving++
    this.song -= dt
    for (const f of this.flocks) {
      const d2 = Math.hypot(cam.x - f.x, cam.y - f.y, cam.z - f.z)
      if (d2 > SIGHT + 12) continue
      f.left -= dt
      f.calm = night || poor ? 1 : 0
      const near = Math.hypot(f.x - w.px, f.z - w.pz) // NaN for nobody
      let close = false
      for (const b of f.birds) if (b.fly < 0 && Math.hypot(b.x - w.px, (b.y - w.py) * 0.8, b.z - w.pz) < (w.pv > 3.5 ? 5 : 3.2)) close = true
      if (close) { this.off(f, w, true); f.left = 6 + r() * 10 }
      else if (f.left < 0) {
        if (!f.calm && moving < MOVING) this.off(f, w, false)
        f.left = f.calm ? 20 : 8 + r() * 14
      }
      if (this.song < 0 && !f.calm && d2 < 26) { chirp(Math.max(0, 1 - Math.min(d2, near || 99) / 26), f.birds[0].kind); this.song = 1.6 + r() * 5 }
      for (const b of f.birds) {
        b.t += dt
        if (b.fly >= 0) {
          if (b.wait > 0) b.wait -= dt
          else {
            b.fly += dt / b.long
            if (b.fly >= 1) { b.fly = -1; b.x = b.hx = b.bx; b.y = b.by; b.z = b.hz = b.bz; b.ground = b.y - heightAt(f.L, b.x, b.z) < 0.05; b.left = r() * 2; b.hop = 0 }
          }
        }
        const flying = b.fly >= 0 && b.wait <= 0
        if (flying) {
          const k = ease(Math.min(1, b.fly * 0.92 + 0.04 * (b.fly < 0.5 ? b.fly * 2 : 1) + 0.04 * b.fly)), bob = Math.abs(Math.sin(b.fly * b.long * 4.5)) * 0.16
          b.x = b.ax + (b.bx - b.ax) * k; b.z = b.az + (b.bz - b.az) * k
          const env = Math.sin(Math.min(1, k) * Math.PI)
          b.y = b.ay + (b.by - b.ay) * k + env * b.lift + bob * env
          const off = Math.atan2(Math.sin(b.to - b.yaw), Math.cos(b.to - b.yaw))
          b.yaw += off * Math.min(1, dt * 12)
        } else {
          b.left -= dt
          if (b.left < 0) {
            b.left = 0.5 + r() * (f.calm ? 9 : 2.6)
            b.look = (r() - 0.5) * 2.2
            if (b.ground && !f.calm) {
              if (r() < 0.55) b.peck = 1
              else {
                const a = b.yaw + (r() - 0.5) * 2, x = b.x + Math.sin(a) * 0.17, z = b.z + Math.cos(a) * 0.17
                if (Math.hypot(x - b.bx, z - b.bz) < 0.9) (b.to = a), (b.ax = b.x), (b.az = b.z), (b.hx = x), (b.hz = z), (b.hop = 1)
              }
            } else if (r() < 0.25) b.to = b.yaw + (r() - 0.5) * 2.4
          }
          b.yaw += Math.atan2(Math.sin(b.to - b.yaw), Math.cos(b.to - b.yaw)) * Math.min(1, dt * 14)
          if (b.hop > 0) {
            b.hop = Math.max(0, b.hop - dt * 5.5)
            const k = 1 - b.hop
            b.x = b.ax + (b.hx - b.ax) * k; b.z = b.az + (b.hz - b.az) * k
            b.y = heightAt(f.L, b.x, b.z) + Math.sin(k * Math.PI) * 0.035
          }
          b.peck = Math.max(0, b.peck - dt * 1.6)
        }
        ball.center.set(b.x, b.y, b.z)
        if (Math.hypot(cam.x - b.x, cam.y - b.y, cam.z - b.z) > SIGHT || !frustum.intersectsSphere(ball)) continue
        if (flying) {
          // bursts of beats, then a short glide with half-closed wings
          const beat = Math.sin(b.t * 9 + b.seed * 6) > -0.45 || b.fly < 0.15 || b.fly > 0.82, a = b.t * 62 + b.seed * 9, flap = beat ? Math.sin(a) * 0.95 : 0.1
          const climb = (b.by - b.ay) / b.long * 0.12 + Math.cos(b.fly * Math.PI) * 0.35, land = b.fly > 0.85 ? (b.fly - 0.85) * 5 : 0
          P.put(b.x, b.y, b.z, b.yaw, -climb * 0.6 - land * 0.7 + 0.15, 0, b.size, b.kind, 0.1, 0, 0.1 + climb * 0.4, 0, flap + 0.12, beat ? Math.sin(a - 0.9) * 0.5 : -0.1, beat ? 0 : 0.35, beat ? 0 : 0.5, 0.2, 0.2, land > 0 ? 0 : 1, land * 0.6)
        } else {
          const p = b.peck > 0 ? Math.max(0, Math.sin(b.peck * Math.PI * 3)) : 0, look = b.look * ease(Math.min(1, (b.t * 3) % 40)), puff = f.calm
          P.put(b.x, b.y + 0.002 - puff * 0.008, b.z, b.yaw, p * 0.75 + puff * 0.1 - 0.06, 0, b.size * (1 + puff * 0.06), b.kind, p * 0.5, 0, p * 0.3 + puff * 0.25 + Math.sin(b.t * 2.3 + b.seed * 9) * 0.05, puff ? look * 0.3 : look, 0, 0, 1, 0, -p * 0.7 + 0.05, -p * 0.7 + 0.05, 0, Math.max(0, Math.sin(b.t * 1.9 + b.seed * 7) - 0.86) * 2.2 * Math.sin(b.t * 30))
        }
      }
    }
    P.end()
  }
}
const ball = new THREE.Sphere(new THREE.Vector3(), 0.3)
