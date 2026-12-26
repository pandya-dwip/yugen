// Grass, reeds, flowers, shrubs, bamboo, ferns and trees — all instanced; leafy plants share one foliage atlas.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { fbm2, noise3, rng } from '../lib/noise'
import { Cards, leafMaterial, type Tile } from '../lib/foliage'
import { addWind } from '../lib/wind'
import { Field, LodMesh, thin, type Inst } from '../lib/lod'
import { groundBlocks, heightAt, isFree, LEVELS, pondDist, distToPolyline, radialT, waterY, type Level } from './world'
import { mats, TREE_WEIGHT } from './materials'
import { GROVES, rockSpots, SHRUBS, TREES, type TreeKind } from './placements'
import { buildTree, type TreeOpts } from './trees'

// ---------- instancing helper ----------
/** still instances with their own bounding sphere, so the whole set is skipped when out of view */
function instanced(items: Inst[], g: THREE.BufferGeometry, mat: THREE.Material) {
  const mesh = new THREE.InstancedMesh(g, mat, items.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
  items.forEach((it, i) => {
    e.set(it.tilt ?? 0, it.ry ?? 0, (it.tilt ?? 0) * 0.5)
    q.setFromEuler(e)
    const s = it.s ?? 1
    m.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(s, it.sy ?? s, s))
    mesh.setMatrixAt(i, m)
    if (it.color) mesh.setColorAt(i, it.color)
  })
  mesh.computeBoundingSphere()
  mesh.receiveShadow = true
  return mesh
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
/** `n` curved blades fanning out of one root clump (unit height, scaled per instance) */
function tuftGeometry(n: number, reach: number, width: number, seed: number) {
  const pos: number[] = [], col: number[] = [], nor: number[] = [], idx: number[] = [], r = rng(seed)
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r() * 0.8, h = 0.55 + r() * 0.45, d0 = reach * (0.15 + r() * 0.85), bend = reach * (0.5 + r() * 0.9)
    const ca = Math.cos(a), sa = Math.sin(a), fa = a + (r() - 0.5) * 1.6, wx = -Math.sin(fa), wz = Math.cos(fa), tone = 0.88 + r() * 0.24
    ;[0, 0.55, 1].forEach((t, i) => {
      const x = ca * (d0 + bend * t * t), z = sa * (d0 + bend * t * t), w = width * [1, 0.72, 0][i], c = (0.4 + t * 0.66) * tone, b = pos.length / 3
      if (i < 2) {
        pos.push(x - wx * w, h * t, z - wz * w, x + wx * w, h * t, z + wz * w)
        col.push(c * 0.96, c, c * 0.95, c * 0.96, c, c * 0.95)
        nor.push(0, 1, 0, 0, 1, 0)
        if (i) idx.push(b - 2, b - 1, b, b - 1, b + 1, b)
      } else {
        pos.push(x, h * (1 - bend * 0.4), z)
        col.push(c * 1.06, c, c * 0.8)
        nor.push(0, 1, 0)
        idx.push(b - 2, b - 1, b)
      }
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}
const waterNear = (L: Level, x: number, z: number) => Math.min(pondDist(L, x, z), distToPolyline(x, z, L.stream) / L.streamWidth)

export function Grass() {
  const data = useMemo(() => {
    const c = new THREE.Color()
    const lawn = LEVELS.map((L) => {
      const r = rng(L.seed * 3), out: Inst[] = []
      for (const [x, z] of scatter(L, L.veg.grass, L.seed, (x, z, rr) => fbm2(x * 0.33 + 5, z * 0.33, 2) > -0.42 + rr() * 0.2 && isFree(L, x, z, 0.08))) {
        const clump = fbm2(x * 0.4 + 9, z * 0.4, 3) * 0.5 + 0.5, dry = fbm2(x * 0.13 + 40, z * 0.13, 2) * 0.5 + 0.5
        // short on the lawns, long and wild at the rims and by the water
        const wild = Math.max(0, radialT(L, x, z) - 0.82) * 1.5 + (waterNear(L, x, z) < 1.8 ? 0.1 : 0)
        const h = 0.085 + clump * 0.13 + wild * 0.8 + r() * 0.06
        c.setHSL(0.2 + (L.veg.hue ?? 0) * 0.6 + clump * 0.035 - dry * 0.035 + r() * 0.02, 0.46 + r() * 0.1 - dry * 0.05, 0.185 + clump * 0.035 + dry * 0.045 + r() * 0.03)
        out.push({ x, y: heightAt(L, x, z) - 0.03, z, ry: r() * Math.PI * 2, s: 0.8 + r() * 0.6, sy: h * 1.25, tilt: (r() - 0.5) * 0.25, color: c.clone() })
      }
      return out
    })
    // reeds and sedge along the water's edge, in stands rather than an even ring
    const reeds: Inst[] = []
    for (const L of LEVELS) {
      const r = rng(L.seed * 7)
      for (const [x, z] of scatter(L, Math.round(L.veg.reeds * 0.4), L.seed + 1, (x, z) => {
        const w = waterNear(L, x, z)
        return w > 0.94 && w < 1.25 && fbm2(x * 0.7 + 3, z * 0.7, 2) > 0 && radialT(L, x, z) < 0.96 && isFree(L, x, z, 0.8) === w >= 1.12 && !groundBlocks.some((b) => (!b.L || b.L === L) && b.fn(x, z))
      })) {
        c.setHSL(0.24 + r() * 0.05, 0.36, 0.29 + r() * 0.08)
        reeds.push({ x, y: heightAt(L, x, z) - 0.05, z, ry: r() * Math.PI * 2, s: 1 + r() * 0.6, sy: 0.65 + r() * 0.7, tilt: (r() - 0.5) * 0.2, color: c.clone() })
      }
    }
    return {
      lawn, reeds, tuft: tuftGeometry(5, 0.12, 0.024, 11), reed: tuftGeometry(7, 0.13, 0.024, 12),
      // ponytail: hard 95 m cut-off (fog has thickened by then); a dithered fade if the edge ever shows
      mat: addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.16, undefined, undefined, 95),
      reedMat: addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.08, undefined, undefined, 95),
    }
  }, [])
  return (
    <group>
      {data.lawn.map((items, i) => <Lawn key={i} items={items} g={data.tuft} mat={data.mat} />)}
      <Field items={data.reeds} g={data.reed} mat={data.reedMat} max={95} />
      <LilyPads />
    </group>
  )
}

const PATCH = 15
/** One island's lawn in square patches, each skipped when out of view. Tufts are stored in random order, so drawing fewer of them thins a patch evenly with distance. */
function Lawn({ items, g, mat }: { items: Inst[]; g: THREE.BufferGeometry; mat: THREE.Material }) {
  const patches = useMemo(() => {
    const cells = new Map<string, Inst[]>()
    for (const it of items) {
      const k = Math.floor(it.x / PATCH) + ',' + Math.floor(it.z / PATCH)
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k)!.push(it)
    }
    return [...cells.values()].map((c) => instanced(c, g, mat))
  }, [items, g, mat])
  useEffect(() => () => patches.forEach((p) => void p.dispose()), [patches])
  useFrame(({ camera }) => {
    for (const p of patches) {
      const d = Math.max(0, camera.position.distanceTo(p.boundingSphere!.center) - p.boundingSphere!.radius)
      p.visible = d < 95 // past the material's cut-off nothing would show
      p.count = Math.ceil(p.instanceMatrix.count * Math.min(1, Math.max(0.12, 1.5 - d / 48)))
    }
  })
  return patches.map((p) => <primitive key={p.uuid} object={p} />)
}

