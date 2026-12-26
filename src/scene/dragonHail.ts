// Dragon Hail — the prison island chained far below the Battle Island.
//   Frame dhl: +z faces the landing of the walkable chain, x across it. The road runs from the landing under the
//   gatehouse into the front court; behind it the keep stands on its foundation with the dragon coiled round it
//   (dragon.ts), cell blocks line both side lanes, and stairs go down to the dungeons in front of and behind it.
// Everything still is built through Kit (merged per material, with its collision); chain links are only listed here and
// drawn as instances by DragonHailScene.
import * as THREE from 'three'
import { mats } from './materials'
import { batter, prism } from './arena'
import { hipRoof, polyRoof, strut } from './carpentry'
import { BOX, CONE, CYL, CYL6, covers, Kit } from './village'
import { torii } from './frontier'
import { patchRock } from '../lib/rockShader'
import { taperedTube } from '../lib/geometry'
import { barkTexture } from '../lib/textures'
import { noise3, rng, smoothstep } from '../lib/noise'
import { battle, camBlocks, CHAIN, chainAxis, chainY, DH, dhl, dragonHail, DUNGEONS, groundBlocks, radialT, wallRadius, type Level, type V2 } from './world'
import type { TreeKind } from './placements'
import type { RockSpot } from './placements'

type P = [number, number]
type P3 = [number, number, number]
const TAU = Math.PI * 2, C8 = Math.cos(Math.PI / 8)
/** the levelled prison ground: y = 0 of every local measure below */
export const YARD = dragonHail.topY + 0.5
/** outer walls (centre lines), their height and thickness */
const WX = 21, WZ0 = -27, WZ1 = 17, WH = 5.4, WT = 3
/** the keep's foundation: an octagon round (0, KZ) */
export const KEEP = { z: -10, r: 11, h: 3.4 }
const FLOOR = 0.05

// ---------- what DragonHailScene draws as instances ----------
export const links = { giant: [] as THREE.Matrix4[][], curb: [] as THREE.Matrix4[], deck: [] as THREE.Matrix4[], small: [] as THREE.Matrix4[] }
/** live fires: x, y, z, size (world) */
export const FIRES: [number, number, number, number][] = []

const oct = (r: number): P[] => Array.from({ length: 8 }, (_, k) => { const a = (k * Math.PI) / 4 - Math.PI / 8; return [(r / C8) * Math.sin(a), (r / C8) * Math.cos(a)] })

// ---------- chains ----------
const Q = new THREE.Quaternion(), ROLL = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1)
const basis = new THREE.Matrix4(), side = new THREE.Vector3(), up = new THREE.Vector3(), tan = new THREE.Vector3()
/** place links along a curve given by arc samples: every second one turned a quarter, as chain hangs */
export function hang(f: (t: number) => THREE.Vector3, pitch: number, size: number, out: THREE.Matrix4[], roll = 0, alternate = true) {
  const N = 200, pts = Array.from({ length: N + 1 }, (_, i) => f(i / N)), len = [0]
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]))
  const n = Math.max(1, Math.round(len[N] / pitch)), step = len[N] / n
  for (let i = 0, j = 0; i < n; i++) {
    const at = (i + 0.5) * step
    while (len[j + 1] < at) j++
    const p = pts[j].clone().lerp(pts[j + 1], (at - len[j]) / (len[j + 1] - len[j]))
    tan.copy(pts[Math.min(N, j + 3)]).sub(pts[Math.max(0, j - 2)]).normalize()
    side.set(0, 1, 0).cross(tan)
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    side.normalize()
    up.copy(tan).cross(side)
    Q.setFromRotationMatrix(basis.makeBasis(side, up, tan))
    ROLL.setFromAxisAngle(Z, roll + (alternate && i % 2 ? Math.PI / 2 : 0) + (alternate ? Math.sin(i * 12.9) * 0.09 : 0))
    out.push(new THREE.Matrix4().compose(p, Q.clone().multiply(ROLL), new THREE.Vector3(size, size, size * (step / pitch))))
  }
}
const sagging = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => (t: number) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t))
/** a small chain between two points of the kit's frame */
function swag(k: Kit, a: P3, b: P3, sag: number, size = 0.3) {
  const A = new THREE.Vector3(...a).applyMatrix4(k.F), B = new THREE.Vector3(...b).applyMatrix4(k.F)
  const s = size * 0.5
  hang(sagging(A, B, sag), (LINK.L - 2 * LINK.r) * s, s, links.small, 0.4)
}

// ---------- fire and light ----------
function fireAt(k: Kit, x: number, y: number, z: number, s: number) {
  const [wx, wz] = k.w(x, z)
  FIRES.push([wx, k.oy + y, wz, s])
  k.glow(x, y + s * 0.4, z, s * 2)
}
/** an iron fire bowl on a tripod, on a black stone block */
function fireBowl(k: Kit, x: number, y: number, z: number, s = 1) {
  const M = mats()
  k.box(M.jailBase, x, y - 0.2, z, 1.0 * s, 0.6 * s + 0.2, 1.0 * s)
  k.box(M.iron, x, y + 0.6 * s, z, 0.8 * s, 0.08, 0.8 * s)
  for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4 + 0.785; k.add(M.iron, BOX, x + Math.sin(a) * 0.3 * s, y + 1.0 * s, z + Math.cos(a) * 0.3 * s, a, 0.07 * s, 0.85 * s, 0.07 * s, 0.25) }
  k.add(M.iron, BOWL, x, y + 1.6 * s, z, 0, 0.62 * s, 0.42 * s, 0.62 * s)
  k.add(M.iron, HOOP, x, y + 1.6 * s, z, 0, 0.62 * s, 0.62 * s, 0.62 * s, Math.PI / 2)
  for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 0.3 * s; k.add(M.charred, CYL6, x + Math.sin(a) * r * 0.6, y + 1.62 * s, z + Math.cos(a) * r * 0.6, a, 0.06 * s, 0.7 * s, 0.06 * s, 1.1) }
  k.add(M.flame, CONE, x, y + 1.72 * s, z, 0, 0.3 * s, 0.42 * s, 0.3 * s)
  fireAt(k, x, y + 1.7 * s, z, 1.25 * s)
  k.solidCirc(x, z, 0.62 * s, y - 0.6, y + 2 * s)
}
const BOWL = new THREE.SphereGeometry(1, 12, 5, 0, TAU, Math.PI / 2, Math.PI / 2)
const HOOP = new THREE.TorusGeometry(1, 0.09, 5, 16)
/** a torch in an iron bracket on a wall facing local +z */
function torch(k: Kit, x: number, y: number, z: number, ry = 0) {
  const M = mats()
  k.push(x, y, z, ry)
  k.box(M.iron, 0, -0.35, 0.03, 0.22, 0.6, 0.06)
  k.box(M.iron, 0, -0.1, 0.2, 0.05, 0.05, 0.36)
  k.add(M.charred, CYL6, 0, 0.02, 0.36, 0, 0.06, 0.7, 0.06, 0.18)
  k.add(M.iron, HOOP, 0, 0.32, 0.41, 0, 0.12, 0.12, 0.12, Math.PI / 2)
  k.add(M.flame, CONE, 0, 0.48, 0.43, 0, 0.09, 0.26, 0.09)
  fireAt(k, 0, 0.46, 0.43, 0.62)
  k.pop()
}
/** a caged prison lantern hanging from y on a short chain */
function cageLamp(k: Kit, x: number, y: number, z: number, s = 1) {
  const M = mats()
  k.cyl(M.iron, x, y - 0.4 * s, z, 0.018, 0.4 * s, true)
  k.add(M.iron, CONE, x, y - 0.42 * s, z, 0.5, 0.26 * s, 0.18 * s, 0.26 * s)
  k.cyl(M.paper, x, y - 0.95 * s, z, 0.13 * s, 0.42 * s, true)
  for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; k.box(M.iron, x + Math.sin(a) * 0.19 * s, y - 0.98 * s, z + Math.cos(a) * 0.19 * s, 0.025, 0.48 * s, 0.025) }
  k.cyl(M.iron, x, y - 1.02 * s, z, 0.22 * s, 0.05, true)
  k.glow(x, y - 0.75 * s, z, 1.1 * s)
}

