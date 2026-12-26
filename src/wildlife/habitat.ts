// Where animals may go. On land: a handful of checked spots per herd joined by checked straight walks, so an animal never
// needs a path search or collision test while moving. In water: a small depth map of each pond.
import { pushOut, surfaceAt, world, type Solid } from '../explore/collision'
import { ROUTINES } from '../explore/routines'
import { NPC_PLACEMENTS } from '../explore/Inhabitants'
import { heightAt, isFree, pondDist, radialT, steepness, streamDist, waterY, type Level, type V2 } from '../scene/world'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import type { V3 } from './beast'

export interface Node { x: number; z: number; to: number[]; /** animal standing here or on its way */ by: number; /** a spot above the ground: the top of a rock of radius r */ y?: number; r?: number; /** inside a shrub of radius r, out of sight */ den?: boolean; /** the spot beside this one, close enough to touch */ pal?: number }

/** the solids that may touch a body standing in this 4 m square: finding homes asks some twenty thousand times */
const squares = new Map<string, Solid[]>()
function around(x: number, z: number) {
  const i = Math.floor(x / 4), j = Math.floor(z / 4), key = i + ',' + j
  let list = squares.get(key)
  if (!list) {
    const cx = i * 4 + 2, cz = j * 4 + 2
    list = world().solids.filter((o) => {
      if (o.k === 's') return Math.hypot((o.ax + o.bx) / 2 - cx, (o.az + o.bz) / 2 - cz) < Math.hypot(o.bx - o.ax, o.bz - o.az) / 2 + o.r + 6
      return !('npcId' in o && o.npcId) && Math.hypot(o.x - cx, o.z - cz) < (o.k === 'b' ? Math.hypot(o.hw, o.hd) : o.r) + 6 // people move about: `roam` keeps off their whole round instead
    })
    squares.set(key, list)
  }
  return list
}
/** Open ground: no water, building, prop, rim or steep slope within reach of the body. Paths may be crossed. */
export function clear(L: Level, x: number, z: number, wide = 0.5, wet = false) {
  if (radialT(L, x, z) > 0.92 || (!wet && steepness(L, x, z) > 0.55)) return false
  if (!wet && ([L, ...(L.basins ?? [])].some((w) => pondDist(w, x, z) < 1.2 || streamDist(w, x, z) < w.streamWidth + 0.4))) return false
  const p = { x, z }, y = heightAt(L, x, z)
  if (surfaceAt(x, z, Infinity).h > y + 0.1) return false // built over: the hollow city's terraces lie metres above the old ground
  pushOut(p, y, 1.2, wide, around(x, z))
  return Math.hypot(p.x - x, p.z - z) < 0.02
}
/** `gap`: least distance between spots · `wide`: room the body needs · `street`: may also stop on paths and paving */
/** Spots within `R` of a point, each joined to its nearest neighbours by a clear walk; only the largest connected group is kept. */
export function roam(L: Level, cx: number, cz: number, R: number, want: number, seed: number, taken: { x: number; z: number }[] = [], { gap = 2, wide = 0.5, street = false } = {}): Node[] {
  const r = rng(seed), nodes: Node[] = []
  // people come first: no animal waits where a resident walks
  const people = NPC_PLACEMENTS.flatMap((n) => (ROUTINES[n.id]?.trail ?? [[0, 0]]).map(([x, z]): V2 => [n.x + x, n.z + z]))
  for (let i = 0; i < want * 40 && nodes.length < want; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
    if (nodes.some((n) => Math.hypot(n.x - x, n.z - z) < gap) || taken.some((n) => Math.hypot(n.x - x, n.z - z) < 1.6) || people.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.8) || !(street || isFree(L, x, z, 0.4)) || !clear(L, x, z, wide)) continue // nobody else stops on a path
    nodes.push({ x, z, to: [], by: -1 })
  }
  nodes.forEach((n, i) => {
    const near = nodes.map((m, j) => [Math.hypot(m.x - n.x, m.z - n.z), j]).filter(([d, j]) => j !== i && d < 9).sort((a, b) => a[0] - b[0]).slice(0, 5)
    for (const [d, j] of near) {
      if (n.to.includes(j)) continue
      let ok = true
      for (let s = 0.6; s < d && ok; s += 0.6) ok = clear(L, n.x + ((nodes[j].x - n.x) * s) / d, n.z + ((nodes[j].z - n.z) * s) / d, wide)
      if (ok) n.to.push(j), nodes[j].to.push(i)
    }
  })
  let best: number[] = []
  const seen = new Set<number>()
  nodes.forEach((_, i) => {
    if (seen.has(i)) return
    const group = [i]
    seen.add(i)
    for (const k of group) for (const j of nodes[k].to) if (!seen.has(j)) seen.add(j), group.push(j)
    if (group.length > best.length) best = group
  })
  return best.map((i) => ({ ...nodes[i], to: nodes[i].to.map((j) => best.indexOf(j)) }))
}

