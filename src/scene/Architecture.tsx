// The hero's house (upper sanctuary) and the thatched hut (lower garden), built with the shared carpentry kit.
import { useMemo } from 'react'
import * as THREE from 'three'
import { eachWall, footing, gableRoof, hipRoof, koshi, layPaths, leafBall, noren, pentRoof, railing, shoji, timberWalls, yukimi } from './carpentry'
import { casts, mats } from './materials'
import { CYL6, kasuga, Kit, woodpile } from './village'
import { LANTERNS } from './placements'
import { rng } from '../lib/noise'
import { heightAt, lower, upper, type Level } from './world'

export function groundMax(L: Level, x: number, z: number, hw: number, hd: number) {
  let h = -Infinity
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) h = Math.max(h, heightAt(L, x + (i / 2) * hw, z + (j / 2) * hd))
  return h
}

const DISC = new THREE.CylinderGeometry(1, 1, 1, 24)

/** Red paper lantern hanging from the eave. */
function chochin(k: Kit, x: number, y: number, z: number) {
  const M = mats()
  k.cyl(M.dark, x, y, z, 0.005, 0.3, true)
  k.ball(M.glowPaper, x, y - 0.18, z, 0.16, 0.21)
  for (const h of [0.0, -0.42]) k.cyl(M.lacquerDark, x, y + h, z, 0.1, 0.05)
  k.glow(x, y - 0.18, z, 0.8)
}

export const HOUSE = { x: -3.2, z: -3.7 }
/** Shared with the explore collision proxies: inner room, veranda platform, eave footprint. */
export const HOUSE_DIM = { W: 5.4, D: 3.6, WH: 2.1, VW: 7.0, VD: 5.2, roofHW: 4.25, roofHD: 3.25, roofH: 2.0 }
export const houseBase = () => groundMax(upper, HOUSE.x, HOUSE.z, 3.6, 2.8)

