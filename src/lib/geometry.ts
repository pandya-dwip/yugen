// Procedural geometry builders shared across the scene.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fbm3, rng } from './noise'

export { mergeGeometries }

/** Share the corners of neighbouring triangles (both halves of every quad), so the GPU works through a third fewer
 *  vertices. Looks only a few corners back: near linear, unlike mergeVertices, and nothing moves. */
export function share(g: THREE.BufferGeometry) {
  if (g.index) return g
  const attrs = Object.entries(g.attributes), n = g.attributes.position.count, keep: number[] = [], index = new Uint32Array(n)
  const arrays = attrs.map(([, a]) => a.array), sizes = attrs.map(([, a]) => a.itemSize), A = attrs.length
  for (let i = 0; i < n; i++) {
    let hit = -1
    for (let k = keep.length - 1; k >= Math.max(0, keep.length - 8) && hit < 0; k--) {
      const j = keep[k]
      let same = true
      for (let m = 0; m < A && same; m++) {
        const arr = arrays[m], s = sizes[m], u = i * s, v = j * s
        for (let q = 0; q < s; q++) if (Math.abs(arr[u + q] - arr[v + q]) > 1e-4) { same = false; break }
      }
      if (same) hit = k
    }
    index[i] = hit < 0 ? keep.push(i) - 1 : hit
  }
  const out = new THREE.BufferGeometry()
  for (const [name, a] of attrs) {
    const s = a.itemSize, from = a.array, arr = new Float32Array(keep.length * s)
    for (let j = 0; j < keep.length; j++) for (let q = 0, i = keep[j] * s; q < s; q++) arr[j * s + q] = from[i + q]
    out.setAttribute(name, new THREE.BufferAttribute(arr, s))
  }
  return out.setIndex(new THREE.BufferAttribute(index, 1))
}

/** Smooth a non-indexed geometry (welds duplicate positions, recomputes normals). */
export function smooth(g: THREE.BufferGeometry) {
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  const m = mergeVertices(g, 1e-4)
  m.computeVertexNormals()
  return m
}

/** Tube that tapers from r0 to r1 along a curve (roots, branches, trunks). */
export function taperedTube(curve: THREE.Curve<THREE.Vector3>, segs: number, radial: number, r0: number, r1: number) {
  const frames = curve.computeFrenetFrames(segs, false)
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  const p = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPointAt(t, p)
    const r = r0 + (r1 - r0) * Math.pow(t, 0.8)
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2
      n.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a))
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r)
      nor.push(n.x, n.y, n.z)
      uv.push(j / radial, t * 4)
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

export interface RoofOpts {
  hw: number // half width (x) at the eave
  hd: number // half depth (z) at the eave
  h: number // ridge height above eave
  curve?: number // >1 = concave Japanese sweep
  lift?: number // corner upturn
  sMin?: number // start ring (0 = ridge) — >0 makes a skirt roof
  rings?: number
  perSide?: number
  tile?: number // texture world size
  eave?: number // thickness of the eave edge
}

