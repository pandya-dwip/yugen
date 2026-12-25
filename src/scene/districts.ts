// The archipelago districts: the C-shaped mansion estate (west), the samurai training grounds (north), the hamlet
// (south), the scenic sanctuary and its spring crag (south-west), and the bridges that join them to the old world.
// Everything goes through the village Kit — merged per material per island, with collision, walk surfaces,
// grass-free ground, ground paint and lantern glows recorded from the same calls.
import * as THREE from 'three'
import { taperedTube } from '../lib/geometry'
import { rng, smoothstep } from '../lib/noise'
import { mats } from './materials'
import { dl, dojo, groundBlocks, hamlet, heightAt, hl, LINKS, mansion, ml, sanctuary, sl, spl, spring, type Level, type Link, type V2 } from './world'
import { BOX, CONE, CYL, CYL6, STAIR_LOG, bench, bridge, fence, gableRoof, gate, hipRoof, inBox, kasuga, Kit, koshi, laundry, noren, okiDoro, tsukubai, well, wedge, woodpile } from './village'
import { andon, bucket, eachWall, footing, layPaths, leafBall, pentRoof, potted, railing, shoji, timberWalls, windowPane } from './carpentry'
import type { TreeKind } from './placements'

type Mat = THREE.Material
const TAU = Math.PI * 2

// ---------- shared pieces ----------
/** push a frame on the highest ground under a footprint (hw × hd around x, z, rotated ry) */
export function site(k: Kit, x: number, z: number, ry: number, hw: number, hd: number, lift = 0.05) {
  k.push(x, 0, z, ry)
  let h = -Infinity
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) h = Math.max(h, k.gy((i / 2) * hw, (j / 2) * hd))
  k.pop()
  k.push(x, h + lift, z, ry)
  return h + lift
}
export { shoji }
/** a stone step whose top sits halfway between the ground and `top`'s floor */
export function stepStone(k: Kit, x: number, z: number, floor: number, w = 0.9, d = 0.5) {
  const M = mats(), g = k.gy(x, z), top = (g + floor) / 2 + 0.02
  k.box(M.stone, x, g - 0.2, z, w, top - g + 0.2, d)
  k.flat('stone', x, z, w / 2, d / 2, top)
  k.clearBox(x, z, w / 2 + 0.1, d / 2 + 0.1)
}

interface Hall { len: number; dep: number; eng: number; fl: number; wallH: number; kind: string; open?: [number, number] }
/**
 * A timber hall (local: x along the front, front at +z, y from its base): stone plinth, rooms behind sliding
 * shoji, a raised engawa veranda you can walk on, posts and beams. The roof is added by the caller.
 */
