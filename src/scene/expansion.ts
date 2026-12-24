// World Expansion:
//   1. The Great Tree Village (east) — 5 colossal ancient trees with multi-tier treehouses, circular
//      drum dwellings, spiral trunk stairs, two levels of aerial suspension bridges, and a mossy ground village.
//   2. The Great Mountain River Village (north-west) — the largest island: sculpted mountain amphitheater,
//      huge main waterfall + 2 flanking cascades + rim outflow, central village river, 4 varied bridges,
//      organic riverside homes with accessible front yards on both banks, a 3-tier pagoda, and sakura/pine forests.
import * as THREE from 'three'
import { mergeGeometries, rockGeometry, smooth, taperedTube } from '../lib/geometry'
import { noise3, rng } from '../lib/noise'
import { addWind } from '../lib/wind'
import { mats, TREE_WEIGHT } from './materials'
import { greatTree, groundBlocks, gtl, heightAt, mnl, mountain, type Level, type V2 } from './world'
import {
  BOX, CONE, CYL, bench, bridge, fence, gableRoof, gate, hipRoof, inBox, kasuga, Kit, koshi, noren, okiDoro, tsukubai, well,
} from './village'
import { azumaya, cottage, hangLantern, paved, roofOver, shachi, shoji, site, stepStone } from './districts'
import type { TreeKind } from './placements'

type Mat = THREE.Material

// =================================================================================================
// ISLAND 1 — THE GREAT TREE VILLAGE
// =================================================================================================
interface GiantTreeSpec {
  x: number; z: number
  trunkR: number
  height: number
  lean: [number, number]
  seed: number
  branches: number
  spread: number
  colors: [string, string]
}

/** 5 organically arranged colossal ancient trees (varying height, girth, lean, and foliage tone). */
const ANCIENT_TREES: GiantTreeSpec[] = [
  { x: 0.0, z: -2.2, trunkR: 1.95, height: 14.8, lean: [0.4, -0.3], seed: 211, branches: 8, spread: 7.4, colors: ['#275232', '#95c96e'] }, // Elder Heart Tree (hint of sunlit sage)
  { x: -8.6, z: -1.6, trunkR: 1.48, height: 12.2, lean: [0.7, 0.25], seed: 223, branches: 7, spread: 6.2, colors: ['#22492e', '#659e4c'] }, // West Watch Tree
  { x: 8.2, z: 4.8, trunkR: 1.56, height: 12.9, lean: [-0.5, -0.3], seed: 227, branches: 7, spread: 6.5, colors: ['#2a5233', '#7ab052'] }, // South-East Canopy Tree
  { x: 7.6, z: -7.4, trunkR: 1.38, height: 11.4, lean: [-0.4, 0.5], seed: 229, branches: 6, spread: 5.8, colors: ['#3b5e2e', '#c9a646'] }, // North-East Golden Tree
  { x: -6.4, z: 7.6, trunkR: 1.42, height: 11.0, lean: [0.4, -0.55], seed: 233, branches: 6, spread: 5.8, colors: ['#2c5936', '#e69ab6'] }, // South-West Blossom-Crown Tree
]

/** Build merged wood + wind-swaying canopy geometry for all 5 colossal trees (only 2 draw calls total!). */
function buildAncientTrees() {
  const woodParts: THREE.BufferGeometry[] = []
  const canopyParts: THREE.BufferGeometry[] = []
  const v = new THREE.Vector3(), c = new THREE.Color()

  for (const t of ANCIENT_TREES) {
    const r = rng(t.seed)
    const [wx, wz] = gtl(t.x, t.z)
    const gy = heightAt(greatTree, wx, wz) - 0.15
    const base = new THREE.Vector3(wx, gy, wz)

    // Sculpted curved main trunk
    const trunkPts: THREE.Vector3[] = []
    for (let i = 0; i <= 7; i++) {
      const k = i / 7
      trunkPts.push(new THREE.Vector3(
        base.x + t.lean[0] * k * k + Math.sin(k * 4.5 + t.seed) * 0.28,
        base.y + k * t.height,
        base.z + t.lean[1] * k * k + Math.cos(k * 3.8 + t.seed) * 0.25,
      ))
    }
    const trunkCurve = new THREE.CatmullRomCurve3(trunkPts)
    woodParts.push(taperedTube(trunkCurve, 22, 12, t.trunkR * 1.15, t.trunkR * 0.42))

    // Massive buttress ridges hugging the lower trunk
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r() * 0.4
      const pts = [
        new THREE.Vector3(base.x + Math.cos(a) * t.trunkR * 0.65, base.y + t.height * 0.34, base.z + Math.sin(a) * t.trunkR * 0.65),
        new THREE.Vector3(base.x + Math.cos(a) * t.trunkR * 1.18, base.y + 1.6 + r() * 0.8, base.z + Math.sin(a) * t.trunkR * 1.18),
        new THREE.Vector3(base.x + Math.cos(a) * t.trunkR * 2.15, base.y + 0.35, base.z + Math.sin(a) * t.trunkR * 2.15),
        new THREE.Vector3(base.x + Math.cos(a) * t.trunkR * 3.1, base.y - 0.35, base.z + Math.sin(a) * t.trunkR * 3.1),
      ]
      woodParts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 12, 7, t.trunkR * 0.38, 0.16))
    }

    // Spreading surface roots gripping across the mossy ground
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.5 + r() * 0.4
      const len = t.trunkR * (2.6 + r() * 1.4)
      const pts = [
        new THREE.Vector3(base.x + Math.cos(a) * t.trunkR * 0.9, base.y + 0.7, base.z + Math.sin(a) * t.trunkR * 0.9),
        new THREE.Vector3(base.x + Math.cos(a) * len * 0.55, base.y + 0.25 + r() * 0.25, base.z + Math.sin(a) * len * 0.55),
        new THREE.Vector3(base.x + Math.cos(a) * len, base.y - 0.3, base.z + Math.sin(a) * len),
      ]
      woodParts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 10, 6, t.trunkR * 0.28, 0.08))
    }

    // Architectural primary branches + secondary sub-branches + wide layered canopy puffs
    const ends: THREE.Vector3[] = [trunkCurve.getPointAt(1.0).add(new THREE.Vector3(0, 0.5, 0))]
    for (let i = 0; i < t.branches; i++) {
      const tk = 0.52 + (i / t.branches) * 0.44
      const start = trunkCurve.getPointAt(Math.min(0.96, tk))
      const a = i * 2.399 + r() * 0.45
      const len = t.spread * (0.72 + r() * 0.42) * (1.18 - tk * 0.32)
      const rise = 0.65 + r() * 2.1
      const mid = start.clone().add(new THREE.Vector3(Math.cos(a) * len * 0.52, rise * 0.45, Math.sin(a) * len * 0.52))
      const end = start.clone().add(new THREE.Vector3(Math.cos(a) * len, rise, Math.sin(a) * len))
      woodParts.push(taperedTube(new THREE.CatmullRomCurve3([start, mid, end]), 14, 7, t.trunkR * 0.34, t.trunkR * 0.1))
      ends.push(end)

      // secondary forked sub-branch for rich silhouette
      const a2 = a + (r() < 0.5 ? 0.55 : -0.55)
      const subEnd = mid.clone().add(new THREE.Vector3(Math.cos(a2) * len * 0.48, 0.8 + r() * 1.1, Math.sin(a2) * len * 0.48))
      woodParts.push(taperedTube(new THREE.CatmullRomCurve3([mid, subEnd]), 8, 5, t.trunkR * 0.18, 0.1))
      ends.push(subEnd)
    }

    const lo = new THREE.Color(t.colors[0]), hi = new THREE.Color(t.colors[1])
    ends.forEach((end, ei) => {
      const n = ei === 0 ? 7 : 4
      for (let k = 0; k < n; k++) {
        const g = new THREE.IcosahedronGeometry(1, 2)
        const p = g.attributes.position as THREE.BufferAttribute
        const sz = (ei === 0 ? 2.6 : 1.75) * (0.72 + r() * 0.5)
        const off = new THREE.Vector3((r() - 0.5) * 3.1, (r() - 0.25) * 1.2, (r() - 0.5) * 3.1)
        const cols = new Float32Array(p.count * 3)
        const tint = (r() - 0.5) * 0.14
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i)
          const bump = 1 + Math.sin(v.x * 4 + k) * Math.sin(v.y * 4) * Math.sin(v.z * 4) * 0.14
          const fleck = (noise3(v.x * 3.2 + k, v.y * 3.2, v.z * 3.2) - 0.5) * 0.38
          const shade = THREE.MathUtils.clamp(v.y * 0.5 + 0.5 + tint + fleck, 0, 1)
          c.copy(lo).lerp(hi, shade)
          c.toArray(cols, i * 3)
          p.setXYZ(i, end.x + off.x + v.x * sz * bump, end.y + off.y + v.y * sz * bump * 0.56, end.z + off.z + v.z * sz * bump)
        }
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
        canopyParts.push(smooth(g))
      }
    })
  }

  return {
    wood: mergeGeometries(woodParts)!,
    canopy: mergeGeometries(canopyParts)!,
    canopyMat: addWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), 0.045, TREE_WEIGHT, 1.8),
  }
}

