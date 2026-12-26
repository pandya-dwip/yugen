// Level of detail by camera distance, so zooming out (or walking away) sheds work the eye can't see.
//  · lod(near, far): a ref for any mesh — drawn only while the camera is that far from its surface
//  · Field: thousands of plants in at most two draw calls — culled one by one, near and far shapes
//  · thin(): a lighter far shape made from any geometry built of separate pieces (leaf cards, branches)
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from './geometry'
import { env } from '../env/environment'

// ---------- whole meshes ----------
interface Entry { o: THREE.Mesh; c: THREE.Vector3; r: number; near: number; far: number; cast: boolean; /** [near, coarse] index counts once `coarsen` has run */ parts?: [number, number]; /** the far mesh that stands in for this one */ whole?: Whole }
const entries = new Set<Entry>()
/** ref callback: the mesh is visible while near ≤ distance to its bounding sphere < far. The mesh must not move. */
export const lod = (near: number, far = Infinity) => (o: THREE.Mesh | null) => {
  if (!o) return
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
  o.updateWorldMatrix(true, false)
  const s = o.geometry.boundingSphere!.clone().applyMatrix4(o.matrixWorld)
  const e = { o, c: s.center, r: s.radius, near, far, cast: o.castShadow }
  entries.add(e)
  last.elements[0] = NaN
  return () => void entries.delete(e)
}

// ---------- far shapes of merged buildings ----------
/** beyond this a building is drawn from its coarse triangles, where a cell is about three pixels */
const COARSE = 45, CELL = 0.18
/** past this a whole island's buildings become one mesh, coloured by the average of each material */
const WHOLE = 60, WHOLE_CELL = 0.26
const queue: (() => void)[] = []
/** the far shapes are worked out behind the loading screen; true once they are all there */
export const shaped = () => queue.length === 0

const wholeMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
/** all buildings of one island: many meshes up close, a single one from afar */
export class Whole {
  mesh = new THREE.Mesh(new THREE.BufferGeometry(), wholeMat)
  entries = new Set<Entry>()
  ball = new THREE.Sphere()
  constructor() {
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.visible = false
  }
}
const wholes = new Set<Whole>()
/** ref callback like lod(0, far), whose mesh also gets a coarse shape and joins the island's far mesh */
export const lodBuilt = (far: number, whole: Whole) => {
  const attach = lod(0, far)
  return (o: THREE.Mesh | null) => {
    if (!o) return
    const off = attach(o)
    const e = [...entries].find((e) => e.o === o)!
    whole.entries.add(e)
    if (!wholes.has(whole)) {
      wholes.add(whole)
      queue.push(() => gather(whole))
    }
    queue.unshift(() => coarsen(e)) // every mesh is coarsened before any island is gathered
    return () => {
      off?.()
      whole.entries.delete(e)
      if (!whole.entries.size) wholes.delete(whole)
    }
  }
}

const tints = new Map<THREE.Texture, THREE.Color>()
/** the average colour of a painted texture */
function tint(t: THREE.Texture) {
  if (!tints.has(t)) {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!, sum = [0, 0, 0]
    c.canvas.width = c.canvas.height = 16
    c.drawImage(t.image as CanvasImageSource, 0, 0, 16, 16)
    const px = c.getImageData(0, 0, 16, 16).data
    for (let i = 0; i < px.length; i++) if (i % 4 < 3) sum[i % 4] += px[i] / 255 / 256
    const col = new THREE.Color()
    tints.set(t, t.colorSpace === THREE.SRGBColorSpace ? col.setRGB(sum[0], sum[1], sum[2], THREE.SRGBColorSpace) : col.setRGB(sum[0], sum[1], sum[2]))
  }
  return tints.get(t)!
}
const MOSS = new THREE.Color(0.105, 0.15, 0.045)
/** Merge an island's solid, unlit surfaces. Lamps, windows, leaves and metal keep their own materials. */
function gather(w: Whole) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), base = new THREE.Color()
  for (const e of w.entries) {
    const m = e.o.material as THREE.MeshStandardMaterial, g = e.o.geometry
    if (e.far !== Infinity || !('emissive' in m) || m.emissive.getHex() || m.transparent || m.alphaTest || m.metalness > 0.5 || m.customProgramCacheKey().startsWith('wind')) continue
    base.copy(m.color)
    if (m.map) base.multiply(tint(m.map))
    const moss: number | undefined = m.userData.moss, p = g.attributes.position, n = g.attributes.normal, vc = m.vertexColors ? g.attributes.color : null, at = new Map<number, number>()
    for (const i of coarseIndex(g, WHOLE_CELL, e.parts?.[0])) {
      let j = at.get(i)
      if (j === undefined) {
        at.set(i, (j = pos.length / 3))
        pos.push(p.getX(i), p.getY(i), p.getZ(i))
        nor.push(n.getX(i), n.getY(i), n.getZ(i))
        c.copy(base)
        if (vc) c.setRGB(c.r * vc.getX(i), c.g * vc.getY(i), c.b * vc.getZ(i))
        // the average of what patchRock paints
        if (moss !== undefined) c.lerp(MOSS, THREE.MathUtils.smoothstep(n.getY(i), 0.45, 0.8) * moss)
        col.push(c.r, c.g, c.b)
      }
      idx.push(j)
    }
    e.whole = w
  }
  const g = w.mesh.geometry
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(nor.map((v) => v * 32767)), 3, true))
  g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(col.map((v) => Math.min(1, v) * 65535)), 3, true))
  g.setIndex(idx)
  g.computeBoundingSphere()
  w.ball.copy(g.boundingSphere!)
  last.elements[0] = NaN
}
/** Append a coarse copy of the triangles to the index. Small triangles collapse onto one vertex per cell and facing;
 *  long ones keep their own corners (so walls keep their texture) unless they are slivers. */