export function hall(k: Kit, o: Hall) {
  const M = mats(), { len, dep, eng, fl, wallH } = o
  const zb = -dep / 2, zw = dep / 2 - eng, zf = dep / 2, zc = (zb + zw) / 2, dr = zw - zb
  const bays = Math.max(2, Math.round(len / 1.8)), bw = len / bays
  footing(k, len + 0.1, dep + 0.1, fl - 0.3)
  for (let i = 0, n = Math.round(len / 0.3); i < n; i++) k.box(M.woodAged, -len / 2 + ((i + 0.5) * len) / n, fl - 0.12, (zw + zf) / 2 + 0.05, len / n - 0.015, 0.12, eng + 0.1)
  k.box(M.dark, 0, fl - 0.34, (zw + zb) / 2 + 0.1, len - 0.1, 0.3, dep - eng + 0.1)
  k.box(M.woodDark, 0, fl - 0.24, zf + 0.05, len + 0.12, 0.12, 0.08)
  k.box(M.plaster, 0, fl, zc, len - 0.06, wallH, dr - 0.06)
  // boarded wainscot with battens round the back and sides, and the ranma transom over the screens
  k.box(M.charred, 0, fl - 0.05, zc - 0.03, len, 0.9, dr - 0.1)
  for (let i = 1, n = Math.round(len / 0.36); i < n; i++) k.box(M.charred, -len / 2 + (i * len) / n, fl - 0.05, zb + 0.01, 0.045, 0.9, 0.05)
  for (const s of [-1, 1]) for (let i = 1, n = Math.round(dr / 0.36); i < n; i++) k.box(M.charred, (s * len) / 2, fl - 0.05, zb + (i * dr) / n, 0.05, 0.9, 0.045)
  k.box(M.woodDark, 0, fl + 0.85, zb - 0.01, len, 0.08, 0.1)
  for (const s of [-1, 1]) k.box(M.woodDark, (s * len) / 2, fl + 0.85, zc, 0.1, 0.08, dr)
  for (let i = 0; i <= bays; i++) {
    const x = -len / 2 + i * bw
    for (const z of [zb, zw]) k.box(M.woodDark, x, fl - 0.1, z, 0.2, wallH + 0.1, 0.2)
    k.box(M.woodDark, x, fl - 0.12, zf - 0.12, 0.17, wallH - 0.2, 0.17)
    if (i === bays) break
    const cx = x + bw / 2
    if (o.open && i >= o.open[0] && i <= o.open[1]) {
      // open bays: a glimpse of the polished floor and dark interior
      k.box(M.interior, cx, fl, zw - 0.9, bw - 0.18, 2.1, 0.05)
      k.box(M.woodWarm, cx, fl - 0.02, zw - 0.45, bw - 0.18, 0.04, 0.9)
    } else for (const s of [-1, 1]) shoji(k, cx + (s * bw) / 4, fl + 0.02, bw / 2 - 0.12, 2.0, zw + 0.06)
    if (i % 2 === 0) {
      k.push(cx, fl, zb, Math.PI)
      koshi(k, 0, 1.0, bw * 0.45, 0.8, 0.02)
      k.pop()
    }
  }
  k.box(M.woodDark, 0, fl + 2.06, zw + 0.08, len, 0.14, 0.12)
  for (let i = 0; i < bays; i++) {
    const cx = -len / 2 + (i + 0.5) * bw, h = Math.min(0.5, wallH - 2.6)
    k.box(M.washi, cx, fl + 2.22, zw + 0.01, bw - 0.3, h, 0.03)
    for (let j = 1; j < 9; j++) k.box(M.woodDark, cx - (bw - 0.3) / 2 + (j * (bw - 0.3)) / 9, fl + 2.22, zw + 0.035, 0.022, h, 0.022)
    // bracket arms from each veranda post
    if (i) k.box(M.woodDark, -len / 2 + i * bw, fl + wallH - 0.52, zf - 0.12, 0.62, 0.12, 0.13)
  }
  k.box(M.woodDark, 0, fl + wallH - 0.22, zw + 0.08, len + 0.1, 0.22, 0.14)
  k.box(M.woodDark, 0, fl + wallH - 0.4, zf - 0.12, len + 0.2, 0.24, 0.2)
  k.box(M.woodDark, 0, fl + wallH - 0.22, zb - 0.08, len + 0.1, 0.22, 0.14)
  for (const s of [-1, 1]) {
    k.box(M.woodDark, (s * len) / 2, fl + wallH - 0.22, zc, 0.14, 0.22, dr + 0.1)
    k.push((s * len) / 2, fl, zc, (s * Math.PI) / 2)
    koshi(k, 0, 1.0, 0.9, 0.8, 0.02)
    k.pop()
  }
  // collision: rooms; the veranda (walkable) with a solid skirt below so it can't be walked under
  k.solidBox(0, zc, len / 2 + 0.2, dr / 2 + 0.2, -1, fl + wallH + 0.5)
  k.flat(o.kind, 0, (zw + zf) / 2 + 0.05, len / 2 + 0.05, (zf - zw) / 2 + 0.1, fl)
  k.solidBox(0, (zw + zf) / 2 + 0.05, len / 2 + 0.2, (zf - zw) / 2 + 0.25, -1, fl - 0.45, 0, false)
  for (let i = 0; i <= bays; i++) k.solidCirc(-len / 2 + i * bw, zf - 0.12, 0.1, fl - 0.2, fl + wallH)
  k.clearBox(0, 0, len / 2 + 0.6, dep / 2 + 0.6)
  k.paintBox(0, 0, len / 2 + 0.8, dep / 2 + 0.8, 'rgba(120,106,84,0.85)', 0, 10)
  return { zb, zw, zf, bays, bw }
}
/** hip roof + its camera-blocking proxy */
export function roofOver(k: Kit, hw: number, hd: number, h: number, y: number, z = 0, tiles: Mat = mats().roof, ridge = true, lift = 0.28) {
  hipRoof(k, { hw, hd, h, curve: 1.45, lift, tile: 0.8 }, 0, y, z, tiles, ridge)
  k.solidBox(0, z, hw, hd, y - 0.25, y + h + 0.4, 0, true, false)
}
/** gilded ridge-end ornaments (shachihoko, simplified) */
export function shachi(k: Kit, x: number, y: number, z: number, s = 1) {
  const M = mats()
  for (const sx of [-1, 1]) {
    k.box(M.gold, x * sx, y, z, 0.16 * s, 0.42 * s, 0.22 * s, 0, 0, sx * 0.25)
    k.add(M.gold, CONE, x * sx + sx * 0.08 * s, y + 0.5 * s, z, 0, 0.11 * s, 0.24 * s, 0.11 * s, 0, -sx * 0.6)
  }
}
/** open hip-roofed pavilion (azumaya) with benches on two sides */
export function azumaya(k: Kit, x: number, z: number, ry: number, s: number, kind: string, tiles: Mat = mats().roof) {
  const M = mats()
  site(k, x, z, ry, s / 2, s / 2, 0.02)
  footing(k, s + 0.06, s + 0.06, 0.12)
  const p = s / 2 - 0.12
  for (const [px, pz] of [[-p, -p], [p, -p], [-p, p], [p, p]]) {
    k.box(M.woodDark, px, 0.1, pz, 0.14, 2.25, 0.14)
    k.solidCirc(px, pz, 0.1, -0.3, 2.3)
  }
  for (const a of [0, Math.PI / 2]) for (const sg of [-1, 1]) {
    k.push(0, 0, 0, a)
    k.box(M.woodDark, 0, 2.2, sg * p, s, 0.16, 0.12)
    k.pop()
  }
  // knee braces, and low lattice rails behind the seats
  for (const a of [0, 1, 2, 3]) {
    k.push(0, 0, 0, (a * Math.PI) / 2)
    for (const sg of [-1, 1]) k.box(M.woodDark, sg * (p - 0.2), 1.92, p, 0.07, 0.42, 0.07, 0, 0, sg * -0.8)
    k.pop()
  }
  railing(k, -p, -p, p, -p, 0.3, 0.72, M.woodDark, false)
  railing(k, -p, -p, -p, p, 0.3, 0.72, M.woodDark, false)
  k.box(M.woodWarm, 0, 0.52, -p + 0.2, s - 0.5, 0.06, 0.38)
  k.box(M.woodWarm, -p + 0.2, 0.52, 0.1, 0.38, 0.06, s - 0.7)
  for (const bx of [-s / 4, s / 4]) k.box(M.woodDark, bx, 0.12, -p + 0.2, 0.06, 0.4, 0.32)
  k.solidBox(0, -p + 0.2, s / 2 - 0.25, 0.22, 0, 0.58, 0, false)
  k.solidBox(-p + 0.2, 0.1, 0.22, s / 2 - 0.35, 0, 0.58, 0, false)
  hipRoof(k, { hw: s / 2 + 0.55, hd: s / 2 + 0.55, h: 1.15, curve: 1.6, lift: 0.22, tile: 0.6 }, 0, 2.36, 0, tiles, false)
  k.add(M.roofEdge, CONE, 0, 3.62, 0, 0, 0.13, 0.32, 0.13)
  k.ball(M.gold, 0, 3.83, 0, 0.06)
  k.solidBox(0, 0, s / 2 + 0.55, s / 2 + 0.55, 2.2, 3.7, 0, true, false)
  k.flat(kind, 0, 0, s / 2 + 0.14, s / 2 + 0.14, 0.12)
  k.clearBox(0, 0, s / 2 + 0.3, s / 2 + 0.3)
  k.pop()
}
/** raked gravel (karesansui) painted into the ground, with set rocks and rake rings around them */
function dryGarden(k: Kit, x: number, z: number, rx: number, rz: number, rot: number, rocks: [number, number, number][]) {
  const M = mats(), [wx, wz] = k.w(x, z), a = -(k.ry + rot), c = Math.cos(rot), sn = Math.sin(rot)
  const set = rocks.map(([lx, lz, r]) => {
    const px = x + lx * c + lz * sn, pz = z - lx * sn + lz * c
    return { px, pz, r, w: k.w(px, pz) }
  })
  k.paints.push((g, toPx, s) => {
    const [px, py] = toPx(wx, wz)
    g.save()
    g.translate(px, py)
    g.rotate(a)
    g.fillStyle = '#dcd5c5'
    g.beginPath()
    g.ellipse(0, 0, rx * s, rz * s, 0, 0, TAU)
    g.fill()
    g.save()
    g.clip()
    g.strokeStyle = 'rgba(150,140,122,0.7)'
    g.lineWidth = 2
    for (let y = -rz; y <= rz; y += 0.11) {
      g.beginPath()
      g.moveTo(-rx * s, y * s)
      g.lineTo(rx * s, y * s)
      g.stroke()
    }
    g.restore()
    g.strokeStyle = 'rgba(105,96,82,0.85)'
    g.lineWidth = 5
    g.beginPath()
    g.ellipse(0, 0, rx * s, rz * s, 0, 0, TAU)
    g.stroke()
    g.restore()
    for (const q of set) {
      const [qx, qy] = toPx(...q.w)
      g.fillStyle = '#dcd5c5'
      g.beginPath()
      g.arc(qx, qy, (q.r + 0.45) * s, 0, TAU)
      g.fill()
      g.strokeStyle = 'rgba(140,130,112,0.75)'
      g.lineWidth = 2
      for (let i = 1; i <= 3; i++) {
        g.beginPath()
        g.arc(qx, qy, (q.r + i * 0.13) * s, 0, TAU)
        g.stroke()
      }
    }
  })
  set.forEach((q, i) => {
    const y = k.gy(q.px, q.pz)
    k.ball(i % 2 ? M.stone : M.stoneMoss, q.px, y + q.r * 0.25, q.pz, q.r, q.r * 0.75)
    k.solidCirc(q.px, q.pz, q.r * 0.9, y - 0.3, y + q.r)
  })
  k.clearBox(x, z, rx, rz, rot)
}
/** wooden sword & spear rack (front at local +z) */
function weaponRack(k: Kit, x: number, z: number, ry: number) {
  const M = mats(), y = k.gy(x, z) - 0.02
  k.push(x, y, z, ry)
  for (const s of [-1, 1]) k.box(M.woodDark, s * 0.72, 0, 0, 0.09, 1.35, 0.3)
  for (const h of [0.45, 1.0]) k.box(M.woodDark, 0, h, -0.06, 1.55, 0.07, 0.12)
  for (let i = 0; i < 6; i++) k.box(M.woodWarm, -0.55 + i * 0.22, 0.1, 0.07, 0.035, 1.1, 0.03, 0, -0.12)
  for (const s of [-1, 1]) {
    k.cyl(M.woodDark, s * 0.45, 0, -0.14, 0.022, 2.25, true)
    k.add(M.metal, CONE, s * 0.45, 2.36, -0.14, 0, 0.032, 0.22, 0.032)
  }
  k.solidBox(0, 0, 0.8, 0.24, -0.3, 1.4)
  k.pop()
}
/** wooden training dummy with arms (mokujin) */
function mokujin(k: Kit, x: number, z: number, ry: number) {
  const M = mats(), y = k.gy(x, z) - 0.05
  k.push(x, y, z, ry)
  k.cyl(M.woodDark, 0, 0, 0, 0.17, 0.12, true)
  k.cyl(M.woodWarm, 0, 0.1, 0, 0.13, 1.55)
  for (const [h, a] of [[1.3, 0.55], [1.3, -0.55], [0.95, 0]]) k.box(M.woodAged, Math.sin(a) * 0.26, h, Math.cos(a) * 0.26, 0.06, 0.06, 0.5, a)
  k.box(M.woodAged, 0.08, 0.4, 0.24, 0.07, 0.07, 0.45, 0.3, -0.4)
  k.cyl(M.rope, 0, 1.45, 0, 0.14, 0.16)
  k.solidCirc(0, 0, 0.3, -0.3, 1.7)
  k.pop()
}
/** striking post wrapped in straw rope (makiwara) */
function makiwara(k: Kit, x: number, z: number) {
  const M = mats(), y = k.gy(x, z) - 0.05
  k.box(M.woodAged, x, y - 0.3, z, 0.11, 1.55, 0.09)
  k.box(M.rope, x, y + 0.85, z + 0.01, 0.15, 0.32, 0.13)
  k.solidCirc(x, z, 0.13, y - 0.3, y + 1.3)
}
/** archery target face (mato) on a wall facing local +z */
function mato(k: Kit, x: number, y: number, z: number, r: number) {
  const M = mats()
  ;[1, 0.78, 0.62, 0.42, 0.27, 0.12].forEach((f, i) => k.add(i % 2 ? M.dark : M.plaster, CYL, x, y, z + i * 0.008, 0, r * f, 0.03, r * f, Math.PI / 2))
}
/** straw practice target on a little stand, facing local +z */
function strawTarget(k: Kit, x: number, z: number, ry: number) {
  const M = mats(), y = k.gy(x, z) - 0.03
  k.push(x, y, z, ry)
  for (const s of [-1, 1]) k.box(M.woodDark, s * 0.35, 0, -0.12, 0.07, 1.1, 0.07, 0, s * 0.12)
  k.add(M.rope, CYL, 0, 1.05, 0, 0, 0.42, 0.24, 0.42, Math.PI / 2)
  mato(k, 0, 1.05, 0.125, 0.3)
  k.solidCirc(0, 0, 0.45, -0.3, 1.5)
  k.pop()
}
/** taiko drum on a stand */
function taiko(k: Kit, x: number, z: number, ry: number) {
  const M = mats(), y = k.gy(x, z) - 0.03
  k.push(x, y, z, ry)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.woodDark, sx * 0.4, 0, sz * 0.25, 0.07, 0.95, 0.07)
  k.box(M.woodDark, 0, 0.6, 0, 0.9, 0.06, 0.6)
  k.add(M.lacquer, CYL, 0, 1.05, 0, 0, 0.42, 0.55, 0.42, Math.PI / 2)
  for (const s of [-1, 1]) k.add(M.plaster, CYL, 0, 1.05, s * 0.28, 0, 0.38, 0.01, 0.38, Math.PI / 2)
  k.solidCirc(0, 0, 0.5, -0.3, 1.5)
  k.pop()
}
/** tall nobori banner */
export function nobori(k: Kit, x: number, z: number, cloth: Mat, ry = 0) {
  const M = mats(), y = k.gy(x, z)
  k.push(x, y, z, ry)
  k.cyl(M.woodDark, 0, -0.2, 0, 0.03, 3.5, true)
  k.box(M.woodDark, 0.24, 3.15, 0, 0.5, 0.03, 0.03)
  k.box(cloth, 0.24, 1.45, 0, 0.42, 1.7, 0.012)
  k.solidCirc(0, 0, 0.06, -0.3, 3.3)
  k.pop()
}
/** raised wooden training platform (butai) — step straight onto it */
function platform(k: Kit, x: number, z: number, w: number, d: number, h: number, ry = 0) {
  const M = mats()
  site(k, x, z, ry, w / 2, d / 2, 0)
  for (let i = 0, n = Math.round(w / 0.26); i < n; i++) k.box(M.woodWarm, -w / 2 + ((i + 0.5) * w) / n, h - 0.1, 0, w / n - 0.015, 0.1, d)
  for (const s of [-1, 1]) {
    k.box(M.woodDark, 0, h - 0.3, (s * d) / 2, w + 0.04, 0.2, 0.06)
    k.box(M.woodDark, (s * w) / 2, h - 0.3, 0, 0.06, 0.2, d + 0.04)
  }
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.box(M.woodDark, (sx * (w - 0.2)) / 2, -0.5, (sz * (d - 0.2)) / 2, 0.14, h + 0.4, 0.14)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.box(M.woodDark, (sx * (w - 0.12)) / 2, h, (sz * (d - 0.12)) / 2, 0.1, 0.9, 0.1)
    k.solidCirc((sx * (w - 0.12)) / 2, (sz * (d - 0.12)) / 2, 0.08, h - 0.5, h + 0.9)
  }
  k.flat('platform', 0, 0, w / 2, d / 2, h)
  k.clearBox(0, 0, w / 2 + 0.2, d / 2 + 0.2)
  k.pop()
}
/** a paved stone floor painted into the ground, with a joint grid */
export function paved(k: Kit, x: number, z: number, hw: number, hd: number, rot = 0) {
  const [wx, wz] = k.w(x, z), a = -(k.ry + rot)
  k.paints.push((g, toPx, s) => {
    const [px, py] = toPx(wx, wz)
    g.save()
    g.translate(px, py)
    g.rotate(a)
    g.fillStyle = 'rgba(70,62,52,0.5)'
    g.fillRect(-hw * s - 4, -hd * s - 4, hw * 2 * s + 8, hd * 2 * s + 8)
    g.fillStyle = '#8f8570'
    g.fillRect(-hw * s, -hd * s, hw * 2 * s, hd * 2 * s)
    g.restore()
  })
  // cut slabs in running bond, each bedded a little differently
  const M = mats(), r = rng(Math.round(hw * 77 + hd * 13 + x * 5)), rows = Math.round((hd * 2) / 0.46), cols = Math.round((hw * 2) / 0.62)
  k.push(x, 0, z, rot)
  for (let j = 0; j < rows; j++) for (let i = 0; i <= cols; i++) {
    const w = (hw * 2) / cols, d = (hd * 2) / rows, a = Math.max(-hw, -hw + (i - (j % 2 ? 0.5 : 0)) * w), b = Math.min(hw, -hw + (i + (j % 2 ? 0.5 : 1)) * w)
    if (b - a < 0.1) continue
    const cx = (a + b) / 2, cz = -hd + (j + 0.5) * d
    k.box(r() < 0.25 ? M.stoneMoss : M.stone, cx, k.gy(cx, cz) - 0.07 + r() * 0.012, cz, b - a - 0.03, 0.1, d - 0.03, 0, (k.gy(cx, cz - 0.2) - k.gy(cx, cz + 0.2)) * -2.4, (k.gy(cx + 0.2, cz) - k.gy(cx - 0.2, cz)) * 2.4)
  }
  k.pop()
  k.clearBox(x, z, hw, hd, rot)
}
/** paper lantern hanging from a short arm, glowing at night */
export function hangLantern(k: Kit, x: number, y: number, z: number) {
  const M = mats()
  k.box(M.woodDark, x, y + 0.36, z, 0.03, 0.12, 0.03)
  k.cyl(M.paper, x, y, z, 0.13, 0.36, false)
  k.cyl(M.woodDark, x, y - 0.03, z, 0.1, 0.04, true)
  k.cyl(M.woodDark, x, y + 0.35, z, 0.1, 0.04, true)
  k.glow(x, y + 0.18, z, 0.75)
}