/** Hip roof with a concave sweep and upturned corners. Returns surface + eave fascia + hip lines. */
export function roofGeometry(o: RoofOpts) {
  const { hw, hd, h, curve = 1.8, lift = 0.3, sMin = 0, rings = 16, perSide = 28, tile = 0.9, eave = 0.16 } = o
  const ridge = Math.max(0, hw - hd)
  const at = (s: number, side: number, u: number) => {
    // u in [-1,1] along the side
    const ax = ridge + (hw - ridge) * s, az = hd * s
    let x: number, z: number
    if (side === 0) { x = u * ax; z = az }
    else if (side === 1) { x = ax; z = -u * az }
    else if (side === 2) { x = -u * ax; z = -az }
    else { x = -ax; z = u * az }
    const corner = Math.pow(Math.abs(u), 6)
    const y = h * Math.pow(1 - s, curve) + lift * Math.pow(s, 3) * corner
    return new THREE.Vector3(x, y, z)
  }
  const sides: THREE.BufferGeometry[] = []
  const fascia: THREE.BufferGeometry[] = []
  const slope = Math.hypot(hd, h) * 1.15
  for (let side = 0; side < 4; side++) {
    const len = side % 2 === 0 ? hw * 2 : hd * 2
    const pos: number[] = [], uv: number[] = [], idx: number[] = []
    for (let i = 0; i <= rings; i++) {
      const s = sMin + (1 - sMin) * (i / rings)
      for (let j = 0; j <= perSide; j++) {
        const u = (j / perSide) * 2 - 1
        const p = at(s, side, u)
        pos.push(p.x, p.y, p.z)
        uv.push((u * len * 0.5) / tile, (s * slope) / tile)
      }
    }
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < perSide; j++) {
        const a = i * (perSide + 1) + j, b = a + perSide + 1
        idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    sides.push(g)

    // fascia band below the eave line
    const fp: number[] = [], fu: number[] = [], fi: number[] = []
    for (let j = 0; j <= perSide; j++) {
      const p = at(1, side, (j / perSide) * 2 - 1)
      fp.push(p.x, p.y + 0.02, p.z, p.x, p.y - eave, p.z)
      fu.push(j / perSide * len, 0, j / perSide * len, 0.2)
    }
    for (let j = 0; j < perSide; j++) {
      const a = j * 2
      fi.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
    const fg = new THREE.BufferGeometry()
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3))
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2))
    fg.setIndex(fi)
    fascia.push(fg)
  }
  const surface = mergeGeometries(sides)!
  surface.computeVertexNormals()
  const band = mergeGeometries(fascia)!
  band.computeVertexNormals()

  // hip ridges: from ridge ends to the four corners
  const hips: THREE.BufferGeometry[] = []
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 8; i++) {
      const s = Math.max(sMin, i / 8)
      const p = at(s, sz > 0 ? 0 : 2, sz > 0 ? sx : -sx)
      p.y += 0.07
      pts.push(p)
    }
    hips.push(taperedTube(new THREE.CatmullRomCurve3(pts), 12, 6, 0.1, 0.095))
  }
  return { surface, fascia: band, hips: mergeGeometries(hips)!, ridgeHalf: ridge, at }
}

/** Weathered boulder: a sphere cleaved by a handful of fracture planes, vertex-coloured with moss on top, stone below. */
export function rockGeometry(seed: number, detail = 1, moss = 0.6, cuts = detail + 2) {
  const g = new THREE.IcosahedronGeometry(1, cuts) // already non-indexed
  const p = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3(), rp = rng(seed * 31 + 7)
  const planes = Array.from({ length: 8 + detail * 2 }, (_, i) => {
    const y = 1 - ((i + 0.5) / (8 + detail * 2)) * 1.8, a = i * 2.4 + rp() * 1.3, q = Math.sqrt(1 - y * y)
    return { n: new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), d: 0.7 + rp() * 0.26 }
  })
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    let r = 1.04
    for (const c of planes) { const k = v.dot(c.n); if (k > 0.05) r = Math.min(r, c.d / k) }
    r = r * 1.12 + fbm3(v.x * 1.1 + seed, v.y * 1.1, v.z * 1.1, 2) * 0.2 + fbm3(v.x * 4 + seed, v.y * 4, v.z * 4, 2) * 0.035
    v.multiplyScalar(r)
    v.y = v.y < 0 ? v.y * 0.6 : v.y * 0.85
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  const nrm = g.attributes.normal as THREE.BufferAttribute
  const cols = new Float32Array(p.count * 3)
  const r = rng(seed)
  const stone = new THREE.Color(), mossC = new THREE.Color('#546b30'), c = new THREE.Color()
  for (let i = 0; i < p.count; i += 3) {
    const k = 0.25 + r() * 0.05
    stone.setRGB(k * 1.05, k, k * 0.9)
    const ny = (nrm.getY(i) + nrm.getY(i + 1) + nrm.getY(i + 2)) / 3
    c.copy(stone).lerp(mossC, Math.max(0, Math.min(1, (ny - (1 - moss) * 0.9) * 2.2)))
    for (let k2 = 0; k2 < 3; k2++) c.toArray(cols, (i + k2) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  return g
}

/** Vertex-coloured helper for merging simple parts into one draw call. */
export function colored(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const c = new THREE.Color(color)
  const geo = g.index ? g.toNonIndexed() : g
  const n = geo.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return geo
}

/** Transform helper: returns g after applying position/rotation/scale. */
export function place(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  )
  return g.applyMatrix4(m)
}
