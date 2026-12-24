// Grass, reeds, flowers, shrubs, bamboo and stylised trees — all instanced or merged.
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { fbm2, noise3, rng } from '../lib/noise'
import { mergeGeometries, smooth, taperedTube } from '../lib/geometry'
import { addWind } from '../lib/wind'
import { heightAt, isFree, LEVELS, pondDist, distToPolyline, lower, type Level } from './world'
import { geo, mats, TREE_WEIGHT } from './materials'
import { GROVES, rockSpots, SHRUBS, TREES, type TreeKind } from './placements'

// ---------- instancing helper ----------
interface Inst { x: number; y: number; z: number; ry?: number; s?: number; sy?: number; tilt?: number; color?: THREE.Color }

function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: Inst[]) {
  useLayoutEffect(() => {
    const mesh = ref.current!
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
    items.forEach((it, i) => {
      e.set(it.tilt ?? 0, it.ry ?? 0, (it.tilt ?? 0) * 0.5)
      q.setFromEuler(e)
      const s = it.s ?? 1
      m.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(s, it.sy ?? s, s))
      mesh.setMatrixAt(i, m)
      if (it.color) mesh.setColorAt(i, it.color)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [ref, items])
}

function scatter(L: Level, count: number, seed: number, accept: (x: number, z: number, r: () => number) => boolean) {
  const r = rng(seed)
  const out: [number, number][] = []
  const R = L.span
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const x = L.cx + (r() * 2 - 1) * R, z = L.cz + (r() * 2 - 1) * R
    if (accept(x, z, r)) out.push([x, z])
  }
  return out
}

// ---------- grass ----------
function bladeGeometry() {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const H = [0, 0.35, 0.7, 1], W = [0.05, 0.042, 0.026, 0]
  H.forEach((h, i) => {
    const bend = h * h * 0.18
    pos.push(-W[i], h, bend, W[i], h, bend)
    const c = 0.42 + h * 0.62
    col.push(c, c, c, c, c, c)
  })
  for (let i = 0; i < 3; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  return g
}

export function Grass() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const reedRef = useRef<THREE.InstancedMesh>(null)
  const { blades, reeds, blade, mat, reedMat } = useMemo(() => {
    const blades: Inst[] = []
    const c = new THREE.Color()
    for (const L of LEVELS) {
      const n = { upper: 34000, lower: 9000, village: 36000 }[L.name]
      const r = rng(L.seed * 3)
      for (const [x, z] of scatter(L, n, L.seed, (x, z) => isFree(L, x, z, 0.12))) {
        const clump = fbm2(x * 0.4 + 9, z * 0.4, 3) * 0.5 + 0.5
        const nearWater = Math.min(pondDist(L, x, z), distToPolyline(x, z, L.stream) / L.streamWidth)
        const h = 0.16 + clump * 0.3 + (nearWater < 1.8 ? 0.12 : 0) + r() * 0.1
        c.setHSL(0.22 + clump * 0.06 + r() * 0.03, 0.5 + r() * 0.15, 0.36 + clump * 0.08 + r() * 0.05)
        blades.push({ x, y: heightAt(L, x, z) - 0.02, z, ry: r() * Math.PI * 2, s: 0.8 + r() * 0.6, sy: h, tilt: (r() - 0.5) * 0.4, color: c.clone() })
      }
    }
    // reeds around water edges
    const reeds: Inst[] = []
    for (const L of LEVELS) {
      const r = rng(L.seed * 7)
      for (const [x, z] of scatter(L, { upper: 420, lower: 200, village: 700 }[L.name], L.seed + 1, (x, z) => {
        const w = Math.min(pondDist(L, x, z), distToPolyline(x, z, L.stream) / L.streamWidth)
        return w > 1.02 && w < 1.3 && isFree(L, x, z, 0.8)
      })) {
        c.setHSL(0.27 + r() * 0.05, 0.45, 0.28 + r() * 0.08)
        reeds.push({ x, y: heightAt(L, x, z) - 0.05, z, ry: r() * Math.PI * 2, s: 1.6 + r(), sy: 0.8 + r() * 0.7, tilt: (r() - 0.5) * 0.5, color: c.clone() })
      }
    }
    const mat = addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.16)
    const reedMat = addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.08)
    return { blades, reeds, blade: bladeGeometry(), mat, reedMat }
  }, [])
  useInstances(ref, blades)
  useInstances(reedRef, reeds)
  return (
    <group>
      <instancedMesh ref={ref} args={[blade, mat, blades.length]} receiveShadow />
      <instancedMesh ref={reedRef} args={[blade, reedMat, reeds.length]} receiveShadow />
    </group>
  )
}