// ---------- 1. the mansion estate (local: mansion frame, +x = east toward the sanctuary) ----------
function mansionEstate() {
  const k = new Kit(mansion), M = mats()
  layPaths(k, mansion)
  const home = () => k.at(mansion.cx, 0, mansion.cz)
  home()
  // one floor level for the whole house so the verandas run on unbroken around the court
  let base = -Infinity
  for (let x = -11.5; x <= 8.5; x += 0.5) for (let z = -12.5; z <= 12.5; z += 0.5) if (Math.abs(z) > 7.2 || x < -5.2) base = Math.max(base, k.gy(x, z))
  base += 0.05
  const fl = 0.72

  // main hall (omoya): a long two-tier hall on the west, its veranda and porch facing the court
  k.push(-8.25, base, 0, Math.PI / 2)
  {
    const len = 24, dep = 5.5, wallH = 3.3, top = fl + wallH
    hall(k, { len, dep, eng: 1.2, fl, wallH, kind: 'house' })
    roofOver(k, len / 2 + 1.0, dep / 2 + 0.95, 1.9, top, 0, M.roof, false, 0.3)
    // the upper storey rises out of the lower roof; then the great roof with gilded ridge ends
    const L2 = len - 6, D2 = 2.9, zc = -0.35, y2 = top + 3.1
    k.box(M.plaster, 0, top + 0.3, zc, L2, y2 - top - 0.3, D2)
    for (let i = 0; i <= 10; i++) for (const s of [-1, 1]) k.box(M.woodDark, -L2 / 2 + (i * L2) / 10, top + 0.3, zc + (s * D2) / 2, 0.16, y2 - top - 0.3, 0.16)
    for (const s of [-1, 1]) {
      k.box(M.woodDark, 0, y2 - 0.2, zc + (s * D2) / 2, L2 + 0.1, 0.2, 0.18)
      k.box(M.woodDark, 0, top + 1.25, zc + (s * D2) / 2, L2 + 0.1, 0.12, 0.16)
      k.box(M.woodDark, 0, top + 1.3, zc + s * (D2 / 2 + 0.26), L2 + 0.3, 0.07, 0.4)
      railing(k, -L2 / 2 - 0.1, zc + s * (D2 / 2 + 0.42), L2 / 2 + 0.1, zc + s * (D2 / 2 + 0.42), top + 1.37, 0.5, M.lacquerDark, false)
      for (let i = 0; i < 10; i++) {
        k.push(-L2 / 2 + ((i + 0.5) * L2) / 10, top + 1.38, zc + (s * D2) / 2, s > 0 ? 0 : Math.PI)
        shoji(k, -0.42, 0, 0.78, 1.1, 0.06)
        shoji(k, 0.42, 0, 0.78, 1.1, 0.06)
        k.pop()
      }
    }
    for (const s of [-1, 1]) k.box(M.woodDark, (s * L2) / 2, y2 - 0.2, zc, 0.16, 0.2, D2)
    roofOver(k, L2 / 2 + 1.1, D2 / 2 + 1.1, 2.4, y2, zc)
    shachi(k, L2 / 2 + 1.1 - (D2 / 2 + 1.1) + 0.12, y2 + 2.45, zc, 1.2)
    // chidori gable on the court face of the great roof
    k.push(0, y2 + 0.55, zc + D2 / 2 + 0.3, Math.PI / 2)
    gableRoof(k, M.roof, 0, 0, 0, 1.6, 2.6, 1.05, 0.35, 0.3, M.plaster)
    k.pop()
    // entrance porch (genkan) with its own gable, steps up to the veranda
    const pz = dep / 2 + 1.55
    for (const s of [-1, 1]) {
      const g = k.gy(s * 1.15, pz)
      k.box(M.stone, s * 1.15, g - 0.15, pz, 0.34, 0.3, 0.34)
      k.box(M.woodDark, s * 1.15, g, pz, 0.2, top - 0.5 - g, 0.2)
      k.solidCirc(s * 1.15, pz, 0.14, g - 0.3, top)
    }
    k.box(M.woodDark, 0, top - 0.62, pz, 2.6, 0.2, 0.22)
    k.push(0, top - 0.5, dep / 2 + 0.8, Math.PI / 2)
    gableRoof(k, M.roof, 0, 0, 0, 2.9, 2.9, 1.05, 0.4, 0.3, M.woodDark)
    k.pop()
    k.box(M.woodPale, 0, top - 0.3, pz + 0.12, 0.9, 0.42, 0.05) // family name board
    k.box(M.gold, 0, top + 0.62, pz + 0.75, 0.22, 0.22, 0.05)
    k.solidBox(0, dep / 2 + 0.8, 1.9, 1.5, top - 0.7, top + 0.7, 0, true, false)
    stepStone(k, 0, dep / 2 + 0.42, fl, 2.2, 0.6)
    for (const x of [-7.6, 7.6]) stepStone(k, x, dep / 2 + 0.38, fl, 1.0, 0.5)
  }
  k.pop()
  // wings: north and south, each a long single-roof hall whose veranda faces the court
  for (const s of [-1, 1]) {
    k.push(1.25, base, s * 9.75, s < 0 ? 0 : Math.PI)
    const len = 13.5, dep = 4.5, wallH = 2.9, top = fl + wallH
    hall(k, { len, dep, eng: 1.2, fl, wallH, kind: 'house' })
    roofOver(k, len / 2 + 1.0, dep / 2 + 0.95, 2.1, top)
    shachi(k, len / 2 + 1.0 - (dep / 2 + 0.95) + 0.1, top + 2.13, 0, 0.9)
    for (const x of [-3.4, 1.8]) stepStone(k, x, dep / 2 + 0.38, fl, 1.0, 0.5)
    k.pop()
  }

  // the court's east side: tiled plaster walls and the great roofed gate
  fence(k, [[8.4, -8.9], [8.4, -1.45]], 'wall', 501)
  fence(k, [[8.4, 1.45], [8.4, 8.9]], 'wall', 502)
  k.push(8.4, 0, 0, Math.PI / 2)
  {
    const w = 2.6, y = Math.min(k.gy(-w / 2, 0), k.gy(w / 2, 0), k.gy(0, 0)) - 0.05
    for (const s of [-1, 1]) {
      k.box(M.stone, (s * w) / 2, y - 0.15, 0, 0.48, 0.28, 0.48)
      k.box(M.woodDark, (s * w) / 2, y - 0.2, 0, 0.3, 3.2, 0.3)
      k.box(M.stone, (s * w) / 2, y - 0.12, -0.8, 0.32, 0.24, 0.32)
      k.box(M.woodDark, (s * w) / 2, y - 0.2, -0.8, 0.2, 2.75, 0.2)
      k.box(M.woodDark, (s * w) / 2, y + 2.35, -0.4, 0.16, 0.18, 1.0)
      k.box(M.woodAged, s * (w / 2 - 0.12), y + 0.02, -0.72, 0.07, 2.45, w / 2 - 0.15) // door leaves, swung open
      for (const h of [0.5, 1.4, 2.2]) k.box(M.metal, s * (w / 2 - 0.08), y + h, -0.72, 0.02, 0.05, w / 2 - 0.2)
      k.solidCirc((s * w) / 2, 0, 0.22, y - 0.3, y + 3)
      k.solidCirc((s * w) / 2, -0.8, 0.15, y - 0.3, y + 3)
      k.solidSeg(s * (w / 2 - 0.12), -0.15, s * (w / 2 - 0.12), -1.3, 0.06, y - 0.3, y + 2.5)
    }
    k.box(M.woodDark, 0, y + 2.75, 0, w + 0.9, 0.24, 0.3)
    k.box(M.woodDark, 0, y + 2.3, 0, w + 0.3, 0.18, 0.22)
    k.box(M.woodPale, 0, y + 2.42, 0.14, 1.1, 0.3, 0.04)
    k.push(0, y + 2.98, -0.4)
    gableRoof(k, M.roof, 0, 0, 0, w + 0.6, 1.5, 0.8, 0.55, 0.45)
    k.pop()
    shachi(k, w / 2 + 0.85, y + 3.78, -0.4, 0.7)
    k.solidBox(0, -0.4, w / 2 + 1.2, 1.4, y + 2.6, y + 4, 0, true, false)
    k.clearBox(0, -0.4, w / 2 + 0.4, 1.0)
  }
  k.pop()
  // the approach: lanterns pair by pair from the bridge to the gate
  for (const x of [10.6, 13.2]) for (const s of [-1, 1]) kasuga(k, x, s * 1.45, 0.85)

  // ---- the court: flower valley, pond, brook, paths, bridges, pavilion, training ground
  tsukubai(k, -4.75, -6.5, 0.7) // the brook's spring
  for (const [x, z, r] of [[-5.2, -6.0, 0.36], [-4.2, -6.95, 0.28], [-5.0, -7.0, 0.22]] as const) {
    const y = k.gy(x, z)
    k.ball(M.stoneMoss, x, y + r * 0.2, z, r, r * 0.7)
    k.solidCirc(x, z, r * 0.9, y - 0.3, y + r)
  }
  azumaya(k, 5.6, -5.0, 0.6, 2.4, 'pavilion')
  bench(k, 2.6, -6.4, 0, 1.2)
  bench(k, -0.9, 4.45, 0.05, 1.3, true)
  bench(k, -4.6, 3.6, -0.9, 1.1)
  kasuga(k, -1.9, 1.3, 0.75)
  kasuga(k, 6.7, -2.2, 0.7)
  for (const [x, z] of [[2.6, 4.0], [-3.9, -0.8], [4.7, 2.5], [2.4, -5.7], [-2.6, 4.0]] as const) okiDoro(k, x, z, 0.9)
  k.bed(-2.9, 6.2, 1.3, 0.45)
  k.bed(1.2, 6.5, 1.1, 0.4)
  k.bed(0.2, -6.4, 1.2, 0.4)
  k.bed(-4.8, 2.2, 0.35, 0.9)
  k.bed(6.9, 1.2, 0.45, 0.8, 0.2)
  // private training ground in the court's south-east corner, overlooked by the south wing's veranda
  paved(k, 5.3, 5.3, 2.35, 1.85)
  mokujin(k, 4.1, 4.4, 0.3)
  mokujin(k, 5.7, 4.2, -0.2)
  makiwara(k, 6.9, 4.5)
  weaponRack(k, 7.78, 5.8, -Math.PI / 2)
  strawTarget(k, 3.8, 6.6, Math.PI)
  // outside: the back garden behind the main hall
  for (const [x, z] of [[-13.2, -4.6], [-13.0, 4.8], [-15.2, 1.6]] as const) okiDoro(k, x, z, 1.0)
  bench(k, -12.8, 1.0, Math.PI / 2, 1.3, true)
  // east lawns outside the wall: clipped azaleas rolling like clouds, a seat facing the sea of mist
  for (const s of [-1, 1]) {
    for (const [x, z, r] of [[9.5, 3.0, 0.5], [9.45, 3.9, 0.62], [9.5, 4.9, 0.46], [9.5, 6.6, 0.52], [9.45, 7.5, 0.6], [13.0, 5.4, 0.72], [13.8, 4.8, 0.5], [13.7, 6.1, 0.46], [13.6, 9.6, 0.6], [12.9, 10.3, 0.48]] as const) {
      const y = k.gy(x, s * z)
      leafBall(k, x, y + r * 0.28, s * z, r, r * 0.72)
      k.solidCirc(x, s * z, r * 0.8, y - 0.4, y + r * 0.8)
    }
    bench(k, 14.7, s * 8.0, Math.PI / 2, 1.3, true)
    okiDoro(k, 14.5, s * 5.6, 0.95)
    k.bed(12.4, s * 3.0, 0.8, 0.35)
  }
  for (const [x, z, r] of [[-12.4, -8.2, 0.7], [-13.2, -9.0, 0.52], [-12.3, 7.8, 0.66], [-13.1, 8.6, 0.5], [-12.4, 9.4, 0.46], [-14.6, 3.2, 0.6], [-15.3, 3.9, 0.45]] as const) {
    leafBall(k, x, k.gy(x, z) + r * 0.28, z, r, r * 0.72)
    k.solidCirc(x, z, r * 0.8, k.gy(x, z) - 0.4, k.gy(x, z) + r * 0.8)
  }
  // bridges of the court: an arched bridge over the pond and a little one over the brook
  bridge(k, { kind: 'long', a: ml(0.4, 2.7), b: ml(1.4, -4.0), arch: 0.5, hw: 0.62, L: mansion })
  bridge(k, { kind: 'foot', a: ml(-3.17, -2.91), b: ml(-1.33, -4.29), arch: 0.2, hw: 0.5, L: mansion })
  home()
  return k
}

