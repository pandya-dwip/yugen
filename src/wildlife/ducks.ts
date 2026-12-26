// Ducks 鴨: spot-billed ducks and mallards. They cruise the ponds, tip up to feed, preen, doze with the bill under a wing, and
// climb out to rest on the bank; anyone who comes too close sends them back onto the water.
import * as THREE from 'three'
import { heightAt, isFree, pondDist, type V2 } from '../scene/world'
import { rng } from '../lib/noise'
import { Skin, type V3 } from './beast'
import { C, rings, same, type Row, type Tone } from './fur'
import { clear, type Pool } from './habitat'
import type { World } from './herd'
import { FAN, FOLD, HAND, NECK1, NECK2, Puppets, SKULL, THIGH, THIGHR, TRUNK, WING, wings } from './puppet'

const LEG = 0.075, FLOAT = 0.05 // height of the belly over the ground, and how deep it sits in the water
type B3 = [number, number, number]
function duck(kind: 0 | 1 | 2) {
  const s = new Skin(), k = C, drake = kind === 1
  const back = k(drake ? '#8d8880' : kind ? '#8a6c4c' : '#5a4634'), side = k(drake ? '#c4c0b8' : kind ? '#a58762' : '#7a6249'), belly = k(drake ? '#d8d5cc' : kind ? '#c2a580' : '#a28a6c')
  const breast = k(drake ? '#5c2d1c' : kind ? '#a07a52' : '#a58e70'), head = k(drake ? '#0f5b38' : kind ? '#94754f' : '#d3c3a2'), cap = k(drake ? '#0d4c33' : kind ? '#58412b' : '#3b2d22'), ring = k(drake ? '#efece2' : kind ? '#a98b62' : '#c6b492')
  const bill = k(drake ? '#c8b53a' : kind ? '#b0702e' : '#1f1c1a'), tip = k(drake ? '#b9a634' : kind ? '#6a4a28' : '#e8b32c'), foot = k('#d0692a'), tail = k(drake ? '#1c1c20' : kind ? '#a58a66' : '#4a3a2c'), white = k(drake ? '#ece9df' : kind ? '#cdb893' : '#8b7253')
  const T: B3 = [TRUNK, TRUNK, 0], H: B3 = [SKULL, SKULL, 0], coat: Tone = [back, side, belly], chest: Tone = [breast, breast, breast]
  s.loft(rings([
    [0.135, -0.245, 0.012, 0.008, 0.01, same(tail), T], [0.12, -0.205, 0.045, 0.026, 0.034, [tail, white, tail], T], [0.1, -0.13, 0.082, 0.046, 0.068, [back, side, white], T, 0, 1], [0.092, -0.02, 0.1, 0.056, 0.087, coat, T, 0, 1],
    [0.095, 0.075, 0.092, 0.056, 0.084, [back, breast, breast], T, 0, 0.6], [0.105, 0.135, 0.062, 0.05, 0.063, chest, T], [0.112, 0.165, 0.022, 0.022, 0.024, chest, T],
  ]), 12, 2)
  const nk = same(drake ? breast : ring), hd = same(head)
  s.loft(rings([[0.095, 0.085, 0.056, 0.05, 0.052, nk, [TRUNK, NECK1, 0.3]], [0.14, 0.125, 0.038, 0.036, 0.04, nk, [NECK1, NECK2, 0.2]], [0.178, 0.143, 0.031, 0.029, 0.031, same(ring), [NECK1, NECK2, 0.9]], [0.2, 0.146, 0.0295, 0.0275, 0.028, hd, [NECK2, SKULL, 0.3]], [0.228, 0.15, 0.028, 0.027, 0.026, hd, [NECK2, SKULL, 0.8]]]), 10, 2)
  const face: Tone = [cap, head, head]
  s.loft(rings([
    [0.247, 0.108, 0.012, 0.012, 0.012, face, H], [0.248, 0.124, 0.032, 0.027, 0.028, face, H], [0.248, 0.153, 0.038, 0.031, 0.032, face, H], [0.243, 0.18, 0.0295, 0.0245, 0.0245, face, H], [0.236, 0.2, 0.019, 0.015, 0.0145, face, H],
  ]), 10, 2)
  s.loft(rings([[0.236, 0.194, 0.0165, 0.014, 0.0115, same(bill), H], [0.229, 0.22, 0.0155, 0.0075, 0.007, same(bill), H], [0.226, 0.246, 0.0185, 0.0055, 0.0045, same(bill), H], [0.2255, 0.262, 0.0165, 0.004, 0.0035, same(tip), H], [0.225, 0.27, 0.006, 0.002, 0.002, same(tip), H]]), 8, 2)
  for (const q of [1, -1]) {
    s.ball([q * 0.0335, 0.2525, 0.1705], [0.004, 0.0056, 0.0062], k('#0d0906'), SKULL, 7)
    s.ball([q * 0.0305, 0.2515, 0.158], [0.006, 0.0042, 0.03], kind ? head : k('#2c2119'), SKULL, 6) // the spot-bill's dark line through the eye; every plumage must have the same points
    const f: B3 = [FOLD, FOLD, 0], w: Tone = [back, back, side]
    s.loft(rings([[0.13, 0.085, 0.012, 0.022, 0.026, w, f, q * 0.066, 1], [0.125, 0.0, 0.021, 0.04, 0.045, w, f, q * 0.084, 1], [0.123, -0.09, 0.0165, 0.03, 0.032, [back, back, drake ? k('#26407c') : k('#38466a')], f, q * 0.071, 1], [0.133, -0.17, 0.0085, 0.015, 0.0145, same(tail), f, q * 0.04], [0.142, -0.235, 0.002, 0.003, 0.003, same(tail), f, q * 0.016]] as Row[]), 7, 2)
    const th = q > 0 ? THIGH : THIGHR, l: B3 = [th, th, 0], c = same(foot)
    s.loft(rings([[0.03, -0.02, 0.016, 0.018, 0.018, same(side), l, q * 0.045], [-0.01, -0.02, 0.007, 0.007, 0.007, c, l, q * 0.047], [-0.06, -0.016, 0.0058, 0.0058, 0.0058, c, l, q * 0.048], [-0.0705, 0.012, 0.018, 0.003, 0.003, c, l, q * 0.05], [-0.0735, 0.048, 0.03, 0.0015, 0.0015, c, l, q * 0.052]] as Row[]), 6, 1)
  }
  s.sheet([[-0.215, 0.04], [-0.26, 0.047], [-0.3, 0.028]].map(([z, w]) => [-1, 0, 1].map((x) => ({ p: [x * w, 0.128 - (z + 0.215) * 0.28 + (x ? 0 : 0.008), z] as V3, c: x ? white : tail, b: [FAN, FAN, 0] as B3 }))))
  const spec = k('#30457c'), wing = k(drake ? '#8d8880' : '#6d563f'), lead = k(drake ? '#a5a096' : '#8a7053')
  wings(s, [[0.06, 0.135, 0.09, 0.15, [lead, wing, spec, white]], [0.17, 0.15, 0.115, 0.16, [lead, wing, spec, white]], [0.27, 0.15, 0.1, 0.14, [lead, wing, wing, tail]], [0.37, 0.145, 0.05, 0.09, [lead, wing, tail, tail]], [0.43, 0.14, -0.005, 0.025, [tail, tail, tail, tail]]], 0.19)
  return s
}