/** lily pads resting on the still ponds, a few with a flower */
function LilyPads() {
  const { items, g, mat } = useMemo(() => {
    const cards = new Cards(), up = new THREE.Vector3(0, 1, 0), green = new THREE.Color('#5f8a45'), r = rng(66)
    for (let i = 0; i < 5; i++) {
      const a = i * 1.35, d = i ? 0.3 + r() * 0.22 : 0, s = 0.26 + r() * 0.16
      cards.card('pad', new THREE.Vector3(Math.cos(a) * d, 0.002 * i, Math.sin(a) * d), s, s, -Math.PI / 2, 0, r() * 6.3, up, green.clone().offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.08))
    }
    for (let i = 0; i < 3; i++) cards.card('sakura', new THREE.Vector3(0.24, 0.05, 0.1), 0.15, 0.13, -0.5, i * 1.05, 0, up, new THREE.Color('#ffeaf2'))
    const items: Inst[] = []
    for (const L of LEVELS) if (L.name !== 'mountain' && L.name !== 'village') {
      const n = Math.round(L.pond.r * 2.2)
      for (let i = 0, k = 0; i < n * 8 && k < n; i++) {
        const a = r() * 6.3, d = L.pond.r * (0.35 + r() * 0.4), x = L.pond.x + Math.cos(a) * d, z = L.pond.z + Math.sin(a) * d
        if (heightAt(L, x, z) > waterY(L) - 0.1 || distToPolyline(x, z, L.stream) < L.streamWidth * 1.3) continue
        items.push({ x, y: waterY(L) + 0.012, z, ry: r() * 6.3, s: 0.8 + r() * 0.5 })
        k++
      }
    }
    return { items, g: cards.geometry(), mat: leafMaterial(0, '0.0', 0) }
  }, [])
  return <Field items={items} g={g} mat={mat} max={110} />
}