export function coarseIndex(g: THREE.BufferGeometry, cell: number, count = g.index!.count) {
  const p = g.attributes.position.array, nr = g.attributes.normal.array, ix = g.index!.array, n = g.attributes.position.count
  const cells = new Float64Array(n), rep = new Uint32Array(n), first = new Map<number, number>(), out: number[] = []
  for (let i = 0, k = 0; i < n; i++, k += 3) {
    cells[i] = ((Math.round(p[k] / cell) + 4096) * 8192 + Math.round(p[k + 1] / cell) + 4096) * 8192 + Math.round(p[k + 2] / cell) + 4096
    const ax = Math.abs(nr[k]), ay = Math.abs(nr[k + 1]), az = Math.abs(nr[k + 2]), a = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2
    const key = cells[i] * 6 + a * 2 + (nr[k + a] > 0 ? 1 : 0), f = first.get(key)
    if (f === undefined) first.set(key, (rep[i] = i))
    else rep[i] = f
  }
  const len = (a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2])
  for (let i = 0; i < count; i += 3) {
    const a = ix[i], b = ix[i + 1], c = ix[i + 2], u = len(a, b), v = len(b, c), w = len(c, a), long = Math.max(u, v, w)
    if (long > cell * 4) {
      const s = (u + v + w) / 2, height = (2 * Math.sqrt(Math.max(0, s * (s - u) * (s - v) * (s - w)))) / long
      if (height > 0.04) out.push(a, b, c)
    } else if (cells[a] !== cells[b] && cells[b] !== cells[c] && cells[a] !== cells[c]) out.push(rep[a], rep[b], rep[c])
  }
  return out
}
function coarsen(e: Entry) {
  const g = e.o.geometry, near = g.index!.array, coarse = coarseIndex(g, CELL)
  if (coarse.length > near.length * 0.8) return // already plain
  const all = new Uint32Array(near.length + coarse.length)
  all.set(near)
  all.set(coarse, near.length)
  g.dispose() // frees the old index on the graphics card; the rest is sent again on the next draw
  g.setIndex(new THREE.BufferAttribute(all, 1))
  shadowRange(e.o, g, near.length, all.length)
  e.parts = [near.length, coarse.length]
  last.elements[0] = NaN
}

// ---------- instanced plants ----------
export interface Inst { x: number; y: number; z: number; ry?: number; s?: number; sy?: number; tilt?: number; color?: THREE.Color }
/** a plant out of view still throws its shadow into it: casters are kept this far outside the frustum */
const SHADOW_PAD = 16
const fields = new Set<PlantField>()
const sun = new THREE.Vector3(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), last = new THREE.Matrix4()

/** draw the light shape into the shadow map: `geo` holds near then far, and the draw range picks one */
function shadowRange(mesh: THREE.Mesh, geo: THREE.BufferGeometry, n: number, total: number) {
  geo.setDrawRange(0, n)
  const was = { start: 0, count: n }
  mesh.onBeforeShadow = () => {
    was.start = geo.drawRange.start
    was.count = geo.drawRange.count
    geo.setDrawRange(n, total - n)
  }
  mesh.onAfterShadow = () => geo.setDrawRange(was.start, was.count)
}
export const drawCount = (g: THREE.BufferGeometry) => (g.index ?? g.attributes.position).count
/** near geometry with its far shape appended; pair with shadowRange */
const paired = (g: THREE.BufferGeometry, far: THREE.BufferGeometry) => {
  const m = mergeGeometries([g, far])!
  m.boundingSphere = (g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere!)).clone()
  return m
}