let ancientCache: ReturnType<typeof buildAncientTrees> | undefined
export const getAncientTrees = () => (ancientCache ??= buildAncientTrees())

/** Elevated wooden observation/junction platform braced beneath against a giant tree trunk. */
function treeDeck(k: Kit, x: number, y: number, z: number, r: number, sides = 8, railGapAngles: number[] = []) {
  const M = mats()
  k.push(x, y, z)
  // deck slab
  k.add(M.woodWarm, CYL, 0, -0.09, 0, 0, r, 0.18, r)
  k.add(M.woodDark, CYL, 0, -0.22, 0, 0, r + 0.06, 0.1, r + 0.06)
  // angled support struts underneath
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    k.add(M.woodDark, BOX, Math.cos(a) * r * 0.6, -1.05, Math.sin(a) * r * 0.6, -a, 0.14, 2.2, 0.14, 0, 0.42)
  }
  // wooden railing posts + rope/timber bars (leaving openings where bridges/stairs meet)
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2
    const a1 = ((i + 1) / sides) * Math.PI * 2
    const amid = (a0 + a1) * 0.5
    const x0 = Math.cos(a0) * (r - 0.12), z0 = Math.sin(a0) * (r - 0.12)
    const x1 = Math.cos(a1) * (r - 0.12), z1 = Math.sin(a1) * (r - 0.12)
    const skip = railGapAngles.some((g) => Math.abs(Math.atan2(Math.sin(amid - g), Math.cos(amid - g))) < 0.52)
    k.box(M.woodDark, x0, 0, z0, 0.1, 0.95, 0.1)
    if (!skip) {
      k.bar(M.rope, x0, z0, x1, z1, 0.85, 0.025)
      k.bar(M.woodAged, x0, z0, x1, z1, 0.45, 0.022)
      k.solidSeg(x0, z0, x1, z1, 0.08, -0.2, 1.0)
    }
    if (i % 2 === 0 && !skip) hangLantern(k, x0 * 1.06, 0.68, z0 * 1.06)
  }
  // walkable disk surface
  const [wx, wz] = k.w(0, 0), oy = k.oy
  k.surfs.push({ kind: 'treeDeck', test: (px, pz) => (Math.hypot(px - wx, pz - wz) <= r - 0.05 ? oy : null) })
  k.pop()
}

/** Circular/octagonal elevated drum house wrapping smoothly on a tree platform or branch. */
function roundTreehouse(k: Kit, x: number, y: number, z: number, rad = 1.65, wallH = 2.05) {
  const M = mats()
  k.push(x, y, z)
  // balcony ring deck
  k.add(M.woodWarm, CYL, 0, -0.08, 0, 0, rad + 0.55, 0.16, rad + 0.55)
  k.add(M.woodDark, CYL, 0, -0.22, 0, 0, rad + 0.6, 0.12, rad + 0.6)
  // drum wall + vertical timber ribs + glowing shoji bands
  k.add(M.plaster, CYL, 0, wallH * 0.5, 0, 0, rad, wallH, rad)
  k.add(M.woodWarm, CYL, 0, 0.34, 0, 0, rad + 0.03, 0.68, rad + 0.03)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.box(M.woodDark, Math.cos(a) * rad, 0, Math.sin(a) * rad, 0.12, wallH, 0.12, -a)
    if (i % 2 === 0) {
      k.push(Math.cos(a + Math.PI / 8) * (rad + 0.03), 0.72, Math.sin(a + Math.PI / 8) * (rad + 0.03), -(a + Math.PI / 8) + Math.PI / 2)
      shoji(k, 0, 0, 0.82, 1.05, 0)
      k.pop()
    }
  }
  // sloping conical-hex roof + gilded finial
  k.add(M.roof, CONE, 0, wallH + 0.95, 0, 0, rad + 1.15, 2.05, rad + 1.15)
  k.add(M.roofEdge, CYL, 0, wallH + 0.0, 0, 0, rad + 1.15, 0.12, rad + 1.15)
  k.ball(M.gold, 0, wallH + 2.02, 0, 0.11)
  // balcony lanterns + timber braces
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    hangLantern(k, Math.cos(a) * (rad + 0.85), wallH - 0.55, Math.sin(a) * (rad + 0.85))
    k.add(M.woodDark, BOX, Math.cos(a) * rad * 0.75, -0.9, Math.sin(a) * rad * 0.75, -a, 0.14, 1.9, 0.14, 0, 0.45)
  }
  k.solidCirc(0, 0, rad + 0.08, -0.2, wallH + 1.4, true)
  const [wx, wz] = k.w(0, 0), oy = k.oy
  k.surfs.push({ kind: 'treehouse', test: (px, pz) => (Math.hypot(px - wx, pz - wz) <= rad + 0.5 ? oy : null) })
  k.pop()
}