// ---------- iron and stone ----------
/** upright bars across a w × h opening in the local x–y plane at z */
function bars(k: Kit, x: number, y: number, z: number, w: number, h: number, r = 0.045, gap = 0.3) {
  const M = mats(), n = Math.max(2, Math.round(w / gap))
  for (let i = 0; i <= n; i++) k.cyl(M.iron, x - w / 2 + (w * i) / n, y, z, r, h, true)
  for (const f of h > 1.2 ? [0.12, 0.52, 0.9] : [0.5]) k.box(M.iron, x, y + h * f - 0.04, z, w, 0.09, r * 2.6)
}
/** a small barred window: dark behind, a stone hood over it */
function jailWindow(k: Kit, x: number, y: number, z: number, w = 0.9, h = 0.7) {
  const M = mats()
  k.box(M.dark, x, y, z - 0.02, w, h, 0.06)
  k.box(M.jailBase, x, y + h, z + 0.03, w + 0.4, 0.2, 0.26)
  k.box(M.jailBase, x, y - 0.14, z + 0.03, w + 0.3, 0.14, 0.2)
  bars(k, x, y, z + 0.06, w, h, 0.032, 0.2)
}
/** one leaf of a studded iron door, hinged at local x = 0 and reaching to x = w */
function leaf(k: Kit, w: number, h: number, t = 0.2) {
  const M = mats(), s = Math.sign(w), W = Math.abs(w)
  k.box(M.iron, w / 2, 0, 0, W, h, t)
  for (const f of [0.08, 0.36, 0.64, 0.92]) k.box(M.iron, w / 2, h * f - 0.14, 0, W, 0.28, t + 0.12)
  for (const f of [0.02, 0.98]) k.box(M.iron, w * f, 0, 0, 0.16, h, t + 0.1)
  const nx = Math.round(W / 0.5), z = t / 2 + 0.06
  for (const f of [0.08, 0.36, 0.64, 0.92]) for (let i = 0; i <= nx; i++) for (const q of [-1, 1]) k.add(M.iron, STUD, s * (0.12 + ((W - 0.24) * i) / nx), h * f, q * z, 0, 0.07, 0.07, 0.07)
  for (const q of [-1, 1]) k.add(M.iron, HOOP, w * 0.86, h * 0.48, q * (z + 0.05), 0, 0.24, 0.24, 0.3)
}
const STUD = new THREE.OctahedronGeometry(1, 0)
/** closed double doors in a heavy stone frame, facing local +z */
function ironDoor(k: Kit, y: number, w: number, h: number) {
  const M = mats()
  k.box(M.dark, 0, y, -0.14, w + 0.1, h + 0.1, 0.1)
  for (const s of [-1, 1]) {
    k.box(M.jailBase, s * (w / 2 + 0.42), y - 0.3, 0.1, 0.84, h + 0.5, 0.9)
    k.push((s * w) / 2, y, 0.06)
    leaf(k, -s * (w / 2 - 0.03), h - 0.05, 0.14)
    k.pop()
  }
  k.box(M.jailBase, 0, y + h, 0.16, w + 2.3, 0.7, 1.05)
  k.box(M.iron, 0, y + h * 0.47, 0.32, w * 0.8, 0.22, 0.12) // the bar across both leaves
  k.box(M.iron, 0, y + h * 0.4, 0.4, 0.4, 0.55, 0.14) // its lock
}
/** a hip roof with its camera proxy */
function roof(k: Kit, x: number, y: number, z: number, hw: number, hd: number, h: number, lift = 0.45) {
  hipRoof(k, { hw, hd, h, curve: 1.55, lift, tile: 0.8 }, x, y, z, mats().roofDark)
  k.solidBox(x, z, hw, hd, y - 0.2, y + h, 0, true, false)
}
/** a closed timber storey, charred below and grey plaster above, with a row of barred openings on each face */
function storey(k: Kit, y: number, w: number, d: number, h: number, wins: number) {
  const M = mats()
  k.box(M.jailPlaster, 0, y, 0, w, h, d)
  k.box(M.charred, 0, y, 0, w + 0.08, h * 0.42, d + 0.08)
  k.box(M.charred, 0, y + h - 0.3, 0, w + 0.14, 0.3, d + 0.14)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.charred, (sx * w) / 2, y, (sz * d) / 2, 0.3, h, 0.3)
  for (let q = 0; q < 4; q++) {
    const len = q % 2 ? d : w, off = q % 2 ? w : d
    k.push(0, y, 0, (q * Math.PI) / 2)
    for (let i = 0; i < wins; i++) {
      const x = -len / 2 + ((i + 0.5) * len) / wins
      k.box(M.interior, x, h * 0.46, off / 2 + 0.0, 0.92, h * 0.34, 0.06)
      bars(k, x, h * 0.46, off / 2 + 0.06, 0.92, h * 0.34, 0.03, 0.18)
    }
    k.pop()
  }
}
/** a low parapet of charred boards under a tiled cap, with iron spikes */
function parapet(k: Kit, ax: number, az: number, bx: number, bz: number, y: number, spikes = true) {
  const M = mats(), len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az)
  k.push((ax + bx) / 2, y, (az + bz) / 2, ry)
  k.box(M.jailWall, 0, -0.1, 0, 0.34, 0.45, len)
  k.box(M.charred, 0, 0.35, 0, 0.18, 0.65, len)
  k.box(M.roofEdge, 0, 1.0, 0, 0.62, 0.1, len + 0.1)
  k.box(M.roofEdge, 0, 1.1, 0, 0.26, 0.12, len + 0.1)
  const n = Math.max(1, Math.round(len / 1.5))
  if (spikes) for (let i = 0; i <= n; i++) k.add(M.iron, CONE, 0, 1.55, -len / 2 + (len * i) / n, 0, 0.06, 0.75, 0.06)
  k.pop()
  k.solidSeg(ax, az, bx, bz, 0.2, y - 0.6, y + 1.2)
  k.solids[k.solids.length - 1].cam = true // the follow camera stays on this side of the coping
}

// ---------- rock ----------
const BEDS = ['#5b5761', '#6d6871', '#4e4b56', '#676067', '#575462', '#5c4d4e'].map((h) => new THREE.Color(h))
let lava: THREE.Material | undefined
/** the island's own black rock, coloured in the same beds as its cliffs */
function darkRock(k: Kit, g: THREE.BufferGeometry) {
  lava ??= patchRock(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { mode: 'radial', center: [dragonHail.cx, dragonHail.cz], disp: 0.16, scale: 0.32, moss: 0.35 })
  const n = new THREE.BufferGeometry().setAttribute('position', (g.index ? g.toNonIndexed() : g).attributes.position.clone()).applyMatrix4(k.F)
  n.computeVertexNormals()
  const p = n.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color()
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i), y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = p.getZ(i)
    const s = y * 0.8 + (x + z) * 0.05 + noise3(x * 0.35, y * 0.5, z * 0.35) * 1.7 + 60, b = Math.floor(s)
    c.copy(BEDS[b % 6]).lerp(BEDS[(b + 1) % 6], smoothstep(0.7, 1, s - b)).multiplyScalar(0.9 + noise3(x * 2, y * 2, z * 2) * 0.25)
    for (let f = 0; f < 3; f++) c.toArray(cols, (i + f) * 3)
  }
  n.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  k.put(lava, n)
}
/** a leaning blade of basalt */
function spire(k: Kit, x: number, z: number, h: number, r: number, seed: number) {
  const rings = Math.round(8 + h * 0.9), segs = 14, pos: number[] = [], idx: number[] = [], y0 = k.gy(x, z) - 1.6, lx = Math.sin(seed * 7) * h * 0.12, lz = Math.cos(seed * 5) * h * 0.1
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
    const t = i / rings, a = ((j % segs) / segs) * TAU, rib = Math.abs(Math.sin(a * 3.5 + seed + Math.sin(t * 4 + seed) * 0.5))
    const w = (0.16 * (1 - t) + 0.84 * Math.pow(1 - t, 0.8)) * (0.62 + 0.5 * noise3(Math.cos(a) * 1.6 + seed, t * h * 0.22, Math.sin(a) * 1.6 + seed) + 0.22 * rib)
    const bed = t * h * 0.5 + noise3(Math.cos(a) + seed, 2, Math.sin(a)) * 1.6, step = 1.08 - 0.2 * smoothstep(0.2, 0.95, bed - Math.floor(bed))
    pos.push(x + lx * t * t + Math.cos(a) * r * w * step, y0 + t * (h + 1.6), z + lz * t * t + Math.sin(a) * r * w * step)
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  darkRock(k, g)
  k.solidCirc(x, z, r * 0.8, y0 - 1, y0 + h * 0.8, true)
}