class PlantField {
  meshes: THREE.InstancedMesh[] = []
  private m: Float32Array
  private col: Float32Array | null
  private pos: Float32Array // centre + radius per plant
  private picked: [Int32Array, Int32Array]
  constructor(items: Inst[], g: THREE.BufferGeometry, mat: THREE.Material, far: THREE.BufferGeometry | null, private swap: number, private max: number, cast: boolean) {
    const n = items.length, o = new THREE.Object3D(), c = new THREE.Vector3()
    this.m = new Float32Array(n * 16)
    this.col = items[0].color ? new Float32Array(n * 3) : null
    this.pos = new Float32Array(n * 4)
    this.picked = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)]
    g.computeBoundingSphere()
    items.forEach((it, i) => {
      const s = it.s ?? 1, sy = it.sy ?? s
      o.position.set(it.x, it.y, it.z)
      o.rotation.set(it.tilt ?? 0, it.ry ?? 0, (it.tilt ?? 0) * 0.5)
      o.scale.set(s, sy, s)
      o.updateMatrix()
      o.matrix.toArray(this.m, i * 16)
      c.copy(g.boundingSphere!.center).applyMatrix4(o.matrix).toArray(this.pos, i * 4)
      this.pos[i * 4 + 3] = g.boundingSphere!.radius * Math.max(s, sy) + (cast ? SHADOW_PAD : 0)
      if (this.col) (it.color ?? WHITE).toArray(this.col, i * 3)
    })
    const near = far ? paired(g, far) : g
    for (const geo of far ? [near, far] : [near]) {
      const mesh = new THREE.InstancedMesh(geo, mat, n)
      mesh.castShadow = cast
      mesh.receiveShadow = true
      mesh.frustumCulled = false // culled plant by plant below
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      if (this.col) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)
      this.meshes.push(mesh)
    }
    if (far) shadowRange(this.meshes[0], near, drawCount(g), drawCount(near))
  }
  update(cam: THREE.Vector3) {
    const { pos, picked, meshes, m, col } = this, count = [0, 0], dirty = [false, false], p = frustum.planes, two = meshes.length > 1
    for (let i = 0, k = 0; k < pos.length; i++, k += 4) {
      const x = pos[k], y = pos[k + 1], z = pos[k + 2], r = pos[k + 3]
      const d = Math.hypot(x - cam.x, y - cam.y, z - cam.z)
      if (d > this.max) continue
      let out = false
      for (let q = 0; q < 6 && !out; q++) out = p[q].normal.x * x + p[q].normal.y * y + p[q].normal.z * z + p[q].constant < -r
      if (out) continue
      const t = two && d > this.swap ? 1 : 0, j = count[t]++
      if (picked[t][j] === i) continue
      picked[t][j] = i
      dirty[t] = true
      const mesh = meshes[t]
      ;(mesh.instanceMatrix.array as Float32Array).set(m.subarray(i * 16, i * 16 + 16), j * 16)
      if (col) (mesh.instanceColor!.array as Float32Array).set(col.subarray(i * 3, i * 3 + 3), j * 3)
    }
    meshes.forEach((mesh, t) => {
      mesh.count = count[t]
      mesh.visible = count[t] > 0
      if (!dirty[t]) return
      for (const a of [mesh.instanceMatrix, mesh.instanceColor]) if (a) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, count[t] * a.itemSize)
        a.needsUpdate = true
      }
    })
  }
  dispose() { for (const mesh of this.meshes) mesh.dispose() }
}
const WHITE = new THREE.Color(1, 1, 1)

interface FieldProps { items: Inst[]; g: THREE.BufferGeometry; mat: THREE.Material; /** lighter shape used beyond `swap` metres, and in the shadow map */ far?: THREE.BufferGeometry; swap?: number; /** not drawn at all past this */ max?: number; cast?: boolean }
/** Every plant of one kind across the whole world. `items`, `g` and `far` must be memoised. */
export function Field({ items, g, mat, far, swap = 32, max = Infinity, cast = false }: FieldProps) {
  const f = useMemo(() => (items.length ? new PlantField(items, g, mat, far ?? null, swap, max, cast) : null), [items, g, mat, far, swap, max, cast])
  useEffect(() => {
    if (!f) return
    fields.add(f)
    last.elements[0] = NaN // pick again on the next frame
    return () => {
      fields.delete(f)
      f.dispose()
    }
  }, [f])
  return f && f.meshes.map((o) => <primitive key={o.uuid} object={o} />)
}