function house(k: Kit) {
  const M = mats(), base = houseBase(), { W, D, WH, VW, VD, roofHW, roofHD, roofH } = HOUSE_DIM
  k.at(HOUSE.x, base, HOUSE.z)
  const fl = 0.62, bay = W / 4, ex = -W / 2 + bay * 1.5
  footing(k, VW + 0.2, VD + 0.2, 0.28)
  // raised floor: planked engawa all round on stub posts and stones, dark underfloor behind
  k.box(M.dark, 0, 0.28, 0, VW - 0.5, 0.24, VD - 0.5)
  for (let i = 0, n = 26; i < n; i++) k.box(M.woodWarm, -VW / 2 + ((i + 0.5) * VW) / n, fl - 0.1, 0, VW / n - 0.015, 0.11, VD)
  for (const s of [-1, 1]) {
    k.box(M.woodDark, 0, fl - 0.22, s * (VD / 2 - 0.05), VW, 0.12, 0.1)
    k.box(M.woodDark, s * (VW / 2 - 0.05), fl - 0.22, 0, 0.1, 0.12, VD)
  }
  const outer: [number, number][] = []
  for (const s of [-1, 1]) for (const x of [-VW / 2 + 0.1, VW / 2 - 0.1]) outer.push([x, s * (VD / 2 - 0.1)])
  for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) k.cyl(M.stone, -VW / 2 + 0.2 + (i * (VW - 0.4)) / 6, 0.24, s * (VD / 2 - 0.16), 0.11, 0.18, true)
  for (const [x, z] of outer) {
    k.box(M.woodDark, x, 0.28, z, 0.15, fl - 0.28 + 2.5, 0.15)
    for (const [dx, dz, ry] of [[-Math.sign(x) * 0.26, 0, 0], [0, -Math.sign(z) * 0.26, Math.PI / 2]]) k.box(M.woodDark, x + dx, fl + 2.18, z + dz, 0.42, 0.11, 0.12, ry)
  }
  for (const s of [-1, 1]) {
    k.box(M.woodDark, 0, fl + 2.42, s * (VD / 2 - 0.1), VW + 0.2, 0.17, 0.16)
    k.box(M.woodDark, s * (VW / 2 - 0.1), fl + 2.42, 0, 0.16, 0.17, VD)
  }
  // the room: plaster above the lintel with a slatted ranma, sliding screens on three sides, boarded back
  k.box(M.plaster, 0, fl + WH, 0, W - 0.05, 0.42, D - 0.05)
  k.box(M.dark, 0, fl, -0.3, W - 0.3, WH, D - 0.9)
  eachWall(k, 0, 0, W, D, fl, (len, side) => {
    const n = side === 'front' || side === 'back' ? 4 : 3, b = len / n
    for (let i = 0; i <= n; i++) k.box(M.woodDark, -len / 2 + i * b, 0, 0, 0.16, WH + 0.4, 0.16)
    for (const h of [WH - 0.05, WH + 0.32]) k.box(M.woodDark, 0, h, 0, len + 0.3, 0.14, 0.18)
    k.box(M.washi, 0, WH + 0.12, 0.0, len - 0.2, 0.17, 0.03)
    for (let i = 1; i < len / 0.16; i++) k.box(M.woodDark, -len / 2 + i * 0.16, WH + 0.09, 0.02, 0.03, 0.23, 0.04)
    if (side === 'back') {
      k.box(M.woodAged, 0, 0, -0.03, len, WH, 0.06)
      for (let i = 1; i < len / 0.36; i++) k.box(M.woodAged, -len / 2 + i * 0.36, 0, 0.02, 0.05, WH, 0.04)
      koshi(k, 0, 0.95, 1.1, 0.7, 0.03)
      return
    }
    for (let i = 0; i < n; i++) if (side !== 'front' || i !== 1) for (const s of [-1, 1]) shoji(k, -len / 2 + (i + 0.5) * b + (s * (b - 0.16)) / 4, 0.02, (b - 0.16) / 2 - 0.02, WH - 0.1, s * 0.012)
  })
  // entrance: a glimpse of the lamplit room behind an indigo noren
  k.box(M.interior, ex, fl, D / 2 - 0.55, bay - 0.1, WH, 0.05)
  noren(k, M.cloth, ex, fl + WH - 0.12, bay - 0.16, D / 2 + 0.06)
  k.add(M.plaster, CYL6, ex, fl + WH - 0.42, D / 2 + 0.085, 0, 0.12, 0.012, 0.12, Math.PI / 2)
  // steps, porch and name plaque
  for (let i = 0; i < 3; i++) k.box(i ? M.woodWarm : M.stone, ex, 0.22 + i * 0.08, VD / 2 + 0.75 - i * 0.3, 1.6 - i * 0.1, 0.2 + i * 0.06, 0.35)
  for (const s of [-1, 1]) {
    k.box(M.stone, ex + s, k.gy(ex + s, VD / 2 + 0.75) - 0.15, VD / 2 + 0.75, 0.26, 0.24, 0.26)
    k.box(M.woodDark, ex + s, k.gy(ex + s, VD / 2 + 0.75), VD / 2 + 0.75, 0.13, fl + 1.9 - k.gy(ex + s, VD / 2 + 0.75), 0.13)
    k.box(M.woodDark, ex + s, fl + 1.72, VD / 2 + 0.35, 0.12, 0.13, 0.9)
  }
  k.box(M.woodDark, ex, fl + 1.8, VD / 2 + 0.75, 2.4, 0.14, 0.14)
  k.push(ex, fl + 1.93, VD / 2 + 0.28, Math.PI / 2)
  gableRoof(k, M.roof, 0, 0, 0, 1.0, 1.9, 0.72, 0.35, 0.28, M.woodAged)
  k.pop()
  k.box(M.woodDark, ex, fl + 1.42, VD / 2 + 0.84, 1.0, 0.36, 0.04)
  k.box(M.woodPale, ex, fl + 1.46, VD / 2 + 0.86, 0.9, 0.28, 0.04)
  // low rails on the engawa's sides and at the back
  for (const s of [-1, 1]) railing(k, s * (VW / 2 - 0.1), -VD / 2 + 0.15, s * (VW / 2 - 0.1), VD / 2 - 0.15, fl, 0.45, M.woodDark, false)
  railing(k, -VW / 2 + 0.15, -VD / 2 + 0.1, VW / 2 - 0.15, -VD / 2 + 0.1, fl, 0.45, M.woodDark, false)
  hipRoof(k, { hw: roofHW, hd: roofHD, h: roofH, curve: 1.75, lift: 0.4, tile: 0.8 }, 0, fl + 2.56, 0, M.roof)
  for (const s of [-1, 1]) chochin(k, s * (VW / 2 - 0.4), fl + 2.25, VD / 2 + 0.05)
  // katana-kake: lacquered stand with two swords, on the veranda beside the entrance
  k.push(ex + 1.6, fl, VD / 2 - 0.45)
  k.box(M.lacquerDark, 0, 0, 0, 0.9, 0.06, 0.3)
  for (const s of [-1, 1]) k.box(M.lacquerDark, s * 0.38, 0.02, 0, 0.07, 0.6, 0.12)
  for (const [y, sheath] of [[0.32, M.lacquer], [0.52, M.lacquerDark]] as const) {
    k.bar(sheath, -0.38, 0.04, 0.5, 0.04, y, 0.022)
    k.bar(M.cloth, -0.68, 0.04, -0.42, 0.04, y, 0.02)
    k.bar(M.metal, -0.42, 0.04, -0.4, 0.04, y, 0.036)
  }
  k.pop()
}