// ---------- flowers ----------
export function flowerGeometry() {
  const head = new THREE.CircleGeometry(0.07, 6)
  head.rotateX(-Math.PI / 2)
  head.translate(0, 0.28, 0)
  const centre = new THREE.CircleGeometry(0.025, 5)
  centre.rotateX(-Math.PI / 2)
  centre.translate(0, 0.285, 0)
  const stem = new THREE.CylinderGeometry(0.008, 0.01, 0.28, 3)
  stem.translate(0, 0.14, 0)
  const paint = (g: THREE.BufferGeometry, c: number) => {
    const n = g.attributes.position.count
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(c), 3))
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  }
  return mergeGeometries([paint(head, 1), paint(centre, 1.6), paint(stem, 0.35)])!
}

export function Flowers() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { items, flowerGeo, mat } = useMemo(() => {
    const palette = ['#fffaf0', '#ffd75e', '#f4a3bd', '#b9a3f0', '#ff8f6b', '#9fd3ff'].map((h) => new THREE.Color(h))
    const items: Inst[] = []
    for (const L of LEVELS) {
      const r = rng(L.seed * 11)
      for (const [x, z] of scatter(L, { upper: 1400, lower: 700, village: 1700 }[L.name], L.seed + 5, (x, z, rr) => {
        const patch = fbm2(x * 0.5 + 2, z * 0.5, 2)
        return patch > 0.12 + rr() * 0.2 && isFree(L, x, z, 0.5)
      })) {
        const patchHue = Math.floor((fbm2(x * 0.15, z * 0.15 + 4, 2) * 0.5 + 0.5) * palette.length) % palette.length
        items.push({ x, y: heightAt(L, x, z), z, ry: r() * 6.3, s: 0.6 + r() * 0.7, color: palette[r() < 0.75 ? patchHue : Math.floor(r() * palette.length)] })
      }
    }
    const mat = addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.1)
    return { items, flowerGeo: flowerGeometry(), mat }
  }, [])
  useInstances(ref, items)
  return <instancedMesh ref={ref} args={[flowerGeo, mat, items.length]} />
}

// ---------- trees ----------
export interface TreeOpts {
  seed: number
  height: number
  lean?: [number, number]
  branches: number
  spread: number
  puffs: number
  puffSize: number
  flatten?: number
  colors: [string, string]
  trunkR?: number
  rise?: number
}