// ---------- 2. the training grounds (local: dojo frame; the sanctuary bridge arrives from the south) ----------
function trainingGrounds() {
  const k = new Kit(dojo), M = mats()
  layPaths(k, dojo)
  const home = () => k.at(dojo.cx, 0, dojo.cz)
  home()
  // the dojo hall: open front bays onto the practice yard
  site(k, -1.2, -4.4, 0, 5.0, 3.6)
  {
    const len = 8.5, dep = 5.5, fl = 0.62, wallH = 3.0, top = fl + wallH
    hall(k, { len, dep, eng: 1.2, fl, wallH, kind: 'house', open: [1, 3] })
    roofOver(k, len / 2 + 1.05, dep / 2 + 1.0, 2.8, top)
    shachi(k, len / 2 + 1.05 - (dep / 2 + 1.0) + 0.1, top + 2.83, 0, 0.8)
    k.push(0, top - 0.35, dep / 2 + 0.45, Math.PI / 2)
    gableRoof(k, M.roof, 0, 0, 0, 1.6, 3.2, 1.0, 0.35, 0.3, M.woodDark)
    k.pop()
    k.box(M.woodPale, 0, top - 0.55, dep / 2 + 0.02, 1.7, 0.5, 0.06) // name board
    for (let i = 0; i < 3; i++) k.box(M.dark, -0.5 + i * 0.5, top - 0.45, dep / 2 + 0.06, 0.18, 0.3, 0.01)
    for (const x of [-2.4, 0, 2.4]) stepStone(k, x, dep / 2 + 0.38, fl, 1.1, 0.5)
  }
  k.pop()
  // practice yard of raked sand, racks at its head, dummies along its foot, banners down one side
  k.paintBox(-0.8, 2.5, 4.4, 2.4, 'rgba(94,80,58,0.45)', 0, 6)
  k.paintBox(-0.8, 2.5, 4.3, 2.3, 'rgb(203,186,150)', 0, 2)
  k.clearBox(-0.8, 2.5, 4.4, 2.4)
  weaponRack(k, -4.6, 0.65, 0)
  weaponRack(k, 3.0, 0.65, 0)
  makiwara(k, -4.0, 5.2)
  makiwara(k, -2.4, 5.3)
  mokujin(k, 1.0, 5.2, 0.2)
  mokujin(k, 2.6, 5.3, -0.3)
  for (const [z, c] of [[0.9, M.clothRed], [2.4, M.cloth], [3.9, M.clothRed]] as const) nobori(k, -5.6, z, c, Math.PI / 2)
  taiko(k, 4.0, -1.0, -0.6)
  // two raised training platforms flank the entrance
  platform(k, -3.6, 7.3, 2.6, 2.6, 0.42)
  platform(k, 3.9, 6.9, 1.8, 1.8, 0.42, 0.15)
  // archery range on the west: earthen target bank under a roof, a shooting hall facing it
  {
    k.push(-7.2, k.gy(-7.2, -2.4) - 0.05, -2.4, 0)
    const w = 2.3
    k.add(M.soil, wedge(w, 1.6, 0.5, 1.9), 0, 0, -0.2)
    k.box(M.woodAged, 0, 0, -1.05, w + 0.2, 2.3, 0.12)
    for (const s of [-1, 1]) for (const z of [-1.0, 0.6]) k.box(M.woodDark, (s * (w + 0.1)) / 2, 0, z, 0.12, 2.35, 0.12)
    k.push(0, 2.3, -0.2)
    gableRoof(k, M.roof, 0, 0, 0, w + 0.2, 1.7, 0.5, 0.35, 0.3, M.woodDark)
    k.pop()
    for (let i = 0; i < 3; i++) {
      k.box(M.woodDark, (i - 1) * 0.75, 0, 0.75, 0.04, 0.5, 0.04)
      mato(k, (i - 1) * 0.75, 0.75, 0.78, 0.29)
    }
    k.solidBox(0, -0.2, w / 2 + 0.2, 0.9, -0.3, 2.5)
    k.solidBox(0, -0.2, w / 2 + 0.4, 1.2, 2.2, 3.0, 0, true, false)
    k.clearBox(0, -0.2, w / 2 + 0.3, 1.1)
    k.pop()
    // shajo: a roofed shooting deck, open to the north
    site(k, -7.4, 5.0, Math.PI, 1.9, 1.2, 0)
    const W = 3.6, D = 2.2, f = 0.4
    footing(k, W, D, f - 0.08)
    k.box(M.woodWarm, 0, f - 0.08, 0, W, 0.08, D)
    k.box(M.woodAged, 0, f, -D / 2 + 0.05, W, 2.3, 0.08)
    for (const s of [-1, 1]) k.box(M.woodAged, (s * W) / 2, f, -D / 4, 0.08, 2.3, D / 2)
    for (const x of [-W / 2, 0, W / 2]) {
      k.box(M.woodDark, x, f, D / 2 - 0.08, 0.14, 2.3, 0.14)
      k.solidCirc(x, D / 2 - 0.08, 0.1, -0.3, 2.6)
    }
    for (let i = 0; i < 3; i++) k.box(M.woodDark, -0.8 + i * 0.5, f + 0.2, -D / 2 + 0.14, 0.03, 2.0, 0.03, 0, 0.06)
    hipRoof(k, { hw: W / 2 + 0.6, hd: D / 2 + 0.6, h: 1.1, curve: 1.4, lift: 0.18, tile: 0.7 }, 0, f + 2.3, 0, M.roof, false)
    k.flat('deck', 0, 0, W / 2, D / 2, f)
    k.solidBox(0, -D / 2 + 0.05, W / 2, 0.1, -0.3, f + 2.4)
    for (const s of [-1, 1]) k.solidBox((s * W) / 2, -D / 4, 0.1, D / 4, -0.3, f + 2.4)
    k.solidBox(0, 0, W / 2 + 0.6, D / 2 + 0.6, f + 2.1, f + 3.5, 0, true, false)
    k.clearBox(0, 0, W / 2 + 0.3, D / 2 + 0.3)
    k.pop()
  }
  // the stone meditation garden and its pavilion beside the koi pool
  dryGarden(k, 6.2, -4.4, 1.9, 1.4, 0.2, [[-0.8, 0.1, 0.42], [0.4, -0.35, 0.3], [0.95, 0.45, 0.22]])
  fence(k, [[4.1, -6.1], [8.0, -6.1]], 'bamboo', 601)
  azumaya(k, 5.3, -0.3, 0.35, 2.0, 'pavilion')
  bench(k, 6.3, -2.3, 0.2, 1.2, true)
  for (const [x, z] of [[4.3, -2.6], [8.1, -2.6], [6.9, 1.9]] as const) okiDoro(k, x, z, 0.9)
  for (const [x, z] of [[-5.2, -0.2], [3.6, -0.2]] as const) kasuga(k, x, z, 0.8)
  // the gate on the path from the sanctuary bridge, with lanterns either side
  {
    const b: V2 = [LINKS.dojo.b[0] - dojo.cx, LINKS.dojo.b[1] - dojo.cz], g: V2 = [b[0] * 0.8 + 0.1, b[1] * 0.8 + 0.6]
    k.push(g[0], 0, g[1], Math.atan2(b[0] - g[0], b[1] - g[1]))
    gate(k, 0, 0, 1.9)
    for (const s of [-1, 1]) kasuga(k, s * 1.6, -0.4, 0.75)
    k.pop()
  }
  k.bed(-6.6, -0.8, 0.4, 1.0)
  k.bed(1.6, -7.9, 1.3, 0.3)
  home()
  return k
}