/** Traditional rectangular Japanese treehouse cabin perched on a cantilevered branch platform. */
function cabinTreehouse(k: Kit, x: number, y: number, z: number, ry: number, w = 3.2, d = 2.4, wallH = 2.1, thatch = false) {
  const M = mats()
  k.push(x, y, z, ry)
  // cantilevered platform deck + veranda
  k.box(M.woodWarm, 0, -0.14, 0.25, w + 0.9, 0.14, d + 1.2)
  k.box(M.woodDark, 0, -0.28, 0.25, w + 1.0, 0.14, d + 1.3)
  for (const sx of [-1, 1]) {
    k.add(M.woodDark, BOX, sx * (w * 0.42), -0.95, 0.1, 0, 0.15, 1.8, 0.15, 0.35)
    k.box(M.woodDark, sx * (w / 2 + 0.36), 0, d / 2 + 0.72, 0.09, 0.95, 0.09)
  }
  k.bar(M.rope, -w / 2 - 0.36, d / 2 + 0.72, w / 2 + 0.36, d / 2 + 0.72, 0.85, 0.025)
  // cabin walls, corner posts, glowing shoji front, koshi side windows
  k.box(M.woodAged, 0, 0, -0.1, w, wallH, d)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.woodDark, sx * (w / 2), 0, -0.1 + sz * (d / 2), 0.15, wallH, 0.15)
  shoji(k, -0.65, 0.06, 0.95, 1.65, d / 2 - 0.06)
  shoji(k, 0.65, 0.06, 0.95, 1.65, d / 2 - 0.06)
  for (const s of [-1, 1]) {
    k.push(s * (w / 2 + 0.02), 0.08, -0.1, s * Math.PI / 2)
    koshi(k, 0, 0.78, 0.9, 0.72, 0.02)
    k.pop()
  }
  // sloping Japanese roof + warm lantern
  if (thatch) gableRoof(k, M.thatch, 0, wallH, -0.1, w + 0.3, d + 0.3, 1.45, 0.65, 0.45, M.woodAged)
  else roofOver(k, w / 2 + 0.68, d / 2 + 0.68, 1.25, wallH, -0.1, M.roof, true, 0.22)
  hangLantern(k, w / 2 + 0.3, wallH - 0.4, d / 2 + 0.75)
  hangLantern(k, -w / 2 - 0.3, wallH - 0.4, d / 2 + 0.75)
  k.solidBox(0, -0.1, w / 2 + 0.08, d / 2 + 0.08, -0.2, wallH + 0.4)
  k.flat('treehouse', 0, d / 2 + 0.35, w / 2 + 0.42, 0.55, 0)
  k.pop()
}

/** Walkable aerial suspension bridge between any two 3D points (x, y, z) inside the current Kit frame. */
function aerialBridge(k: Kit, a: [number, number, number], b: [number, number, number], hw = 0.62, sag = -0.35) {
  const M = mats()
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz)
  k.push((a[0] + b[0]) * 0.5, 0, (a[2] + b[2]) * 0.5, -Math.atan2(dz, dx)) // local +x along bridge
  const X = (t: number) => t * len - len * 0.5
  const Y = (t: number) => a[1] + (b[1] - a[1]) * t + sag * Math.sin(Math.PI * t)
  const slope = (t: number) => Math.atan2(Y(Math.min(1, t + 0.02)) - Y(Math.max(0, t - 0.02)), 0.04 * len)
  const N = Math.max(8, Math.round(len / 0.32))
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N
    k.box(i % 4 === 0 ? M.woodDark : M.woodWarm, X(t), Y(t) - 0.06, 0, len / N - 0.03, 0.06, hw * 2, 0, 0, slope(t))
  }
  const tube = (mat: Mat, f: (t: number) => [number, number, number], r: number) =>
    k.add(mat, taperedTube(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => new THREE.Vector3(...f(i / 14)))), 24, 5, r, r), 0, 0, 0)
  for (const s of [-1, 1]) {
    tube(M.rope, (t) => [X(t), Y(t) - 0.08, s * (hw - 0.08)], 0.03)
    tube(M.rope, (t) => [X(t), Y(t) + 0.88 + 0.08 * Math.sin(Math.PI * t), s * hw], 0.026)
    tube(M.rope, (t) => [X(t), Y(t) + 0.45, s * hw], 0.015)
    for (let d = 0.7; d < len - 0.4; d += 0.85) {
      const t = d / len
      k.cyl(M.rope, X(t), Y(t) - 0.05, s * hw, 0.012, 0.94 + 0.08 * Math.sin(Math.PI * t))
    }
    k.solidSeg(X(0), s * hw, X(1), s * hw, 0.06, Math.min(a[1], b[1]) + sag - 0.5, Math.max(a[1], b[1]) + 1.4)
  }
  // lanterns at both bridge heads
  for (const e of [0.05, 0.95]) {
    k.box(M.woodDark, X(e), Y(e) - 0.05, hw, 0.1, 1.5, 0.1)
    k.box(M.woodDark, X(e), Y(e) - 0.05, -hw, 0.1, 1.5, 0.1)
    hangLantern(k, X(e), Y(e) + 1.05, hw + 0.12)
  }
  const ux = dx / len, uz = dz / len
  const [ax, az] = k.w(X(0), 0)
  k.surfs.push({
    kind: 'bridge',
    test: (px, pz) => {
      const t = ((px - ax) * ux + (pz - az) * uz) / len
      const v = -(px - ax) * uz + (pz - az) * ux
      return t >= -0.04 && t <= 1.04 && Math.abs(v) <= hw + 0.05 ? k.oy + Y(Math.max(0, Math.min(1, t))) : null
    },
  })
  k.pop()
}

/** Walkable spiral wooden staircase wrapping around an ancient tree trunk from `y0` up to `y1`. */
function spiralStairs(k: Kit, cx: number, cz: number, rIn: number, rOut: number, y0: number, y1: number, a0: number, aSpan: number) {
  const M = mats()
  const steps = Math.max(10, Math.round(Math.abs(y1 - y0) / 0.22))
  const rMid = (rIn + rOut) * 0.5
  const [wcx, wcz] = k.w(cx, cz), oy = k.oy
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1)
    const a = a0 + t * aSpan
    const y = y0 + t * (y1 - y0)
    const x = cx + Math.cos(a) * rMid
    const z = cz + Math.sin(a) * rMid
    k.box(M.woodWarm, x, y - 0.08, z, rOut - rIn, 0.09, 0.42, -a)
    if (i % 2 === 0) {
      const rx = cx + Math.cos(a) * rOut, rz = cz + Math.sin(a) * rOut
      k.box(M.woodDark, rx, y - 0.4, rz, 0.08, 1.35, 0.08)
    }
    if (i > 0) {
      const pa = a0 + ((i - 1) / (steps - 1)) * aSpan
      const py = y0 + ((i - 1) / (steps - 1)) * (y1 - y0)
      k.bar(M.rope, cx + Math.cos(pa) * rOut, cz + Math.sin(pa) * rOut, cx + Math.cos(a) * rOut, cz + Math.sin(a) * rOut, (py + y) * 0.5 + 0.85, 0.025)
    }
  }
  // single clean spiral ramp surface query
  const sign = Math.sign(aSpan)
  const absSpan = Math.abs(aSpan)
  k.surfs.push({
    kind: 'stairs',
    test: (px, pz) => {
      const dx = px - wcx, dz = pz - wcz, rad = Math.hypot(dx, dz)
      if (rad < rIn - 0.1 || rad > rOut + 0.15) return null
      let da = (Math.atan2(dz, dx) - a0) * sign
      while (da < -0.15) da += Math.PI * 2
      if (da < -0.06 || da > absSpan + 0.08) return null
      const t = Math.max(0, Math.min(1, da / absSpan))
      return oy + y0 + t * (y1 - y0)
    },
  })
}