// ---------- dead trees ----------
let bone: THREE.Material | undefined
/** a bare, wind-bent tree; hangs a few chains or nothing at all */
function deadTree(k: Kit, x: number, z: number, h: number, seed: number) {
  bone ??= new THREE.MeshLambertMaterial({ map: barkTexture(), color: '#8f8580' })
  const r = rng(seed * 91 + 7), y = k.gy(x, z) - 0.2, lean = r() * TAU, V = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c)
  const limb = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
    const pts = [p.clone()], dir = d.clone(), q = p.clone()
    for (let i = 0; i < 4; i++) {
      dir.add(V((r() - 0.5) * 0.75, (r() - 0.35) * 0.4, (r() - 0.5) * 0.75)).normalize()
      pts.push(q.addScaledVector(dir, len / 4).clone())
    }
    k.add(bone!, taperedTube(new THREE.CatmullRomCurve3(pts), depth ? 5 : 9, depth > 1 ? 4 : 6, rad, rad * (depth > 1 ? 0.15 : 0.42)), 0, 0, 0)
    if (depth < 3) for (let i = 0, n = depth ? 2 : 4; i < n; i++) {
      const at = pts[Math.min(4, 2 + Math.floor((i / n) * 3))], a = lean + (i / n) * TAU + r()
      limb(at, V(Math.cos(a), 0.55 + r() * 0.5, Math.sin(a)).normalize(), len * (0.5 + r() * 0.25), rad * 0.46, depth + 1)
    }
  }
  limb(V(x, y, z), V(Math.cos(lean) * 0.35, 1, Math.sin(lean) * 0.35).normalize(), h * 0.62, h * 0.052, 0)
  for (let i = 0; i < 5; i++) { // roots gripping the rock
    const a = (i / 5) * TAU + r(), l = h * (0.14 + r() * 0.1), ex = x + Math.cos(a) * l, ez = z + Math.sin(a) * l
    k.add(bone!, taperedTube(new THREE.CatmullRomCurve3([V(x, y + h * 0.09, z), V(x + Math.cos(a) * l * 0.5, y + h * 0.045, z + Math.sin(a) * l * 0.5), V(ex, k.gy(ex, ez) - 0.12, ez)]), 5, 5, h * 0.028, 0.02), 0, 0, 0)
  }
  k.solidCirc(x, z, h * 0.06 + 0.05, y - 0.5, y + h * 0.5, true)
}

// =================================================================================================
// THE FORTRESS
// =================================================================================================
/** a stair of black stone climbing along local −z → +z from (z0, y0) to (z1, y1), solid beneath */
function stair(k: Kit, x: number, hw: number, z0: number, y0: number, z1: number, y1: number) {
  const M = mats(), n = Math.round((y1 - y0) / 0.24), dz = (z1 - z0) / n, dy = (y1 - y0) / n
  for (let i = 0; i < n; i++) k.box(i % 5 ? M.jailWall : M.jailBase, x, y0 - 0.3, z0 + dz * (i + 0.5), hw * 2, 0.3 + dy * (i + 1), dz + 0.02)
  k.ramp('prison', x, hw, z0, y0, z1, y1)
  const m = Math.ceil((z1 - z0) / 0.8)
  for (let i = 0; i < m; i++) k.solidBox(x, z0 + ((z1 - z0) * (i + 0.5)) / m, hw, (z1 - z0) / m / 2, y0 - 1, y0 + ((y1 - y0) * i) / m - 0.45, 0, true)
}
/** a corner tower: battered base with a roofed guard floor, a closed storey above */
function tower(k: Kit, x: number, z: number, open: boolean) {
  const M = mats(), B = 6.4
  k.push(x, 0, z)
  k.add(M.jailBase, batter(B + 1.6, B + 1.6, B, WH + (open ? 0 : 1.6), true), 0, -0.4, 0)
  const h0 = WH - 0.4 + (open ? 0 : 1.6)
  k.solidBox(0, 0, B / 2 + 0.35, B / 2 + 0.35, -1.2, h0 - 0.02)
  let y = h0
  if (open) { // the guard floor the wall walk leads to
    k.box(M.jailFloor, 0, y - 0.06, 0, B, 0.1, B)
    k.flat('prison', 0, 0, B / 2, B / 2, y + 0.04)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.box(M.charred, sx * 2.7, y, sz * 2.7, 0.4, 3.0, 0.4)
      k.solidBox(sx * 2.7, sz * 2.7, 0.2, 0.2, y - 0.3, y + 3)
    }
    const o = Math.sign(x), R = 3.0
    parapet(k, o * R, -R, o * R, R, y)
    parapet(k, -R, R, R, R, y)
    for (const q of [-1, 1]) parapet(k, -o * R, q * R, -o * R, q * 1.55, y, false), parapet(k, q * R, -R, q * 1.55, -R, y, false)
    y += 2.9
    k.box(M.charred, 0, y - 0.05, 0, B - 0.4, 0.25, B - 0.4)
    k.solidBox(0, 0, B / 2, B / 2, y - 0.05, y + 0.3, 0, true, false)
    cageLamp(k, 0, y, 0, 1.2)
    y += 0.2
  }
  roof(k, 0, y, 0, 4.2, 4.2, 1.25)
  storey(k, y + 0.55, 4.4, 4.4, 2.7, 2)
  roof(k, 0, y + 3.2, 0, 3.6, 3.6, 2.3, 0.55)
  k.add(M.iron, CONE, 0, y + 6.3, 0, 0, 0.13, 1.7, 0.13)
  k.pop()
}
/** a straight run of outer wall between two local points; its top is `walk`able behind parapets */
function rampart(k: Kit, ax: number, az: number, bx: number, bz: number, outward: 1 | -1) {
  const M = mats(), len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax)
  k.push((ax + bx) / 2, 0, (az + bz) / 2, ry) // local x along the wall, local z·outward to the outside
  k.add(M.jailWall, batter(len, WT + 1.2, WT, WH), 0, -0.4, 0)
  k.box(M.jailFloor, 0, WH - 0.46, 0, len, 0.1, WT + 0.16)
  k.solidBox(0, 0, len / 2, WT / 2 + 0.25, -1.2, WH - 0.95)
  k.flat('prison', 0, 0, len / 2, WT / 2, WH - 0.36)
  parapet(k, -len / 2, outward * (WT / 2 - 0.12), len / 2, outward * (WT / 2 - 0.12), WH - 0.36)
  // reinforced: iron straps, and drains weeping rust
  const n = Math.max(1, Math.round(len / 6))
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + ((i + 0.5) * len) / n
    for (const s of [-1, 1]) k.add(M.iron, BOX, x, WH * 0.5 - 0.4, s * (WT / 2 + 0.33), 0, 0.42, WH, 0.12, -s * 0.11)
  }
  k.pop()
}