// ---------- flowers ----------
export type FlowerKind = 'daisy' | 'spike' | 'iris' | 'poppy'
export const FLOWER_KINDS: FlowerKind[] = ['daisy', 'spike', 'iris', 'poppy']
/** four different plants, petals tinted per instance; stems and leaves stay green through the vertex colour */
export function flowerGeometry(kind: FlowerKind) {
  const pos: number[] = [], col: number[] = []
  const tri = (a: number[], b: number[], c: number[], k: number[]) => (pos.push(...a, ...b, ...c), col.push(...k, ...k, ...k))
  const G = [0.24, 0.42, 0.16], W = [1, 1, 1], D = [0.82, 0.78, 0.86], Y = [1.5, 1.2, 0.35]
  const stem = (x: number, z: number, h: number, tx: number, tz: number) => {
    tri([x - 0.008, 0, z], [x + 0.008, 0, z], [tx, h, tz], G)
    tri([x, 0, z - 0.008], [x, 0, z + 0.008], [tx, h, tz], G)
  }
  const blade = (a: number, len: number, h: number) => {
    const c = Math.cos(a), s = Math.sin(a)
    tri([-s * 0.014, 0, c * 0.014], [s * 0.014, 0, -c * 0.014], [c * len, h, s * len], G)
  }
  const petal = (x: number, y: number, z: number, a: number, L: number, w: number, dy: number, k: number[]) => {
    const c = Math.cos(a), s = Math.sin(a), mx = x + c * L * 0.62, mz = z + s * L * 0.62, my = y + dy * 0.6
    tri([x, y, z], [mx - s * w, my, mz + c * w], [mx + s * w, my, mz - c * w], k)
    tri([mx - s * w, my, mz + c * w], [x + c * L, y + dy, z + s * L], [mx + s * w, my, mz - c * w], k)
  }
  if (kind === 'daisy') {
    for (const [x, z, h, s] of [[0, 0, 0.27, 1], [0.09, 0.05, 0.2, 0.8]]) {
      stem(x * 0.4, z * 0.4, h, x, z)
      for (let i = 0; i < 7; i++) petal(x, h, z, (i / 7) * 6.283, 0.062 * s, 0.017 * s, 0.006, i % 2 ? W : D)
      for (let i = 0; i < 3; i++) tri([x, h + 0.012, z], [x + Math.cos(i * 2.1) * 0.018, h + 0.006, z + Math.sin(i * 2.1) * 0.018], [x + Math.cos(i * 2.1 + 2.1) * 0.018, h + 0.006, z + Math.sin(i * 2.1 + 2.1) * 0.018], Y)
    }
    blade(1, 0.1, 0.08)
    blade(4, 0.1, 0.07)
  } else if (kind === 'spike') {
    for (const [x, z, h] of [[0, 0, 0.42], [0.08, -0.04, 0.33], [-0.06, 0.06, 0.29]]) {
      stem(x * 0.4, z * 0.4, h, x, z)
      for (let i = 0; i < 6; i++) petal(x * (0.7 + i * 0.05), h * (0.52 + i * 0.09), z * (0.7 + i * 0.05), i * 2.4, 0.038 - i * 0.004, 0.02 - i * 0.002, 0.018, i % 2 ? W : D)
    }
    for (const a of [0.5, 2.6, 4.7]) blade(a, 0.09, 0.14)
  } else if (kind === 'iris') {
    stem(0, 0, 0.4, 0, 0)
    for (let i = 0; i < 3; i++) petal(0, 0.4, 0, i * 2.094, 0.085, 0.03, -0.045, W), petal(0, 0.4, 0, i * 2.094 + 1.05, 0.04, 0.022, 0.075, D)
    for (const a of [0.2, 1.7, 3.1, 4.6]) blade(a, 0.1, 0.36)
  } else {
    stem(0, 0, 0.3, 0.02, 0)
    for (let i = 0; i < 5; i++) petal(0.02, 0.29, 0, i * 1.257, 0.07, 0.037, 0.035, i % 2 ? W : D)
    stem(0.02, 0.01, 0.2, 0.09, 0.05)
    for (let i = 0; i < 4; i++) petal(0.09, 0.2, 0.05, i * 1.57, 0.04, 0.02, 0.035, D)
    for (const a of [0.8, 2.9, 5]) blade(a, 0.11, 0.06)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return g
}
/** wildflowers of a level: each patch is mostly one plant */
const flowerCache = new Map<Level, [number, number][]>()
export const flowerSpots = (L: Level) => {
  if (!flowerCache.has(L)) flowerCache.set(L, scatter(L, L.veg.flowers, L.seed + 5, (x, z, rr) => fbm2(x * 0.42 + 2, z * 0.42, 2) > 0.16 + rr() * 0.22 && isFree(L, x, z, 0.4)))
  return flowerCache.get(L)!
}
export const flowerMaterial = () => addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.1, undefined, undefined, 80)