/** Stylised tree: tapered trunk + branches, canopy of soft vertex-coloured puffs. */
export function buildTree(o: TreeOpts) {
  const r = rng(o.seed)
  const lean = o.lean ?? [0, 0]
  const tr = o.trunkR ?? 0.22
  const trunkPts: THREE.Vector3[] = []
  for (let i = 0; i <= 5; i++) {
    const t = i / 5
    trunkPts.push(new THREE.Vector3(lean[0] * t * t + Math.sin(t * 5 + o.seed) * 0.12, t * o.height, lean[1] * t * t + Math.cos(t * 4 + o.seed) * 0.1))
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts)
  const wood: THREE.BufferGeometry[] = [taperedTube(trunkCurve, 20, 9, tr, tr * 0.35)]
  // root flare
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r()
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.5, 0),
      new THREE.Vector3(Math.cos(a) * tr * 1.2, 0.12, Math.sin(a) * tr * 1.2),
      new THREE.Vector3(Math.cos(a) * tr * 2.6, -0.05, Math.sin(a) * tr * 2.6),
    ])
    wood.push(taperedTube(c, 6, 5, tr * 0.5, tr * 0.12))
  }
  const ends: THREE.Vector3[] = [trunkCurve.getPointAt(1)]
  for (let i = 0; i < o.branches; i++) {
    const t = 0.45 + (i / o.branches) * 0.5 + r() * 0.05
    const base = trunkCurve.getPointAt(Math.min(0.98, t))
    const a = i * 2.4 + r() * 0.8
    const len = o.spread * (0.65 + r() * 0.5) * (1.15 - t * 0.4)
    const rise = (o.rise ?? 0.45) * len
    const mid = base.clone().add(new THREE.Vector3(Math.cos(a) * len * 0.5, rise * 0.7, Math.sin(a) * len * 0.5))
    const end = base.clone().add(new THREE.Vector3(Math.cos(a) * len, rise, Math.sin(a) * len))
    wood.push(taperedTube(new THREE.CatmullRomCurve3([base, mid, end]), 10, 6, tr * 0.5, tr * 0.12))
    ends.push(end)
  }
  const puffs: THREE.BufferGeometry[] = []
  const lo = new THREE.Color(o.colors[0]), hi = new THREE.Color(o.colors[1]), c = new THREE.Color()
  const v = new THREE.Vector3()
  ends.forEach((end, ei) => {
    const n = ei === 0 ? o.puffs + 2 : o.puffs
    for (let k = 0; k < n; k++) {
      const g = new THREE.IcosahedronGeometry(1, 2)
      const p = g.attributes.position as THREE.BufferAttribute
      const sz = o.puffSize * (0.6 + r() * 0.6)
      const off = new THREE.Vector3((r() - 0.5) * 2, (r() - 0.3) * 0.9, (r() - 0.5) * 2).multiplyScalar(o.puffSize * 0.9)
      const cols = new Float32Array(p.count * 3)
      const tint = (r() - 0.5) * 0.12
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i)
        const bump = 1 + Math.sin(v.x * 5 + k) * Math.sin(v.y * 4) * Math.sin(v.z * 5) * 0.12
        const fleck = (noise3(v.x * 4 + k, v.y * 4, v.z * 4) - 0.5) * 0.45
        const shade = THREE.MathUtils.clamp(v.y * 0.5 + 0.5 + tint + fleck, 0, 1)
        c.copy(lo).lerp(hi, shade)
        c.toArray(cols, i * 3)
        p.setXYZ(i, end.x + off.x + v.x * sz * bump, end.y + off.y + v.y * sz * bump * (o.flatten ?? 0.8), end.z + off.z + v.z * sz * bump)
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
      puffs.push(smooth(g))
    }
  })
  return { wood: mergeGeometries(wood)!, canopy: mergeGeometries(puffs)! }
}

const canopyMat = () => addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.06, TREE_WEIGHT, 2.2)

export function Tree({ position, opts, rotation = 0 }: { position: [number, number, number]; opts: TreeOpts; rotation?: number }) {
  const { wood, canopy, mat } = useMemo(() => ({ ...buildTree(opts), mat: canopyMat() }), [opts])
  return (
    <group position={position} rotation-y={rotation}>
      <mesh geometry={wood} material={mats().treeWood} castShadow receiveShadow />
      <mesh geometry={canopy} material={mat} castShadow receiveShadow />
    </group>
  )
}