function greatTreeBuild() {
  const k = new Kit(greatTree), M = mats()
  k.at(greatTree.cx, 0, greatTree.cz)

  // Add trunk collisions & keep grass off massive root bases
  for (const t of ANCIENT_TREES) {
    const gy = k.gy(t.x, t.z)
    k.solidCirc(t.x, t.z, t.trunkR * 1.15, gy - 0.5, gy + t.height, true)
    k.clearBox(t.x, t.z, t.trunkR * 1.85, t.trunkR * 1.85)
  }

  // ---- Tier 1 & Tier 2 elevated decks, circular drum houses, and rectangular treehouse cabins
  const T = ANCIENT_TREES
  const g0 = k.gy(T[0].x, T[0].z)
  const g1 = k.gy(T[1].x, T[1].z)
  const g2 = k.gy(T[2].x, T[2].z)
  const g3 = k.gy(T[3].x, T[3].z)
  const g4 = k.gy(T[4].x, T[4].z)

  // Elder Heart Tree (center): grand lower platform (y+3.8), upper platform (y+6.8), circular drum house + crown lookout!
  treeDeck(k, 0.0, g0 + 3.8, -2.2, 4.1, 10, [-2.9, -0.4, 1.0, 2.2])
  cabinTreehouse(k, 0.0, g0 + 3.88, -6.1, 0, 3.2, 2.2, 2.1, false)
  treeDeck(k, 0.0, g0 + 6.9, -2.2, 3.7, 10, [-2.8, -0.5, 1.05])
  roundTreehouse(k, 0.0, g0 + 6.98, -2.2, 2.35, 2.15)
  // Spiral climb from ground up to Tier 1 and continuing to Tier 2 around Elder Tree!
  spiralStairs(k, 0.0, -2.2, 2.15, 3.25, g0 + 0.1, g0 + 3.8, 1.4, Math.PI * 1.25)
  spiralStairs(k, 0.0, -2.2, 2.1, 3.15, g0 + 3.8, g0 + 6.9, 2.9, Math.PI * 1.1)

  // West Watch Tree: deck + rectangular thatch cabin + upper watch tower deck + spiral stairs from ground!
  treeDeck(k, T[1].x, g1 + 3.6, T[1].z, 3.4, 8, [0.0, 1.35])
  cabinTreehouse(k, T[1].x - 3.3, g1 + 3.68, T[1].z, Math.PI / 2, 2.8, 2.1, 2.0, true)
  roundTreehouse(k, T[1].x, g1 + 6.7, T[1].z, 1.9, 1.95)
  spiralStairs(k, T[1].x, T[1].z, 1.7, 2.7, g1 + 0.1, g1 + 3.6, -2.1, Math.PI * 1.1)

  // South-East Canopy Tree: wide deck + cozy elevated house + upper circular dwelling
  treeDeck(k, T[2].x, g2 + 3.9, T[2].z, 3.5, 8, [-2.1, -1.6, 2.8])
  cabinTreehouse(k, T[2].x + 3.3, g2 + 3.98, T[2].z, -Math.PI / 2, 3.0, 2.2, 2.05, false)
  roundTreehouse(k, T[2].x, g2 + 7.1, T[2].z, 1.85, 1.9)

  // North-East Golden Tree: deck + thatched tree cabin
  treeDeck(k, T[3].x, g3 + 4.1, T[3].z, 3.2, 8, [2.5, 1.4])
  cabinTreehouse(k, T[3].x + 2.8, g3 + 4.18, T[3].z - 1.2, -0.7, 2.8, 2.0, 1.95, true)

  // South-West Blossom-Crown Tree: deck + circular dwelling overlooking the pond
  treeDeck(k, T[4].x, g4 + 3.4, T[4].z, 3.1, 8, [-1.9, -0.9, -0.1])
  roundTreehouse(k, T[4].x - 2.6, g4 + 3.48, T[4].z + 1.4, 1.65, 1.9)

  // ---- Two-tier Aerial Suspension Bridge Network connecting ALL 5 giant trees!
  // Tier 1 loop
  aerialBridge(k, [T[1].x + 2.9, g1 + 3.6, T[1].z], [-3.8, g0 + 3.8, -2.2], 0.65, -0.35) // West ↔ Elder
  aerialBridge(k, [3.6, g0 + 3.8, -4.1], [T[3].x - 2.4, g3 + 4.1, T[3].z + 1.6], 0.62, -0.32) // Elder ↔ NE
  aerialBridge(k, [T[3].x + 0.3, g3 + 4.1, T[3].z + 3.0], [T[2].x - 0.1, g2 + 3.9, T[2].z - 3.3], 0.62, -0.45) // NE ↔ SE
  aerialBridge(k, [T[2].x - 3.3, g2 + 3.9, T[2].z + 0.8], [T[4].x + 2.8, g4 + 3.4, T[4].z - 0.4], 0.62, -0.5) // SE ↔ SW
  aerialBridge(k, [T[4].x - 0.8, g4 + 3.4, T[4].z - 2.8], [T[1].x + 0.7, g1 + 3.6, T[1].z + 3.1], 0.6, -0.35) // SW ↔ West
  aerialBridge(k, [T[4].x + 1.7, g4 + 3.4, T[4].z - 2.2], [-2.1, g0 + 3.8, 1.2], 0.58, -0.38) // SW ↔ Elder
  // Tier 2 high sky-bridges
  aerialBridge(k, [T[1].x + 1.9, g1 + 6.7, T[1].z - 0.2], [-3.4, g0 + 6.9, -2.2], 0.56, -0.48) // West T2 ↔ Elder T2
  aerialBridge(k, [2.8, g0 + 6.9, 0.2], [T[2].x - 1.5, g2 + 7.1, T[2].z - 1.3], 0.56, -0.58) // Elder T2 ↔ SE T2

  // ---- Ground-level forest settlement: cozy cabins, pond footbridge, gardens, benches, lanterns
  const groundHouses: [number, number, number, Parameters<typeof cottage>[1]][] = [
    [-11.2, -9.2, 0.5, { W: 3.4, D: 2.6, H: 2.0, p: 0.3, wall: M.woodWarm, roof: 'thatch', door: 'doma', cloth: M.clothGreen }],
    [11.4, -2.2, -1.7, { W: 3.6, D: 2.7, H: 2.1, p: 0.34, wall: M.plaster, band: M.woodAged, roof: 'hip', door: 'koshi', cloth: M.clothOchre }],
    [2.6, 11.4, 3.0, { W: 3.4, D: 2.5, H: 2.0, p: 0.32, wall: M.earthWall, roof: 'board', door: 'koshi', cloth: M.cloth }],
  ]
  for (const [x, z, ry, o] of groundHouses) {
    site(k, x, z, ry, o.W / 2 + 0.2, o.D / 2 + 0.2)
    cottage(k, o)
    k.pop()
  }
  bridge(k, { kind: 'foot', a: gtl(-0.4, 3.2), b: gtl(3.2, 7.2), arch: 0.25, hw: 0.55, L: greatTree })
  azumaya(k, -1.2, 10.2, 0.3, 2.2, 'pavilion')
  well(k, -10.8, 2.8)
  tsukubai(k, 4.4, 3.2, -0.8)
  bench(k, -4.4, 4.2, 0.5, 1.2)
  bench(k, 4.2, -1.8, -0.4, 1.2, true)
  bench(k, -5.8, -4.6, 0.9, 1.1)
  for (const [x, z, s] of [[-11.8, -5.8, 0.8], [-3.2, 0.6, 0.72], [3.6, -1.2, 0.75], [6.4, 2.2, 0.72], [0.4, 7.6, 0.72], [-7.4, 4.2, 0.72], [3.8, -9.2, 0.75]] as const) kasuga(k, x, z, s)
  for (const [x, z] of [[-5.6, 2.0], [5.8, -4.2], [9.2, 1.2], [-2.2, 7.2], [1.4, -7.8]] as const) okiDoro(k, x, z, 0.9)
  fence(k, [[-12.6, -6.8], [-11.0, -4.8], [-8.8, -4.6]], 'bamboo', 901)
  fence(k, [[9.6, -4.8], [10.4, -2.6]], 'wood', 902)
  k.bed(-9.2, -7.2, 0.9, 0.35, 0.5)
  k.bed(9.4, -3.6, 0.8, 0.35, -0.2)
  k.bed(-1.4, 8.6, 1.0, 0.35, 0.1)
  k.bed(4.2, 1.2, 0.8, 0.3, -0.5)

  return k
}