/** Joins a rock top or a shrub to the spots around it, where the ground up to its edge is clear. */
export function attach(L: Level, nodes: Node[], spot: Omit<Node, 'to' | 'by'>) {
  const n: Node = { ...spot, to: [], by: -1 }, i = nodes.length, edge = (n.r ?? 0) * 0.85 + 0.55
  nodes.map((m, j): [number, number] => [Math.hypot(m.x - n.x, m.z - n.z), j]).filter(([d]) => d < 7).sort((a, b) => a[0] - b[0]).slice(0, 4).forEach(([d, j]) => {
    if (nodes[j].y !== undefined || nodes[j].den) return
    for (let s = edge; s < d; s += 0.4) if (!clear(L, n.x + ((nodes[j].x - n.x) * s) / d, n.z + ((nodes[j].z - n.z) * s) / d, 0.3)) return
    n.to.push(j)
  })
  if (!n.to.length) return false
  nodes.push(n)
  for (const j of n.to) nodes[j].to.push(i)
  return true
}
/** Gives a spot a second one within arm's reach, for animals that sit together. */
export function pair(L: Level, nodes: Node[], i: number, gap: number, r: () => number) {
  const n = nodes[i], a0 = r() * 6.283
  for (let k = 0; k < 10; k++) {
    const x = n.x + Math.cos(a0 + k * 0.63) * gap, z = n.z + Math.sin(a0 + k * 0.63) * gap
    if (!clear(L, x, z, 0.3)) continue
    nodes.push({ x, z, to: [i], by: -1, pal: i })
    n.to.push(nodes.length - 1)
    n.pal = nodes.length - 1
    return
  }
}
/** Where a small bird can sit: ridges, rails, posts and wall tops, read off the finished buildings, and the upper side of bare branches. */
export function perches(L: Level, built: THREE.BufferGeometry[], branches: { g: THREE.BufferGeometry; m: THREE.Matrix4 }[], seed: number, want = 150): V3[] {
  const r = rng(seed), CELL = 0.32, n = Math.ceil((L.span * 2) / CELL), top = new Float32Array(n * n).fill(-Infinity), who = new Float32Array(n * n * 3), out: V3[] = []
  for (const g of built) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.floor((x - L.cx + L.span) / CELL), b = Math.floor((z - L.cz + L.span) / CELL)
      if (a < 1 || b < 1 || a >= n - 1 || b >= n - 1) continue
      const c = a * n + b
      if (y > top[c]) (top[c] = y), (who[c * 3] = x), (who[c * 3 + 1] = y), (who[c * 3 + 2] = z)
    }
  }
  for (let a = 1; a < n - 1; a++) for (let b = 1; b < n - 1; b++) {
    const c = a * n + b, y = top[c]
    if (y === -Infinity) continue
    // nothing around it stands higher, and it falls away on at least one side
    let low = Infinity, high = -Infinity
    for (const d of [-n - 1, -n, -n + 1, -1, 1, n - 1, n, n + 1]) (low = Math.min(low, top[c + d])), (high = Math.max(high, top[c + d]))
    if (high > y + 0.03 || low > y - 0.12) continue
    const x = who[c * 3], z = who[c * 3 + 2], up = y - heightAt(L, x, z)
    if (up > 0.7 && up < 9 && radialT(L, x, z) < 1) out.push([x, y, z])
  }
  const v = new THREE.Vector3(), nm = new THREE.Vector3(), nice: V3[] = []
  for (const { g, m } of branches) for (let k = 0, got = 0; k < 260 && got < 9; k++) {
    const i = Math.floor(r() * g.attributes.position.count)
    if (nm.fromBufferAttribute(g.attributes.normal, i).y < 0.75) continue
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m)
    const up = v.y - heightAt(L, v.x, v.z)
    if (up > 1.2 && up < 10) nice.push([v.x, v.y, v.z]), got++
  }
  // not inside a trunk or wall that rises through it
  const free = ([x, y, z]: V3) => { const p = { x, z }; pushOut(p, y + 0.06, 0.12, 0.04); return p.x === x && p.z === z }
  const pick = (from: V3[], k: number) => { while (from.length > k) from.splice(Math.floor(r() * from.length), 1); return from }
  return [...pick(nice, Math.round(want * 0.4)), ...pick(out, want * 2)].filter(free)
}
/** height of a mesh's surface above (x, z), or null beside it */
export function drop(g: THREE.BufferGeometry, m: THREE.Matrix4, x: number, z: number) {
  const p = g.attributes.position, n = g.index?.count ?? p.count, v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  let best: number | null = null
  for (let i = 0; i < n; i += 3) {
    v.forEach((q, k) => q.fromBufferAttribute(p, g.index ? g.index.getX(i + k) : i + k).applyMatrix4(m))
    const [a, b, c] = v, D = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
    if (Math.abs(D) < 1e-9) continue
    const s = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / D, t = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / D
    if (s < 0 || t < 0 || s + t > 1) continue
    const y = s * a.y + t * b.y + (1 - s - t) * c.y
    if (best === null || y > best) best = y
  }
  return best
}