function gatehouse(k: Kit) {
  const M = mats(), D = 6, GH = 6.4
  k.push(0, 0, WZ1)
  for (const s of [-1, 1]) {
    k.add(M.jailBase, batter(6.6, D + 1.4, D, GH + 0.4), s * 6.2, -0.4, 0)
    k.solidBox(s * 6.2, 0, 3.3, D / 2 + 0.35, -1.2, 14)
    jailWindow(k, s * 6.2, 3.6, D / 2 + 0.35, 1.3, 1.0)
    torch(k, s * 3.75, 2.9, D / 2 + 0.6)
    torch(k, s * 3.75, 2.9, -D / 2 - 0.6, Math.PI)
    // pilasters of iron-bound timber carry the lintels
    for (const z of [-D / 2 - 0.05, D / 2 + 0.05]) {
      k.box(M.charred, s * 3.0, -0.2, z, 0.75, 5.0, 0.75)
      for (const y of [0.5, 2.2, 3.9]) k.box(M.iron, s * 3.0, y, z, 0.84, 0.26, 0.84)
      k.solidBox(s * 3.0, z, 0.38, 0.38, -0.5, 5)
    }
    // the iron gate stands open, half folded into the passage
    k.push(s * 2.92, 0.1, 2.3, -s * 1.16)
    leaf(k, -s * 2.85, 4.4, 0.2)
    k.pop()
    const ex = s * (2.92 - 2.85 * Math.cos(1.16)), ez = 2.3 - 2.85 * Math.sin(1.16)
    k.solidSeg(s * 2.92, 2.3, ex, ez, 0.12, -0.5, 4.6)
  }
  for (const z of [-D / 2 - 0.05, D / 2 + 0.05]) {
    k.box(M.charred, 0, 4.7, z, 8.4, 0.8, 0.85)
    k.box(M.iron, 0, 5.02, z, 8.5, 0.18, 0.92)
  }
  k.box(M.charred, 0, 5.4, 0, 6.4, 1.0, D) // the passage ceiling
  k.solidBox(0, 0, 3.2, D / 2 + 0.4, 4.7, 14)
  // the raised portcullis: its teeth hang under the lintel
  for (let i = -5; i <= 5; i++) { k.cyl(M.iron, i * 0.5, 4.15, D / 2 - 0.65, 0.06, 1.3, true); k.add(M.iron, CONE, i * 0.5, 4.02, D / 2 - 0.65, 0, 0.1, -0.34, 0.1) }
  k.box(M.iron, 0, 4.5, D / 2 - 0.65, 5.4, 0.14, 0.16)
  // the board over the gate: a dragon's eye in gold on black, between chains
  k.box(M.lacquerDark, 0, 5.62, D / 2 + 0.62, 4.6, 1.5, 0.2)
  for (const [x, y, w, h] of [[0, 5.56, 4.8, 0.12], [0, 7.06, 4.8, 0.12], [-2.34, 5.56, 0.12, 1.6], [2.34, 5.56, 0.12, 1.6]]) k.box(M.gold, x, y, D / 2 + 0.68, w, h, 0.16)
  k.add(M.gold, HOOP, 0, 6.36, D / 2 + 0.74, 0, 0.92, 0.5, 0.6)
  k.add(M.gold, STUD, 0, 6.36, D / 2 + 0.76, 0, 0.14, 0.42, 0.06)
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(M.gold, s * (1.25 + i * 0.3), 6.1 - i * 0.05, D / 2 + 0.74, 0.1, 0.55, 0.05, 0, 0, -s * 0.5)
  // two storeys over the passage
  k.push(0, GH, 0)
  k.box(M.charred, 0, -0.1, 0, 19.6, 0.3, D + 0.9)
  k.push(0, 0.2, 0)
  storey(k, 0, 17.6, 5.4, 3.0, 7)
  k.pop()
  roof(k, 0, 3.2, 0, 10.4, 4.3, 1.5, 0.6)
  storey(k, 4.0, 11.6, 3.8, 2.6, 5)
  roof(k, 0, 6.5, 0, 7.8, 3.5, 2.7, 0.75)
  for (const s of [-1, 1]) { // horned ridge ends
    k.add(M.gold, CONE, s * 4.55, 9.75, 0, 0, 0.18, 1.3, 0.18, 0, -s * 0.5)
    k.add(M.gold, CONE, s * 4.2, 9.6, 0, 0, 0.12, 0.8, 0.12, 0, s * 0.35)
    k.box(M.clothRed, s * 7.1, -4.4, D / 2 + 0.72, 1.3, 4.0, 0.03)
    k.box(M.charred, s * 7.1, -0.45, D / 2 + 0.72, 1.6, 0.1, 0.1)
    k.add(M.jailPlaster, HOOP, s * 7.1, -1.9, D / 2 + 0.76, 0, 0.36, 0.36, 0.3)
    k.add(M.jailPlaster, STUD, s * 7.1, -1.9, D / 2 + 0.76, 0, 0.12, 0.34, 0.03)
    cageLamp(k, s * 9.0, 3.1, D / 2 + 0.8, 1.6)
  }
  k.pop()
  // chains from the roof's corners down to bollards in front of the gate
  for (const s of [-1, 1]) {
    k.box(M.jailBase, s * 8.6, -0.3, 8.2, 1.3, 1.5, 1.3)
    k.add(M.iron, HOOP, s * 8.6, 1.35, 8.2, 0.6, 0.36, 0.36, 0.5)
    k.solidBox(s * 8.6, 8.2, 0.65, 0.65, -0.6, 1.4)
    swag(k, [s * 9.6, GH + 0.1, 3.2], [s * 8.6, 1.45, 8.2], 0.9, 0.62)
    swag(k, [s * 2.4, 6.9, D / 2 + 0.72], [s * 5.6, 5.6, D / 2 + 0.75], 0.7, 0.4)
  }
  k.pop()
}

/** a row of cells, their open fronts facing local +z */
function cells(k: Kit, n: number, bay: number) {
  const M = mats(), W = n * bay, D = 4.4, H = 3.5, r = rng(n * 17 + 3)
  k.box(M.jailWall, 0, -0.3, -D / 2 + 0.35, W, H + 0.3, 0.7) // back
  k.box(M.jailWall, 0, H - 0.8, 0.2, W, 0.8, D - 0.4) // lintels and ceiling
  k.box(M.jailFloor, 0, -0.2, 0, W, 0.38, D)
  k.flat('prison', 0, 0, W / 2, D / 2, 0.18)
  for (let i = 0; i <= n; i++) {
    k.box(M.jailWall, -W / 2 + i * bay, -0.3, 0, 0.9, H + 0.3, D)
    torch(k, -W / 2 + i * bay, 1.9, D / 2)
  }
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + (i + 0.5) * bay, w = bay - 0.9
    k.box(M.dark, x, 0.18, -D / 2 + 0.72, w, H - 1, 0.04)
    k.box(M.thatch, x + (r() - 0.5) * 0.8, 0.18, -0.6, 1.4, 0.12, 0.9, r() * 0.6) // straw
    bars(k, x, 0.18, D / 2 - 0.3, w, H - 1.0)
    // the reinforced door in the bars, with its lock
    const dx = x + (r() < 0.5 ? -1 : 1) * (w / 2 - 0.62)
    for (const s of [-1, 1]) k.box(M.iron, dx + s * 0.55, 0.18, D / 2 - 0.24, 0.12, 2.3, 0.16)
    for (const y of [0.2, 1.1, 2.36]) k.box(M.iron, dx, y, D / 2 - 0.22, 1.2, 0.14, 0.14)
    k.box(M.iron, dx + 0.42, 1.0, D / 2 - 0.14, 0.26, 0.36, 0.12)
    // shackles on the back wall
    swag(k, [x - 0.5, 1.9, -D / 2 + 0.82], [x + 0.3, 1.9, -D / 2 + 0.82], 0.75, 0.2)
  }
  k.box(M.charred, 0, H - 0.02, 0.15, W + 0.6, 0.22, D + 0.5)
  roof(k, 0, H + 0.16, 0.1, W / 2 + 1.0, D / 2 + 1.0, 1.7, 0.4)
  k.solidBox(0, 0, W / 2 + 0.45, D / 2, -0.8, H + 0.2)
}
/** a guardhouse: stone below, charred timber and barred windows above, iron door in front (+z) */
function guardhouse(k: Kit, w: number, d: number, two: boolean) {
  const M = mats()
  k.add(M.jailBase, batter(w + 0.8, d + 0.8, d + 0.2, 1.3, true), 0, -0.3, 0)
  k.push(0, 1.0, 0)
  storey(k, 0, w, d, 2.7, 3)
  k.pop()
  // porch steps and the reinforced entrance
  for (let i = 0; i < 4; i++) k.box(M.jailWall, 0, -0.2, d / 2 + 0.55 + i * 0.32, 2.6, 0.25 * (4 - i) + 0.2, 0.34)
  k.push(0, 1.0, d / 2 + 0.05)
  k.push(-0.85, 0, 0.05); leaf(k, 0.84, 2.1, 0.1); k.pop()
  k.push(0.85, 0, 0.05); leaf(k, -0.84, 2.1, 0.1); k.pop()
  k.pop()
  cageLamp(k, 1.7, 3.6, d / 2 + 0.7)
  roof(k, 0, 3.6, 0, w / 2 + 1.3, d / 2 + 1.4, two ? 1.2 : 2.1, 0.45)
  if (two) { k.push(0, 4.2, 0); storey(k, 0, w * 0.66, d * 0.62, 2.0, 2); k.pop(); roof(k, 0, 6.1, 0, w * 0.33 + 1.1, d * 0.31 + 1.1, 1.8, 0.45) }
  k.solidBox(0, 0, w / 2 + 0.3, d / 2 + 0.3, -0.8, two ? 6.2 : 3.8)
  k.solidBox(0, d / 2 + 1.1, 1.3, 0.75, -0.8, 1.0)
}