// =================================================================================================
// ISLAND 2 — THE GREAT MOUNTAIN RIVER VILLAGE
// =================================================================================================
/** 3-tier Japanese mountain pagoda perched on the elevated east plateau. */
function pagoda(k: Kit, x: number, z: number) {
  const M = mats()
  const y = k.gy(x, z)
  k.push(x, y, z)
  // stepped stone podium
  k.box(M.stone, 0, -1.2, 0, 5.2, 1.55, 5.2)
  k.box(M.stoneMoss, 0, 0.35, 0, 4.5, 0.25, 4.5)
  let cy = 0.6
  const tiers = [
    { w: 3.1, h: 2.35, rw: 3.1, rh: 1.15 },
    { w: 2.35, h: 1.9, rw: 2.6, rh: 1.05 },
    { w: 1.65, h: 1.6, rw: 2.15, rh: 1.1 },
  ]
  tiers.forEach((tr, ti) => {
    k.box(M.plaster, 0, cy, 0, tr.w, tr.h, tr.w)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.lacquer, sx * (tr.w / 2), cy, sz * (tr.w / 2), 0.16, tr.h, 0.16)
    // red balcony rail ring on upper tiers
    if (ti > 0) {
      for (const s of [-1, 1]) {
        k.box(M.lacquer, 0, cy + 0.55, s * (tr.w / 2 + 0.32), tr.w + 0.72, 0.08, 0.08)
        k.box(M.lacquer, s * (tr.w / 2 + 0.32), cy + 0.55, 0, 0.08, 0.08, tr.w + 0.72)
      }
    }
    // shoji windows on all 4 faces
    for (let f = 0; f < 4; f++) {
      k.push(0, cy + 0.18, tr.w / 2 + 0.02, f * Math.PI / 2)
      shoji(k, 0, 0, tr.w * 0.42, tr.h * 0.62, 0)
      k.pop()
    }
    hipRoof(k, { hw: tr.rw, hd: tr.rw, h: tr.rh, curve: 1.65, lift: 0.36, tile: 0.65 }, 0, cy + tr.h, 0, M.roof, false)
    cy += tr.h + tr.rh * 0.68
  })
  // gilded sōrin spire finial
  k.cyl(M.gold, 0, cy + 0.25, 0, 0.075, 2.3)
  for (let i = 0; i < 6; i++) k.add(M.gold, CYL, 0, cy + 0.8 + i * 0.2, 0, 0, 0.24 - i * 0.02, 0.04, 0.24 - i * 0.02)
  k.ball(M.gold, 0, cy + 2.65, 0, 0.16)
  k.solidBox(0, 0, 2.3, 2.3, -0.5, cy)
  k.clearBox(0, 0, 4.0, 4.0)
  k.pop()
}

/** Climbable straight stone stairway from point A to point B inside the current Kit frame. */
function stoneStair(k: Kit, a: V2, b: V2, hw = 0.85) {
  const M = mats()
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz)
  const ya = k.gy(a[0], a[1]), yb = k.gy(b[0], b[1])
  k.push((a[0] + b[0]) * 0.5, 0, (a[1] + b[1]) * 0.5, -Math.atan2(dz, dx))
  const n = Math.max(8, Math.round(len / 0.42))
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = -len * 0.5 + t * len
    const y = ya + (yb - ya) * t + 0.06
    k.box(i % 3 === 0 ? M.stoneMoss : M.stone, x, y - 0.6, 0, len / n + 0.04, 0.6, hw * 2)
  }
  for (const s of [-1, 1]) {
    k.box(M.stoneMoss, 0, (ya + yb) * 0.5 - 0.35, s * (hw + 0.16), len, 0.85, 0.24, 0, 0, Math.atan2(yb - ya, len))
    k.solidSeg(-len * 0.5, s * (hw + 0.16), len * 0.5, s * (hw + 0.16), 0.12, Math.min(ya, yb) - 1, Math.max(ya, yb) + 1)
  }
  const ux = dx / len, uz = dz / len
  const [ax, az] = k.w(-len * 0.5, 0)
  k.surfs.push({
    kind: 'stairs',
    test: (px, pz) => {
      const t = ((px - ax) * ux + (pz - az) * uz) / len
      const v = -(px - ax) * uz + (pz - az) * ux
      return t >= -0.05 && t <= 1.05 && Math.abs(v) <= hw + 0.05 ? k.oy + ya + (yb - ya) * Math.max(0, Math.min(1, t)) + 0.06 : null
    },
  })
  k.clearBox(0, 0, len * 0.5 + 0.2, hw + 0.4)
  k.pop()
}