// ---------- 3. the hamlet (local: hamlet frame) ----------
type RoofKind = 'thatch' | 'hip' | 'board' | 'kura' | 'shed'
export interface Cottage { W: number; D: number; H: number; p: number; wall: Mat; roof: RoofKind; door: 'doma' | 'koshi' | 'kura' | 'open'; band?: Mat; cloth?: Mat }
/** a small house (local: x along the front, front at +z, y from its base) */
export function cottage(k: Kit, o: Cottage) {
  const M = mats(), { W, D, H, p } = o, top = p + H
  footing(k, W + 0.1, D + 0.1, p)
  if (o.door === 'kura') {
    // storehouse: thick plaster over a tiled namako base with raised white joints
    k.box(o.wall, 0, p, 0, W, H, D)
    k.box(o.band ?? M.roofEdge, 0, p, 0, W + 0.04, 0.95, D + 0.04)
    eachWall(k, 0, 0, W + 0.04, D + 0.04, p, (len) => {
      const n = Math.round(len / 0.4)
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) for (const s of [-1, 1]) k.box(M.plaster, -len / 2 + ((i + 0.5) * len) / n, 0.22 + j * 0.44, 0.005, 0.045, 0.56, 0.03, 0, 0, s * 0.75)
      k.box(M.plaster, 0, 0.93, 0.01, len + 0.04, 0.09, 0.07)
      k.box(M.plaster, 0, H - 0.2, 0.03, len + 0.12, 0.2, 0.12)
    })
  } else timberWalls(k, { W, D, H, y: p, skin: o.wall, board: o.band ?? (o.wall === M.earthWall ? M.woodAged : undefined), boardH: 0.8, rails: [H - 0.45], frontPosts: o.door === 'doma' ? [-1.2, 0.34] : o.door === 'koshi' ? [-1.18, 0.02] : [] })
  // front
  k.push(0, p, D / 2)
  if (o.door === 'doma') {
    k.box(M.woodAged, -0.75, 0.0, 0.05, 0.7, 1.95, 0.06)
    k.box(M.woodAged, -0.1, 0.0, 0.08, 0.7, 1.95, 0.06)
    if (o.cloth) noren(k, o.cloth, -0.42, 2.0, 1.25, 0.15)
    koshi(k, 1.0, 0.85, 0.9, 0.75, 0.02)
  } else if (o.door === 'koshi') {
    koshi(k, -0.6, 0.02, 0.9, 1.9, 0.03)
    windowPane(k, M.washi, 0.75, 0.8, 0.9, 0.85)
    if (o.cloth) noren(k, o.cloth, -0.6, 2.0, 0.95, 0.12)
  } else if (o.door === 'kura') {
    k.box(M.plaster, 0, 0, 0.08, 1.3, 2.1, 0.16)
    k.box(M.dark, 0, 0.05, 0.17, 0.9, 1.75, 0.02)
    for (const s of [-1, 1]) k.box(M.metal, s * 0.2, 0.9, 0.19, 0.06, 0.06, 0.02)
    k.box(M.dark, 0, H - 0.8, 0.02, 0.5, 0.4, 0.04)
    for (let i = 0; i < 4; i++) k.box(M.metal, -0.18 + i * 0.12, H - 0.8, 0.05, 0.025, 0.4, 0.025)
  } else {
    k.box(M.interior, 0, 0, 0.02, W - 0.6, 1.9, 0.03)
    k.box(M.woodWarm, 0, 0.75, 0.45, W - 1.0, 0.07, 0.55) // workbench under the eave
    for (const s of [-1, 1]) k.box(M.woodDark, s * (W / 2 - 0.6), 0, 0.45, 0.07, 0.75, 0.5)
    for (let i = 0; i < 4; i++) k.box(M.metal, -0.6 + i * 0.4, 1.3, 0.05, 0.05, 0.4 + (i % 2) * 0.15, 0.02)
    k.solidBox(0, 0.45, W / 2 - 0.5, 0.3, -1, 0.85)
  }
  k.pop()
  for (const s of [-1, 1]) {
    k.push((s * W) / 2, p, 0, (s * Math.PI) / 2)
    if (o.door !== 'kura') {
      koshi(k, 0, 0.92, 0.75, 0.55, 0.02)
      if (H > 1.95) pentRoof(k, M.woodAged, 0, 1.56, 0.02, 1.05, 0.36, 0.13)
    }
    k.pop()
  }
  // roofs
  if (o.roof === 'thatch') {
    gableRoof(k, M.thatch, 0, top, 0, W, D, 2.2, 0.85, 0.5, M.woodAged)
    const rh = top + 2.2
    k.add(M.thatch, CYL6, 0, rh - 0.08, 0, 0, 0.3, W + 1.1, 0.26, 0, Math.PI / 2)
    k.bar(M.woodDark, -W / 2 - 0.55, 0, W / 2 + 0.55, 0, rh + 0.14, 0.1)
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(M.woodDark, -W / 2 + 0.3 + (i * (W - 0.6)) / 4, rh - 0.05, s * 0.1, 0.06, 0.45, 0.06, 0, s * 0.75)
  } else if (o.roof === 'hip') {
    hipRoof(k, { hw: W / 2 + 0.6, hd: D / 2 + 0.6, h: 1.35, curve: 1.4, lift: 0.16, tile: 0.55 }, 0, top, 0, M.roof)
  } else if (o.roof === 'board') {
    const h = 0.95, over = 0.6, g = gableRoof(k, M.woodAged, 0, top, 0, W, D, h, over, 0.35, M.woodAged)
    const r = rng(W * 100)
    for (const f of [0.35, 0.78]) for (const s of [-1, 1]) {
      const z = s * g.run * f, y = top + g.y(f, 0)
      k.box(M.woodDark, 0, y + 0.03, z, W + 0.6, 0.05, 0.06)
      for (let i = 0; i < 5; i++) k.ball(M.stone, -W / 2 + 0.2 + i * ((W - 0.4) / 4) + (r() - 0.5) * 0.2, y + 0.12, z, 0.1 + r() * 0.05, 0.08)
    }
  } else if (o.roof === 'kura') {
    for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) for (const z of [-D / 2 + 0.3, D / 2 - 0.3]) k.box(M.woodDark, x, top, z, 0.12, 0.25, 0.12)
    gableRoof(k, M.roof, 0, top + 0.25, 0, W, D, 1.0, 0.4, 0.35, M.plaster)
  } else {
    k.add(o.wall, wedge(W, D, 0.0, 0.6), 0, top, 0)
    pentRoof(k, M.woodAged, 0, top - 0.02, -D / 2 - 0.45, W + 0.7, D + 1.15, 0.86)
  }
  k.solidBox(0, 0, W / 2 + 0.14, D / 2 + 0.14, -0.6, top + 0.4)
  k.solidBox(0, 0, W / 2 + 0.7, D / 2 + 0.8, top - 0.1, top + (o.roof === 'thatch' ? 2.4 : 1.4), 0, true, false)
  k.clearBox(0, 0, W / 2 + 0.6, D / 2 + 0.8)
  k.paintBox(0, 0.4, W / 2 + 0.5, D / 2 + 0.9, 'rgba(128,108,78,0.8)', 0, 8)
}
/** a fenced vegetable patch: tilled rows of greens, a few bean poles */
function vegPatch(k: Kit, x: number, z: number, w: number, d: number, ry: number, seed: number) {
  const M = mats(), r = rng(seed)
  k.push(x, 0, z, ry)
  const y = k.gy(0, 0)
  k.box(M.soil, 0, y - 0.12, 0, w, 0.2, d)
  const rows = Math.max(2, Math.round(d / 0.45))
  for (let j = 0; j < rows; j++) {
    const zz = -d / 2 + (j + 0.5) * (d / rows)
    for (let i = 0; i < Math.round(w / 0.36); i++) leafBall(k, -w / 2 + 0.2 + i * 0.36, k.gy(-w / 2 + 0.2 + i * 0.36, zz) + 0.12, zz, 0.15 + r() * 0.04, 0.11)
  }
  for (let i = 0; i < 4; i++) k.cyl(M.bamboo, -w / 2 + 0.3 + i * 0.25, y, d / 2 - 0.15, 0.015, 1.3, true, 0, (i % 2 ? 1 : -1) * 0.08)
  k.solidBox(0, 0, w / 2, d / 2, y - 0.5, y + 0.45, 0, false)
  k.clearBox(0, 0, w / 2 + 0.1, d / 2 + 0.1)
  k.paintBox(0, 0, w / 2 + 0.15, d / 2 + 0.15, '#5a4030', 0, 3)
  fence(k, [[-w / 2 - 0.25, d / 2 + 0.25], [-w / 2 - 0.25, -d / 2 - 0.25], [w / 2 + 0.25, -d / 2 - 0.25], [w / 2 + 0.25, d / 2 + 0.25]], 'wood', seed + 1)
  k.pop()
}
function hamletBuild() {
  const k = new Kit(hamlet), M = mats()
  layPaths(k, hamlet)
  const home = () => k.at(hamlet.cx, 0, hamlet.cz)
  home()
  const houses: [number, number, number, Cottage][] = [
    [-4.8, -4.2, 0.64, { W: 4.2, D: 3.2, H: 2.1, p: 0.38, wall: M.earthWall, roof: 'thatch', door: 'doma', cloth: M.cloth }],
    [2.6, -3.8, -0.31, { W: 4.0, D: 3.0, H: 2.3, p: 0.42, wall: M.plaster, band: M.charred, roof: 'hip', door: 'koshi', cloth: M.clothOchre }],
    [6.4, 3.8, -1.88, { W: 3.6, D: 2.8, H: 2.0, p: 0.3, wall: M.woodWarm, roof: 'board', door: 'koshi', cloth: M.clothGreen }],
    [-1.4, 5.8, 2.84, { W: 2.8, D: 2.4, H: 2.6, p: 0.45, wall: M.plaster, band: M.roofEdge, roof: 'kura', door: 'kura' }],
    [-6.4, 3.4, 1.99, { W: 3.4, D: 2.6, H: 2.1, p: 0.2, wall: M.woodAged, roof: 'shed', door: 'open' }],
  ]
  for (const [x, z, ry, o] of houses) {
    site(k, x, z, ry, o.W / 2 + 0.2, o.D / 2 + 0.2)
    cottage(k, o)
    k.pop()
  }
  // yards and gardens
  vegPatch(k, -6.0, 6.0, 2.4, 1.5, 0.3, 701)
  vegPatch(k, 6.2, -2.6, 2.0, 1.4, -0.5, 703)
  well(k, 0.7, -1.95)
  well(k, -7.6, 1.6)
  woodpile(k, -8.3, 3.0, 0.4)
  tsukubai(k, 3.9, -1.5, 2.6)
  bench(k, -1.9, 2.6, 0.8, 1.1)
  // traces of the day: washing between two poles, buckets by the well, pots at the doors, a lamp by the workshop
  {
    const x = 3.4, z = -6.4, y = k.gy(x, z)
    for (const s of [-1, 1]) k.cyl(M.bamboo, x + s * 1.05, k.gy(x + s * 1.05, z) - 0.2, z, 0.035, 2.0, true)
    laundry(k, x, y + 1.7, z, 1.9, 17)
  }
  bucket(k, 1.35, -1.6)
  bucket(k, -7.0, 1.0)
  potted(k, 1.6, -2.0, 1, true)
  potted(k, -2.4, -3.0, 0.9)
  potted(k, 5.0, 2.7, 1)
  andon(k, -5.0, k.gy(-5.0, 4.4), 4.4, 0.7)
  bench(k, 2.4, 2.3, -0.4, 1.0, true)
  for (const [x, z, s] of [[-2.2, -1.4, 0.65], [3.1, 1.2, 0.62], [-4.2, 4.8, 0.6]] as const) kasuga(k, x, z, s)
  for (const [x, z] of [[-0.2, 3.3], [5.2, 1.0], [-3.9, -2.4], [0.4, -6.0], [-6.0, 1.9]] as const) okiDoro(k, x, z, 0.8)
  fence(k, [[4.6, -5.6], [4.6, -4.6], [5.0, -3.6]], 'bamboo', 711)
  fence(k, [[-7.8, 4.9], [-7.8, 2.4]], 'wood', 712)
  k.bed(-3.0, -2.3, 0.7, 0.3, 0.6)
  k.bed(1.9, -1.4, 0.6, 0.25, -0.3)
  k.bed(4.6, 4.9, 0.25, 0.8, -1.88)
  k.bed(-5.2, 1.85, 0.6, 0.25, 0.3)
  k.bed(-0.5, 4.0, 0.7, 0.22, 2.84)
  // a plank footbridge over the brook, by the storehouse
  bridge(k, { kind: 'foot', a: hl(0.9, 5.2), b: hl(3.5, 5.0), arch: 0.18, hw: 0.45, L: hamlet })
  home()
  return k
}

