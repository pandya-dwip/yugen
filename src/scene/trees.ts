// The tree builder: every species grows its own skeleton (trunk → limbs → branches → twigs) and hangs its foliage
// on the twigs, so branch structure shows through the crown and no two outlines are spheres.
import * as THREE from 'three'
import { mergeGeometries, taperedTube } from '../lib/geometry'
import { thin } from '../lib/lod'
import { Cards, crownNormal, type Tile } from '../lib/foliage'
import { rng } from '../lib/noise'

export type Species = 'sakura' | 'weeping' | 'maple' | 'broad' | 'pine' | 'cedar'
export interface TreeOpts {
  species: Species
  seed: number
  /** overall height, crown radius */
  height: number
  spread: number
  lean?: [number, number]
  trunkR: number
  /** foliage colours: shaded inside → lit outside, plus a rare accent */
  colors: [string, string, string?]
  bark?: string
  /** height fraction where the first limbs leave the trunk */
  fork?: number
  limbs?: number
  /** leaf-card size and how many cards sit on each twig */
  leaf?: number
  dense?: number
  /** root flare reach in trunk radii (0 = none) */
  roots?: number
}

const UP = new THREE.Vector3(0, 1, 0)
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const around = (a: number, y = 0) => V(Math.cos(a), y, Math.sin(a))

