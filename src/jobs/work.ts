// What the workers compute — an island's ground and rock, where its grass can stand, a building mesh's last step, a character's figure — and its flat form for the trip back.
import * as THREE from 'three'
import { groundBase } from '../lib/groundBase'
import { finish, type Finished, type Rough } from '../lib/finish'
import { bakeFigure, type Figure } from '../explore/characters/rig'
import { DEFS } from '../explore/characters'
import { bodyGeometry, boundsOf, topGeometry } from '../scene/islandGeometry'
import { turf, type Turf } from '../scene/turf'
import { LEVELS } from '../scene/world'

export type Job = { island: number } | { turf: number } | { figure: string } | { mesh: number; rough: Rough }

export const computeParts = (i: number) => {
  const L = LEVELS[i]
  return { base: groundBase(L, boundsOf(L)), top: topGeometry(L, boundsOf(L)), body: { near: bodyGeometry(L), far: bodyGeometry(L, 0.5) } }
}
export type Parts = ReturnType<typeof computeParts>

interface Flat { attrs: [string, THREE.TypedArray, number, boolean][]; index: THREE.TypedArray | null }
const flat = (g: THREE.BufferGeometry): Flat => ({ attrs: Object.entries(g.attributes).map(([k, a]) => [k, a.array, a.itemSize, a.normalized]), index: g.index?.array ?? null })
const solid = (f: Flat) => {
  const g = new THREE.BufferGeometry()
  for (const [k, a, n, norm] of f.attrs) g.setAttribute(k, new THREE.BufferAttribute(a, n, norm))
  if (f.index) g.setIndex(new THREE.BufferAttribute(f.index, 1))
  return g
}
const buffers = (l: Flat[]) => l.flatMap((f) => [...f.attrs.map((a) => a[1].buffer), ...(f.index ? [f.index.buffer] : [])]) as ArrayBuffer[]

interface IslandMsg { island: number; base: Parts['base']; top: Flat; far: THREE.TypedArray; near: Flat; low: Flat }
interface FigureMsg { figure: string; bones: Figure['baked']['bones']; lift: number; meshes: [Figure['baked']['meshes'][number][0], Flat][]; far: Flat }
export type Msg = IslandMsg | ({ turf: number } & Turf) | { mesh: number; done: Finished } | FigureMsg

export function pack(job: Job): { msg: Msg; move: ArrayBuffer[] } {
  if ('figure' in job) {
    const f = bakeFigure(DEFS.find((d) => d.id === job.figure)!), meshes = f.baked.meshes.map(([k, g]) => [k, flat(g)] as FigureMsg['meshes'][number]), far = flat(f.far!)
    return { msg: { figure: job.figure, bones: f.baked.bones, lift: f.lift, meshes, far }, move: buffers([...meshes.map((m) => m[1]), far]) }
  }
  if ('mesh' in job) {
    const f = finish(job.rough)
    return { msg: { mesh: job.mesh, done: f }, move: [...f.attrs.map((a) => a[1]), f.index, f.near, f.whole].map((a) => a.buffer as ArrayBuffer) }
  }
  if ('turf' in job) {
    const t = turf(LEVELS[job.turf])
    return { msg: { turf: job.turf, ...t }, move: [t.spots.buffer] }
  }
  const p = computeParts(job.island), top = flat(p.top.near), far = p.top.far.index!.array, near = flat(p.body.near), low = flat(p.body.far)
  return { msg: { island: job.island, base: p.base, top, far, near, low }, move: [p.base.buffer, far.buffer as ArrayBuffer, ...buffers([top, near, low])] }
}

export function unpackIsland(m: IslandMsg): Parts {
  // the far ground is the near one's vertices under a coarser index
  const top = solid(m.top), far = new THREE.BufferGeometry()
  for (const k of Object.keys(top.attributes)) far.setAttribute(k, top.attributes[k])
  far.setIndex(new THREE.BufferAttribute(m.far, 1))
  return { base: m.base, top: { near: top, far }, body: { near: solid(m.near), far: solid(m.low) } }
}
export const unpackFigure = (m: FigureMsg): Figure => ({ baked: { bones: m.bones, meshes: m.meshes.map(([k, f]) => [k, solid(f)]) }, lift: m.lift, far: solid(m.far) })