const CELL = 0.15
/** water depth over a pond, and the places deep enough to make for */
export class Pool {
  y: number
  spots: V2[] = []
  private n: number
  private depth: Float32Array
  constructor(public L: Level, min = 0.2) {
    const { x, z, r } = L.pond
    this.y = waterY(L)
    this.n = Math.ceil((r * 2.6) / CELL)
    this.depth = new Float32Array(this.n * this.n)
    for (let i = 0; i < this.n; i++) for (let j = 0; j < this.n; j++) {
      const px = x + (i - this.n / 2) * CELL, pz = z + (j - this.n / 2) * CELL
      if (pondDist(L, px, pz) > 1) continue
      const d = this.y - heightAt(L, px, pz)
      this.depth[i * this.n + j] = Math.max(0, d)
      if (d > min + 0.02) this.spots.push([px, pz])
    }
  }
  /** something stands in the water here: everyone swims round it */
  block(x: number, z: number, r: number) {
    for (let i = 0; i < this.n; i++) for (let j = 0; j < this.n; j++) if (Math.hypot(this.L.pond.x + (i - this.n / 2) * CELL - x, this.L.pond.z + (j - this.n / 2) * CELL - z) < r) this.depth[i * this.n + j] = 0
    this.spots = this.spots.filter((p) => Math.hypot(p[0] - x, p[1] - z) > r + 0.2)
  }
  at(x: number, z: number) {
    const i = Math.round((x - this.L.pond.x) / CELL + this.n / 2), j = Math.round((z - this.L.pond.z) / CELL + this.n / 2)
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.depth[i * this.n + j]
  }
}