/** Grand two-storey wooden mountain inn (ryokan) with timber framing, windows & lattices on ALL 4 sides. */
function ryokanInn(k: Kit, x: number, z: number, ry: number) {
  const M = mats()
  site(k, x, z, ry, 3.6, 2.7)
  const W = 5.8, D = 4.0, fl = 0.55, h1 = 2.55, h2 = 2.25
  k.box(M.stone, 0, -0.9, 0, W + 0.4, 0.9 + fl, D + 0.4)
  // ground floor + dark wainscot band + front porch
  k.box(M.plaster, 0, fl, -0.22, W, h1, D - 0.45)
  k.box(M.charred, 0, fl, -0.22, W + 0.04, 0.72, D - 0.4)
  k.box(M.woodWarm, 0, fl - 0.08, D / 2 - 0.08, W + 0.25, 0.12, 1.05)
  for (let i = -2; i <= 2; i++) k.box(M.woodDark, i * 1.4, fl, D / 2 + 0.36, 0.15, h1, 0.15)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.woodDark, sx * (W / 2), fl, -0.22 + sz * ((D - 0.45) / 2), 0.18, h1, 0.18)
  for (const lx of [-1.7, 0, 1.7]) shoji(k, lx, fl + 0.02, 1.18, 1.98, D / 2 - 0.44)
  // back & side windows/lattices so there are zero blank white walls from ANY angle
  for (const s of [-1, 1]) {
    k.push(s * (W / 2 + 0.02), fl, -0.22, s * Math.PI / 2)
    koshi(k, -0.75, 0.92, 0.95, 0.95, 0.02)
    koshi(k, 0.75, 0.92, 0.95, 0.95, 0.02)
    k.box(M.woodDark, 0, 0.85, 0, D - 0.4, 0.08, 0.06)
    k.box(M.woodDark, 0, 2.02, 0, D - 0.4, 0.1, 0.08)
    k.pop()
  }
  k.push(0, fl, -0.22 - (D - 0.45) / 2 - 0.02, Math.PI)
  for (const lx of [-1.6, 0, 1.6]) koshi(k, lx, 0.95, 1.0, 0.92, 0.02)
  k.pop()
  noren(k, M.clothRed, 0, fl + 2.04, 1.32, D / 2 + 0.38)
  stepStone(k, 0, D / 2 + 0.65, fl, 1.85, 0.55)
  // lower eave skirt roof
  roofOver(k, W / 2 + 0.82, D / 2 + 0.82, 1.1, fl + h1, 0.04, M.roof, false, 0.24)
  // upper storey + glowing wrap-around timber framing & balcony overlooking the river
  const y2 = fl + h1 + 0.48
  const W2 = W - 0.9, D2 = D - 1.15
  k.box(M.plaster, 0, y2, -0.32, W2, h2, D2)
  k.box(M.woodWarm, 0, y2, -0.32, W2 + 0.03, 0.52, D2 + 0.03)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.woodDark, sx * (W2 / 2), y2, -0.32 + sz * (D2 / 2), 0.16, h2, 0.16)
  for (const lx of [-1.45, 0, 1.45]) {
    shoji(k, lx, y2 + 0.04, 1.05, 1.8, -0.32 + D2 / 2 + 0.03)
    k.push(lx, y2 + 0.55, -0.32 - D2 / 2 - 0.02, Math.PI)
    koshi(k, 0, 0.28, 0.95, 0.95, 0.02)
    k.pop()
  }
  for (const s of [-1, 1]) {
    k.push(s * (W2 / 2 + 0.02), y2, -0.32, s * Math.PI / 2)
    shoji(k, -0.6, 0.56, 0.95, 1.18, 0)
    shoji(k, 0.6, 0.56, 0.95, 1.18, 0)
    k.box(M.woodDark, 0, 0.52, 0, D2 + 0.04, 0.08, 0.06)
    k.box(M.woodDark, 0, 1.82, 0, D2 + 0.04, 0.1, 0.08)
    k.pop()
  }
  // front balcony deck + dark railing posts
  k.box(M.woodWarm, 0, y2 - 0.06, D / 2 - 0.52, W - 0.55, 0.1, 0.85)
  k.box(M.woodDark, 0, y2 + 0.72, D / 2 - 0.14, W - 0.55, 0.07, 0.07)
  for (let i = -2; i <= 2; i++) k.box(M.woodDark, i * 1.25, y2, D / 2 - 0.14, 0.08, 0.76, 0.08)
  roofOver(k, W / 2 + 0.5, D / 2 + 0.28, 1.8, y2 + h2, -0.32, M.roof, true, 0.3)
  shachi(k, W / 2 + 0.5 - (D / 2 + 0.28) + 0.1, y2 + h2 + 1.83, -0.32, 0.85)
  hangLantern(k, -1.7, fl + 1.88, D / 2 + 0.5)
  hangLantern(k, 1.7, fl + 1.88, D / 2 + 0.5)
  k.solidBox(0, -0.15, W / 2 + 0.18, D / 2 + 0.15, -0.5, y2 + h2)
  k.flat('house', 0, D / 2 + 0.0, W / 2 + 0.1, 0.5, fl)
  k.clearBox(0, 0, W / 2 + 0.7, D / 2 + 0.9)
  k.paintBox(0, 0.4, W / 2 + 0.8, D / 2 + 1.1, 'rgba(130,115,92,0.85)', 0, 8)
  k.pop()
}

/** Sculpted faceted rock formations & layered cliff buttresses for Mountain River Village (1 draw call!). */
function buildMountainRocks() {
  const parts: THREE.BufferGeometry[] = []
  const addCrag = (seed: number, lx: number, lz: number, sx: number, sy: number, sz: number, dy = 0, ry = 0, moss = 0.52) => {
    const g = rockGeometry(seed, 2, moss)
    g.scale(sx, sy, sz)
    g.rotateY(ry)
    const [wx, wz] = mnl(lx, lz)
    const y = heightAt(mountain, wx, wz) + dy
    g.translate(wx, y, wz)
    parts.push(g)
  }
  // Dramatic layered dark-slate buttresses flanking the massive main waterfall gorge (wider than tall, nestled naturally!)
  addCrag(301, -11.4, -12.6, 2.8, 2.6, 2.4, -0.8, 0.4, 0.45)
  addCrag(302, -5.6, -13.0, 2.6, 2.5, 2.2, -0.9, 1.2, 0.42)
  addCrag(303, -12.8, -10.0, 2.4, 2.0, 2.1, -0.7, 2.1, 0.58)
  addCrag(304, -3.4, -10.6, 2.3, 1.8, 2.0, -0.6, 0.9, 0.55)
  // Secondary flanking cascade crags (west & east ledges)
  addCrag(305, -16.2, -4.4, 2.5, 2.0, 2.2, -0.7, 0.2, 0.5)
  addCrag(306, -15.8, -0.6, 2.2, 1.7, 2.0, -0.6, 1.8, 0.62)
  addCrag(307, 4.9, -12.6, 2.3, 1.9, 2.1, -0.7, 2.6, 0.5)
  addCrag(308, 1.2, -13.4, 2.0, 1.6, 1.9, -0.6, 1.1, 0.58)
  // Natural mountain ridge outcrops crowning peaks
  addCrag(309, -17.5, -14.2, 2.9, 1.8, 2.5, -0.6, 0.5, 0.4)
  addCrag(310, 9.2, -17.4, 2.6, 1.6, 2.2, -0.5, 1.7, 0.45)
  // Lower waterfall plunge pool basin boulders (framing the mist & river entry!)
  addCrag(311, -7.8, -8.4, 1.35, 0.95, 1.25, -0.25, 0.8, 0.72)
  addCrag(312, -2.0, -9.2, 1.25, 0.85, 1.15, -0.22, 2.2, 0.72)
  addCrag(313, -7.2, -6.6, 0.95, 0.65, 0.9, -0.18, 1.4, 0.78)
  addCrag(314, -1.6, -6.2, 0.85, 0.58, 0.8, -0.15, 0.3, 0.75)
  // Scattered mossy riverbank boulders along the village river
  const banks: [number, number, number, number][] = [
    [-4.6, -2.0, 0.58, 0.42], [-2.2, 3.8, 0.65, 0.45], [-0.4, 9.6, 0.62, 0.42], [2.4, 15.2, 0.72, 0.48],
    [0.8, -1.4, 0.55, 0.4], [3.6, 4.4, 0.62, 0.44], [6.4, 10.2, 0.58, 0.42], [9.4, 16.0, 0.68, 0.46],
  ]
  banks.forEach(([x, z, r, sy], i) => addCrag(320 + i, x, z, r, sy, r * 0.88, -0.14, i * 1.1, 0.78))
  return mergeGeometries(parts)!
}

let mountainRockCache: THREE.BufferGeometry | undefined
export const getMountainRocks = () => (mountainRockCache ??= buildMountainRocks())