// ---------- 4. the scenic sanctuary and its spring crag ----------
function sanctuaryBuild() {
  const k = new Kit(sanctuary), M = mats()
  layPaths(k, sanctuary)
  const home = () => k.at(sanctuary.cx, 0, sanctuary.cz)
  home()
  azumaya(k, 3.6, 0.5, -1.3, 2.3, 'pavilion', M.roofGreen)
  dryGarden(k, 3.4, -4.3, 2.0, 1.35, -0.25, [[-0.9, 0.2, 0.45], [0.2, -0.3, 0.32], [0.75, 0.35, 0.2], [1.3, -0.2, 0.16], [-0.2, 0.55, 0.14]])
  bench(k, 3.2, -2.55, -0.25, 1.3, true)
  // the grand sakura's lantern and seat
  kasuga(k, -3.1, -3.3, 0.9)
  bench(k, -5.6, -2.6, 0.5, 1.2)
  // a terrace cantilevered over the clouds on the west rim
  {
    const x0 = -10.0, x1 = -13.7, hw = 1.4, zc = -0.8 // (clear of the Grand Village bridge beside it)
    let y = -Infinity
    for (let x = x0; x > -11.3; x -= 0.2) for (const z of [zc - hw, zc, zc + hw]) y = Math.max(y, k.gy(x, z))
    y += 0.1
    k.push((x0 + x1) / 2, y, zc, -Math.PI / 2) // local +z → west, local x → south
    const L = Math.abs(x1 - x0)
    for (let i = 0; i < Math.round(L / 0.3); i++) k.box(M.woodWarm, 0, -0.08, -L / 2 + 0.15 + i * 0.3, hw * 2, 0.08, 0.27)
    for (const x of [-hw + 0.15, 0, hw - 0.15]) k.box(M.woodDark, x, -0.3, 0, 0.16, 0.22, L)
    for (const s of [-1, 1]) {
      k.add(M.woodDark, BOX, s * (hw - 0.15), -1.25, 0.45, 0, 0.16, 2.9, 0.16, Math.atan2(2.2, 2.0))
      for (let i = 0; i <= 4; i++) {
        const z = -L / 2 + 0.6 + (i * (L - 0.7)) / 4
        k.box(M.woodDark, s * hw, -0.1, z, 0.1, 1.05, 0.1)
      }
      for (const h of [0.5, 0.92]) k.box(M.woodDark, s * hw, h, 0.25, 0.06, 0.07, L - 0.5)
      k.solidSeg(s * hw, -L / 2 + 0.6, s * hw, L / 2, 0.06, -1, 1.2)
    }
    for (let i = 0; i <= 4; i++) k.box(M.woodDark, -hw + (i * hw) / 2, -0.1, L / 2 - 0.05, 0.1, 1.05, 0.1)
    for (const h of [0.5, 0.92]) k.box(M.woodDark, 0, h, L / 2 - 0.05, hw * 2, 0.07, 0.06)
    k.solidSeg(-hw, L / 2, hw, L / 2, 0.06, -1, 1.2)
    k.box(M.woodWarm, 0, 0.42, L / 2 - 0.7, 1.5, 0.06, 0.4)
    for (const s of [-1, 1]) k.box(M.woodDark, s * 0.6, 0, L / 2 - 0.7, 0.07, 0.42, 0.34)
    k.solidBox(0, L / 2 - 0.7, 0.78, 0.22, -0.2, 0.5, 0, false)
    for (const s of [-1, 1]) {
      k.box(M.woodDark, s * hw, 0, L / 2 - 0.05, 0.1, 1.7, 0.1)
      hangLantern(k, s * hw, 1.25, L / 2 + 0.12)
    }
    k.flat('terrace', 0, 0, hw - 0.05, L / 2, 0)
    k.clearBox(0, 0, hw + 0.3, L / 2 + 0.3)
    k.pop()
  }
  // a seat at the far side of the stream, past the footbridge
  bench(k, 2.8, 7.4, 0.4, 1.2, true)
  okiDoro(k, 4.0, 7.6, 0.9)
  for (const [x, z] of [[1.4, -2.6], [-2.2, -6.0], [6.4, -1.8], [-7.6, -0.2], [2.6, 3.0], [-2.8, 0.7]] as const) okiDoro(k, x, z, 0.85)
  kasuga(k, -4.0, -7.1, 0.8)
  kasuga(k, 7.0, 0.6, 0.75)
  for (const [x, z, hw, hd, r] of [[-3.4, 2.0, 0.9, 0.35, 0.6], [-1.2, 5.4, 1.2, 0.4, 0.2], [1.6, -1.1, 0.9, 0.3, 0.1], [-6.8, 1.6, 1.2, 0.5, 0.4], [-8.4, -2.4, 0.9, 0.4, -0.3], [5.8, 3.2, 0.7, 0.3, 0.9]] as const) k.bed(x, z, hw, hd, r)
  // the footbridge over the stream that carries the waterfall's water to the rim
  bridge(k, { kind: 'foot', a: sl(4.78, 4.04), b: sl(3.62, 6.36), arch: 0.22, hw: 0.5, L: sanctuary })
  home()
  return k
}
function springBuild() {
  const k = new Kit(spring), M = mats()
  layPaths(k, spring)
  k.at(spring.cx, 0, spring.cz)
  // a tiny shrine (hokora) where the spring rises, and a sacred rock bound with rope
  site(k, -0.7, -1.6, 0.4, 0.5, 0.45)
  k.box(M.stone, 0, -0.3, 0, 0.95, 0.6, 0.85)
  k.box(M.woodWarm, 0, 0.3, 0, 0.62, 0.55, 0.5)
  k.box(M.lacquer, 0, 0.32, 0.26, 0.5, 0.45, 0.02)
  gableRoof(k, M.roofGreen, 0, 0.85, 0, 0.62, 0.5, 0.32, 0.22, 0.15)
  k.solidBox(0, 0, 0.5, 0.45, -0.5, 1.4)
  k.pop()
  {
    const x = -2.3, z = 0.6, y = k.gy(x, z)
    k.ball(M.stoneMoss, x, y + 0.3, z, 0.75, 0.6)
    k.add(M.rope, CYL, x, y + 0.42, z, 0, 0.76, 0.08, 0.6)
    for (let i = 0; i < 4; i++) k.box(M.plaster, x - 0.3 + i * 0.2, y + 0.18, z + 0.6, 0.06, 0.18, 0.01)
  }
  kasuga(k, 0.9, 1.2, 0.6)
  return k
}