export function buildTree(o: TreeOpts) {
  const r = rng(o.seed), wood: THREE.BufferGeometry[] = [], cards = new Cards()
  const j = (k: number) => (r() - 0.5) * 2 * k
  const H = o.height, tr = o.trunkR, [lx, lz] = o.lean ?? [0, 0]
  const lo = new THREE.Color(o.colors[0]), hi = new THREE.Color(o.colors[1]), acc = new THREE.Color(o.colors[2] ?? o.colors[1])
  const bark = new THREE.Color(o.bark ?? '#6b5140')
  const size = o.leaf ?? 0.6, dense = o.dense ?? 3
  const fork = o.fork ?? 0.4
  const crown = V(lx * 0.8, H * (o.species === 'cedar' ? 0.45 : 0.66), lz * 0.8)

  const tube = (pts: THREE.Vector3[], r0: number, r1: number, segs: number, rad: number) => {
    const g = taperedTube(new THREE.CatmullRomCurve3(pts), segs, rad, r0, r1)
    const n = g.attributes.position.count, col = new Float32Array(n * 3), k = 0.9 + r() * 0.2
    for (let i = 0; i < n; i++) (col[i * 3] = bark.r * k), (col[i * 3 + 1] = bark.g * k), (col[i * 3 + 2] = bark.b * k)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    // bark texture repeats by real size
    const uv = g.attributes.uv as THREE.BufferAttribute, len = new THREE.CatmullRomCurve3(pts).getLength()
    for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r0 * 7)), (uv.getY(i) / 4) * len * 0.9)
    wood.push(g)
  }
  /** wandering limb: starts along `dir`, bends toward `pull` as it grows */
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, pull: THREE.Vector3, wander: number, n = 5) => {
    const pts = [from.clone()], d = dir.clone().normalize(), p = from.clone()
    for (let i = 1; i <= n; i++) {
      d.addScaledVector(pull, 1 / n).add(V(j(wander), j(wander) * 0.6, j(wander))).normalize()
      pts.push(p.addScaledVector(d, len / n).clone())
    }
    return pts
  }
  const on = (pts: THREE.Vector3[], t: number) => new THREE.CatmullRomCurve3(pts).getPoint(Math.min(1, t))
  const dirAt = (pts: THREE.Vector3[], t: number) => new THREE.CatmullRomCurve3(pts).getTangent(Math.min(1, t))
  const shade = (p: THREE.Vector3, extra = 0) => {
    // outer and upper leaves are lit, the heart and underside of the crown stay deep
    const out = Math.min(1, Math.hypot(p.x - crown.x, p.z - crown.z) / o.spread), h = (p.y - H * fork) / (H * (1 - fork))
    const k = THREE.MathUtils.clamp(0.08 + out * 0.35 + h * 0.55 + j(0.16) + extra, 0, 1)
    const c = lo.clone().lerp(hi, k)
    return r() < 0.12 ? c.lerp(acc, 0.65) : c
  }
  /** loose cluster of crossed cards round a twig tip */
  const tuft = (tile: Tile, p: THREE.Vector3, s: number, n: number, flat: number, spreadK = 0.45) => {
    for (let i = 0; i < n; i++) {
      const q = p.clone().add(V(j(s * spreadK), j(s * spreadK) * (1 - flat * 0.7), j(s * spreadK))), w = s * (0.72 + r() * 0.55)
      const c = shade(q)
      cards.card(tile, q, w, w, -Math.PI / 2 * flat + j(0.9 - flat * 0.5), r() * 6.3, j(3.1), crownNormal(q, crown), c, c.clone().multiplyScalar(0.86), r() < 0.5)
    }
  }

  // ---- trunk
  const trunkTop = o.species === 'pine' || o.species === 'cedar' ? H * 0.97 : H * (fork + 0.16)
  const trunk: THREE.Vector3[] = []
  const twist = o.species === 'pine' ? 0.17 * H / 3 : o.species === 'cedar' ? 0.02 : 0.07 * Math.min(H, 7) / 3
  for (let i = 0; i <= 7; i++) {
    const t = i / 7, k = (trunkTop / H) * t
    trunk.push(V(lx * k * (0.35 + 0.65 * k) + Math.sin(t * 5.2 + o.seed) * twist * Math.sin(t * Math.PI * 0.85), t * trunkTop - 0.12 * (1 - t), lz * k * (0.35 + 0.65 * k) + Math.cos(t * 4.3 + o.seed) * twist * Math.sin(t * Math.PI * 0.85)))
  }
  const topR = tr * (o.species === 'pine' || o.species === 'cedar' ? 0.16 : 0.62)
  tube(trunk, tr, topR, 14, 9)
  const roots = o.roots ?? 2.5
  const nr = H > 10 ? 11 : 6
  if (roots) for (let i = 0; i < nr; i++) {
    const a = (i / nr) * Math.PI * 2 + j(0.35), d = tr * roots * (0.8 + r() * 0.4)
    tube([V(trunk[0].x + Math.cos(a) * tr * 0.35, tr * 2.6, trunk[0].z + Math.sin(a) * tr * 0.35), around(a, 0).multiplyScalar(tr * 0.95).setY(tr * 0.9), around(a + j(0.2), 0).multiplyScalar(d * 0.65).setY(tr * 0.18), around(a + j(0.3), 0).multiplyScalar(d).setY(-0.1)], tr * 0.5, tr * 0.1, 7, 5)
  }

  if (o.species === 'pine') {
    // garden pine: a sinuous trunk carrying separate, horizontal cloud pads of upright needles
    const n = o.limbs ?? 7
    const pad = (c: THREE.Vector3, R: number) => {
      const core = new THREE.SphereGeometry(1, 9, 5).toNonIndexed()
      const dark = lo.clone().multiplyScalar(0.72)

      const p = core.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(i, c.x + p.getX(i) * R * 0.74, c.y + p.getY(i) * R * 0.13, c.z + p.getZ(i) * R * 0.74)
        dark.toArray(col, i * 3)
      }
      core.setAttribute('color', new THREE.BufferAttribute(col, 3))
      wood.push(core)
      const m = Math.round((13 + R * R * 26) * dense / 3), pc = c.clone().setY(c.y - R * 0.8)
      for (let i = 0; i < m; i++) {
        const d = Math.sqrt((i + 0.5) / m) * R, a = i * 2.4 + j(0.4), dome = (1 - (d / R) ** 2) * R * 0.3
        const s = size * (0.8 + r() * 0.45), q = c.clone().add(V(Math.cos(a) * d, dome + s * 0.2, Math.sin(a) * d))
        const k = THREE.MathUtils.clamp(0.3 + (q.y - c.y) / R * 0.9 + (q.y / H) * 0.25 + j(0.18), 0, 1)
        const top = lo.clone().lerp(hi, k)
        cards.card('pine', q, s * 1.25, s * 0.8, j(0.5) - 0.12, Math.PI / 2 - a + j(1.3), 0, crownNormal(q, pc, 0.7), top, lo.clone().lerp(top, 0.3), r() < 0.5)
      }
    }
    for (let i = 0; i < n; i++) {
      const t = 0.34 + (i / (n - 1)) * 0.6, a = i * 2.35 + j(0.4) + o.seed, from = on(trunk, t)
      const len = o.spread * (1.08 - t * 0.62) * (0.8 + r() * 0.35)
      const pts = limb(from, around(a, 0.12), len, V(0, 0.1 + j(0.12), 0), 0.22)
      tube(pts, tr * (0.5 - t * 0.22), tr * 0.12, 8, 5)
      const R = o.spread * (0.44 - t * 0.12) * (0.85 + r() * 0.3)
      pad(pts[5].clone().add(V(0, 0.08, 0)), R)
      if (len > 0.8 && i < n - 2) {
        const b = limb(on(pts, 0.55), around(a + (i % 2 ? 0.95 : -0.95), 0.25), len * 0.5, V(0, 0.15, 0), 0.2, 3)
        tube(b, tr * 0.2, tr * 0.08, 4, 4)
        pad(b[3].clone().add(V(0, 0.06, 0)), R * 0.72)
      }
    }
    pad(trunk[7].clone().add(V(0, 0.02, 0)), o.spread * 0.36)
  } else if (o.species === 'cedar') {
    // sugi: a straight spire of drooping boughs
    const W = Math.round(H * 2.3)
    for (let i = 0; i < W; i++) {
      const t = 0.17 + (i / W) * 0.83, from = on(trunk, t), L = o.spread * Math.pow(1 - t, 0.72) * (0.85 + r() * 0.3) + 0.12
      const m = t > 0.85 ? 4 : 5, a0 = i * 0.9 + j(0.3)
      for (let k = 0; k < m; k++) {
        const a = a0 + (k / m) * Math.PI * 2 + j(0.25), d = around(a, 0.16), len = L * (0.8 + r() * 0.35)
        if (k % 2 === 0 && t < 0.8) tube([from, from.clone().addScaledVector(d, len * 0.5), from.clone().addScaledVector(d, len * 0.85).add(V(0, -len * 0.16, 0))], tr * 0.16, 0.012, 3, 3)
        const side = V(-Math.sin(a), 0, Math.cos(a)), w = len * 0.5 + 0.1
        const rows = [0, 0.4, 0.75, 1.08].map((q, qi) => {
          const c = from.clone().addScaledVector(d, len * q).add(V(0, -len * 0.42 * q * q, 0))
          return { c, h: side.clone().multiplyScalar(w * [0.7, 1, 0.95, 0.75][qi]).add(V(0, j(0.05), 0)), n: around(a, 0.75 - q * 0.2).normalize(), v: q / 1.08, col: lo.clone().lerp(hi, THREE.MathUtils.clamp(q * 0.62 + t * 0.32 + j(0.12), 0, 1)) }
        })
        cards.strip('cedar', rows, r() < 0.5)
      }
    }
    cards.card('cedar', V(trunk[7].x, H * 0.98, trunk[7].z), 0.5, 0.8, Math.PI, 0, 0, UP, hi)
    cards.card('cedar', V(trunk[7].x, H * 0.98, trunk[7].z), 0.5, 0.8, Math.PI, 1.57, 0, UP, hi)
  } else {
    const S = {
      //        rise: limb start elevation, pull: where limbs bend, sub: branches per limb, twig: twigs per branch
      sakura: { rise: 0.95, pull: V(0, -0.55, 0), sub: 5, twig: 4, flat: 0.25, tile: 'sakura' as Tile, wander: 0.24 },
      weeping: { rise: 1.35, pull: V(0, -0.95, 0), sub: 5, twig: 3, flat: 0.1, tile: 'sakura' as Tile, wander: 0.18 },
      maple: { rise: 0.75, pull: V(0, -0.35, 0), sub: 5, twig: 4, flat: 0.72, tile: 'maple' as Tile, wander: 0.26 },
      broad: { rise: 1.55, pull: V(0, 0.1, 0), sub: 5, twig: 4, flat: 0.12, tile: 'broad' as Tile, wander: 0.24 },
    }[o.species]
    const n = o.limbs ?? 5, a00 = r() * 6.3
    for (let i = 0; i < n; i++) {
      const lead = i === n - 1 // the last limb carries on upward as a leader
      const a = a00 + (i / (n - 1 || 1)) * Math.PI * 2 + j(0.4), t = lead ? 1 : 0.68 + (i / n) * 0.34
      const from = on(trunk, t), room = H - from.y
      const el = lead ? 2.6 : S.rise * (0.8 + r() * 0.45)
      const dir = around(a, el), len = lead ? room * 0.8 : Math.min(Math.hypot(o.spread, room) * 0.86, o.spread * (0.86 + r() * 0.24) * Math.sqrt(1 + el * el * 0.32))
      const L = limb(from, dir, len, lead ? V(j(0.3), 0, j(0.3)) : S.pull, S.wander * 0.7)
      const rl = tr * (lead ? 0.46 : 0.52) * (0.85 + r() * 0.2)
      tube(L, rl, rl * 0.3, 9, 6)
      const subs = S.sub + (lead ? 0 : 1)
      for (let b = 0; b < subs; b++) {
        const tb = 0.34 + (b / (subs - 1)) * 0.66, p = on(L, tb), td = dirAt(L, tb), last = b === subs - 1
        const ba = Math.atan2(td.z, td.x) + (last ? j(0.3) : (b % 2 ? 1 : -1) * (0.75 + r() * 0.6)) + (lead ? b * 2.1 : 0)
        const bl = o.spread * (0.52 - tb * 0.2) * (0.8 + r() * 0.45)
        const B = limb(p, around(ba, o.species === 'maple' ? 0.22 + j(0.1) : 0.5 + r() * 0.5), bl, S.pull.clone().multiplyScalar(0.7), S.wander, 4)
        const rb = rl * (0.42 - tb * 0.16)
        tube(B, rb, rb * 0.35, 5, 4)
        for (let w = 0; w < S.twig; w++) {
          const tw = 0.42 + (w / (S.twig - 1)) * 0.58, wp = on(B, tw), wd = dirAt(B, tw), end = w === S.twig - 1
          const wa = Math.atan2(wd.z, wd.x) + (end ? 0 : (w % 2 ? 1 : -1) * (0.7 + r() * 0.5)), wl = bl * (0.34 + r() * 0.2)
          const T = [wp, wp.clone().addScaledVector(around(wa, 0.35 + j(0.3)), wl * 0.55), wp.clone().addScaledVector(around(wa, 0.3 + j(0.3)), wl)]
          if (!end || o.height > 6) tube(T, rb * 0.34, 0.006 + rb * 0.06, 2, 3)
          if (o.species === 'weeping') {
            // curtains of blossom falling from the arching branches
            for (let q = 0; q < dense; q++) {
              const c = T[0].clone().lerp(T[2], r()).add(V(j(0.15), 0, j(0.15)))
              const len = Math.min(c.y - 0.75, H * (0.2 + r() * 0.24)), ry = r() * 6.3, hw = around(ry).multiplyScalar(size * (0.36 + r() * 0.2)), out = around(wa).multiplyScalar(len * 0.14)
              const n0 = crownNormal(c, crown, 0.3), top = shade(c, 0.1)
              cards.strip('strand', [0, 0.5, 1].map((k) => ({ c: c.clone().add(V(out.x * k * (1.4 - k), -len * k, out.z * k * (1.4 - k))), h: hw.clone().multiplyScalar(1 - k * 0.12), n: n0, v: k, col: top.clone().lerp(hi, k * 0.4) })), r() < 0.5)
            }
            if (w % 2 === 0) tuft('sakura', T[2], size * 0.7, 2, 0.2)
          } else {
            tuft(S.tile, T[2], size, dense, S.flat)
            if (w > 0) tuft(S.tile, T[1], size * 0.82, Math.max(1, dense - 1), S.flat)
          }
        }
      }
    }
  }
  for (const g of wood) if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
  const w = mergeGeometries(wood)!, canopy = cards.geometry()
  // far shapes: the main branches, and a third of the leaf cards grown to fill the same crown
  return { wood: w, canopy, farWood: thin(w, 0.35, 1, true), farCanopy: thin(canopy, 0.34, 1.6) }
}