function mountainBuild() {
  const k = new Kit(mountain), M = mats()
  k.at(mountain.cx, 0, mountain.cz)

  // Solid collision proxies for the major waterfall gorge rock buttresses (visual crags come from getMountainRocks!)
  for (const [x, z, r, h] of [
    [-11.4, -12.6, 2.2, 4.0], [-5.6, -13.0, 2.0, 3.8], [-12.8, -10.0, 1.9, 3.2],
    [-16.2, -4.4, 2.0, 3.0], [-15.8, -0.6, 1.7, 2.5], [4.9, -12.6, 1.8, 2.8], [-7.8, -8.4, 1.1, 1.3], [-2.0, -9.2, 1.0, 1.2],
  ]) {
    const gy = k.gy(x, z)
    k.solidCirc(x, z, r, gy - 1, gy + h)
  }

  // ---- UPPER LEVEL: Mountain Sanctuary shrine (hokora) + red torii overlooking the headwater pond & waterfall lip!
  {
    site(k, -12.0, -13.6, 0.65, 1.1, 0.9, 0.0)
    k.box(M.stone, 0, -0.5, 0, 1.6, 0.85, 1.35)
    k.box(M.woodWarm, 0, 0.35, 0, 1.15, 0.95, 0.95)
    k.box(M.lacquer, 0, 0.38, 0.49, 0.82, 0.72, 0.04)
    gableRoof(k, M.roof, 0, 1.3, 0, 1.15, 0.95, 0.65, 0.4, 0.3, M.woodDark)
    k.solidBox(0, 0, 0.85, 0.7, -0.5, 2.2)
    k.pop()
    k.push(-10.8, k.gy(-10.8, -12.1), -12.1, 0.65)
    gate(k, 0, 0, 1.8)
    for (const s of [-1, 1]) kasuga(k, s * 1.4, 0.3, 0.78)
    k.pop()
  }

  // ---- 3-Tier Mountain Pagoda on the elevated East Hill Plateau + climbable stone stairway!
  pagoda(k, 15.4, -9.2)
  stoneStair(k, [13.4, -4.8], [14.8, -6.9], 0.95)
  k.push(13.2, k.gy(13.2, -4.5), -4.5, 0.56)
  gate(k, 0, 0, 2.1)
  for (const s of [-1, 1]) kasuga(k, s * 1.65, 0.35, 0.85)
  k.pop()

  // ---- LOWER LEVEL: Waterfall Viewing Lookout Deck jutting cleanly near the plunge pool mist
  {
    const x = -0.8, z = -6.6, y = k.gy(x, z) + 0.35
    k.push(x, y, z, -2.45)
    k.box(M.woodWarm, 0, -0.1, 0, 3.3, 0.12, 2.3)
    k.box(M.woodDark, 0, -0.6, 0, 3.4, 0.5, 2.4)
    for (const s of [-1, 1]) {
      k.box(M.woodDark, s * 1.56, 0, 1.06, 0.1, 1.0, 0.1)
      k.bar(M.woodDark, s * 1.56, -1.04, s * 1.56, 1.06, 0.9, 0.04)
      hangLantern(k, s * 1.56, 1.0, 1.16)
    }
    k.bar(M.woodDark, -1.56, 1.06, 1.56, 1.06, 0.9, 0.04)
    k.solidSeg(-1.56, 1.06, 1.56, 1.06, 0.07, -0.2, 1.2)
    k.flat('deck', 0, 0, 1.6, 1.1, 0)
    k.clearBox(0, 0, 1.85, 1.35)
    k.pop()
  }

  // ---- MIDDLE LEVEL: West Bank Traditional Houses (relocated kura onto flat village terrace!)
  const westHomes: [number, number, number, Parameters<typeof cottage>[1]][] = [
    [-10.2, 13.0, 1.45, { W: 4.4, D: 3.3, H: 2.2, p: 0.42, wall: M.earthWall, roof: 'thatch', door: 'doma', cloth: M.cloth }],
    [-10.4, 7.2, 1.32, { W: 4.0, D: 3.0, H: 2.3, p: 0.38, wall: M.plaster, band: M.charred, roof: 'hip', door: 'koshi', cloth: M.clothGreen }],
    [-10.4, 1.2, 1.22, { W: 4.2, D: 3.1, H: 2.2, p: 0.4, wall: M.woodWarm, roof: 'hip', door: 'koshi', cloth: M.clothRed }], // Tea House
    [-14.2, 4.4, 1.28, { W: 3.2, D: 2.5, H: 2.55, p: 0.4, wall: M.plaster, band: M.roofEdge, roof: 'kura', door: 'kura' }], // flat-ground kura!
  ]
  for (const [x, z, ry, o] of westHomes) {
    site(k, x, z, ry, o.W / 2 + 0.3, o.D / 2 + 0.3)
    cottage(k, o)
    k.pop()
  }
  // West Bank accessible front yards, fences, gardens, lanterns, benches
  for (const [x, z, ry] of [[-7.2, 12.2, 1.45], [-7.4, 6.8, 1.32], [-7.4, 1.2, 1.22]] as const) {
    kasuga(k, x, z, 0.72)
    bench(k, x - 0.8, z + 1.15, ry, 1.15, z > 5)
  }
  fence(k, [[-12.2, 10.6], [-8.8, 10.2]], 'bamboo', 911)
  fence(k, [[-12.8, 4.2], [-9.2, 3.8]], 'wood', 912)
  paved(k, -7.4, 1.4, 1.5, 2.2, 0.2) // Tea house stone patio
  well(k, -12.6, 10.2)
  k.bed(-8.2, 9.4, 0.85, 0.3, 0.2)
  k.bed(-7.8, 3.8, 0.85, 0.3, 0.2)

  // ---- MIDDLE LEVEL: East Bank Grand Ryokan Inn & Traditional Houses (spacious & zero blank walls!)
  ryokanInn(k, 13.8, 0.0, -1.78)
  const eastHomes: [number, number, number, Parameters<typeof cottage>[1]][] = [
    [13.6, 7.6, -1.9, { W: 3.9, D: 2.9, H: 2.1, p: 0.35, wall: M.woodWarm, roof: 'board', door: 'koshi', cloth: M.clothOchre }],
    [14.2, 13.6, -2.05, { W: 4.5, D: 3.3, H: 2.2, p: 0.42, wall: M.earthWall, roof: 'thatch', door: 'doma', cloth: M.cloth }],
    [19.2, 2.4, -1.7, { W: 3.0, D: 2.4, H: 2.55, p: 0.42, wall: M.plaster, band: M.roofEdge, roof: 'kura', door: 'kura' }],
    [8.0, -5.2, -2.35, { W: 3.6, D: 2.6, H: 2.0, p: 0.34, wall: M.woodAged, roof: 'hip', door: 'koshi', cloth: M.clothRed }],
  ]
  for (const [x, z, ry, o] of eastHomes) {
    site(k, x, z, ry, o.W / 2 + 0.3, o.D / 2 + 0.3)
    cottage(k, o)
    k.pop()
  }
  azumaya(k, 4.4, -4.4, -2.2, 2.4, 'pavilion')
  for (const [x, z, ry] of [[10.0, 0.6, -1.78], [10.8, 7.0, -1.9], [11.2, 12.2, -2.05], [6.2, -4.6, -2.35]] as const) {
    kasuga(k, x, z, 0.78)
    bench(k, x + 0.75, z - 1.25, ry, 1.2, z > 5)
  }
  fence(k, [[11.4, 4.4], [15.4, 4.8]], 'bamboo', 921)
  fence(k, [[11.8, 10.6], [15.8, 10.9]], 'wood', 922)
  tsukubai(k, 10.8, 3.6, -1.2)
  well(k, 16.4, 10.4)
  paved(k, 10.2, 0.6, 1.65, 2.6, -0.2) // Inn stone forecourt
  k.bed(10.8, 9.4, 0.85, 0.35, -0.25)
  k.bed(9.8, -2.6, 0.9, 0.35, -0.4)

  // Riverside lanterns along both promenades
  for (const [x, z] of [[-4.4, -2.0], [-4.0, 3.6], [-2.2, 9.4], [0.8, 14.6], [1.8, -1.4], [5.4, 5.2], [7.8, 10.6], [10.6, 15.2]] as const) {
    okiDoro(k, x, z, 0.9)
  }

  // ---- 4 Cleanly Spaced Varied River Bridges (aligned seamlessly to both curved bank promenades!)
  bridge(k, { kind: 'red', a: mnl(-5.2, -4.6), b: mnl(0.4, -3.4), arch: 1.05, hw: 0.74, L: mountain }) // Upper Red Arched Bridge
  bridge(k, { kind: 'long', a: mnl(-3.2, 1.4), b: mnl(2.6, 2.0), arch: 0.58, hw: 0.86, L: mountain }) // Central Grand Wooden Bridge
  bridge(k, { kind: 'slab', a: mnl(-0.2, 7.2), b: mnl(5.4, 8.2), arch: 0.24, hw: 0.7, L: mountain }) // Lower Granite Slab Bridge
  bridge(k, { kind: 'foot', a: mnl(2.2, 12.8), b: mnl(8.4, 13.8), arch: 0.32, hw: 0.6, L: mountain }) // Rustic Garden Footbridge

  return k
}