const PINE: TreeOpts = { seed: 3, height: 3.4, lean: [0.9, 0.3], branches: 5, spread: 1.7, puffs: 3, puffSize: 0.55, flatten: 0.45, colors: ['#2f5530', '#6d9a4c'], trunkR: 0.17, rise: 0.15 }
const PINE2: TreeOpts = { ...PINE, seed: 8, height: 2.8, lean: [-0.6, 0.5], branches: 4 }
const MAPLE: TreeOpts = { seed: 5, height: 2.6, branches: 5, spread: 1.3, puffs: 4, puffSize: 0.55, colors: ['#9e2f22', '#f08a3c'], trunkR: 0.13 }
const MAPLE2: TreeOpts = { ...MAPLE, seed: 14, height: 2.0, colors: ['#a8442a', '#f3b04a'] }
const GREEN: TreeOpts = { seed: 21, height: 2.4, branches: 4, spread: 1.0, puffs: 4, puffSize: 0.6, colors: ['#3d6b34', '#8cb85a'], trunkR: 0.12 }
const BLOSSOM: TreeOpts = { seed: 44, height: 2.7, lean: [0.35, 0.2], branches: 6, spread: 1.6, puffs: 4, puffSize: 0.62, flatten: 0.7, colors: ['#e08aac', '#ffe4ee'], trunkR: 0.15, rise: 0.5 }
export const TREE_KINDS: Record<TreeKind, TreeOpts> = { pine: PINE, pine2: PINE2, maple: MAPLE, maple2: MAPLE2, green: GREEN, mapleSmall: { ...MAPLE2, seed: 31, height: 1.8 }, blossom: BLOSSOM }

/** One instanced wood + canopy pair per tree kind, however many trees of that kind stand in the world. */
function TreeKindMesh({ kind }: { kind: TreeKind }) {
  const woodRef = useRef<THREE.InstancedMesh>(null)
  const canopyRef = useRef<THREE.InstancedMesh>(null)
  const { wood, canopy, mat, items } = useMemo(() => {
    const items: Inst[] = TREES.filter((t) => t.kind === kind).map((t) => ({ x: t.x, y: heightAt(t.L, t.x, t.z), z: t.z, ry: t.rot ?? 0, s: t.s ?? 1 }))
    return { ...buildTree(TREE_KINDS[kind]), mat: canopyMat(), items }
  }, [kind])
  useInstances(woodRef, items)
  useInstances(canopyRef, items)
  return (
    <group>
      <instancedMesh ref={woodRef} args={[wood, mats().treeWood, items.length]} castShadow receiveShadow />
      <instancedMesh ref={canopyRef} args={[canopy, mat, items.length]} castShadow receiveShadow />
    </group>
  )
}

export function Trees() {
  const kinds = useMemo(() => [...new Set(TREES.map((t) => t.kind))], [])
  return (
    <group>
      {kinds.map((k) => (
        <TreeKindMesh key={k} kind={k} />
      ))}
    </group>
  )
}

// ---------- trimmed shrubs (karikomi) ----------
export function Shrubs() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { items, shrubGeo } = useMemo(() => {
    const g = smooth(new THREE.IcosahedronGeometry(1, 3))
    const p = g.attributes.position as THREE.BufferAttribute
    const cols = new Float32Array(p.count * 3)
    const r = rng(2)
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      p.setY(i, y < 0 ? y * 0.35 : y * 0.75)
      const k = 0.55 + ((y + 1) / 2) * 0.5 + (r() - 0.5) * 0.08
      c.setRGB(k, k, k)
      c.toArray(cols, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    g.computeVertexNormals()
    const spots = SHRUBS
    const tints = ['#5f9a46', '#e98aab', '#6aa04c', '#f4b3c8', '#4f8a3f']
    const items: Inst[] = spots.map(([L, x, z, s], i) => ({ x, y: heightAt(L, x, z) + 0.05, z, s, sy: s, ry: r() * 6, color: new THREE.Color(tints[i % tints.length]) }))
    return { items, shrubGeo: g }
  }, [])
  useInstances(ref, items)
  return (
    <instancedMesh ref={ref} args={[shrubGeo, undefined, items.length]} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.9} />
    </instancedMesh>
  )
}