// ---------- 5. the bridges between islands ----------
type SpanKind = 'rope' | 'stone' | 'walk' | 'arch' | 'steps'
export interface Span { kind: SpanKind; a: V2; b: V2; ya: number; yb: number; hw: number; bow: number; La: Level; Lb: Level }
/** every span is at least the standard 1.6 m clear between its rails (rails stand at ±hw; the stone kind's further out) */
const mkSpan = (kind: SpanKind, l: Link, hw: number, bow: number): Span => ({
  kind, a: l.a, b: l.b, La: l.La, Lb: l.Lb, hw: Math.max(hw, kind === 'stone' ? 0.85 : 0.9), bow, ya: heightAt(l.La, ...l.a) + 0.08, yb: heightAt(l.Lb, ...l.b) + 0.08,
})
/** deck height at t∈[0,1]: rope and arch bridges run straight with a sag/arch; walkways and stairs keep level landings */
export const spanY = (s: Span, t: number) => {
  const e = s.kind === 'rope' || s.kind === 'arch' || s.kind === 'stone' ? t : smoothstep(0.1, 0.9, t)
  return s.ya + (s.yb - s.ya) * e + s.bow * Math.sin(Math.PI * t)
}
export const SPANS: Span[] = [
  mkSpan('rope', LINKS.mansion, 0.7, -0.45),
  mkSpan('stone', LINKS.dojo, 0.8, 0.45),
  mkSpan('walk', LINKS.walk, 0.7, 0.1),
  mkSpan('arch', LINKS.arch, 0.75, 1.1),
  mkSpan('rope', LINKS.rope, 0.65, -0.6),
  mkSpan('steps', LINKS.steps, 0.7, 0.05),
  // Expansion island bridges
  mkSpan('rope', LINKS.greatTree, 0.75, -0.7),
  mkSpan('rope', LINKS.mountain, 0.82, -0.85),
  mkSpan('arch', LINKS.mountainDojo, 0.82, 1.35),
  mkSpan('rope', LINKS.grandVillage, 0.8, -0.7),
  mkSpan('arch', LINKS.hollow, 0.85, 1.25),
  mkSpan('stone', LINKS.battle, 1.3, 0.7),
]
function span(k: Kit, s: Span) {
  const M = mats(), dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], len = Math.hypot(dx, dz), hw = s.hw
  if (import.meta.env.DEV) STAIR_LOG.push({ kind: 'span:' + s.kind, a: [s.a[0], spanY(s, 0), s.a[1]], b: [s.b[0], spanY(s, 1), s.b[1]], hw })
  k.at((s.a[0] + s.b[0]) / 2, 0, (s.a[1] + s.b[1]) / 2, -Math.atan2(dz, dx)) // local x: a → b, z across
  const X = (t: number) => t * len - len / 2, Y = (t: number) => spanY(s, t)
  const slope = (t: number) => Math.atan2(Y(Math.min(1, t + 0.01)) - Y(Math.max(0, t - 0.01)), (Math.min(1, t + 0.01) - Math.max(0, t - 0.01)) * len)
  const tube = (mat: Mat, f: (t: number) => [number, number, number], r: number, n = 24) =>
    k.add(mat, taperedTube(new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...f(i / n)))), n * 2, 6, r, r), 0, 0, 0)
  const ends = (f: (sideT: number, L: Level) => void) => {
    k.L = s.La
    f(0, s.La)
    k.L = s.Lb
    f(1, s.Lb)
  }
  if (s.kind === 'rope') {
    const N = Math.round(len / 0.26), r = rng(len * 77)
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N
      k.box(M.woodAged, X(t), Y(t) - 0.06, (r() - 0.5) * 0.06, len / N - 0.06, 0.06, hw * 2 + (r() - 0.5) * 0.12, (r() - 0.5) * 0.06, 0, slope(t))
    }
    for (const sd of [-1, 1]) {
      tube(M.rope, (t) => [X(t), Y(t) - 0.09, sd * (hw - 0.06)], 0.035)
      tube(M.rope, (t) => [X(t), Y(t) + 0.95 + 0.12 * Math.sin(Math.PI * t), sd * hw], 0.03)
      tube(M.rope, (t) => [X(t), Y(t) + 0.5, sd * hw], 0.018)
      for (let d = 0.5; d < len - 0.3; d += 0.55) {
        const t = d / len
        k.cyl(M.rope, X(t), Y(t) - 0.06, sd * hw, 0.012, 1.0 + 0.12 * Math.sin(Math.PI * t))
      }
      k.solidSeg(X(0) - 0.05, sd * hw, X(1) + 0.05, sd * hw, 0.06, Math.min(s.ya, s.yb) + s.bow - 2, Math.max(s.ya, s.yb) + 2)
    }
    // tall end posts lashed with rope, a stake and stay behind each, a paper lantern on top
    ends((e, L) => {
      const t = e, x = X(t) + (e ? 0.3 : -0.3), dir = e ? 1 : -1
      for (const sd of [-1, 1]) {
        const z = sd * (hw + 0.08), g = heightAt(L, ...k.w(x, z))
        k.box(M.woodDark, x, g - 0.3, z, 0.2, 2.0, 0.2)
        k.box(M.roofEdge, x, g + 1.7, z, 0.28, 0.08, 0.28)
        k.cyl(M.rope, x, Y(t) + 0.8, z, 0.12, 0.25)
        const sx = x + dir * 1.0, sg = heightAt(L, ...k.w(sx, z))
        k.box(M.woodDark, sx, sg - 0.3, z, 0.1, 0.55, 0.1)
        tube(M.rope, (q) => [x + (sx - x) * q, g + 1.55 + (sg + 0.2 - g - 1.55) * q - 0.08 * Math.sin(Math.PI * q), z], 0.02, 6)
        k.solidCirc(x, z, 0.14, g - 0.5, g + 1.8)
        hangLantern(k, x + dir * 0.05, g + 1.28, z + sd * 0.22)
      }
    })
  } else if (s.kind === 'walk') {
    const N = Math.round(len / 0.3)
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N
      k.box(M.woodWarm, X(t), Y(t) - 0.07, 0, len / N - 0.02, 0.07, hw * 2) // boards stay level: a stepped walkway
    }
    const P = Math.round(len / 1.3)
    for (const sd of [-1, 1]) {
      tube(M.woodDark, (t) => [X(t), Y(t) - 0.2, sd * (hw - 0.1)], 0.08, 16)
      tube(M.woodDark, (t) => [X(t), Y(t) + 1.0, sd * hw], 0.045, 16)
      tube(M.woodDark, (t) => [X(t), Y(t) + 0.55, sd * hw], 0.03, 16)
      for (let i = 0; i <= P; i++) {
        const t = 0.02 + (i / P) * 0.96
        k.box(M.woodDark, X(t), Y(t) - 0.3, sd * hw, 0.11, 1.38, 0.11)
        if (i % 2 === 1) k.add(M.woodDark, BOX, X(t) + 0.35, Y(t) - 0.85, sd * (hw - 0.1), 0, 0.09, 1.3, 0.09, 0, -0.6)
        if (i === 1 || i === P - 1 || i === Math.round(P / 2)) hangLantern(k, X(t), Y(t) + 1.02, sd * (hw + 0.2))
      }
      k.solidSeg(X(0) - 0.05, sd * hw, X(1) + 0.05, sd * hw, 0.07, Math.min(s.ya, s.yb) - 2, Math.max(s.ya, s.yb) + 2)
    }
  } else if (s.kind === 'arch') {
    const N = Math.round(len / 0.28)
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N
      k.box(M.woodWarm, X(t), Y(t) - 0.07, 0, len / N - 0.025, 0.07, hw * 2, 0, 0, slope(t))
    }
    const low = (t: number) => Y(t) - 0.4 - 1.5 * Math.pow(1 - Math.sin(Math.PI * t), 1.4)
    for (const sd of [-1, 1]) {
      tube(M.lacquer, (t) => [X(t), Y(t) - 0.14, sd * (hw - 0.12)], 0.08)
      tube(M.lacquerDark, (t) => [X(t), low(t), sd * (hw - 0.15)], 0.09)
      for (let d = 0.5; d < len - 0.3; d += 0.8) {
        const t = d / len
        k.box(M.lacquerDark, X(t), low(t), sd * (hw - 0.15), 0.08, Y(t) - low(t) - 0.12, 0.08)
      }
      const rh = 0.82
      tube(M.lacquer, (t) => [X(t), Y(t) + rh, sd * hw], 0.045)
      tube(M.lacquer, (t) => [X(t), Y(t) + rh * 0.5, sd * hw], 0.028)
      const np = Math.max(5, Math.round(len / 1.1))
      for (let i = 0; i < np; i++) {
        const t = 0.02 + (i / (np - 1)) * 0.96
        k.box(M.lacquer, X(t), Y(t) - 0.05, sd * hw, 0.1, rh + 0.1, 0.1)
        if (i === 0 || i === np - 1 || i === Math.round((np - 1) / 2)) k.ball(M.gold, X(t), Y(t) + rh + 0.13, sd * hw, 0.085, 0.12)
      }
      k.solidSeg(X(0) - 0.05, sd * hw, X(1) + 0.05, sd * hw, 0.07, Math.min(s.ya, s.yb) - 2, Math.max(s.ya, s.yb) + s.bow + 2)
    }
    for (const t of [0.02, 0.98]) k.glow(X(t), Y(t) + 1.0, 0, 0.8)
    ends((e) => {
      for (const sd of [-1, 1]) kasuga(k, X(e) + (e ? 0.7 : -0.7), sd * (hw + 0.75), 0.8)
    })
  } else {
    // stone bridges: a ring of cut voussoirs springing from both cliffs, coursed spandrels, a paved deck and an open balustrade
    const stair = s.kind === 'steps', N = Math.round(len / (stair ? 0.34 : 0.46)), r = rng(len * 31)
    const low = (t: number) => Y(t) - 0.62 - 2.3 * Math.pow(1 - Math.sin(Math.PI * t), 1.6)
    /** a squared stone following the curve f from t0 to t1, its top on the curve */
    const beam = (mat: Mat, f: (t: number) => number, t0: number, t1: number, z: number, h: number, w: number, lap = 0.02) => {
      const x0 = X(t0), x1 = X(t1), y0 = f(t0), y1 = f(t1), a = Math.atan2(y1 - y0, x1 - x0)
      k.box(mat, (x0 + x1) / 2 + (Math.sin(a) * h) / 2, (y0 + y1) / 2 - h / 2 - (Math.cos(a) * h) / 2, z, Math.hypot(x1 - x0, y1 - y0) + lap, h, w, 0, 0, a)
    }
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, split = (i % 2 ? 0.28 : -0.28) * hw
      for (const [z0, z1] of [[-hw, split], [split, hw]]) {
        const m = r() < 0.22 ? M.stoneMoss : M.stone, z = (z0 + z1) / 2, w = z1 - z0 - 0.02
        if (stair) k.box(m, X(t), Y(t) - 0.24, z, len / N + 0.05, 0.24, w)
        else beam(m, (q) => Y(q) - (i % 3) * 0.004, i / N, (i + 1) / N, z, 0.16, w, -0.015)
      }
    }
    const V = Math.round(len / 0.42), wide = hw * 2 + 0.24
    for (let i = 0; i < V; i++) {
      const t0 = i / V, t1 = (i + 1) / V, t = (t0 + t1) / 2, out = (i % 2) * 0.05
      beam(i % 5 === 2 ? M.stoneMoss : M.stone, (q) => low(q) + 0.3, t0, t1, 0, 0.32 + out, wide + 0.08 + out, 0.0)
      // spandrel courses between the ring and the deck
      const top = Y(t) - 0.12, bot = low(t) + 0.2
      if (top - bot > 0.05) k.box(M.stone, X(t), bot, 0, len / V + 0.02, top - bot, wide - 0.12)
      for (let y = bot + 0.1, c = 0; y < top - 0.12; y += 0.3, c++) k.box(M.stone, X(t) + (c % 2 ? 0.1 : -0.1), y, 0, len / V - 0.03, Math.min(0.27, top - y), wide - 0.04 + r() * 0.05)
    }
    const P = Math.max(4, Math.round(len / 1.25)), z0 = hw + 0.08
    for (const sd of [-1, 1]) {
      const segs = P * 3
      for (let i = 0; i < segs; i++) {
        beam(M.stone, (q) => Y(q) + 0.15, i / segs, (i + 1) / segs, sd * z0, 0.42, 0.24)
        beam(M.stone, (q) => Y(q) + 0.68, i / segs, (i + 1) / segs, sd * z0, 0.11, 0.15)
        beam(M.stone, (q) => Y(q) + 0.43, i / segs, (i + 1) / segs, sd * z0, 0.07, 0.08)
      }
      for (let i = 0; i <= P; i++) {
        const t = i / P, y = Y(t)
        k.box(M.stone, X(t), y - 0.1, sd * z0, 0.2, 0.92, 0.2)
        k.box(M.stoneMoss, X(t), y + 0.82, sd * z0, 0.26, 0.06, 0.26)
        k.ball(M.stone, X(t), y + 0.95, sd * z0, 0.09, 0.12)
      }
      k.solidSeg(X(0) - 0.05, sd * (hw + 0.12), X(1) + 0.05, sd * (hw + 0.12), 0.14, Math.min(s.ya, s.yb) - 2, Math.max(s.ya, s.yb) + s.bow + 0.7)
    }
    ends((e) => {
      for (const sd of [-1, 1]) kasuga(k, X(e) + (e ? 0.6 : -0.6), sd * (hw + 0.7), 0.8)
    })
  }
  const ux = dx / len, uz = dz / len
  k.surfs.push({ kind: 'bridge', test: (x, z) => {
    const t = ((x - s.a[0]) * ux + (z - s.a[1]) * uz) / len, v = -(x - s.a[0]) * uz + (z - s.a[1]) * ux
    return t >= -0.03 && t <= 1.03 && Math.abs(v) <= s.hw - 0.08 ? spanY(s, Math.min(1, Math.max(0, t))) : null
  } })
  k.clearBox(0, 0, len / 2 + 0.3, hw + 0.4)
}
function links() {
  const k = new Kit()
  for (const s of SPANS) span(k, s)
  return k
}