// =================================================================================================
// VEGETATION, BAMBOO & ROCKS (rendered via shared instanced systems — zero path/entry blockers!)
// =================================================================================================
type Pl = [Level, (x: number, z: number) => V2]
const GTP: Pl = [greatTree, gtl], MNP: Pl = [mountain, mnl]
const tree = ([L, f]: Pl, kind: TreeKind, x: number, z: number, s = 1, rot = x * 1.3 + z) => ({ kind, L, x: f(x, z)[0], z: f(x, z)[1], s, rot })

export const EXP_TREES = [
  // Great Tree Village: understory maples, pines & blossoms tucked cleanly off roads
  tree(GTP, 'maple', -14.2, 3.0, 0.95), tree(GTP, 'green', -13.0, -4.2, 0.9),
  tree(GTP, 'blossom', 13.6, 8.8, 0.95), tree(GTP, 'pine', 14.2, -8.2, 1.05),
  tree(GTP, 'maple2', 4.4, -14.2, 0.95), tree(GTP, 'green', -6.8, -12.6, 0.9),
  tree(GTP, 'blossom', -10.8, 12.4, 0.85), tree(GTP, 'pine2', 11.2, 12.2, 0.9),
  tree(GTP, 'mapleSmall', -1.8, 13.6, 0.85),

  // Mountain River Village: rich zoned forests — dense upper pines & sakura, balanced village & riverside accents
  tree(MNP, 'blossom', -15.4, 9.8, 1.15), tree(MNP, 'blossom', -15.6, 2.2, 1.05),
  tree(MNP, 'blossom', 18.8, 8.6, 1.1), tree(MNP, 'blossom', 20.0, -5.8, 1.15),
  tree(MNP, 'blossom', 10.8, -13.6, 1.08), tree(MNP, 'blossom', 18.8, -12.6, 1.05),
  tree(MNP, 'blossom', -1.2, -14.2, 1.0), tree(MNP, 'blossom', 6.4, -10.8, 0.95),
  tree(MNP, 'blossom', -16.8, -11.4, 1.12), tree(MNP, 'blossom', -12.4, -17.4, 1.05),
  tree(MNP, 'blossom', 1.8, 16.8, 0.95), tree(MNP, 'blossom', 13.6, 18.0, 0.9),
  // Upper mountain pines & cedars framing peaks and sanctuary shrine
  tree(MNP, 'pine', -18.8, 13.4, 1.2), tree(MNP, 'pine2', -21.2, 4.2, 1.15),
  tree(MNP, 'pine', -19.8, -9.8, 1.25), tree(MNP, 'pine2', -14.8, -16.2, 1.3),
  tree(MNP, 'pine', -20.6, -15.2, 1.25), tree(MNP, 'pine2', -6.8, -18.6, 1.22),
  tree(MNP, 'pine', 2.4, -19.4, 1.25), tree(MNP, 'pine2', 11.4, -19.2, 1.2),
  tree(MNP, 'pine', 22.8, -3.2, 1.18), tree(MNP, 'pine2', 22.2, 10.4, 1.08),
  tree(MNP, 'pine', 14.8, -18.2, 1.22), tree(MNP, 'pine2', -3.4, -19.8, 1.18),
  // Middle village & riverside maples & lush greens
  tree(MNP, 'maple', -14.8, 15.6, 1.02), tree(MNP, 'maple2', 18.2, 14.4, 0.96),
  tree(MNP, 'maple', 20.8, -9.2, 1.02), tree(MNP, 'green', -17.2, -6.4, 1.08),
  tree(MNP, 'green', 8.4, -16.8, 1.05), tree(MNP, 'mapleSmall', -10.8, 17.8, 0.9),
  tree(MNP, 'maple2', -18.6, 1.0, 0.95), tree(MNP, 'green', -15.2, -7.8, 0.98),
  tree(MNP, 'green', 16.8, -1.6, 0.92), tree(MNP, 'mapleSmall', 16.8, 4.8, 0.88),
]

const shrub = ([L, f]: Pl, x: number, z: number, s: number): [Level, number, number, number] => [L, ...f(x, z), s]
export const EXP_SHRUBS: [Level, number, number, number][] = [
  shrub(GTP, -5.2, 11.4, 0.5), shrub(GTP, 6.4, 9.2, 0.48), shrub(GTP, 12.2, 2.2, 0.46), shrub(GTP, -13.4, 0.8, 0.5), shrub(GTP, 1.4, -12.6, 0.48),
  shrub(MNP, -12.6, 14.2, 0.52), shrub(MNP, -13.6, 4.0, 0.48), shrub(MNP, 17.6, 11.4, 0.5), shrub(MNP, 16.4, -2.6, 0.48), shrub(MNP, 12.2, -12.4, 0.48), shrub(MNP, 18.2, -8.2, 0.46), shrub(MNP, -8.2, 16.6, 0.46),
]

const grove = ([L, f]: Pl, x: number, z: number, r: number, n: number): [Level, number, number, number, number] => [L, ...f(x, z), r, n]
export const EXP_GROVES: [Level, number, number, number, number][] = [
  grove(GTP, -13.8, 7.6, 1.8, 22), grove(GTP, 13.6, -5.2, 1.6, 20), grove(GTP, 0.4, -14.2, 1.6, 18),
  grove(MNP, -17.6, 6.6, 2.0, 24), grove(MNP, 21.6, 4.6, 1.9, 22), grove(MNP, 17.4, -15.4, 1.8, 18),
]

const rock = ([L, f]: Pl, x: number, z: number, s: number, sy = 0.7) => ({ L, x: f(x, z)[0], z: f(x, z)[1], s, sy })
export const EXP_ROCKS = [
  rock(GTP, -4.4, 6.2, 0.65, 0.7), rock(GTP, 4.6, 4.4, 0.55, 0.6), rock(GTP, 12.8, 6.0, 0.7, 0.8), rock(GTP, -14.0, -2.2, 0.6, 0.7),
  rock(MNP, -15.8, 12.0, 0.9, 0.9), rock(MNP, -18.2, -1.6, 1.1, 1.0), rock(MNP, 20.6, -0.8, 0.95, 0.85), rock(MNP, 12.0, -14.8, 0.85, 0.9), rock(MNP, 2.2, -11.4, 0.75, 0.8),
]

// ---------- assembly ----------
const out = (k: Kit, L: Level) => ({
  L, meshes: k.meshes(), solids: k.solids, surfs: k.surfs, clear: k.clear, paints: k.paints, glows: new Float32Array(k.glows), beds: k.beds,
})
let cached: ReturnType<typeof out>[] | undefined
export const expansionBuilds = () => (cached ??= [out(greatTreeBuild(), greatTree), out(mountainBuild(), mountain)])
export const expansionOf = (L: Level) => expansionBuilds().find((b) => b.L === L)

for (const L of [greatTree, mountain]) groundBlocks.push({ L, fn: (x, z) => expansionOf(L)!.clear.some((b) => inBox(b, x, z)) })