export function Flowers() {
  const { groups, geos, mat } = useMemo(() => {
    const palette = ['#fff6e8', '#f2cf68', '#eaa0b8', '#b3a0dc', '#e8906c', '#a4c8e4']
    const groups: Inst[][] = FLOWER_KINDS.map(() => [])
    for (const L of LEVELS) {
      const r = rng(L.seed * 11), pal = (L.veg.palette ?? palette).map((h) => new THREE.Color(h))
      // drifts: each patch is mostly one plant in one colour
      for (const [x, z] of flowerSpots(L)) {
        const pick = fbm2(x * 0.16 + L.seed, z * 0.16 + 4, 2) * 0.5 + 0.5, stray = r() > 0.82
        const k = stray ? Math.floor(r() * 4) : Math.floor(pick * 9.7) % 4, c = stray ? Math.floor(r() * pal.length) : Math.floor(pick * 23) % pal.length
        groups[waterNear(L, x, z) < 1.6 ? 2 : k].push({ x, y: heightAt(L, x, z) - 0.01, z, ry: r() * 6.3, s: 0.75 + r() * 0.6, color: pal[c] })
      }
    }
    return { groups, geos: FLOWER_KINDS.map(flowerGeometry), mat: flowerMaterial() }
  }, [])
  return <group>{groups.map((it, i) => <Field key={i} items={it} g={geos[i]} mat={mat} max={60} />)}</group>
}