export const HUT = { x: -0.7, z: 14.3, rot: -0.35 }
export const HUT_DIM = { W: 2.4, D: 1.9, WH: 1.55, roofHW: 1.85, roofHD: 1.55, roofH: 1.55 }
export const hutBase = () => groundMax(lower, HUT.x, HUT.z, 1.4, 1.2)

function hut(k: Kit) {
  const M = mats(), base = hutBase(), { W, D, WH, roofHW, roofHD, roofH } = HUT_DIM, fl = 0.45
  k.at(HUT.x, base, HUT.z, HUT.rot)
  footing(k, W + 0.4, D + 0.6, 0.24, 0, 0.1)
  for (let i = 0; i < 11; i++) k.box(M.woodAged, -(W + 0.6) / 2 + ((i + 0.5) * (W + 0.6)) / 11, fl - 0.09, 0.2, (W + 0.6) / 11 - 0.015, 0.1, D + 0.8)
  k.box(M.dark, 0, 0.2, 0.15, W + 0.2, 0.18, D + 0.4)
  timberWalls(k, { W, D, H: WH + 0.1, y: fl, skin: M.earthWall, board: M.woodAged, boardH: 0.6, rails: [], frontPosts: [-0.12] })
  shoji(k, -0.62, fl + 0.02, 0.86, WH - 0.12, D / 2 + 0.03)
  koshi(k, 0.55, fl + 0.72, 0.8, 0.55, D / 2 + 0.02)
  pentRoof(k, M.woodAged, 0.55, fl + 1.34, D / 2 + 0.02, 1.0, 0.3, 0.1)
  // round moon window on the garden side
  k.push(W / 2 + 0.01, fl + WH * 0.62, 0, Math.PI / 2)
  k.add(M.woodDark, DISC, 0, 0, 0.005, 0, 0.38, 0.05, 0.38, Math.PI / 2)
  k.add(M.washi, DISC, 0, 0, 0.02, 0, 0.32, 0.05, 0.32, Math.PI / 2)
  for (const x of [-0.12, 0.12]) k.box(M.woodDark, x, -0.29, 0.05, 0.02, 0.58, 0.02)
  k.box(M.woodDark, 0, -0.01, 0.05, 0.62, 0.02, 0.02)
  k.pop()
  hipRoof(k, { hw: roofHW, hd: roofHD, h: roofH, curve: 1.15, lift: 0.06, tile: 0.6 }, 0, fl + WH + 0.08, 0, M.thatch, false)
  const r = roofHW - roofHD
  k.add(M.thatch, CYL6, 0, fl + WH + roofH + 0.02, 0, 0, 0.2, r * 2 + 0.6, 0.18, 0, Math.PI / 2)
  k.bar(M.woodDark, -r - 0.35, 0, r + 0.35, 0, fl + WH + roofH + 0.22, 0.07)
  for (const x of [-0.25, 0.25]) for (const s of [-1, 1]) k.box(M.woodDark, x, fl + WH + roofH - 0.06, s * 0.09, 0.05, 0.36, 0.05, 0, s * 0.75)
  woodpile(k, -W / 2 - 0.45, -0.2)
  k.cyl(M.woodWarm, W / 2 + 0.4, k.gy(W / 2 + 0.4, D / 2 + 0.1) - 0.03, D / 2 + 0.1, 0.21, 0.55)
  for (const h of [0.08, 0.4]) k.cyl(M.dark, W / 2 + 0.4, k.gy(W / 2 + 0.4, D / 2 + 0.1) + h, D / 2 + 0.1, 0.216, 0.04)
  chochin(k, -0.62, fl + WH - 0.02, D / 2 + 0.55)
}