/** stairs sunk to an iron door: the flight runs down local −z, masonry round the pit */
function dungeon(k: Kit, D: (typeof DUNGEONS)[number], doorH: number, head: number) {
  const M = mats(), { hw, hd, d } = D, T = 1.06
  k.push(D.x, 0, D.z, D.ry)
  for (const s of [-1, 1]) {
    k.box(M.jailBase, s * (hw + T / 2), -d - 0.5, 0, T, d + 0.72, hd * 2 + 0.2)
    k.box(M.jailWall, s * (hw + 0.3), 0.2, 0, 0.5, 0.75, hd * 2 + 0.2)
    k.box(M.jailBase, s * (hw + 0.3), 0.95, 0, 0.72, 0.16, hd * 2 + 0.3)
    k.solidBox(s * (hw + 0.5), 0, 0.5, hd + 0.1, -d - 1, 1.05)
    k.box(M.jailBase, s * (hw + 0.4), -0.2, hd + 0.35, 1.0, 1.7, 0.9)
    k.solidBox(s * (hw + 0.4), hd + 0.35, 0.5, 0.45, -1, 1.6)
    fireBowl(k, s * (hw + 0.4), 1.4, hd + 0.35, 0.55)
    torch(k, s * hw, -0.7, -hd + 1.3, -s * Math.PI / 2)
  }
  k.box(M.jailFloor, 0, -d - 0.3, -hd + 0.9, hw * 2, 0.32, 1.9)
  k.flat('dungeon', 0, -hd + 0.8, hw, 1.0, -d + 0.02)
  // treads: top step at the yard, foot at the landing
  const z0 = -hd + 1.7, z1 = hd + 1.0, n = Math.round((d + FLOOR) / 0.21)
  for (let i = 0; i < n; i++) {
    const y = -d + ((d + FLOOR) * (i + 1)) / n, z = z0 + ((z1 - z0) * (i + 0.5)) / n
    k.box(i % 2 ? M.jailWall : M.jailFloor, 0, y - 0.55, z, hw * 2 + 0.05, 0.55, (z1 - z0) / n + 0.03)
  }
  k.ramp('dungeon', 0, hw, z0, -d + 0.02, z1, FLOOR)
  // the end wall and the door in it
  k.box(M.jailBase, 0, -d - 0.5, -hd - T / 2, hw * 2 + T * 2, d + 0.5 + head, T)
  k.solidBox(0, -hd - 0.2, hw + 1, 0.5, -d - 1, head)
  k.push(0, -d, -hd + 0.12)
  ironDoor(k, 0.02, hw * 1.25, doorH)
  k.solidBox(0, 0.1, hw, 0.28, -0.5, doorH + 1)
  k.pop()
  k.pop()
}

/** the foundation, and the keep the dragon holds */
function keep(k: Kit) {
  const M = mats(), { z, r, h } = KEEP
  k.push(0, 0, z)
  for (const [r0, y0, y1, m] of [[r, -0.6, 1.3, M.jailBase], [r - 0.22, 1.3, h - 0.35, M.jailWall], [r + 0.12, h - 0.35, h, M.jailBase]] as const) k.add(m, prism(oct(r0), y0, y1), 0, 0, 0)
  for (let i = 0; i < 4; i++) k.solidBox(0, 0, r * Math.tan(Math.PI / 8), r, -1.2, h, (i * Math.PI) / 4)
  k.add(M.jailFloor, prism(oct(r - 0.5), h, h + 0.04), 0, 0, 0)
  // iron bands and mooring rings round the foundation
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    k.push(0, 0, 0, a)
    for (const s of [-1, 1]) k.box(M.iron, s * 3.0, -0.2, r - 0.1, 0.5, h - 0.2, 0.3)
    if (i) { k.box(M.iron, 0, 1.2, r - 0.12, 1.1, 1.1, 0.24); k.add(M.iron, HOOP, 0, 1.5, r + 0.12, 0, 0.42, 0.42, 0.7) }
    k.pop()
  }
  // the keep: eight battered faces
  const TH = 10.6
  k.add(M.jailWall, new THREE.CylinderGeometry(4.0 / C8, 5.0 / C8, TH, 8, 1, false, Math.PI / 8), 0, h + TH / 2, 0)
  k.solidCirc(0, 0, 5.2, h, h + 16, true)
  for (const y of [h + 2.4, h + 5.6, h + 8.8]) { const q = 5.0 - ((y - h) / TH) + 0.07; k.add(M.iron, new THREE.CylinderGeometry((q - 0.03) / C8, q / C8, 0.34, 8, 1, false, Math.PI / 8), 0, y, 0) }
  for (let i = 0; i < 8; i++) for (const y of [h + 3.4, h + 6.7]) {
    const q = 5.0 - ((y - h) / TH)
    k.push(0, y, 0, (i * Math.PI) / 4)
    jailWindow(k, 0, 0, q - 0.05, 1.0, 1.1)
    k.pop()
  }
  polyRoof(k, M.roofDark, h + TH, 6.1, 1.9, 1.9)
  k.add(M.charred, CYL, 0, h + TH + 2.5, 0, 0, 1.95, 1.6, 1.95)
  for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 + 0.39; k.box(M.interior, Math.sin(a) * 1.93, h + TH + 2.3, Math.cos(a) * 1.93, 0.7, 0.8, 0.08, a) }
  polyRoof(k, M.roofDark, h + TH + 3.2, 3.5, 0.15, 2.2)
  k.add(M.gold, CONE, 0, h + TH + 6.2, 0, 0, 0.16, 1.9, 0.16)
  k.solidCirc(0, 0, 6, h + TH, h + TH + 2.5, true)
  for (let i = 0; i < 8; i++) if (i % 2) { const a = (i * Math.PI) / 4; fireBowl(k, Math.sin(a) * (r - 0.9), h, Math.cos(a) * (r - 0.9), 0.8) }
  k.pop()
}