// ---------- vegetation and rocks of the districts (rendered by the shared vegetation, collided like the rest) ----------
type Pl = [Level, (x: number, z: number) => V2]
const MP: Pl = [mansion, ml], DP: Pl = [dojo, dl], HP: Pl = [hamlet, hl], SP: Pl = [sanctuary, sl], RP: Pl = [spring, spl]
const tree = ([L, f]: Pl, kind: TreeKind, x: number, z: number, s = 1, rot = x * 1.7 + z) => ({ kind, L, x: f(x, z)[0], z: f(x, z)[1], s, rot })
export const DTREES = [
  // mansion: blossom and maples in the court, clipped pines around the house
  tree(MP, 'blossom', -3.6, 5.0, 1.0), tree(MP, 'blossom', 6.3, -2.6, 0.85), tree(MP, 'maple', -2.0, -6.5, 0.85),
  tree(MP, 'mapleSmall', 2.0, 5.7, 0.8), tree(MP, 'maple2', -4.6, -4.2, 0.8),
  tree(MP, 'pine2', 12.6, 6.4, 0.95), tree(MP, 'pine', -13.6, -5.4, 1.05), tree(MP, 'pine2', -13.4, 6.2, 1.0),
  tree(MP, 'blossom', 13.6, -2.4, 0.95), tree(MP, 'maple', -4.0, 13.8, 0.9), tree(MP, 'maple2', 14.6, 11.4, 0.8), tree(MP, 'weeping', 12.6, -10.4, 0.95),
  // training grounds: a few sakura and wind-shaped pines
  tree(DP, 'blossom', 7.6, 4.6, 0.9), tree(DP, 'blossom', -7.4, -6.4, 0.85), tree(DP, 'blossom', -1.6, 8.6, 0.8),
  tree(DP, 'pine', 9.0, -1.4, 0.9), tree(DP, 'pine2', -8.2, -5.2, 0.9),
  // hamlet: fruit-tree greens, maples, a pine on the point
  tree(HP, 'green', 8.4, 0.8, 0.85), tree(HP, 'mapleSmall', 4.6, 6.3, 0.75),
  tree(HP, 'blossom', -3.7, 5.6, 0.75),
  // sanctuary: the grand sakura, pine forest, maples
  tree(SP, 'blossom', -4.6, -4.3, 1.9, 0.6), tree(SP, 'pine', -7.6, -3.3, 1.0), tree(SP, 'pine2', -0.4, -7.0, 0.95),
  tree(SP, 'pine', 7.2, 2.9, 0.9), tree(SP, 'pine2', 1.6, 7.4, 0.85), tree(SP, 'maple', 5.8, -3.6, 0.85), tree(SP, 'weeping', -2.7, 3.5, 1.05),
  tree(SP, 'cedar', -10.4, 4.4, 0.75), tree(SP, 'cedar', -9.2, 5.8, 0.62), tree(SP, 'maple2', -5.6, 9.2, 0.8),
  // spring crag: two old pines
  tree(RP, 'pine2', -1.7, 1.7, 0.75), tree(RP, 'pine', 2.1, 0.6, 0.6),
]
const shrub = ([L, f]: Pl, x: number, z: number, s: number): [Level, number, number, number] => [L, ...f(x, z), s]
export const DSHRUBS = [
  shrub(MP, -2.6, 1.0, 0.38), shrub(MP, 3.3, -2.0, 0.34), shrub(MP, -0.7, -3.7, 0.3), shrub(MP, 6.9, -0.9, 0.4), shrub(MP, -4.9, 3.0, 0.38),
  shrub(MP, 2.9, 1.9, 0.3), shrub(MP, -12.6, -2.6, 0.5), shrub(MP, 11.6, 3.2, 0.45), shrub(MP, 11.5, -3.0, 0.45),
  shrub(DP, -6.6, 1.4, 0.42), shrub(DP, 7.8, -3.0, 0.38), shrub(DP, 3.4, 8.6, 0.4),
  shrub(HP, -3.0, 1.2, 0.4), shrub(HP, 1.0, 3.6, 0.34), shrub(HP, -5.8, -1.2, 0.4),
  shrub(SP, -1.9, 1.1, 0.36), shrub(SP, 2.4, 1.8, 0.4), shrub(SP, -6.2, 0.8, 0.45), shrub(SP, -1.0, -5.0, 0.4),
]
const grove = ([L, f]: Pl, x: number, z: number, r: number, n: number): [Level, number, number, number, number] => [L, ...f(x, z), r, n]
export const DGROVES = [
  grove(MP, -14.2, -1.0, 1.5, 20), grove(MP, -9.0, -14.0, 1.0, 10),
  grove(DP, -3.8, -8.2, 1.3, 15), grove(DP, 2.6, -8.6, 1.2, 13), grove(DP, 8.0, -4.4, 1.0, 10), grove(DP, -9.0, 1.0, 1.0, 10),
  grove(HP, -8.2, -3.6, 0.9, 9), grove(HP, 8.2, -3.8, 0.85, 8),
  grove(SP, -7.0, -5.5, 1.5, 18), grove(SP, 7.0, -5.1, 1.1, 12), grove(SP, -4.4, 6.8, 1.0, 10),
]
const rock = ([L, f]: Pl, x: number, z: number, s: number, sy = 0.7) => ({ L, x: f(x, z)[0], z: f(x, z)[1], s, sy })
export const DROCKS = [
  rock(MP, -12.2, 3.0, 0.5), rock(MP, 13.0, 8.6, 0.6), rock(MP, -6.4, -14.0, 0.45),
  rock(DP, -2.2, 8.0, 0.4), rock(DP, 9.2, 2.6, 0.5, 0.9),
  rock(HP, -8.3, -1.0, 0.45), rock(HP, 3.2, 7.2, 0.35),
  rock(SP, -1.8, 4.2, 0.55, 0.8), rock(SP, 1.6, 4.9, 0.35), rock(SP, -9.8, 3.6, 0.6), rock(SP, 8.6, 2.6, 0.5),
  rock(RP, 2.2, -1.6, 0.45), rock(RP, -2.6, -1.8, 0.4),
]

// ---------- assembly ----------
const out = (k: Kit, L?: Level) => ({
  L, meshes: k.meshes(), solids: k.solids, surfs: k.surfs, clear: k.clear, paints: k.paints, glows: new Float32Array(k.glows), beds: k.beds,
})
export type DistrictBuild = ReturnType<typeof out>
let cached: DistrictBuild[] | undefined
/** every district (one merged build per island) plus the bridges between them */
export const districtsBuild = () =>
  (cached ??= [out(mansionEstate(), mansion), out(trainingGrounds(), dojo), out(hamletBuild(), hamlet), out(sanctuaryBuild(), sanctuary), out(springBuild(), spring), out(links())])
export const districtOf = (L: Level) => districtsBuild().find((b) => b.L === L)

for (const L of [mansion, dojo, hamlet, sanctuary, spring]) groundBlocks.push({ L, fn: (x, z) => districtOf(L)!.clear.some((b) => inBox(b, x, z)) })
groundBlocks.push({ fn: (x, z) => districtsBuild()[5].clear.some((b) => inBox(b, x, z)) })
