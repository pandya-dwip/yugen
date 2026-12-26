// The last step for a merged building mesh: world uvs, shared corners and the coarse triangles of its far shapes. Pure
// arithmetic, so while the world is being prepared the workers do it (src/jobs sets `finisher.send`).
import * as THREE from 'three'
import { share } from './geometry'

/** cell sizes of the far shapes: one building's, and that of a whole island's buildings in one mesh */
export const CELL = 0.18, WHOLE_CELL = 0.26

/** box-project uvs from world position (non-indexed geometry, flat faces): one texture tile per `m` metres */
function worldUV(g: THREE.BufferGeometry, m: number) {
  const p = g.attributes.position, uv = g.attributes.uv, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
    const n = b.clone().sub(a).cross(c.clone().sub(a)), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z)
    for (let j = 0; j < 3; j++) {
      const x = p.getX(i + j), y = p.getY(i + j), z = p.getZ(i + j)
      if (ay >= ax && ay >= az) uv.setXY(i + j, x / m, z / m)
      else if (ax >= az) uv.setXY(i + j, z / m, y / m)
      else uv.setXY(i + j, x / m, y / m)
    }
  }
  uv.needsUpdate = true
}
/** A coarse copy of the triangles, as indices of the same vertices. Small triangles collapse onto one vertex per cell and facing;
 *  long ones keep their own corners (so walls keep their texture) unless they are slivers. */
export function coarseIndex(g: THREE.BufferGeometry, cell: number, count = g.index!.count) {
  const p = g.attributes.position.array, nr = g.attributes.normal.array, ix = g.index!.array, n = g.attributes.position.count
  const cells = new Float64Array(n), rep = new Uint32Array(n), out: number[] = []
  // first vertex met per cell and facing: an open-addressed table, several times faster than a Map here
  const size = 1 << (32 - Math.clz32(n * 2)), keys = new Float64Array(size), owner = new Uint32Array(size)
  for (let i = 0, k = 0; i < n; i++, k += 3) {
    const cx = Math.round(p[k] / cell) + 4096, cy = Math.round(p[k + 1] / cell) + 4096, cz = Math.round(p[k + 2] / cell) + 4096
    cells[i] = (cx * 8192 + cy) * 8192 + cz
    const ax = Math.abs(nr[k]), ay = Math.abs(nr[k + 1]), az = Math.abs(nr[k + 2]), a = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2
    const face = a * 2 + (nr[k + a] > 0 ? 1 : 0), key = cells[i] * 6 + face + 1 // 0 marks an empty slot
    let h = Math.imul(Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791) ^ face, 0x9e3779b1) >>> 0
    for (h = (h >>> 7) & (size - 1); keys[h] && keys[h] !== key;) h = (h + 1) & (size - 1)
    if (!keys[h]) (keys[h] = key), (owner[h] = i)
    rep[i] = owner[h]
  }
  const len = (a: number, b: number) => { const x = p[a * 3] - p[b * 3], y = p[a * 3 + 1] - p[b * 3 + 1], z = p[a * 3 + 2] - p[b * 3 + 2]; return Math.sqrt(x * x + y * y + z * z) }
  for (let i = 0; i < count; i += 3) {
    const a = ix[i], b = ix[i + 1], c = ix[i + 2], u = len(a, b), v = len(b, c), w = len(c, a), long = Math.max(u, v, w)
    if (long > cell * 4) {
      const s = (u + v + w) / 2, height = (2 * Math.sqrt(Math.max(0, s * (s - u) * (s - v) * (s - w)))) / long
      if (height > 0.04) out.push(a, b, c)
    } else if (cells[a] !== cells[b] && cells[b] !== cells[c] && cells[a] !== cells[c]) out.push(rep[a], rep[b], rep[c])
  }
  return out
}

/** attributes by name: values and item size */
type Attrs = [string, THREE.TypedArray, number][]
export interface Rough { attrs: Attrs; /** metres per texture tile, if the uvs are to be laid out */ uvm?: number }
export interface Finished { attrs: Attrs; index: Uint32Array; centre: number[]; radius: number; near: Uint32Array; whole: Uint32Array }

const read = (g: THREE.BufferGeometry): Attrs => Object.entries(g.attributes).map(([k, a]) => [k, a.array, a.itemSize])
const write = (g: THREE.BufferGeometry, attrs: Attrs) => {
  for (const [k, a, n] of attrs) g.setAttribute(k, new THREE.BufferAttribute(a, n))
  return g
}
export function finish(r: Rough): Finished {
  const flat = write(new THREE.BufferGeometry(), r.attrs)
  if (r.uvm) worldUV(flat, r.uvm)
  const g = share(flat)
  g.computeBoundingSphere()
  return {
    attrs: read(g), index: g.index!.array as Uint32Array, centre: g.boundingSphere!.center.toArray(), radius: g.boundingSphere!.radius,
    near: new Uint32Array(coarseIndex(g, CELL)), whole: new Uint32Array(coarseIndex(g, WHOLE_CELL)),
  }
}
export function fill(g: THREE.BufferGeometry, f: Finished) {
  write(g, f.attrs).setIndex(new THREE.BufferAttribute(f.index, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...f.centre), f.radius)
  g.userData.far = { near: f.near, whole: f.whole }
}

/** while set, meshes are finished elsewhere and filled in before the scene is mounted */
export const finisher: { send: ((g: THREE.BufferGeometry, r: Rough) => void) | null } = { send: null }
export function finished(flat: THREE.BufferGeometry, uvm?: number) {
  const g = new THREE.BufferGeometry(), r = { attrs: read(flat), uvm }
  if (finisher.send) finisher.send(g, r)
  else fill(g, finish(r))
  return g
}