/** a single tree or other fixed prop with a far shape */
export function LodMesh({ g, far, mat, swap = 32 }: { g: THREE.BufferGeometry; far: THREE.BufferGeometry; mat: THREE.Material; swap?: number }) {
  const { near, refs } = useMemo(() => ({ near: paired(g, far), refs: [lod(0, swap), lod(swap)] }), [g, far, swap])
  const nearRef = useMemo(() => (o: THREE.Mesh | null) => {
    if (o) shadowRange(o, near, drawCount(g), drawCount(near))
    return refs[0](o)
  }, [near, g, refs])
  return (
    <>
      <mesh ref={nearRef} geometry={near} material={mat} castShadow receiveShadow />
      <mesh ref={refs[1]} geometry={far} material={mat} castShadow receiveShadow />
    </>
  )
}

/** Can the shadow of a ball fall anywhere in view? The ball is swept down the light to below the lowest island. */
function shades(c: THREE.Vector3, r: number) {
  const reach = Math.min(170, Math.max(0, c.y + r + 45) / Math.max(0.05, sun.y))
  for (const { normal: n, constant } of frustum.planes)
    if (n.dot(c) + constant + Math.max(0, -n.dot(sun)) * reach < -r - 3) return false // 3 m spare: the map may be a few frames old
  return true
}

/** Runs after every camera has moved and before the frame is drawn. */
export function LodController({ warm }: { warm: { done: boolean } }) {
  useFrame(({ camera }) => {
    if (warm.done) for (const t = performance.now(); queue.length && performance.now() - t < 40;) queue.shift()!()
    camera.updateMatrixWorld()
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (pv.equals(last) && sun.distanceToSquared(env.keyDir) < 1e-5) return
    last.copy(pv)
    sun.copy(env.keyDir)
    frustum.setFromProjectionMatrix(pv)
    const p = camera.position
    for (const w of wholes) if (w.mesh.geometry.index) {
      w.mesh.visible = p.distanceTo(w.ball.center) - w.ball.radius >= WHOLE
      w.mesh.castShadow = shades(w.ball.center, w.ball.radius)
    }
    for (const e of entries) {
      const d = Math.max(0, p.distanceTo(e.c) - e.r)
      e.o.visible = d >= e.near && d < e.far && !e.whole?.mesh.visible
      if (e.parts) {
        if (d < COARSE) e.o.geometry.setDrawRange(0, e.parts[0])
        else e.o.geometry.setDrawRange(...e.parts)
      }
      if (e.cast) e.o.castShadow = shades(e.c, e.r)
    }
    for (const f of fields) f.update(p)
  }, 0.9)
  return null
}

// ---------- far shapes ----------
/** Keep a share of a geometry's separate pieces, the largest first or evenly spread, each grown to cover for the missing ones. */
export function thin(g: THREE.BufferGeometry, keep: number, grow = 1, largest = false) {
  const n = g.attributes.position.count, idx = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i)
  const root = Uint32Array.from({ length: n }, (_, i) => i)
  const find = (i: number) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
  for (let i = 0; i < idx.length; i += 3) {
    const a = find(idx[i])
    root[find(idx[i + 1])] = a
    root[find(idx[i + 2])] = a
  }
  const boxes = new Map<number, THREE.Box3>(), v = new THREE.Vector3(), p = g.attributes.position
  for (let i = 0; i < n; i++) {
    const k = find(i)
    if (!boxes.has(k)) boxes.set(k, new THREE.Box3())
    boxes.get(k)!.expandByPoint(v.fromBufferAttribute(p, i))
  }
  let ids = [...boxes.keys()]
  if (largest) ids.sort((a, b) => boxes.get(b)!.getSize(v).length() - boxes.get(a)!.getSize(v).length()), (ids = ids.slice(0, Math.ceil(ids.length * keep)))
  else ids = ids.filter((_, i) => Math.floor((i + 1) * keep) > Math.floor(i * keep))
  const kept = new Set(ids), map = new Int32Array(n).fill(-1), order: number[] = [], index: number[] = []
  for (const i of idx) if (kept.has(find(i))) {
    if (map[i] < 0) map[i] = order.push(i) - 1
    index.push(map[i])
  }
  const out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) {
    const s = a.itemSize, arr = new Float32Array(order.length * s)
    order.forEach((i, j) => { for (let q = 0; q < s; q++) arr[j * s + q] = a.array[i * s + q] })
    out.setAttribute(name, new THREE.BufferAttribute(arr, s))
  }
  if (grow !== 1) order.forEach((i, j) => {
    const c = boxes.get(find(i))!.getCenter(v), q = out.attributes.position.array
    q[j * 3] = c.x + (q[j * 3] - c.x) * grow
    q[j * 3 + 1] = c.y + (q[j * 3 + 1] - c.y) * grow
    q[j * 3 + 2] = c.z + (q[j * 3 + 2] - c.z) * grow
  })
  out.setIndex(index)
  return out
}