// ---------- trees ----------
const canopyMat = () => leafMaterial(0.06, TREE_WEIGHT, 0.7)

export function Tree({ position, opts, rotation = 0 }: { position: [number, number, number]; opts: TreeOpts; rotation?: number }) {
  const { wood, farWood, canopy, farCanopy, mat } = useMemo(() => ({ ...buildTree(opts), mat: canopyMat() }), [opts])
  return (
    <group position={position} rotation-y={rotation}>
      <LodMesh g={wood} far={farWood} mat={mats().treeWood} />
      <LodMesh g={canopy} far={farCanopy} mat={mat} />
    </group>
  )
}

const PINE: TreeOpts = { species: 'pine', seed: 3, height: 4.3, lean: [1.1, 0.35], spread: 2.0, trunkR: 0.17, limbs: 8, leaf: 0.42, dense: 3, colors: ['#34522f', '#94ad62'], bark: '#80573f' }
const MAPLE: TreeOpts = { species: 'maple', seed: 5, height: 3.9, spread: 2.0, trunkR: 0.14, limbs: 5, leaf: 0.56, dense: 2, fork: 0.26, colors: ['#8c2a20', '#dd6a3a', '#eda050'], bark: '#6a5a4c' }
export const TREE_KINDS: Record<TreeKind, TreeOpts> = {
  pine: PINE,
  pine2: { ...PINE, seed: 8, height: 3.5, spread: 1.8, lean: [-0.8, 0.6], limbs: 7, colors: ['#385636', '#9cb26a'] },
  maple: MAPLE,
  maple2: { ...MAPLE, seed: 14, height: 3.4, lean: [0.3, -0.2], colors: ['#a05426', '#e0a043', '#d8733a'] },
  mapleSmall: { ...MAPLE, seed: 31, height: 2.7, spread: 1.5, trunkR: 0.1, limbs: 4, leaf: 0.48, colors: ['#7f3226', '#c9573f', '#e39a5c'] },
  green: { species: 'broad', seed: 21, height: 5.0, spread: 1.95, trunkR: 0.17, limbs: 5, leaf: 0.66, dense: 3, fork: 0.32, colors: ['#33552f', '#8caa58', '#a9b864'], bark: '#75665a' },
  blossom: { species: 'sakura', seed: 44, height: 4.1, lean: [0.35, 0.2], spread: 2.5, trunkR: 0.17, limbs: 5, leaf: 0.52, dense: 2, fork: 0.28, colors: ['#c97f9a', '#f7d3de', '#fff2f5'], bark: '#54403c' },
  weeping: { species: 'weeping', seed: 52, height: 4.3, lean: [-0.3, 0.2], spread: 2.1, trunkR: 0.2, limbs: 6, leaf: 0.55, dense: 2, fork: 0.4, colors: ['#c4748f', '#f3c3d2', '#fdebf0'], bark: '#54403c' },
  cedar: { species: 'cedar', seed: 61, height: 7.6, spread: 1.5, trunkR: 0.2, colors: ['#23402c', '#668552'], bark: '#6e4a36', roots: 2 },
}
/** a second individual of the commonest kinds, so neighbours never share an outline */
const TWINS: Partial<Record<TreeKind, Partial<TreeOpts>>> = {
  blossom: { seed: 91, height: 4.4, spread: 2.3, colors: ['#d38fa6', '#fbe3ea', '#ffffff'] },
  pine: { seed: 27, limbs: 7 }, cedar: { seed: 75, height: 8.6, spread: 1.4 }, maple: { seed: 77 }, green: { seed: 38, height: 4.6 },
}