// ---------- bamboo grove ----------
function bambooGeometry() {
  const H = 6
  const parts: THREE.BufferGeometry[] = []
  const color = (g: THREE.BufferGeometry, cc: THREE.Color) => {
    const n = g.attributes.position.count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) cc.toArray(arr, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  }
  const stalk = new THREE.CylinderGeometry(0.055, 0.075, H, 8, 1, true)
  stalk.translate(0, H / 2, 0)
  parts.push(color(stalk, new THREE.Color('#7f9f45')))
  for (let y = 0.5; y < H; y += 0.55) {
    const node = new THREE.TorusGeometry(0.068, 0.014, 4, 10)
    node.rotateX(Math.PI / 2)
    node.translate(0, y, 0)
    parts.push(color(node, new THREE.Color('#5d7a33')))
  }
  const r = rng(6)
  for (let i = 0; i < 46; i++) {
    const y = H * (0.45 + r() * 0.55)
    const leaf = new THREE.PlaneGeometry(0.09, 0.5)
    leaf.translate(0, -0.25, 0)
    leaf.rotateX(-0.9 - r() * 0.6)
    leaf.rotateY(r() * Math.PI * 2)
    leaf.translate((r() - 0.5) * 0.3, y, (r() - 0.5) * 0.3)
    parts.push(color(leaf, new THREE.Color().setHSL(0.22 + r() * 0.05, 0.5, 0.3 + r() * 0.12)))
  }
  return mergeGeometries(parts)!
}

export function Bamboo() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { items, bambooGeo, mat } = useMemo(() => {
    const r = rng(17)
    const items: Inst[] = []
    for (const [L, cx, cz, rad, n] of GROVES)
      for (let i = 0; i < n; i++) {
        const a = r() * 6.28, d = Math.sqrt(r()) * rad
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
        const s = L === lower ? 0.55 + r() * 0.2 : L.name === 'village' ? 0.6 + r() * 0.3 : 0.75 + r() * 0.4
        items.push({ x, y: heightAt(L, x, z) - 0.05, z, ry: r() * 6.28, s: 0.9 + r() * 0.3, sy: s, tilt: (r() - 0.5) * 0.12 })
      }
    const mat = addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.012, 'max(position.y,0.0) * max(position.y,0.0)')
    return { items, bambooGeo: bambooGeometry(), mat }
  }, [])
  useInstances(ref, items)
  return <instancedMesh ref={ref} args={[bambooGeo, mat, items.length]} castShadow receiveShadow />
}