/** the hermit's kitchen garden: two framed beds of cabbages and leeks, and a row of staked tomatoes */
function kitchenGarden(k: Kit) {
  const M = mats(), r = rng(41)
  k.at(3.9, 0, 16.2, 0.25)
  const y = Math.max(k.gy(-1.4, -0.9), k.gy(1.4, -0.9), k.gy(0, 0), k.gy(-1.4, 0.8), k.gy(1.4, 0.8))
  footing(k, 3.35, 2.35, y - 0.06, 0, -0.04)
  for (const [cz, d] of [[-0.58, 0.95], [0.5, 0.95]]) {
    k.box(M.soil, 0, y - 0.35, cz, 3.0, 0.5, d - 0.06)
    for (const s of [-1, 1]) { k.box(M.woodAged, 0, y - 0.4, cz + (s * d) / 2, 3.12, 0.62, 0.07); k.box(M.woodAged, s * 1.53, y - 0.4, cz, 0.07, 0.62, d) }
  }
  for (let i = 0; i < 6; i++) for (const z of [-0.82, -0.36]) leafBall(k, -1.25 + i * 0.5, y + 0.2, z, 0.17 + r() * 0.05, 0.14)
  for (let i = 0; i < 15; i++) for (const s of [-1, 1]) k.box(M.leafDark, -1.35 + i * 0.19, y + 0.12, 0.24 + (r() - 0.5) * 0.06, 0.018, 0.34 + r() * 0.12, 0.03, r() * 3, 0, s * 0.18)
  for (let i = 0; i < 5; i++) {
    const x = -1.2 + i * 0.6, z = 0.72
    k.cyl(M.bamboo, x, y, z, 0.022, 1.15, true)
    for (let j = 0; j < 3; j++) leafBall(k, x + (r() - 0.5) * 0.08, y + 0.32 + j * 0.24, z + (r() - 0.5) * 0.08, 0.16 - j * 0.02, 0.15)
    for (let j = 0; j < 4; j++) k.ball(j === 3 ? M.clothOchre : M.lacquer, x + (r() - 0.5) * 0.3, y + 0.3 + r() * 0.45, z + 0.1 + r() * 0.08, 0.045)
  }
  k.bar(M.bamboo, -1.35, 0.72, 1.35, 0.72, y + 1.0, 0.014)
}

let cached: { meshes: ReturnType<Kit['meshes']>; glows: number[] } | undefined
export const homesBuild = () => {
  if (!cached) {
    const a = new Kit(upper), b = new Kit(lower)
    layPaths(a, upper)
    layPaths(b, lower)
    for (const l of LANTERNS) {
      const k = l.L === upper ? a : b
      k.at(0, 0, 0)
      if (l.kind === 'kasuga') kasuga(k, l.x, l.z, l.s)
      else yukimi(k, l.x, l.z, l.s, l.r, l.dy)
    }
    house(a)
    hut(b)
    kitchenGarden(b)
    cached = { meshes: [...a.meshes(), ...b.meshes()], glows: [...a.glows, ...b.glows] }
  }
  return cached
}

/** both homes: one merged mesh per material per island */
export function Homes() {
  const b = useMemo(homesBuild, [])
  return <group>{b.meshes.map(({ mat, geo }, i) => <mesh key={i} geometry={geo} material={mat} castShadow={casts(mat)} receiveShadow />)}</group>
}