/** cross-walls with barred gates that close the cell lanes off from the front court */
function laneWall(k: Kit, s: number) {
  const M = mats(), z = -1.4, H = 3.8
  k.push(0, 0, z)
  for (const [x0, x1] of [[9.4, 10.9], [14.7, 19.6]]) {
    k.box(M.jailWall, (s * (x0 + x1)) / 2, -0.3, 0, x1 - x0, H + 0.3, 1.0)
    k.box(M.jailBase, (s * (x0 + x1)) / 2, H, 0, x1 - x0 + 0.2, 0.25, 1.3)
    k.solidBox((s * (x0 + x1)) / 2, 0, (x1 - x0) / 2, 0.5, -0.8, H + 1)
  }
  k.box(M.charred, s * 12.8, H - 0.5, 0, 4.2, 0.55, 0.8)
  for (let i = -3; i <= 3; i++) k.add(M.iron, CONE, s * 12.8 + i * 0.55, H + 0.4, 0, 0, 0.07, 0.8, 0.07)
  // a barred gate, standing open against the wall
  k.push(s * 14.6, 0.08, -0.2, s * 1.75)
  bars(k, -s * 1.75, 0, 0, 3.3, 2.9, 0.05, 0.3)
  for (const x of [-0.1, -3.4]) k.box(M.iron, s * x, 0, 0, 0.14, 3.0, 0.14)
  k.pop()
  const ex = s * (14.6 - 3.4 * Math.cos(1.75)), ez = -0.2 - 3.4 * Math.sin(1.75)
  k.solidSeg(s * 14.6, -0.2, ex, ez, 0.08, -0.5, 3)
  torch(k, s * 10.2, 2.3, 0.5)
  torch(k, s * 15.6, 2.3, 0.5)
  k.pop()
}

/** a stone lookout on the island's shoulder with rails, a fire bowl and a view up the chains */
function lookout(k: Kit, s: number) {
  const M = mats(), x = s * 37.4, z = 14.5, y = k.gy(x, z)
  k.push(x, y, z, (s * Math.PI) / 5)
  k.add(M.jailBase, prism(oct(2.9), -1.6, 0.12), 0, 0, 0)
  k.add(M.jailFloor, prism(oct(2.7), 0.12, 0.17), 0, 0, 0)
  for (let i = 0; i < 4; i++) k.flat('prison', 0, 0, 2.9 * Math.tan(Math.PI / 8), 2.9, 0.17, (i * Math.PI) / 4)
  for (const q of [0, 1, 7]) {
    const a = (q * Math.PI) / 4, h = Math.PI / 8, R = 2.7 / C8, A: P = [R * Math.sin(a - h), R * Math.cos(a - h)], B: P = [R * Math.sin(a + h), R * Math.cos(a + h)]
    parapet(k, ...A, ...B, 0.17)
  }
  fireBowl(k, -1.9, 0.17, 1.2, 0.8)
  k.clearBox(0, 0, 3.4, 3.4)
  k.pop()
}

/** the landing at either end of the walkable chain. Frame: the deck leaves at z = 0 toward −z, top at y = 0 */
function landing(k: Kit, depth: number, hw: number, foot: number, drop: number) {
  const M = mats()
  k.box(M.jailFloor, 0, -0.3, depth / 2, hw * 2, 0.3, depth)
  k.box(M.jailBase, 0, -0.62, depth / 2, hw * 2 + 0.3, 0.34, depth + 0.3)
  k.box(M.jailWall, 0, -drop, depth / 2 + 0.6, hw * 2 - 0.4, drop - 0.6, depth - 1.2)
  k.box(M.iron, 0, -0.34, 0.06, 4.4, 0.36, 0.5)
  k.flat('chain', 0, depth / 2 - 0.15, hw, depth / 2 + 0.15, 0)
  // steps to the ground
  const run = Math.max(1, foot * 2.2), n = Math.max(2, Math.round(foot / 0.18))
  for (let i = 0; i < n; i++) k.box(M.jailWall, 0, -drop * 0.5, depth + (run * (i + 0.5)) / n, 4.4, drop * 0.5 - (foot * i) / n - 0.01, run / n + 0.02)
  k.ramp('chain', 0, 2.2, depth, 0, depth + run, -foot)
  for (const s of [-1, 1]) {
    // mooring pylons: bound black stone, an iron eye each, the curb chains run into them
    k.add(M.jailBase, batter(1.9, 2.2, 1.5, 4.4, true), s * 3.05, -0.4, 0.95)
    k.box(M.jailBase, s * 3.05, 3.9, 0.95, 1.9, 0.35, 1.9)
    for (const y of [0.35, 1.5, 2.9]) k.box(M.iron, s * 3.05, y, 0.95, 1.95 - y * 0.1, 0.3, 2.2 - y * 0.13)
    k.solidBox(s * 3.05, 0.95, 0.9, 1.05, -3, 4.2)
    k.add(M.iron, CYL, s * 2.05, 0.3, 0.3, 0, 0.42, 0.7, 0.42, Math.PI / 2)
    k.box(M.iron, s * 2.05, -0.05, 0.4, 0.8, 0.75, 0.3)
    k.solidBox(s * 2.15, 0.3, 0.3, 0.4, -1, 0.75)
    fireBowl(k, s * 3.05, 4.2, 0.95, 0.75)
    parapet(k, s * (hw - 0.2), 2.1, s * (hw - 0.2), depth - 0.1, 0, false)
    // struts from the underside to the cliff
    strut(k, M.iron, [s * 1.6, -0.7, 0.3], [s * 1.6, -drop + 0.4, Math.min(depth, drop * 0.8)], 0.16)
  }
  k.solidBox(0, depth / 2 + 0.4, hw, depth / 2 - 0.4, -drop, -0.35, 0, true)
  k.clearBox(0, depth / 2 + 0.7, hw + 0.4, depth / 2 + 1.2)
}

/** a giant's mooring in a cliff: a buttress of cut stone, an iron plate and the eye the chain hangs from. Returns the eye. */
/** a wedge of masonry: a narrow upright face at z = 0, widening and spreading as it runs 9 m back into the rock */
const BUTTRESS = (() => {
  const g = new THREE.BoxGeometry(1, 1, 9), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const back = p.getZ(i) < 0, top = p.getY(i) > 0
    p.setXYZ(i, Math.sign(p.getX(i)) * (back ? 4.6 : 2.2), top ? (back ? 4.6 : 1.9) : back ? -3.6 : -2.1, back ? -9 : 0)
  }
  g.computeVertexNormals()
  return g
})()
function mooring(k: Kit, L: Level, a: number, d: number, look: THREE.Vector3) {
  const M = mats(), R = wallRadius(L, a, d), x = L.cx + Math.cos(a) * R, z = L.cz + Math.sin(a) * R, y = L.topY - d
  k.at(x, y, z, Math.atan2(look.x - x, look.z - z))
  k.add(M.jailBase, BUTTRESS, 0, -0.3, 0.7)
  for (const s of [-1, 1]) k.box(M.iron, s * 1.75, -2.2, 0.62, 0.35, 3.8, 0.4)
  k.box(M.iron, 0, -1.9, 0.95, 3.0, 3.2, 0.5)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.add(M.iron, STUD, sx * 1.15, -0.3 + sy * 1.2, 1.25, 0, 0.24, 0.24, 0.2)
  for (const s of [-1, 1]) k.box(M.iron, s * 0.62, -1.1, 1.7, 0.4, 1.7, 1.6)
  k.add(M.iron, CYL, 0, -0.25, 2.1, 0, 0.34, 1.9, 0.34, 0, Math.PI / 2)
  k.solidBox(0, -1.2, 2.6, 2.4, -4, 2.2)
  const e = new THREE.Vector3(0, -0.25, 2.3).applyMatrix4(k.F)
  return e
}
/** the great chains: angle and depth on the Battle Island's cliff, then on Dragon Hail's, and their sag */
const GIANTS: [number, number, number, number, number][] = [
  [-0.2, 6.5, DH.ang - 0.44, 4.2, 6.5], [0.2, 8.5, DH.ang - 0.86, 5.6, 9], [-0.88, 6.0, DH.ang + 0.46, 4.0, 6],
]