// ---------- vegetable garden (lower level) ----------
export function Garden() {
  const cabRef = useRef<THREE.InstancedMesh>(null)
  const leafRef = useRef<THREE.InstancedMesh>(null)
  const tomRef = useRef<THREE.InstancedMesh>(null)
  const data = useMemo(() => {
    const r = rng(41)
    const rot = -0.25
    const cx = 3.9, cz = 16.2
    const local = (u: number, v: number): [number, number] => [cx + u * Math.cos(rot) - v * Math.sin(rot), cz + u * Math.sin(rot) + v * Math.cos(rot)]
    const cabbages: Inst[] = [], leaves: Inst[] = [], tomatoes: Inst[] = [], stakes: [number, number, number][] = []
    const c = new THREE.Color()
    // bed A: cabbages
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 2; j++) {
        const [x, z] = local(-1.25 + i * 0.5, -0.8 + j * 0.45)
        c.setHSL(0.24 + r() * 0.04, 0.45, 0.5 + r() * 0.1)
        cabbages.push({ x, y: heightAt(lower, x, z) + 0.25, z, s: 0.17 + r() * 0.05, ry: r() * 6, color: c.clone() })
      }
    // bed B: leafy greens (daikon / negi)
    for (let i = 0; i < 14; i++)
      for (let k = 0; k < 7; k++) {
        const [x, z] = local(-1.3 + i * 0.2 + (r() - 0.5) * 0.06, 0.25 + (r() - 0.5) * 0.12)
        c.setHSL(0.27 + r() * 0.04, 0.55, 0.35 + r() * 0.1)
        leaves.push({ x, y: heightAt(lower, x, z) + 0.18, z, ry: (k / 7) * 6.28 + r(), s: 1.7, sy: 0.32 + r() * 0.2, tilt: 0.5 + r() * 0.3, color: c.clone() })
      }
    // tomato stakes
    for (let i = 0; i < 5; i++) {
      const [x, z] = local(-1.2 + i * 0.6, 0.85)
      const y = heightAt(lower, x, z)
      stakes.push([x, y, z])
      for (let k = 0; k < 4; k++) {
        c.set(r() < 0.7 ? '#d8402c' : '#e9a23b')
        tomatoes.push({ x: x + (r() - 0.5) * 0.18, y: y + 0.4 + r() * 0.45, z: z + (r() - 0.5) * 0.18, s: 0.055 + r() * 0.02, color: c.clone() })
        leaves.push({ x: x + (r() - 0.5) * 0.1, y: y + 0.15 + k * 0.18, z: z + (r() - 0.5) * 0.1, ry: r() * 6.28, s: 1.4, sy: 0.25, tilt: 1.1, color: new THREE.Color('#4c7d34') })
      }
    }
    const cabGeo = new THREE.IcosahedronGeometry(1, 1)
    cabGeo.scale(1, 0.8, 1)
    return { cabbages, leaves, tomatoes, stakes, cabGeo, rot, local }
  }, [])
  useInstances(cabRef, data.cabbages)
  useInstances(leafRef, data.leaves)
  useInstances(tomRef, data.tomatoes)
  const blade = useMemo(bladeGeometry, [])
  const leafMat = useMemo(() => addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.08), [])
  const M = mats()
  const bed = (u: number, v: number, w: number, d: number) => {
    const [x, z] = data.local(u, v)
    const y = heightAt(lower, x, z)
    return (
      <group position={[x, y, z]} rotation-y={-data.rot}>
        {[[-w / 2, 0, 0.08, d], [w / 2, 0, 0.08, d], [0, -d / 2, w, 0.08], [0, d / 2, w, 0.08]].map(([px, pz, sx, sz], i) => (
          <mesh key={i} geometry={geo.box} scale={[sx, 0.22, sz]} material={M.woodAged} position={[px, 0.08, pz]} castShadow receiveShadow />
        ))}
        <mesh geometry={geo.box} scale={[w, 0.1, d]} material={M.dark} position={[0, 0.12, 0]} />
      </group>
    )
  }
  return (
    <group>
      {bed(-0.05, -0.58, 3.1, 1.0)}
      {bed(-0.05, 0.5, 3.1, 0.9)}
      <instancedMesh ref={cabRef} args={[data.cabGeo, undefined, data.cabbages.length]} castShadow>
        <meshStandardMaterial roughness={0.7} flatShading />
      </instancedMesh>
      <instancedMesh ref={leafRef} args={[blade, leafMat, data.leaves.length]} />
      <instancedMesh ref={tomRef} args={[new THREE.SphereGeometry(1, 8, 6), undefined, data.tomatoes.length]}>
        <meshStandardMaterial roughness={0.4} />
      </instancedMesh>
      {data.stakes.map(([x, y, z], i) => (
        <mesh key={i} position={[x, y + 0.5, z]} scale={[0.06, 1.0, 0.06]} geometry={geo.cyl6} material={M.woodPale} castShadow />
      ))}
    </group>
  )
}

