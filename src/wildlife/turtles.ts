// Japanese pond turtles 石亀: paddle slowly through the ponds and haul out on a stone to bask when the sun is up.
import * as THREE from 'three'
import { rockGeometry } from '../lib/geometry'
import { mats } from '../scene/materials'
import { distToPolyline } from '../scene/world'
import { rng } from '../lib/noise'
import { Skin } from './beast'
import { C, rings, same, type Row, type Tone } from './fur'
import { clear, drop, type Pool } from './habitat'
import type { World } from './herd'
import { Puppets } from './puppet'

// parts: 0 shell, 1 neck and head, 4/6 front legs, 8/10 hind legs, 12 tail
const JOINTS = `
  void joint(float b, inout vec3 p, inout vec3 n) {
    if (b < 0.5) return;
    if (b < 3.5) { mat3 R = ry(pA.y) * rx(pA.x); p = uPiv[1] + R * (p - uPiv[1]); n = R * n; p.z -= pA.z; }
    else if (b < 11.5) {
      float s = mod(b, 4.0) < 1.0 ? 1.0 : -1.0; int at = b < 7.5 ? 4 : 8; vec2 q = b < 7.5 ? (s > 0.0 ? pB.xy : pB.zw) : (s > 0.0 ? pC.xy : vec2(pC.z, pC.y));
      vec3 S = vec3(s, 1.0, 1.0), v = p * S, m = n * S; mat3 R = ry(q.x) * rz(q.y); v = uPiv[at] + R * (v - uPiv[at]); p = v * S; n = (R * m) * S;
    }
  }`
type B3 = [number, number, number]
function turtle() {
  const s = new Skin(), top = C('#5e4c2e'), rim = C('#8a7038'), under = C('#c2a860'), skin = C('#5d5a3a'), pale = C('#a89a5c')
  const shell: Tone = [top, rim, under], T: B3 = [0, 0, 0], N: B3 = [1, 1, 0]
  s.loft(rings([
    [0.03, -0.108, 0.016, 0.004, 0.005, shell, T, 0, 1], [0.031, -0.1, 0.05, 0.012, 0.01, shell, T, 0, 1], [0.032, -0.07, 0.08, 0.03, 0.017, shell, T, 0, 1], [0.033, -0.015, 0.088, 0.043, 0.02, shell, T, 0, 1],
    [0.033, 0.04, 0.079, 0.038, 0.019, shell, T, 0, 1], [0.033, 0.08, 0.052, 0.022, 0.013, shell, T, 0, 1], [0.034, 0.097, 0.02, 0.006, 0.006, shell, T, 0, 1],
  ]), 16, 3)
  const nk: Tone = [skin, skin, pale]
  s.loft(rings([[0.033, 0.06, 0.02, 0.014, 0.013, nk, N], [0.037, 0.105, 0.0175, 0.013, 0.012, nk, N], [0.043, 0.128, 0.02, 0.016, 0.014, nk, N], [0.044, 0.148, 0.0165, 0.013, 0.012, nk, N], [0.041, 0.162, 0.008, 0.007, 0.007, nk, N], [0.041, 0.165, 0.002, 0.002, 0.002, nk, N]]), 8, 2)
  for (const q of [1, -1]) {
    s.ball([q * 0.0155, 0.05, 0.147], [0.003, 0.0038, 0.004], C('#100d08'), 1, 6)
    const f = q > 0 ? 4 : 6, h = q > 0 ? 8 : 10
    // legs reach out sideways: flat paddles, built as short lofts running outward and down
    const leg = (b: number, z: number, dz: number) => s.loft([[0.05, 0.027, 0], [0.078, 0.02, 0.3], [0.098, 0.009, 0.75], [0.112, 0.002, 1]].map(([x, y, t]) => ({ p: [x * q, y, z + dz * t] as B3, r: [0.008 - t * 0.004, 0.016 - t * 0.003, 0.016 - t * 0.003] as B3, c: [skin, skin, skin] as Tone, b: [b, b, 0] as B3 })), 7, 2)
    leg(f, 0.058, 0.03)
    leg(h, -0.062, -0.026)
  }
  s.loft(rings([[0.027, -0.095, 0.008, 0.006, 0.006, same(skin), T], [0.022, -0.125, 0.0045, 0.004, 0.004, same(skin), T], [0.018, -0.145, 0.001, 0.001, 0.001, same(skin), T]] as Row[]), 5, 1)
  return s
}