let treeCache: ReturnType<typeof makeTrees> | undefined
/** every scattered tree: its shapes and where they stand (built once, also read for the birds' perches) */
export const treeSets = () => (treeCache ??= makeTrees())
function makeTrees() {
    const mat = canopyMat()
    return [...new Set(TREES.map((t) => t.kind))].flatMap((kind) => {
      const all: Inst[] = TREES.filter((t) => t.kind === kind).map((t) => ({ x: t.x, y: t.y ?? heightAt(t.L, t.x, t.z), z: t.z, ry: t.rot ?? 0, s: t.s ?? 1 }))
      const twin = TWINS[kind]
      const make = (o: TreeOpts, items: Inst[]) => ({ ...buildTree(o), items, mat })
      return twin ? [make(TREE_KINDS[kind], all.filter((_, i) => i % 2 === 0)), make({ ...TREE_KINDS[kind], ...twin }, all.filter((_, i) => i % 2 === 1))] : [make(TREE_KINDS[kind], all)]
    })
}

export function Trees() {
  const sets = useMemo(treeSets, [])
  return (
    <group>
      {sets.map((s, i) => (
        <group key={i}>
          <Field items={s.items} g={s.wood} far={s.farWood} mat={mats().treeWood} cast />
          <Field items={s.items} g={s.canopy} far={s.farCanopy} mat={s.mat} cast />
        </group>
      ))}
    </group>
  )
}

// ---------- shrubs: clipped karikomi domes, azaleas in flower, loose wild bushes ----------
function shrubGeometry(tile: Tile, wild: boolean, lo: string, hi: string, seed: number) {
  const cards = new Cards(), r = rng(seed), a0 = new THREE.Color(lo), b0 = new THREE.Color(hi), o = new THREE.Vector3(0, -0.15, 0)
  const n = wild ? 46 : 62
  for (let i = 0; i < n; i++) {
    // even spiral over a flattened dome; wild bushes break the outline with uneven shoots
    const y = 1 - (i + 0.5) / n, a = i * 2.39996, lobe = wild ? 0.62 + 0.55 * noise3(Math.cos(a) * 1.4 + seed, y * 2, Math.sin(a) * 1.4) + r() * 0.12 : 0.9 + r() * 0.1
    const q = Math.sqrt(1 - y * y), p = new THREE.Vector3(Math.cos(a) * q * lobe, y * (wild ? 0.95 : 0.72) * lobe + 0.06, Math.sin(a) * q * lobe)
    const nrm = p.clone().sub(o).normalize(), s = (wild ? 0.66 : 0.6) * (0.8 + r() * 0.4)
    const c = a0.clone().lerp(b0, Math.min(1, Math.max(0, y * 0.75 + (r() - 0.35) * 0.4)))
    cards.card(tile, p.multiplyScalar(0.86), s, s, -Math.asin(Math.max(-1, Math.min(1, nrm.y))) + (r() - 0.5) * (wild ? 1.6 : 0.7), Math.atan2(nrm.x, nrm.z) + (r() - 0.5) * 0.6, r() * 6.3, nrm, c, c, r() < 0.5)
  }
  return cards.geometry()
}
export function Shrubs() {
  const { sets, mat } = useMemo(() => {
    const r = rng(2), groups: Inst[][] = [[], [], []]
    SHRUBS.forEach(([L, x, z, s], i) => {
      const k = i % 5 === 1 || i % 5 === 3 ? 1 : i % 5 === 4 ? 2 : 0, tone = 0.88 + r() * 0.24
      groups[k].push({ x, y: heightAt(L, x, z) - 0.04, z, s: s * 1.12, sy: s * (0.95 + r() * 0.3), ry: r() * 6, color: new THREE.Color(tone, tone * (0.97 + r() * 0.06), tone * 0.96) })
    })
    const geos = [shrubGeometry('broad', false, '#2b4a2a', '#7d9c50', 5), shrubGeometry('azalea', false, '#93506a', '#efb4c6', 6), shrubGeometry('broad', true, '#304d2c', '#93aa5c', 7)]
    return { sets: groups.map((items, i) => ({ items, g: geos[i], far: thin(geos[i], 0.34, 1.6) })), mat: leafMaterial(0.03, 'max(position.y, 0.0)', 0.8) }
  }, [])
  return <group>{sets.map((s, i) => <Field key={i} items={s.items} g={s.g} far={s.far} mat={mat} cast swap={30} />)}</group>
}

