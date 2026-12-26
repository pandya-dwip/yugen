// Where animals may go. On land: a handful of checked spots per herd joined by checked straight walks, so an animal never
// needs a path search or collision test while moving. In water: a small depth map of each pond.
import { pushOut, surfaceAt } from '../explore/collision'
import { ROUTINES } from '../explore/routines'
import { NPC_PLACEMENTS } from '../explore/Inhabitants'
import { heightAt, isFree, pondDist, radialT, steepness, streamDist, waterY, type Level, type V2 } from '../scene/world'
import { rng } from '../lib/noise'

export interface Node { x: number; z: number; to: number[]; /** animal standing here or on its way */ by: number }

/** Open ground: no water, building, prop, rim or steep slope within reach of the body. Paths may be crossed. */
function clear(L: Level, x: number, z: number) {
  if (radialT(L, x, z) > 0.92 || steepness(L, x, z) > 0.55) return false
  if ([L, ...(L.basins ?? [])].some((w) => pondDist(w, x, z) < 1.2 || streamDist(w, x, z) < w.streamWidth + 0.4)) return false
  const p = { x, z }, y = heightAt(L, x, z)
  if (surfaceAt(x, z, Infinity).h > y + 0.1) return false // built over: the hollow city's terraces lie metres above the old ground
  pushOut(p, y, 1.2, 0.5)
  return Math.hypot(p.x - x, p.z - z) < 0.02
}
/** Spots within `R` of a point, each joined to its nearest neighbours by a clear walk; only the largest connected group is kept. */
export function roam(L: Level, cx: number, cz: number, R: number, want: number, seed: number): Node[] {
  const r = rng(seed), nodes: Node[] = []
  // people come first: no animal waits where a resident walks
  const people = NPC_PLACEMENTS.flatMap((n) => (ROUTINES[n.id]?.trail ?? [[0, 0]]).map(([x, z]): V2 => [n.x + x, n.z + z]))
  for (let i = 0; i < want * 40 && nodes.length < want; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
    if (nodes.some((n) => Math.hypot(n.x - x, n.z - z) < 2) || people.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.8) || !isFree(L, x, z, 0.4) || !clear(L, x, z)) continue // nobody stops on a path
    nodes.push({ x, z, to: [], by: -1 })
  }
  nodes.forEach((n, i) => {
    const near = nodes.map((m, j) => [Math.hypot(m.x - n.x, m.z - n.z), j]).filter(([d, j]) => j !== i && d < 9).sort((a, b) => a[0] - b[0]).slice(0, 5)
    for (const [d, j] of near) {
      if (n.to.includes(j)) continue
      let ok = true
      for (let s = 0.6; s < d && ok; s += 0.6) ok = clear(L, n.x + ((nodes[j].x - n.x) * s) / d, n.z + ((nodes[j].z - n.z) * s) / d)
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
  at(x: number, z: number) {
    const i = Math.round((x - this.L.pond.x) / CELL + this.n / 2), j = Math.round((z - this.L.pond.z) / CELL + this.n / 2)
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? 0 : this.depth[i * this.n + j]
  }
}