/** the way out of the water onto a stone: points with their height, and the last one is the place to lie */
interface Stone { path: [number, number, number][] }
interface Turtle { x: number; y: number; z: number; yaw: number; pitch: number; v: number; phase: number; tx: number; tz: number; left: number; stone: number; along: number; deep: number; size: number; seed: number; t: number; shy: number; basking: boolean }
interface Bale { pool: Pool; stones: Stone[]; all: Turtle[] }
const SIGHT = 34, TAU = Math.PI * 2, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Turtles {
  puppets: Puppets
  bales: Bale[] = []
  private r = rng(929)
  private rock = rockGeometry(23, 1, 0.12)
  stones: THREE.InstancedMesh
  constructor(max: number, ponds: number) {
    this.stones = new THREE.InstancedMesh(this.rock, mats().vertexFlat, ponds * 2)
    this.stones.count = 0
    this.stones.castShadow = this.stones.receiveShadow = true
    this.puppets = new Puppets({
      skins: [turtle()], joints: JOINTS, wet: true, pivots: { 1: [0, 0.034, 0.075], 4: [0.05, 0.027, 0.058], 8: [0.05, 0.027, -0.062] },
      // plates of the shell: a keel down the middle, a row either side, growth rings in each
      paint: `if (vMark > 0.5 && vRest.y > 0.034) { vec2 q = vec2(abs(vRest.x) * 24.0, vRest.z * 24.0 + (abs(vRest.x) > 0.021 ? 0.5 : 0.0)); vec2 f = abs(fract(q) - 0.5); float e = max(f.x, f.y);
        col *= 1.12 - 0.5 * smoothstep(0.42, 0.49, e) - 0.12 * sin(e * 46.0); col = mix(col, col * vec3(1.35, 1.3, 1.1), smoothstep(0.006, 0.001, abs(vRest.x))); col *= 0.85 + 0.3 * bn(vRest.xz * 90.0); }`,
    }, max)
  }
  add(pool: Pool, n: number) {
    const { r } = this, L = pool.L, b: Bale = { pool, stones: [], all: [] }
    if (pool.spots.length < 12) return
    // a low flat stone or two in the shallows, just clear of the water
    for (let k = 0; k < 160 && b.stones.length < (n > 1 ? 2 : 1); k++) {
      const a = r() * TAU, d = L.pond.r * (0.5 + r() * 0.3), x = L.pond.x + Math.cos(a) * d, z = L.pond.z + Math.sin(a) * d, deep = pool.at(x, z), S = 0.27 + r() * 0.07
      if (deep < 0.12 || deep > 0.42 || !clear(L, x, z, 0.2, true) || (L.stream.length && distToPolyline(x, z, L.stream) < L.streamWidth + 0.3) || b.stones.some((q) => Math.hypot(q.path[12][0] - x, q.path[12][2] - z) < 1.2)) continue
      const m = new THREE.Matrix4(), ry = r() * TAU, base = pool.y - deep, make = (h: number) => m.makeRotationY(ry).scale(new THREE.Vector3(S * 1.25, h, S)).setPosition(x, base, z)
      const top = drop(this.rock, make(1), x, z)
      if (top === null) continue
      make((deep + 0.06) / (top - base))
      // up from the pond's middle, over the stone's edge to its crown
      const wx = x - Math.cos(a) * (S + 0.3), wz = z - Math.sin(a) * (S + 0.3), path: Stone['path'] = []
      for (let k = 0; k <= 12; k++) { const px = wx + ((x - wx) * k) / 12, pz = wz + ((z - wz) * k) / 12; path.push([px, Math.max(pool.y - (k < 1 ? 0.055 : 0.045), drop(this.rock, m, px, pz) ?? -99), pz]) }
      if (pool.at(wx, wz) < 0.13) continue
      pool.block(x, z, S + 0.05)
      this.stones.setMatrixAt(this.stones.count++, m)
      b.stones.push({ path })
    }
    this.stones.instanceMatrix.needsUpdate = true
    this.stones.computeBoundingSphere()
    for (let i = 0; i < n; i++) {
      const [x, z] = pool.spots[Math.floor(r() * pool.spots.length)]
      b.all.push({ x, y: pool.y - 0.1, z, yaw: r() * TAU, pitch: 0, v: 0, phase: r() * 9, tx: x, tz: z, left: 2 + r() * 12, stone: -1, along: 0, deep: 0.4, size: 1 + r() * 0.35, seed: r(), t: r() * 30, shy: 0, basking: false })
    }
    this.bales.push(b)
  }
  dispose() { this.puppets.dispose(); this.rock.dispose(); this.stones.dispose() }
  update(dt: number, cam: THREE.Vector3, w: World) {
    const { r, puppets: P } = this, sunny = w.hour > 7.5 && w.hour < 17.5 && w.rain < 0.1 && !(w.snow > 0.2), night = w.hour < 5 || w.hour > 20
    P.begin()
    for (const b of this.bales) {
      const { pool } = b
      if (Math.hypot(cam.x - pool.L.pond.x, cam.y - pool.y, cam.z - pool.L.pond.z) > SIGHT) continue
      for (const t of b.all) {
        t.t += dt; t.left -= dt
        const near = Math.hypot(t.x - w.px, t.z - w.pz)
        t.shy += ((near < 1.5 && t.basking ? 1 : 0) - t.shy) * Math.min(1, dt * 5) // draws its head in
        let swim = 1, stroke = 0
        if (t.stone >= 0 && t.along >= 0) {
          // climbing, lying there, or going back down
          const p = b.stones[t.stone].path, last = p.length - 1
          if (t.basking) {
            swim = 0
            if ((t.left < 0 || !sunny) && !(near <= 1)) (t.basking = false), (t.left = 0)
            if (near < 0.9) (t.basking = false), (t.left = 0)
          } else {
            const up = t.left > 0, len = Math.hypot(p[last][0] - p[0][0], p[last][2] - p[0][2])
            t.along += ((up ? 0.07 : -0.13) * dt) / len
            stroke = 1; swim = 0
            if (t.along >= 1) (t.along = 1), (t.basking = true), (t.left = 40 + r() * 60)
            if (t.along < 0) (t.stone = -1), (t.left = 0)
          }
          if (t.stone >= 0) {
            const f = Math.min(last - 0.001, Math.max(0, t.along) * last), i = Math.floor(f), k = f - i, y = p[i][1] + (p[i + 1][1] - p[i][1]) * k, up = Math.atan2(p[last][0] - p[0][0], p[last][2] - p[0][2])
            const s = Math.min(1, dt * 4)
            t.x += (p[i][0] + (p[i + 1][0] - p[i][0]) * k - t.x) * s; t.z += (p[i][2] + (p[i + 1][2] - p[i][2]) * k - t.z) * s
            t.y += (y - t.y) * Math.min(1, dt * 6)
            const seg = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][2] - p[i][2])
            t.pitch += (-Math.atan2(p[i + 1][1] - p[i][1], seg) * (t.along > 0.97 ? 0.25 : 0.8) - t.pitch) * Math.min(1, dt * 3)
            t.yaw += wrap(up - t.yaw) * Math.min(1, dt * 2)
          }
        } else {
          const dx = t.tx - t.x, dz = t.tz - t.z, far = Math.hypot(dx, dz)
          if (t.stone >= 0 && far < 0.12) (t.along = 0), (t.left = 99)
          else if (t.stone < 0 && (t.left < 0 || far < 0.12)) {
            const free = b.stones.findIndex((_, i) => !b.all.some((o) => o.stone === i))
            if (sunny && free >= 0 && r() < 0.4 && !(near < 3)) { const list = b.stones.map((_, i) => i).filter((i) => !b.all.some((o) => o.stone === i)); t.stone = list[Math.floor(r() * list.length)]; t.along = -1; [t.tx, , t.tz] = b.stones[t.stone].path[0] }
            else [t.tx, t.tz] = pool.spots[Math.floor(r() * pool.spots.length)]
            t.left = 10 + r() * 16; t.deep = r()
          }
          const ahead = pool.at(t.x + Math.sin(t.yaw) * 0.2, t.z + Math.cos(t.yaw) * 0.2), want = ahead < 0.1 && t.stone < 0 ? Math.atan2(pool.L.pond.x - t.x, pool.L.pond.z - t.z) : Math.atan2(dx, dz), off = wrap(want - t.yaw)
          t.yaw += THREE.MathUtils.clamp(off * 1.6, -1.1, 1.1) * dt
          t.v += ((night ? 0.03 : 0.11) * Math.max(0.15, Math.cos(Math.min(1.5, Math.abs(off)))) - t.v) * Math.min(1, dt * 1.5)
          const x = t.x + Math.sin(t.yaw) * t.v * dt, z = t.z + Math.cos(t.yaw) * t.v * dt
          if (pool.at(x, z) > 0.09 || t.stone >= 0) (t.x = x), (t.z = z)
          // now and then up for air, the snout just breaking the surface
          const depth = pool.at(t.x, t.z), air = Math.sin(t.t * 0.21 + t.seed * 9) > 0.55 || t.stone >= 0, y = pool.y - (air ? 0.055 : Math.min(depth - 0.02, 0.09 + t.deep * 0.2)) * 1
          t.pitch += ((air ? -0.16 : 0) + THREE.MathUtils.clamp((t.y - y) * 1.5, -0.4, 0.4) - t.pitch) * Math.min(1, dt * 1.5)
          t.y += (Math.max(y, pool.y - depth + 0.004) - t.y) * Math.min(1, dt * 0.9)
          stroke = 0.35 + t.v * 6
        }
        t.phase += dt * stroke * (swim ? 3.4 : 5)
        const a = Math.sin(t.phase), c = Math.cos(t.phase), A = swim ? 0.55 : 0.42, lift = swim ? 0.25 : 0.16, on = Math.min(1, stroke * 2), look = Math.sin(t.t * 0.4 + t.seed * 8)
        P.put(t.x, t.y, t.z, t.yaw, t.pitch, swim ? a * 0.05 : a * 0.03 * on, t.size, 0,
          t.basking ? -0.28 : -0.12, look * 0.4 * (1 - t.shy), t.shy * 0.055, 0,
          -a * A * on, Math.max(0, c) * lift * on + (swim ? 0.12 : 0), a * A * on, Math.max(0, -c) * lift * on + (swim ? 0.12 : 0),
          a * A * on, swim ? 0.12 : 0, -a * A * on, pool.y - t.y)
      }
    }
    P.end()
  }
}