// ---------- bamboo grove ----------
const BAMBOO_H = 6
/** a culm that swells at its nodes and nods at the tip, carrying leaf sprays on fine side branches */
function bambooGeometry(seed: number) {
  const r = rng(seed), H = BAMBOO_H, cards = new Cards()
  const lean = (y: number) => Math.pow(y / H, 3) * 0.75
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []
  const young = new THREE.Color('#93a653'), old = new THREE.Color('#71904a'), node = new THREE.Color('#c3c69a'), c = new THREE.Color()
  const N = 11
  for (let i = 0; i <= N; i++)
    for (const [dy, k] of [[-0.03, 1], [0.0, 1.22], [0.05, 1]]) {
      const y = Math.min(H, Math.max(0, (i / N) * H + dy)), rad = (0.062 - 0.045 * (y / H)) * k
      c.copy(old).lerp(young, y / H).lerp(node, k > 1 ? 0.6 : 0)
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2
        pos.push(Math.cos(a) * rad + lean(y), y, Math.sin(a) * rad)
        nor.push(Math.cos(a), 0, Math.sin(a))
        col.push(c.r, c.g, c.b)
      }
    }
  const rows = (N + 1) * 3
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < 6; j++) { const a = i * 6 + j, b = i * 6 + ((j + 1) % 6); idx.push(a, a + 6, b, b, a + 6, b + 6) }
  const culm = new THREE.BufferGeometry()
  culm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  culm.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  culm.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  culm.setIndex(idx)
  // from afar: a three-sided pole of seven rings
  const pole = new THREE.BufferGeometry(), far: number[] = []
  for (let i = 0; i + 5 < rows; i += 5) for (let j = 0; j < 6; j += 2) { const a = i * 6 + j, b = i * 6 + ((j + 2) % 6); far.push(a, a + 30, b, b, a + 30, b + 30) }
  for (const k of ['position', 'normal', 'color']) pole.setAttribute(k, culm.attributes[k])
  pole.setIndex(far)
  const lo = new THREE.Color('#4d6f34'), hi = new THREE.Color('#a9bd62')
  for (let i = 0; i < 24; i++) {
    const t = 0.36 + (i / 24) * 0.66, y = H * Math.min(1, t), a = i * 2.4 + r(), d = 0.24 + r() * 0.22, s = 0.62 + r() * 0.34
    const p = new THREE.Vector3(Math.cos(a) * d + lean(y), y - 0.12, Math.sin(a) * d)
    const top = lo.clone().lerp(hi, Math.min(1, t * 0.8 + (r() - 0.5) * 0.5))
    cards.card('bamboo', p, s, s, (r() - 0.5) * 0.7, a + (r() - 0.5) * 1.5, (r() - 0.5) * 0.5, new THREE.Vector3(Math.cos(a), 0.9, Math.sin(a)).normalize(), top, top, r() < 0.5)
  }
  return { culm, pole, leaves: cards.geometry() }
}