type Act = 'swim' | 'float' | 'dabble' | 'preen' | 'sleep' | 'flap' | 'walk' | 'stand'
interface Duck { x: number; z: number; y: number; yaw: number; v: number; act: Act; left: number; t: number; tx: number; tz: number; kind: number; size: number; seed: number; bank: number; A: Float32Array; phase: number; look: number; tilt: number }
interface Raft { pool: Pool; spots: V2[]; ducks: Duck[]; bank: [number, number, number, number][] }
const SIGHT = 60, TAU = Math.PI * 2, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Ducks {
  puppets: Puppets
  rafts: Raft[] = []
  private r = rng(515)
  private pose = new Float32Array(12)
  constructor(max: number) {
    this.puppets = new Puppets({
      skins: [duck(0), duck(1), duck(2)], shadow: true,
      pivots: { [NECK1]: [0, 0.115, 0.1], [NECK2]: [0, 0.175, 0.142], [SKULL]: [0, 0.23, 0.145], [WING]: [0.065, 0.14, 0.05], [HAND]: [0.19, 0.15, 0.08], [THIGH]: [0.046, 0.025, -0.02], [FAN]: [0, 0.125, -0.21] },
      // feathers edged in a paler tone, like scales
      paint: `if (vMark > 0.3) { vec2 q = vec2(vRest.z * 34.0, (vRest.y + abs(vRest.x) * 0.7) * 40.0); q.y += 0.5 * mod(floor(q.x), 2.0); float e = length(fract(q) - vec2(0.75, 0.5)); col *= 0.82 + (vKind > 0.5 && vKind < 1.5 ? 0.14 : 0.62) * smoothstep(0.42, 0.62, e); }
        col *= 0.9 + 0.2 * bn(vRest.xz * 130.0 + vRest.y * 60.0);`,
    }, max)
  }
  add(pool: Pool, kinds: number[]) {
    const { r } = this, L = pool.L, spots = pool.spots.filter(([x, z]) => pondDist(L, x, z) < 0.72), raft: Raft = { pool, spots, ducks: [], bank: [] }
    if (spots.length < 12) return
    // places to climb out: open shore with an easy slope and a straight way in
    for (let i = 0; i < 160 && raft.bank.length < 7; i++) {
      const a = r() * TAU, d = L.pond.r * (1.25 + r() * 0.5), x = L.pond.x + Math.cos(a) * d, z = L.pond.z + Math.sin(a) * d, wx = L.pond.x + Math.cos(a) * L.pond.r * 0.6, wz = L.pond.z + Math.sin(a) * L.pond.r * 0.6
      if (pondDist(L, x, z) < 1.12 || heightAt(L, x, z) < pool.y + 0.02 || heightAt(L, x, z) > pool.y + 0.45 || !isFree(L, x, z, 0.1) || pool.at(wx, wz) < 0.15 || raft.bank.some((b) => Math.hypot(b[0] - x, b[1] - z) < 0.5)) continue
      let ok = true
      for (let t = 0; t <= 1 && ok; t += 0.12) { const px = x + (wx - x) * t, pz = z + (wz - z) * t; ok = clear(L, px, pz, 0.16, true) }
      if (ok) raft.bank.push([x, z, wx, wz])
    }
    for (const kind of kinds) {
      const [x, z] = spots[Math.floor(r() * spots.length)]
      raft.ducks.push({ x, z, y: pool.y - FLOAT, yaw: r() * TAU, v: 0, act: 'float', left: r() * 6, t: r() * 50, tx: x, tz: z, kind, size: 0.92 + r() * 0.12, seed: r(), bank: -1, A: new Float32Array(12), phase: 0, look: 0, tilt: 0 })
    }
    this.rafts.push(raft)
  }
  private water(d: Duck, s: Raft, far: boolean, px: number, pz: number) {
    let best = -1
    for (let q = 0; q < (far ? 7 : 1); q++) {
      const [x, z] = s.spots[Math.floor(this.r() * s.spots.length)], k = far ? Math.hypot(x - px, z - pz) : 1
      if (k > best) (best = k), (d.tx = x), (d.tz = z)
    }
  }
  update(dt: number, cam: THREE.Vector3, w: World) {
    const { r, puppets: P, pose } = this, night = w.hour < 5 || w.hour > 20
    P.begin()
    for (const s of this.rafts) {
      const L = s.pool.L
      if (Math.hypot(cam.x - L.pond.x, cam.y - s.pool.y, cam.z - L.pond.z) > SIGHT) continue
      for (const d of s.ducks) {
        d.t += dt; d.left -= dt
        const near = Math.hypot(d.x - w.px, d.z - w.pz), ashore = d.bank >= 0 && d.act !== 'swim'
        const wet = s.pool.at(d.x, d.z) > 0.1
        if (near < (ashore ? 2.6 : 1.9) && d.act !== 'swim') {
          // back to the water, and across it
          if (d.bank >= 0) { const b = s.bank[d.bank]; d.tx = b[2]; d.tz = b[3] } else this.water(d, s, true, w.px, w.pz)
          d.act = 'swim'; d.left = 6
        }
        if (d.act === 'swim' || d.act === 'walk') {
          const dx = d.tx - d.x, dz = d.tz - d.z, far = Math.hypot(dx, dz), want = Math.atan2(dx, dz), off = wrap(want - d.yaw), hurry = near < 3
          d.yaw += THREE.MathUtils.clamp(off * 2.4, -2.6, 2.6) * dt
          const speed = (wet ? (hurry ? 0.75 : 0.26) : hurry ? 0.55 : 0.22) * Math.max(0.1, Math.cos(Math.min(1.5, Math.abs(off)))) * Math.min(1, 0.3 + far)
          d.v += (speed - d.v) * Math.min(1, dt * 2.5)
          const go = Math.min(far, d.v * dt)
          if (far > 0.01) (d.x += (dx / far) * go), (d.z += (dz / far) * go)
          d.phase += go * (wet ? 9 : 11)
          if (far < 0.08) {
            if (d.act === 'swim' && d.bank >= 0) { d.bank = -1; this.water(d, s, near < 5, w.px, w.pz) }
            else (d.act = d.act === 'walk' ? 'stand' : 'float'), (d.left = 2 + r() * 5)
          }
        } else {
          d.v *= 1 - Math.min(1, dt * 1.5)
          if (d.bank < 0) d.yaw += Math.sin(d.t * 0.23 + d.seed * 9) * 0.12 * dt // drifts round a little
          if (d.left < 0) {
            const k = r(), rest = night || w.rain > 0.5 ? 0.62 : 0.16
            d.look = (r() - 0.5) * 1.6
            if (k < rest) (d.act = 'sleep'), (d.left = 16 + r() * 22)
            else if (k < rest + 0.13) (d.act = 'preen'), (d.left = 4 + r() * 5)
            else if (k < rest + 0.16) (d.act = 'flap'), (d.left = 1.5)
            else if (d.bank >= 0) {
              if (r() < 0.4) (d.act = 'stand'), (d.left = 4 + r() * 6)
              else { const b = s.bank[d.bank]; d.tx = b[2]; d.tz = b[3]; d.act = 'swim'; d.left = 99 }
            } else if (k < rest + 0.34) (d.act = 'dabble'), (d.left = 3 + r() * 4)
            else if (k > 0.9 && s.bank.length) {
              const b = Math.floor(r() * s.bank.length), n = s.bank[b]
              // only from right below it, so the way ashore is the checked one
              if (!s.ducks.some((o) => o.bank === b) && !(Math.hypot(n[0] - w.px, n[1] - w.pz) < 5)) {
                if (Math.hypot(n[2] - d.x, n[3] - d.z) < 0.15) (d.bank = b), (d.act = 'walk'), (d.tx = n[0]), (d.tz = n[1]), (d.left = 99)
                else (d.act = 'swim'), (d.tx = n[2]), (d.tz = n[3]), (d.left = 99)
              } else d.left = 2
            } else (d.act = 'swim'), this.water(d, s, false, 0, 0), (d.left = 99)
          }
        }
        // keep a body's width from the others
        if (d.bank < 0) for (const o of s.ducks) if (o !== d) {
          const x = d.x - o.x, z = d.z - o.z, q = Math.hypot(x, z)
          if (q < 0.42 && q > 0.001) { const nx = d.x + (x / q) * dt * 0.25, nz = d.z + (z / q) * dt * 0.25; if (s.pool.at(nx, nz) > 0.12) (d.x = nx), (d.z = nz) }
        }
        const g = heightAt(L, d.x, d.z) + LEG * d.size, f = s.pool.y - FLOAT * d.size + Math.sin(d.t * 1.7 + d.seed * 9) * 0.004, y = Math.max(g, f), afloat = f > g - 0.01
        d.y += (y - d.y) * Math.min(1, dt * 9)
        // ---- pose
        pose.fill(0)
        pose[6] = 1
        const step = Math.sin(d.phase * TAU * 0.5), ny = d.act === 'swim' || d.act === 'walk'
        let pitch = afloat ? 0 : -0.1
        if (afloat) (pose[8] = step * 0.5 + 0.3), (pose[9] = -step * 0.5 + 0.3)
        else if (ny) (pose[8] = step * 0.55), (pose[9] = -step * 0.55)
        pose[3] = d.act === 'sleep' ? 0 : d.look * (ny ? 0.25 : 0.8) * (0.7 + 0.3 * Math.sin(d.t * 0.7))
        pose[0] = ny && !afloat ? 0.12 + Math.abs(step) * 0.16 : ny ? 0.06 : 0
        if (d.act === 'sleep') { pose[0] = -0.75; pose[1] = -0.35; pose[2] = 0.9; pose[3] = d.seed > 0.5 ? 2.7 : -2.7; if (!afloat) { pitch = 0; pose[8] = pose[9] = 0 } }
        else if (d.act === 'dabble') {
          // tips right over, tail to the sky; now and then only the head goes under
          const deep = d.seed > 0.35 ? 1 : 0
          pitch = deep ? 1.12 + Math.sin(d.t * 3) * 0.06 : 0.1
          pose[0] = deep ? 0.75 : 1.35; pose[1] = 0.5; pose[2] = 0.2; pose[8] = deep ? -0.6 + Math.sin(d.t * 9) * 0.4 : 0.3; pose[9] = deep ? -0.6 - Math.sin(d.t * 9) * 0.4 : 0.3; pose[11] = 0.2
        } else if (d.act === 'preen') { const q = d.seed > 0.5 ? 1 : -1, n = Math.sin(d.t * 8) * 0.1; pose[0] = -0.1; pose[1] = 0.35 + n; pose[2] = 0.75 + n; pose[3] = q * 2.1; pose[6] = 0.94 }
        else if (d.act === 'flap') { const a = d.t * 26; pitch = -0.75; pose[0] = 0.25; pose[2] = 0.45; pose[4] = 0.25 + Math.sin(a) * 0.75; pose[5] = Math.sin(a - 0.8) * 0.4; pose[6] = 0; pose[3] = 0 }
        pose[11] += Math.max(0, Math.sin(d.t * 1.1 + d.seed * 7) - 0.9) * 3 * Math.sin(d.t * 28)
        // ease every number toward its aim, the wings at once
        const e = Math.min(1, dt * 5)
        for (let i = 0; i < 12; i++) d.A[i] += (pose[i] - d.A[i]) * (i > 3 && i < 8 ? Math.min(1, dt * 22) : i > 7 && i < 10 && ny ? 1 : e)
        const A = d.A
        d.tilt += (pitch - d.tilt) * e
        P.put(d.x, d.y, d.z, d.yaw, d.tilt, afloat ? Math.sin(d.t * 1.3 + d.seed * 5) * 0.025 : ny ? step * 0.09 : 0, d.size, d.kind, A[0], A[1], A[2], A[3], A[4], A[5], A[6], A[7], A[8], A[9], 0, A[11])
      }
    }
    P.end()
  }
}
