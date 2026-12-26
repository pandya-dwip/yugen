// The ground and rock of an island as geometry. No DOM and no textures: runs in a worker (see src/jobs).
import * as THREE from 'three'
import { noise3, smoothstep } from '../lib/noise'
import type { GroundBounds } from '../lib/groundBase'
import { cliffOf, heightAt, spurDrop, village, wallRadius, type Level } from './world'

const TAU = Math.PI * 2
const FIXED: Partial<Record<Level['name'], GroundBounds>> = {
  upper: { minX: -12.5, minZ: -12.5, size: 25 },
  lower: { minX: -5.5, minZ: 4, size: 15 },
  village: { minX: village.cx - 18, minZ: village.cz - 18, size: 36 },
}
export const boundsOf = (L: Level): GroundBounds => FIXED[L.name] ?? { minX: L.cx - L.span, minZ: L.cz - L.span, size: L.span * 2 }

export function topGeometry(L: Level, B: GroundBounds) {
  const huge = L.span > 22
  const big = L.span > 14
  const NR = huge ? 104 : big ? 96 : L.span > 9 ? 72 : 40, NS = huge ? 320 : big ? 340 : L.span > 9 ? 240 : 140, LIP = 2
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= NR + LIP; i++) {
    for (let j = 0; j <= NS; j++) {
      const a = (j / NS) * TAU
      const R = L.radius(a)
      let r: number, y: number
      if (i <= NR) {
        r = (i / NR) * R
        const x = L.cx + Math.cos(a) * r, z = L.cz + Math.sin(a) * r
        y = heightAt(L, x, z)
      } else {
        const e = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R)
        const rag = noise3(Math.cos(a) * R * 1.1, L.seed, Math.sin(a) * R * 1.1)
        r = R + (i === NR + 1 ? 0.1 + rag * 0.1 : 0.06 + rag * 0.08)
        y = e - (i === NR + 1 ? 0.1 : 0.22 + rag * 0.62)
      }
      const x = L.cx + Math.cos(a) * r, z = L.cz + Math.sin(a) * r
      pos.push(x, y, z)
      uv.push((x - B.minX) / B.size, (z - B.minZ) / B.size)
    }
  }
  for (let i = 0; i < NR + LIP; i++)
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j, b = a + NS + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // from afar: the same ground through every other ring and spoke (the ragged lip keeps its rings)
  const rings = [...Array.from({ length: NR / 2 + 1 }, (_, i) => i * 2), NR + 1, NR + LIP], coarse: number[] = []
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < NS; j += 2) {
      const a = rings[i] * (NS + 1) + j, b = rings[i + 1] * (NS + 1) + j
      coarse.push(a, a + 2, b, b, a + 2, b + 2)
    }
  const far = new THREE.BufferGeometry()
  for (const k of ['position', 'uv', 'normal']) far.setAttribute(k, g.attributes[k])
  far.setIndex(coarse)
  return { near: g, far }
}

export const DARK_BEDS = ['#5b5761', '#6d6871', '#4e4b56', '#676067', '#575462', '#5c4d4e']

export function bodyGeometry(L: Level, detail = 1) {
  const NS = Math.round((L.span > 14 ? 260 : 200) * detail), NV = 60 * detail, cliff = cliffOf(L)
  const pos: number[] = [], idx: number[] = []
  for (let j = 0; j <= NS; j++) {
    // one column per direction: turf lip → soil → cliff → belly, with the hanging spurs added below the cliff
    const a = (j / NS) * TAU, R = L.radius(a)
    const y0 = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R) - 0.22
    for (let i = 0; i <= NV; i++) {
      const v = i / NV, d = Math.pow(v, 1.12) * L.depth * 0.86, t = d / L.depth
      let r = i === 0 ? R - 0.02 : wallRadius(L, a, d)
      r = Math.max(0, r) * (1 - Math.pow(v, 9))
      const x = L.cx + Math.cos(a) * r, z = L.cz + Math.sin(a) * r
      pos.push(x, y0 * (1 - v * v) + L.topY * v * v - d - spurDrop(L, x, z) * smoothstep(cliff * 0.9, cliff + 0.3, t), z)
    }
  }
  for (let j = 0; j < NS; j++)
    for (let i = 0; i < NV; i++) {
      const a = j * (NV + 1) + i, b = a + NV + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  let g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g = g.toNonIndexed()
  g.computeVertexNormals()

  // per-face colours: dark topsoil, ochre subsoil, then alternating beds of rock, moss on the shelves, cooler toward the tips
  const rims = new Float32Array(721).map((_, i) => { const a = (i / 720) * TAU, R = L.radius(a); return heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R) })
  const p = g.attributes.position as THREE.BufferAttribute
  const nr = g.attributes.normal as THREE.BufferAttribute
  const cols = new Float32Array(p.count * 3)
  const top = new THREE.Color('#4b3626'), sub = new THREE.Color('#8a6a48')
  const beds = ['#8f8378', '#a89a86', '#776d66', '#b0a088', '#857a70', '#96806a'].map((h) => new THREE.Color(h))
  const moss = new THREE.Color('#56702f'), deep = new THREE.Color('#5a6070'), c = new THREE.Color()
  if (L.name === 'dragon') { // black-violet lava rock with rust-red seams
    top.set('#2c2527'), sub.set('#54443f'), moss.set('#3f4f34'), deep.set('#3f4258')
    DARK_BEDS.forEach((h, i) => beds[i].set(h))
  }
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
    const ny = (nr.getY(i) + nr.getY(i + 1) + nr.getY(i + 2)) / 3
    const n = noise3(x * 0.35, y * 0.5, z * 0.35), a = ((Math.atan2(z - L.cz, x - L.cx) + TAU) % TAU) * (720 / TAU), a0 = Math.min(719, Math.floor(a))
    const d = rims[a0] + (rims[a0 + 1] - rims[a0]) * (a - a0) - y, v = Math.min(1, d / L.depth)
    // beds dip gently across the island and wander with the noise
    const s = y * 0.85 + (x + z) * 0.05 + n * 1.7, k = Math.floor(s), q = smoothstep(0.72, 1, s - k), m = beds.length
    c.copy(beds[((k % m) + m) % m]).lerp(beds[(((k + 1) % m) + m) % m], q)
    const soil = 0.55 + noise3(x * 0.8, 2, z * 0.8) * 0.9 // the soil hangs lower in some places
    if (d < soil + 0.7) c.lerp(sub, 1 - smoothstep(soil * 0.7, soil + 0.7, d))
    if (d < soil) c.lerp(top, 1 - smoothstep(soil * 0.45, soil, d))
    const wet = noise3(x * 0.5 + 9, y * 0.12, z * 0.5) // damp streaks run down the face
    if (wet > 0.62) c.multiplyScalar(1 - (wet - 0.62) * 0.9)
    const mossy = Math.max(0, ny - 0.1) * 1.8 + (d < 4 ? (1 - d / 4) * 0.7 * Math.max(0, noise3(x * 0.8, y * 0.5, z * 0.8) - 0.35) : 0)
    c.lerp(moss, Math.min(0.85, mossy))
    c.lerp(deep, v * 0.4)
    c.multiplyScalar(0.94 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.2)
    for (let f = 0; f < 3; f++) c.toArray(cols, (i + f) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  return g
}