export function Bamboo() {
  const { sets, culmMat, leafMat } = useMemo(() => {
    const r = rng(17), groups: Inst[][] = [[], []]
    for (const [L, cx, cz, rad, n] of GROVES)
      for (let i = 0; i < n; i++) {
        const a = r() * 6.28, d = Math.sqrt(r()) * rad
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
        if (L.paths.some((p) => distToPolyline(x, z, p.pts) < p.w * 1.15) || radialT(L, x, z) > 0.965) continue
        const [b0, b1] = L.veg.bamboo ?? [0.75, 0.4], s = b0 + r() * b1, tone = 0.85 + r() * 0.3
        // culms lean out of the clump toward the light
        groups[i % 2].push({ x, y: heightAt(L, x, z) - 0.05, z, ry: -a + (r() - 0.5) * 1.2, s: 0.8 + r() * 0.35, sy: s, tilt: (r() - 0.5) * 0.1, color: new THREE.Color(tone, tone, tone) })
      }
    const w = 'max(position.y,0.0) * max(position.y,0.0)'
    return {
      sets: groups.map((items, i) => {
        const { culm, pole, leaves } = bambooGeometry(6 + i * 5)
        return { items, culm, pole, leaves, far: thin(leaves, 0.5, 1.4) }
      }),
      culmMat: addWind(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.012, w, 0), leafMat: leafMaterial(0.012, w, 1.2),
    }
  }, [])
  return (
    <group>
      {sets.map((s, i) => (
        <group key={i}>
          <Field items={s.items} g={s.culm} far={s.pole} mat={culmMat} cast />
          <Field items={s.items} g={s.leaves} far={s.far} mat={leafMat} cast />
        </group>
      ))}
    </group>
  )
}

// ---------- ferns & moss cushions (shade and damp: rock feet, tree roots, water edges) ----------
function fernGeometry() {
  const cards = new Cards(), r = rng(14), lo = new THREE.Color('#39552c'), hi = new THREE.Color('#84a050')
  for (let f = 0; f < 8; f++) {
    // each frond arches up out of the crown, then nods
    const a = (f / 8) * Math.PI * 2 + r() * 0.4, len = 0.4 + r() * 0.16, lift = 0.9 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a)
    cards.strip('fern', [1, 0.66, 0.33, 0].map((v) => {
      const t = 1 - v
      return { c: new THREE.Vector3(ca * t * len, Math.sin(t * 2.2) * 0.27 * lift - t * t * 0.08, sa * t * len), h: new THREE.Vector3(-sa * 0.12, 0.02, ca * 0.12), n: new THREE.Vector3(ca * 0.4, 1, sa * 0.4).normalize(), v, col: lo.clone().lerp(hi, t) }
    }))
  }
  return cards.geometry()
}

export function Undergrowth() {
  const { ferns, moss, fernGeo, mossGeo, fernMat, mossMat } = useMemo(() => {
    const ferns: Inst[] = [], moss: Inst[] = []
    const c = new THREE.Color()
    const r = rng(404)
    const fern = (L: Level, x: number, z: number, s: number) => {
      if (!isFree(L, x, z, 0.15)) return
      const k = 0.82 + r() * 0.3
      c.setRGB(k * (0.94 + r() * 0.1), k, k * 0.95)
      ferns.push({ x, y: heightAt(L, x, z) - 0.02, z, ry: r() * 6.3, s: s * (0.85 + r() * 0.5), tilt: (r() - 0.5) * 0.25, color: c.clone() })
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
    for (const t of TREES) for (let k = 0; k < 4 && t.y === undefined; k++) {
      const a = r() * 6.3, d = 0.6 + r() * 0.9
      if (k < 1) fern(t.L, t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 1)
      else cushion(t.L, t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 0.4)
    }
    // the hidden garden is the damp level: ferns and moss gather along its water
    for (const L of LEVELS) {
      const damp = L.veg.damp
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
      fernMat: leafMaterial(0.07, 'max(position.y, 0.0) * 2.0 + length(position.xz) * 0.6', 1.1),
      mossMat: new THREE.MeshLambertMaterial({ color: '#ffffff' }),
    }
  }, [])
  return (
    <group>
      <Field items={ferns} g={fernGeo} mat={fernMat} max={60} />
      <Field items={moss} g={mossGeo} mat={mossMat} max={60} />
    </group>
  )
}