// ---------- ferns & moss cushions (shade and damp: rock feet, tree roots, water edges) ----------
function fernGeometry() {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const FR = 7, SEG = 7
  for (let f = 0; f < FR; f++) {
    const a = (f / FR) * Math.PI * 2 + (f % 2) * 0.3, len = 0.42 + (f % 3) * 0.08
    const ca = Math.cos(a), sa = Math.sin(a)
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG
      // arches up then droops; leaflets taper at both ends and zig-zag for a serrated edge
      const r = t * len, y = Math.sin(t * 2.4) * 0.26 - t * t * 0.1
      const w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.085 * (i % 2 ? 1.25 : 0.8)
      pos.push(ca * r - sa * w, y, sa * r + ca * w, ca * r + sa * w, y, sa * r - ca * w)
      const c = 0.5 + t * 0.55
      col.push(c, c, c, c, c, c)
      if (i < SEG) {
        const b = pos.length / 3 - 2
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function Undergrowth() {
  const fernRef = useRef<THREE.InstancedMesh>(null)
  const mossRef = useRef<THREE.InstancedMesh>(null)
  const { ferns, moss, fernGeo, mossGeo, fernMat, mossMat } = useMemo(() => {
    const ferns: Inst[] = [], moss: Inst[] = []
    const c = new THREE.Color()
    const r = rng(404)
    const fern = (L: Level, x: number, z: number, s: number) => {
      if (!isFree(L, x, z, 0.15)) return
      c.setHSL(0.31 + r() * 0.05, 0.4 + r() * 0.15, 0.2 + r() * 0.07) // cooler, deeper than the grass
      ferns.push({ x, y: heightAt(L, x, z) - 0.02, z, ry: r() * 6.3, s: s * (1.2 + r() * 0.7), tilt: (r() - 0.5) * 0.25, color: c.clone() })
    }
    const cushion = (L: Level, x: number, z: number, s: number) => {
      if (!isFree(L, x, z, 0.05)) return
      c.setHSL(0.2 + r() * 0.07, 0.42 + r() * 0.2, 0.22 + r() * 0.1)
      moss.push({ x, y: heightAt(L, x, z) - 0.03, z, ry: r() * 6.3, s: s * (0.45 + r() * 0.45), sy: 0.25 + r() * 0.2, color: c.clone() })
    }
    for (const rk of rockSpots()) {
      if (rk.s < 0.3) continue
      for (let k = 0; k < 3; k++) {
        const a = r() * 6.3, d = rk.s * (1.1 + r() * 0.5)
        if (r() < 0.55) fern(rk.L, rk.x + Math.cos(a) * d, rk.z + Math.sin(a) * d, 0.8 + rk.s)
        else cushion(rk.L, rk.x + Math.cos(a) * d * 0.9, rk.z + Math.sin(a) * d * 0.9, 0.35 + rk.s * 0.4)
      }
    }
    for (const t of TREES) for (let k = 0; k < 4; k++) {
      const a = r() * 6.3, d = 0.6 + r() * 0.9
      if (k < 2) fern(t.L, t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 1)
      else cushion(t.L, t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 0.4)
    }
    // the hidden garden is the damp level: ferns and moss gather along its water
    for (const L of LEVELS) {
      const damp = { upper: 80, lower: 170, village: 160 }[L.name]
      for (const [x, z] of scatter(L, damp, L.seed + 21, (x, z) => {
        const w = Math.min(pondDist(L, x, z), distToPolyline(x, z, L.stream) / L.streamWidth)
        return w > 1.15 && w < 2.2
      })) (r() < 0.5 ? fern(L, x, z, 0.9) : cushion(L, x, z, 0.45))
    }
    const mossGeo = new THREE.SphereGeometry(0.5, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2)
    const mp = mossGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < mp.count; i++) {
      const n = 1 + (noise3(mp.getX(i) * 6, mp.getY(i) * 6, mp.getZ(i) * 6) - 0.5) * 0.35 // lumpy, not a dome
      mp.setXYZ(i, mp.getX(i) * n, mp.getY(i) * n, mp.getZ(i) * n)
    }
    mossGeo.computeVertexNormals()
    return {
      ferns, moss, fernGeo: fernGeometry(), mossGeo,
      // ferns: springy fronds, strong flutter; moss doesn't move
      fernMat: addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.07, 'max(position.y, 0.0) * 2.0 + length(position.xz) * 0.6', 1.4),
      mossMat: new THREE.MeshLambertMaterial({ color: '#ffffff' }),
    }
  }, [])
  useInstances(fernRef, ferns)
  useInstances(mossRef, moss)
  return (
    <group>
      <instancedMesh ref={fernRef} args={[fernGeo, fernMat, ferns.length]} receiveShadow />
      <instancedMesh ref={mossRef} args={[mossGeo, mossMat, moss.length]} receiveShadow />
    </group>
  )
}