function islandBuild() {
  const k = new Kit(dragonHail), M = mats(), home = () => k.at(dragonHail.cx, YARD, dragonHail.cz, DH.yaw)
  home()
  // ---- the floor of the yards, open where stairs go down
  for (const [x0, x1, z0, z1] of [[-19.6, 19.6, 10.05, 14.2], [-3.1, 3.1, 14.2, 20.6], [-19.6, -2.95, 1, 10.05], [2.95, 19.6, 1, 10.05], [-19.6, 19.6, -19.4, 1], [-19.6, 11.0, -25.6, -19.4], [11.0, 19.6, -25.6, -24.55]]) {
    k.box(M.jailFloor, (x0 + x1) / 2, FLOOR - 0.35, (z0 + z1) / 2, x1 - x0, 0.35, z1 - z0)
    k.flat('prison', (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, FLOOR)
  }
  k.clearBox(0, (WZ0 + WZ1) / 2, WX + 4.2, (WZ1 - WZ0) / 2 + 4.4)
  // ---- walls and towers
  for (const s of [-1, 1] as const) {
    rampart(k, s < 0 ? -WX : 9.4, WZ1, s < 0 ? -9.4 : WX, WZ1, 1)
    rampart(k, s * WX, WZ1, s * WX, WZ0, s as 1 | -1)
    tower(k, s * WX, WZ1, true)
    tower(k, s * WX, WZ0, false)
    // stairs from the court to the front wall's walk; its inner edge is open only where they arrive
    stair(k, s * 10.4, 0.95, 7.4, FLOOR, 15.6, WH - 0.36)
    parapet(k, s * 11.5, 15.62, s * 17.8, 15.62, WH - 0.36, false)
    parapet(k, s * (WX - 1.38), WZ1 - 3.2, s * (WX - 1.38), WZ0 + 3.4, WH - 0.36, false)
    laneWall(k, s)
  }
  rampart(k, WX, WZ0, -WX, WZ0, 1)
  parapet(k, -WX + 3.4, WZ0 + 1.38, WX - 3.4, WZ0 + 1.38, WH - 0.36, false)
  gatehouse(k)
  // ---- cells along both lanes
  k.push(-17.4, 0, -13, Math.PI / 2); cells(k, 5, 4); k.pop()
  k.push(17.4, 0, -10.2, -Math.PI / 2); cells(k, 4, 3.9); k.pop()
  // ---- the front court: guardhouse and armoury
  k.push(-15.6, 0, 3.4, Math.PI / 2); guardhouse(k, 6.6, 5.2, true); k.pop()
  k.push(15.6, 0, 3.4, -Math.PI / 2); guardhouse(k, 6.6, 5.2, false); k.pop()
  for (const s of [-1, 1]) {
    fireBowl(k, s * 6.6, FLOOR, 11.4, 1.15)
    // a weapon rack under the wall
    k.push(s * 15.4, FLOOR, 7.5)
    for (const y of [0.5, 1.3]) k.box(M.charred, 0, y, 0, 2.2, 0.1, 0.12)
    for (const x of [-1.05, 1.05]) k.box(M.charred, x, 0, 0, 0.12, 1.5, 0.4)
    for (let i = 0; i < 6; i++) { k.add(M.woodDark, CYL6, -0.85 + i * 0.34, 1.05, 0.16, 0, 0.025, 2.1, 0.025, -0.12); k.add(M.iron, CONE, -0.85 + i * 0.34, 2.2, 0.04, 0, 0.05, 0.4, 0.05, -0.12) }
    k.solidBox(0, 0, 1.15, 0.3, -0.3, 1.6)
    k.pop()
  }
  keep(k)
  dungeon(k, DUNGEONS[0], 3.6, 1.2)
  dungeon(k, DUNGEONS[1], 2.2, 1.6)

  // ---- the road up from the chain: paved, lit, under a black gate
  k.box(M.jailFloor, 0, FLOOR - 0.35, (DH.rim - 9 + 20.6) / 2, 5.2, 0.35, DH.rim - 9 - 20.6)
  k.flat('prison', 0, (DH.rim - 9 + 20.6) / 2, 2.6, (DH.rim - 9 - 20.6) / 2, FLOOR)
  k.clearBox(0, 30, 3.2, 12)
  torii(k, 0, 31.4, 6.6, 6.2)
  for (const s of [-1, 1]) for (const z of [24.6, 28.6, 34.2]) {
    const y = k.gy(s * 3.7, z)
    k.box(M.jailBase, s * 3.7, y - 0.3, z, 0.8, 0.8, 0.8)
    k.box(M.iron, s * 3.7, y + 0.5, z, 0.14, 2.6, 0.14)
    k.box(M.iron, s * 3.35, y + 3.0, z, 0.9, 0.1, 0.1)
    cageLamp(k, s * 3.0, y + 3.0, z, 1.25)
    k.solidBox(s * 3.7, z, 0.4, 0.4, y - 0.6, y + 3)
    if (z < 34) swag(k, [s * 3.7, y + 2.4, z], [s * 3.7, y + 2.4, z === 24.6 ? 28.6 : 34.2], 0.9, 0.3)
  }
  for (const s of [-1, 1]) lookout(k, s)
  // stakes and forgotten graves in the outer yards
  {
    const r = rng(12)
    for (const [cx, cz] of [[-28.5, 4], [28.5, -4], [-28, -14]]) for (let i = 0; i < 7; i++) {
      const x = cx + (r() - 0.5) * 5, z = cz + i * 1.35 - 4, y = k.gy(x, z)
      k.box(M.stoneMoss, x, y - 0.2, z, 0.5, 0.35, 0.4, r())
      k.box(M.jailBase, x, y + 0.1, z, 0.3, 0.75 + r() * 0.45, 0.2, r() * 0.6, (r() - 0.5) * 0.25, (r() - 0.5) * 0.25)
      k.solidCirc(x, z, 0.28, y - 0.3, y + 1)
    }
  }
  // ---- basalt blades behind the fortress and on its shoulders; bare trees
  for (const [x, z, h, w] of [[-17, -43, 21, 3.6], [-24.5, -40, 15, 3.0], [-9.5, -44.5, 13, 2.6], [14.5, -43.5, 24, 4.0], [22, -41, 14, 2.8], [6, -45, 9.5, 2.2], [33.5, -34.5, 16, 3.2], [-35.5, -33, 18, 3.4], [43.4, -14, 9, 2.4], [-43.6, -13, 11, 2.6], [42.8, 24.5, 6.5, 1.8], [-42, 24, 7.5, 2.0], [10.5, 41.6, 5.2, 1.5], [-9.6, 41.8, 6.4, 1.7]] as const) spire(k, x, z, h, w, x * 0.31 + z)
  for (const [x, z, h] of [[-7.6, 30.5, 8.5], [9.5, 34.5, 7], [-31.5, 18.5, 9.5], [30, 22.5, 8], [-29.5, -4, 8.5], [29.5, 6, 9], [30.5, -18, 7.5], [-27.5, -24.5, 9], [-19, 35.5, 6.5], [20.5, 35, 7.5], [3, -33.4, 7]] as const) deadTree(k, x, z, h, x + z * 3)
  // a dragon's tail lies outside the west wall: keep walkers off it
  for (let i = 0; i < TAIL.length - 1; i++) k.solidSeg(TAIL[i][0], TAIL[i][1], TAIL[i + 1][0], TAIL[i + 1][1], 0.75, -1, 1.3)

  // ---- the landing of the walkable chain
  k.at(...at3(CHAIN.b, CHAIN.yb), DH.yaw + Math.PI)
  landing(k, 5.6, 3.6, CHAIN.yb - YARD - FLOOR, 4.5)
  for (const g of GIANTS) {
    const b = mooring(k, dragonHail, g[2], g[3], new THREE.Vector3(battle.cx + Math.cos(g[0]) * 48, 0, battle.cz + Math.sin(g[0]) * 34))
    ;(ends[GIANTS.indexOf(g)] ??= [] as unknown as [THREE.Vector3, THREE.Vector3])[1] = b
  }
  // broken chains trail from the rim: this is not the first time it was moored
  for (const [a, len] of [[DH.ang + 1.5, 15], [DH.ang - 1.5, 12], [DH.ang + 2.6, 18]]) {
    const R = wallRadius(dragonHail, a, 3) + 0.8, p = new THREE.Vector3(dragonHail.cx + Math.cos(a) * R, dragonHail.topY - 2.5, dragonHail.cz + Math.sin(a) * R)
    k.at(p.x, p.y, p.z, Math.atan2(Math.cos(a), Math.sin(a)))
    k.box(M.iron, 0, -0.9, -0.8, 1.8, 1.8, 1.2)
    const out: THREE.Matrix4[] = []
    hang((t) => p.clone().add(new THREE.Vector3(Math.cos(a) * t * 0.8, -len * t, Math.sin(a) * t * 0.8)), 3.1, 0.92, out, 0.5)
    links.giant.push(out)
  }
  return k
}
const at3 = (p: V2, y: number): P3 => [p[0], y, p[1]]
const ends: [THREE.Vector3, THREE.Vector3][] = []
/** where the dragon's tail lies on the ground outside the west wall (local x, z) — read by dragon.ts */
export const TAIL: P[] = [[-25.4, 2.4], [-27.2, 5.2], [-29.6, 7.6], [-32.0, 8.0], [-33.2, 5.8]]

/** the Battle Island's end: the stone landing past the fortress garden, and the moorings in its cliff */
function battleBuild() {
  const k = new Kit(battle)
  k.at(...at3(CHAIN.a, CHAIN.ya), DH.yaw)
  const g = -k.gy(0, 6.8)
  landing(k, 5.2, 3.6, g, 4.6)
  for (const [i, g] of GIANTS.entries()) (ends[i] ??= [] as unknown as [THREE.Vector3, THREE.Vector3])[0] = mooring(k, battle, g[0], g[1], new THREE.Vector3(dragonHail.cx + Math.cos(g[2]) * 45, 0, dragonHail.cz + Math.sin(g[2]) * 45))
  return k
}

/** the deck between the landings: collision follows the same curve the links hang on */
function walkway(k: Kit) {
  const { u0, u1, hw } = CHAIN, len = u1 - u0
  const [ax, az] = CHAIN.a, dx = (CHAIN.b[0] - ax) / len, dz = (CHAIN.b[1] - az) / len
  const under = (x: number, z: number, w: number) => {
    const u = (x - ax) * dx + (z - az) * dz, v = -(x - ax) * dz + (z - az) * dx
    return u >= -0.1 && u <= len + 0.1 && Math.abs(v) <= w ? chainY(Math.min(1, Math.max(0, u / len))) : null
  }
  k.surfs.push({ kind: 'chain', test: (x, z) => under(x, z, hw) })
  // the follow camera stays above the plates, and above the links along the edges
  camBlocks.push((x, y, z) => {
    const h = under(x, z, 2.9)
    return h !== null && y > h - 1 && (y < h + 0.35 || (y < h + 1.35 && under(x, z, 1.25) === null))
  })
  // the curb chains: short pieces, so their top follows the slope and never becomes a wall in mid-air
  k.at(0, 0, 0)
  for (let i = 0, n = Math.round(len / 0.9); i < n; i++) for (const s of [-1, 1]) {
    const a = i / n, b = (i + 1) / n, p = chainAxis(u0 + a * len, s * 2.05), q = chainAxis(u0 + b * len, s * 2.05), ya = chainY(a), yb = chainY(b)
    k.solidSeg(...p, ...q, 0.2, Math.min(ya, yb) - 0.4, Math.max(ya, yb) + 0.5)
  }
  const line = (v: number, up: number) => (t: number) => { const p = chainAxis(u0 + t * len, v); return new THREE.Vector3(p[0], chainY(t) + up, p[1]) }
  hang(line(0, 0), DECK.pitch, 1, links.deck, 0, false)
  for (const s of [-1, 1]) hang(line(s * 2.05, 0.2), 1.42, 0.44, links.curb, s * 0.6)
}
export const DECK = { pitch: 2.4 }
/** unit giant link: 4 m long, 2.7 m wide, bar 0.42 m; its pitch when interlocked */
export const LINK = { L: 4, W: 2.7, r: 0.42 }

// ---------- assembly ----------
const out = (k: Kit, L: Level) => ({ L, meshes: k.meshes(), solids: k.solids, surfs: k.surfs, clear: k.clear, paints: k.paints, glows: new Float32Array(k.glows), beds: k.beds })
let cached: ReturnType<typeof out>[] | undefined
export const dragonBuilds = () => (cached ??= (() => {
  const isle = islandBuild(), high = battleBuild()
  walkway(isle)
  ends.forEach(([a, b], i) => { const l: THREE.Matrix4[] = []; hang(sagging(a, b, GIANTS[i][4]), 3.24, 1, l, 0.4); links.giant.push(l) })
  return [out(isle, dragonHail), out(high, battle)]
})())
for (const [i, L] of [dragonHail, battle].entries()) groundBlocks.push({ L, fn: covers(() => dragonBuilds()[i].clear) })

// ---------- planting (shared instanced systems) ----------
const tree = (kind: TreeKind, x: number, z: number, s = 1) => ({ kind, L: dragonHail, x: dhl(x, z)[0], z: dhl(x, z)[1], s, rot: x * 1.7 + z })
export const DH_TREES = [
  // a few cherries that nobody planted; dark pines and cedars on the shoulders
  tree('blossom', -11.5, 29.6, 0.95), tree('weeping', 29.5, 16.5, 1.0), tree('blossom', -30.8, -9.5, 0.85), tree('weeping', 27.5, -29.5, 0.9),
  tree('pine2', -24, 27.5, 1.0), tree('pine', 17.5, 30.2, 1.05), tree('pine2', 31.8, 0.5, 1.05), tree('pine', -32.6, 14.2, 0.95), tree('cedar', -31, -28.5, 1.15),
  tree('cedar', -28.6, -31.5, 0.95), tree('cedar', 27.2, -34.6, 1.1), tree('cedar', 31.6, -29.4, 1.2), tree('pine2', 12, -38.6, 0.95), tree('pine', -13.5, -38.4, 1.0), tree('cedar', 36.8, -26, 0.9),
]
export const DH_SHRUBS: [Level, number, number, number][] = ([[-6.4, 27.8, 0.5], [6.8, 29.4, 0.45], [-28.4, 12.5, 0.5], [29, 11.5, 0.5], [-29.5, -20.5, 0.45], [28.6, -24, 0.45], [15, 27.8, 0.4]] as const).map(([x, z, s]) => [dragonHail, ...dhl(x, z), s])
export const DH_ROCKS: RockSpot[] = (() => {
  const r = rng(808), list: RockSpot[] = []
  for (let i = 0; i < 400 && list.length < 46; i++) {
    const a = r() * TAU, d = 27 + r() * 17, x = Math.sin(a) * d, z = Math.cos(a) * d - 1, [wx, wz] = dhl(x, z)
    if (radialT(dragonHail, wx, wz) > 0.95 || (Math.abs(x) < 6 && z > 10) || Math.hypot(Math.abs(x) - 37.4, z - 14.5) < 5 || (Math.abs(x) < 26 && z < 22 && z > -32)) continue
    if (dragonHail.paths.some((p) => p.pts.some(([px, pz]) => Math.hypot(px - wx, pz - wz) < p.w + 1.9)) || TAIL.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 3)) continue
    const s = 0.5 + r() * r() * 1.7
    if (list.some((q) => Math.hypot(q.x - wx, q.z - wz) < q.s + s)) continue
    list.push({ L: dragonHail, x: wx, z: wz, s, sy: 0.7 + r() * 0.9 })
  }
  return list
})()
