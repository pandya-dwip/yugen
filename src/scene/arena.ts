// The Grand Battle Island — the largest island in Yūgen: two layers, three arenas.
//   Lower field (frame bil: +z toward the Great Tree bridge, x across): the Fortress Arena on −x, the Open Arena on +x,
//   and the Grand Staircase up the middle, climbing the summit's 12 m cliff between two waterfalls.
//   Summit (frame sml: the same axes, 40 m back): the Celestial Arena — an octagonal dais ringed by a moat under a
//   great roof that floats free above it, tiered stands, the Hall of Champions, all behind the Gate of Heaven.
import * as THREE from 'three'
import { mats } from './materials'
import { battle, BI, bil, groundBlocks, heightAt, rimPoint, sml, summit, BATTLE_FALLS, type Level, type V2 } from './world'
import { BOX, CONE, CYL, bench, bridge, inBox, kasuga, Kit, okiDoro, tsukubai, wedge } from './village'
import { azumaya, hangLantern, nobori, paved, shachi } from './districts'
import { gableRoof, hipRoof, layPaths, potted, railing, yukimi } from './carpentry'
import { rockSkin, streetLamp, torii } from './frontier'
import { rng } from '../lib/noise'
import type { TreeKind } from './placements'
import { addFeatures } from './features'

type P = [number, number]
type Mat = THREE.Material
const TAU = Math.PI * 2, C8 = Math.cos(Math.PI / 8)
const P2 = (r: number, a: number): P => [r * Math.sin(a), r * Math.cos(a)]

// ---------- shared pieces ----------
/** a convex polygon (local x, z) raised from y0 to y1: its top and sides */
function prism(poly: P[], y0: number, y1: number) {
  const pos: number[] = [], n = poly.length
  let cx = 0, cz = 0
  for (const [x, z] of poly) (cx += x / n), (cz += z / n)
  const tri = (a: number[], b: number[], c: number[], w: number[]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    pos.push(...a, ...(nx * w[0] + ny * w[1] + nz * w[2] >= 0 ? [...b, ...c] : [...c, ...b]))
  }
  for (let i = 1; i < n - 1; i++) tri([poly[0][0], y1, poly[0][1]], [poly[i][0], y1, poly[i][1]], [poly[i + 1][0], y1, poly[i + 1][1]], [0, 1, 0])
  for (let i = 0; i < n; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % n], w = [(ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz]
    tri([ax, y0, az], [bx, y0, bz], [bx, y1, bz], w)
    tri([ax, y0, az], [bx, y1, bz], [ax, y1, az], w)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}
/** battered ishigaki: a box `len` long (x) whose faces lean in from `wb` thick at the foot to `wt` at the top */
function batter(len: number, wb: number, wt: number, h: number, both = false) {
  const g = new THREE.BoxGeometry(len, h, wb), p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
    p.setZ(i, (p.getZ(i) * wt) / wb)
    if (both) p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * (wb - wt) / 2)
  }
  g.translate(0, h / 2, 0)
  g.computeVertexNormals()
  return g
}
/** octagon side k (facing direction k·π/4) between inradius r0 and r1 */
const octSide = (k: number, r0: number, r1: number): P[] => {
  const a = (k * Math.PI) / 4, h = Math.PI / 8
  return [P2(r0 / C8, a - h), P2(r0 / C8, a + h), P2(r1 / C8, a + h), P2(r1 / C8, a - h)]
}
const oct = (r: number): P[] => Array.from({ length: 8 }, (_, k) => P2(r / C8, (k * Math.PI) / 4 - Math.PI / 8))
/** octagonal "radius": the inradius of the octagon through (x, z) */
const octR = (x: number, z: number) => { let m = -Infinity; for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; m = Math.max(m, x * Math.sin(a) + z * Math.cos(a)) } return m }
const sideOf = (x: number, z: number) => ((Math.round(Math.atan2(x, z) / (Math.PI / 4)) % 8) + 8) % 8
/** set something on a raised floor at height y (lanterns on a balustrade, a tier) */
const onFloor = (k: Kit, y: number, f: () => void) => { k.ground = () => y; f(); k.ground = undefined }

/** a tall war banner: pole, cross-arm and a long cloth facing local ±z */
function greatBanner(k: Kit, x: number, y: number, z: number, cloth: Mat, ry: number, h = 7.2) {
  const M = mats()
  k.push(x, y, z, ry)
  k.box(M.stone, 0, -0.1, 0, 0.5, 0.35, 0.5)
  k.cyl(M.woodDark, 0, 0, 0, 0.08, h, true)
  k.box(M.woodDark, 0.5, h - 0.45, 0, 1.15, 0.06, 0.06)
  k.box(cloth, 0.52, h - 0.5 - h * 0.6, 0, 0.98, h * 0.6, 0.016)
  k.box(M.gold, 0.52, h - 1.4, 0.012, 0.42, 0.42, 0.012)
  k.ball(M.gold, 0, h + 0.1, 0, 0.12, 0.2)
  k.solidCirc(0, 0, 0.26, -0.5, h)
  k.pop()
}
/** a white-walled tower storey with dark lower boarding and a row of barred windows on each face */
function storey(k: Kit, y: number, w: number, d: number, h: number, wins: number) {
  const M = mats()
  k.box(M.plaster, 0, y, 0, w, h, d)
  k.box(M.charred, 0, y, 0, w + 0.04, Math.min(1.0, h * 0.38), d + 0.04)
  k.box(M.woodDark, 0, y + h - 0.14, 0, w + 0.06, 0.14, d + 0.06)
  for (const [len, other, rot] of [[w, d, 0], [d, w, Math.PI / 2]] as const) for (const s of [-1, 1]) for (let i = 0; i < wins; i++) {
    const t = -len / 2 + ((i + 0.5) * len) / wins, [ox, oz] = rot ? [s * (other / 2 + 0.01), t] : [t, s * (other / 2 + 0.01)]
    k.box(M.dark, ox, y + h * 0.5, oz, rot ? 0.03 : 0.62, 0.62, rot ? 0.62 : 0.03)
    for (let j = -1; j <= 1; j++) k.box(M.woodDark, ox + (rot ? 0 : j * 0.18), y + h * 0.5, oz + (rot ? j * 0.18 : 0), rot ? 0.05 : 0.05, 0.62, 0.05)
  }
}

const HOOP = new THREE.TorusGeometry(0.16, 0.025, 4, 14)
/** a lacquered balustrade from a to b standing on y: gold-capped posts, two rails, framed panels each set with a gold ring */
function lattice(k: Kit, ax: number, az: number, bx: number, bz: number, y: number, h = 0.85) {
  const M = mats(), len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.3))
  k.push((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(bx - ax, bz - az))
  k.box(M.trim, 0, h - 0.08, 0, 0.12, 0.08, len)
  k.box(M.trim, 0, 0.02, 0, 0.1, 0.07, len)
  for (let i = 0; i <= n; i++) {
    const z = -len / 2 + (i * len) / n
    k.box(M.trim, 0, 0, z, 0.15, h + 0.06, 0.15)
    k.ball(M.gold, 0, h + 0.13, z, 0.08)
  }
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + ((i + 0.5) * len) / n, w = len / n - 0.24
    k.box(M.woodDark, 0, 0.14, z, 0.05, 0.04, w)
    k.box(M.woodDark, 0, h - 0.2, z, 0.05, 0.04, w)
    for (const s of [-1, 1]) k.box(M.woodDark, 0, 0.14, z + (s * w) / 2, 0.05, h - 0.3, 0.04)
    k.add(M.gold, HOOP, 0, (h + 0.02) / 2, z, Math.PI / 2)
  }
  k.pop()
  k.solidSeg(ax, az, bx, bz, 0.1, y - 0.6, y + h)
}
/** a chunky timber railing: square capped posts every ~3.6 m, three rails, close balusters */
function fence(k: Kit, ax: number, az: number, bx: number, bz: number, y: number, h = 1.05) {
  const M = mats(), len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3.6))
  k.push((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(bx - ax, bz - az))
  for (const yy of [0.06, h * 0.5, h - 0.1]) k.box(M.woodWarm, 0, yy, 0, 0.11, 0.1, len)
  for (let i = 0; i <= n; i++) {
    const z = -len / 2 + (i * len) / n
    k.box(M.woodDark, 0, 0, z, 0.24, h + 0.12, 0.24)
    k.box(M.woodWarm, 0, h + 0.12, z, 0.32, 0.08, 0.32)
  }
  for (let d = 0.35; d < len - 0.2; d += 0.42) k.box(M.woodWarm, 0, 0.16, -len / 2 + d, 0.05, h * 0.5 - 0.1, 0.05)
  k.pop()
  k.solidSeg(ax, az, bx, bz, 0.12, y - 0.6, y + h)
}
/** an iron fire bowl on a stone block */
function brazier(k: Kit, x: number, y: number, z: number) {
  const M = mats()
  k.box(M.stone, x, y - 0.1, z, 0.72, 0.42, 0.72)
  for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3, [dx, dz] = P2(0.2, a); k.add(M.dark, BOX, x + dx, y + 0.82, z + dz, a, 0.06, 1.0, 0.06, -0.22) }
  k.add(M.dark, CYL, x, y + 1.42, z, 0, 0.46, 0.3, 0.46)
  k.add(M.metal, CYL, x, y + 1.58, z, 0, 0.48, 0.04, 0.48)
  k.add(M.flame, CONE, x, y + 1.95, z, 0, 0.3, 0.75, 0.3)
  k.add(M.glowPaper, CONE, x, y + 1.82, z, 0.7, 0.4, 0.45, 0.4)
  k.glow(x, y + 1.95, z, 1.3)
  k.solidCirc(x, z, 0.42, y - 0.5, y + 2)
}
/** a crest banner: pole, arm and a cloth hung in the local x–y plane, a diamond crest on both faces */
function kamon(k: Kit, x: number, y: number, z: number, ry: number, red: boolean, h = 3.6) {
  const M = mats(), cl = red ? M.clothRed : M.plaster, em = red ? M.plaster : M.clothRed, cy = h - 1.1
  k.push(x, y, z, ry)
  k.cyl(M.woodDark, 0, 0, 0, 0.06, h, true)
  k.box(M.woodDark, 0.5, h - 0.14, 0, 1.0, 0.05, 0.05)
  k.box(cl, 0.5, h - 1.86, 0, 0.9, 1.7, 0.02)
  for (const s of [-1, 1]) {
    k.box(em, 0.5, cy - 0.27, s * 0.013, 0.54, 0.54, 0.01, 0, 0, Math.PI / 4)
    k.box(red ? M.dark : M.plaster, 0.5, cy - 0.11, s * 0.02, 0.22, 0.22, 0.01, 0, 0, Math.PI / 4)
  }
  k.solidCirc(0, 0, 0.12, -0.5, h)
  k.pop()
}
/** a taiko on its stand */
function taiko(k: Kit, x: number, y: number, z: number, ry = 0) {
  const M = mats()
  k.push(x, y, z, ry)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(M.woodDark, sx * 0.42, 0, sz * 0.3, 0.08, 1.1, 0.08)
  k.box(M.woodDark, 0, 0.7, 0, 1.0, 0.07, 0.7)
  k.add(M.lacquer, CYL, 0, 1.25, 0, 0, 0.55, 0.62, 0.55, Math.PI / 2)
  for (const s of [-1, 1]) k.add(M.plaster, CYL, 0, 1.25, s * 0.315, 0, 0.5, 0.01, 0.5, Math.PI / 2)
  k.solidCirc(0, 0, 0.62, -0.3, 1.9)
  k.pop()
}

// =================================================================================================
// THE LOWER FIELD
// =================================================================================================
// the fortress: walls round x∈[FX0, FX1], z∈[FZ0, FZ1]; the gate in the east wall faces the stairs
const FX0 = -43.5, FX1 = -10.5, FZ0 = -6.5, FZ1 = 19, GZ = 6.25
// the open arena (the Vermilion Court): an octagon of red walls round O, inradius WR; the stone ring FR; stands S0..
const OX = 27, OZ = 3, WR = 15, FR = 8, S0 = 9, SD = 0.8, SN = 3, SRISE = 0.4, STANDS = [0, 1, 3, 4, 5, 7]
/** karst spires on the ridge east of the court: x, z, height, base radius, seed */
const SPIRES: [number, number, number, number, number][] = [[45.5, -5.5, 16, 3.0, 1.3], [46.0, 9.5, 12, 2.4, 2.1], [44.2, 17.0, 8, 1.7, 3.7], [43.4, -15.0, 9.5, 2.0, 0.4]]
// the grand staircase: |x| ≤ HW from z = Z0 on the field to the summit's rim
const HW = 4.5, Z0 = 14.6, LD = 2.2

function battleBuild() {
  const k = new Kit(battle), M = mats()
  layPaths(k, battle)
  const at = () => k.at(battle.cx, 0, battle.cz, BI.yaw)
  at()
  const inv = k.F.clone().invert(), v3 = new THREE.Vector3()
  const local = (x: number, z: number) => v3.set(x, 0, z).applyMatrix4(inv)
  const gy = (x: number, z: number) => k.gy(x, z)

  // ---------- arrival: the bridge road, a great torii, the island's name stone, the plaza at the foot of the stairs ----------
  torii(k, 0, 27.4, 5.6, 6.2)
  for (const s of [-1, 1]) {
    kasuga(k, s * 4.2, 26.0, 1.3)
    streetLamp(k, s * 2.6, 30.6)
    streetLamp(k, s * 2.6, 23.4)
  }
  {
    const y = gy(6.2, 24.0)
    k.push(6.2, y, 24.0, -0.35)
    k.box(M.stone, 0, -0.3, 0, 1.9, 0.55, 1.0)
    k.box(M.stoneMoss, 0, 0.2, 0, 1.25, 2.3, 0.45)
    k.box(M.lacquerDark, 0, 1.0, 0.23, 0.8, 1.2, 0.02)
    k.box(M.gold, 0, 1.08, 0.245, 0.62, 1.0, 0.01)
    k.solidBox(0, 0, 0.95, 0.5, -0.5, 2.5)
    k.pop()
  }
  paved(k, 0, 19.2, 7.2, 4.4)
  for (const s of [-1, 1]) {
    bench(k, s * 6.6, 21.6, Math.PI / 2, 1.7, true)
    kasuga(k, s * 6.4, 17.0, 1.05)
  }

  // ---------- the grand staircase: three flights and two landings, stone cheeks and balustrades, lanterns all the way ----------
  const zRim = battle.cz - rimPoint(summit, -Math.PI / 2)[1]
  const yFoot = gy(0, Z0 + 0.6), yTop = heightAt(summit, ...bil(0, zRim - 1.4))
  const run = (Z0 - zRim - 2 * LD) / 3, rise = (yTop - yFoot) / 3, nSt = Math.round(rise / 0.165), base = yFoot - 1.2
  const FL = [0, 1, 2].map((i) => ({ i, z0: Z0 - i * (run + LD), z1: Z0 - i * (run + LD) - run, y0: yFoot + i * rise, y1: yFoot + (i + 1) * rise }))
  const yAt = (z: number) => {
    for (const f of FL) {
      if (z <= f.z0 + 1e-6 && z >= f.z1) return f.y0 + ((f.z0 - z) / run) * rise
      if (z < f.z1 && z >= f.z1 - LD) return f.y1
    }
    return z > Z0 ? yFoot : yTop
  }
  const CW = 0.9, CX = HW + CW / 2, lift = 0.35 // cheek wall width, centre line and how far its top stands above the treads
  for (const f of FL) {
    for (let i = 0; i < nSt; i++) {
      const zt = f.z0 - ((i + 0.5) * run) / nSt, yt = f.y0 + ((i + 1) * rise) / nSt
      k.box(M.flag, 0, base, zt, HW * 2, yt - base, run / nSt + 0.012)
      k.box(M.stone, 0, yt - 0.03, zt + run / nSt / 2 - 0.05, HW * 2 - 0.1, 0.05, 0.1) // worn nosing
    }
    for (const s of [-1, 1]) {
      k.push(s * CX, base, (f.z0 + f.z1) / 2)
      k.add(M.stone, wedge(CW, run, f.y0 + lift - base, f.y1 + lift - base), 0, 0, 0)
      k.pop()
      if (f.i < 2) k.box(M.stone, s * CX, base, f.z1 - LD / 2, CW, f.y1 + lift - base, LD)
    }
    if (f.i < 2) {
      k.box(M.flag, 0, base, f.z1 - LD / 2, HW * 2, f.y1 - base, LD)
      paved(k, 0, f.z1 - LD / 2, HW, LD / 2)
    }
    k.ramp('stairs', 0, HW, f.z0, f.y0, f.z1, f.y1)
    if (f.i < 2) k.flat('stairs', 0, f.z1 - LD / 2, HW, LD / 2, f.y1)
  }
  // the top: the treads run on over the rim onto the summit
  k.box(M.flag, 0, base + 4, zRim - 1.0, HW * 2, yTop - base - 4, 2.4)
  for (const s of [-1, 1]) k.box(M.stone, s * CX, base + 4, zRim - 1.0, CW, yTop + lift - base - 4, 2.4)
  k.flat('stairs', 0, zRim - 1.2, HW, 1.4, yTop)
  k.flat('stairs', 0, Z0 + 0.4, HW, 0.4, yFoot)
  // balustrades: posts and sloping stone rails on the cheeks, a lantern on every landing post
  const posts: number[] = [Z0]
  for (const f of FL) { for (let j = 1; j <= 3; j++) posts.push(f.z0 - (run * j) / 3); if (f.i < 2) posts.push(f.z1 - LD) }
  posts.push(zRim - 2.0)
  for (const s of [-1, 1]) {
    for (let i = 0; i < posts.length; i++) {
      const z = posts[i], y = yAt(z) + lift
      k.box(M.stone, s * CX, y, z, 0.42, 0.95, 0.42)
      k.box(M.stoneMoss, s * CX, y + 0.95, z, 0.52, 0.12, 0.52)
      if (i < posts.length - 1) {
        const z2 = posts[i + 1], y2 = yAt(z2) + lift, len = Math.hypot(z - z2, y2 - y)
        k.add(M.stoneMoss, BOX, s * CX, (y + y2) / 2 + 0.82, (z + z2) / 2, 0, 0.26, 0.16, len, Math.atan2(y2 - y, z - z2))
        k.add(M.stone, BOX, s * CX, (y + y2) / 2 + 0.3, (z + z2) / 2, 0, 0.2, 0.1, len, Math.atan2(y2 - y, z - z2))
      }
    }
    // newels at the foot with great lanterns, and lanterns on the landing posts and at the summit
    k.box(M.stone, s * (CX + 0.3), yFoot - 0.3, Z0 + 0.7, 1.6, 1.6, 1.6)
    k.solidBox(s * (CX + 0.3), Z0 + 0.7, 0.8, 0.8, yFoot - 1, yFoot + 3.4)
    onFloor(k, yFoot + 1.3, () => kasuga(k, s * (CX + 0.3), Z0 + 0.7, 1.15))
    for (const f of FL) if (f.i < 2) onFloor(k, f.y1 + lift + 1.07, () => okiDoro(k, s * CX, f.z1 - LD, 1.15))
    for (const f of FL) onFloor(k, yAt(f.z0 - run / 2) + lift + 1.07, () => okiDoro(k, s * CX, f.z0 - run / 2, 0.95))
    k.solidSeg(s * (HW + 0.2), Z0 + 0.2, s * (HW + 0.2), zRim - 2.4, 0.2, base - 1, yTop + 1.4)
  }
  k.clearBox(0, (Z0 + zRim) / 2, HW + 1.4, (Z0 - zRim) / 2 + 1.2)
  // the cheeks hold the camera off the stone mass
  for (const f of FL) for (const s of [-1, 1]) k.solidBox(s * CX, (f.z0 + f.z1) / 2, CW / 2, run / 2, base, (f.y0 + f.y1) / 2, 0, true, false)

  // ---------- the falls' pools at the foot of the summit cliff, with benches and a rest pavilion ----------
  for (const s of [-1, 1]) {
    bench(k, s * 9.2, -14.2, Math.PI / 2, 1.5, true)
    kasuga(k, s * 9.0, -11.6, 0.95)
  }
  azumaya(k, 17.6, -17.6, 0.5, 2.6, 'pavilion')

  // ---------- THE FORTRESS ARENA ----------
  const fg = gy(-27, GZ), WB = 1.5, WT = 3.3
  const wall = (ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx)
    k.push((ax + bx) / 2, fg, (az + bz) / 2, ry)
    k.add(M.stone, batter(len + 0.4, 2.2, 1.3, WB + 0.5), 0, -0.5, 0)
    k.box(M.charred, 0, WB, 0, len, 0.6, 0.52)
    k.box(M.plaster, 0, WB + 0.6, 0, len, WT - WB - 0.6, 0.5)
    k.box(M.woodDark, 0, WT - 0.12, 0, len + 0.04, 0.12, 0.6)
    k.push(0, WT, 0)
    gableRoof(k, M.roof, 0, 0, 0, len, 0.95, 0.34, 0.22, 0.2)
    k.pop()
    for (let d = 1.2; d < len - 0.6; d += 1.6) for (const s of [-1, 1]) k.box(M.dark, -len / 2 + d, WB + 1.05, s * 0.255, 0.2, 0.2, 0.02)
    k.pop()
    k.solidSeg(ax, az, bx, bz, 0.85, fg - 2, fg + WT + 0.6)
  }
  wall(FX0, FZ1, FX1, FZ1)
  wall(FX0, FZ0, FX1, FZ0)
  wall(FX0, FZ0, FX0, FZ1)
  wall(FX1, FZ0, FX1, GZ - 3.1)
  wall(FX1, GZ + 3.1, FX1, FZ1)
  // corner turrets (sumi-yagura): two storeys on battered stone, gold shachi on the ridge
  for (const [x, z] of [[FX0, FZ0], [FX0, FZ1], [FX1, FZ0], [FX1, FZ1]]) {
    k.push(x, fg, z, 0)
    k.add(M.stone, batter(5.2, 5.2, 4.3, WT + 0.5, true), 0, -0.5, 0)
    storey(k, WT, 3.8, 3.8, 2.2, 2)
    hipRoof(k, { hw: 2.75, hd: 2.75, h: 0.75, curve: 1.5, lift: 0.3, sMin: 0.55, tile: 0.5 }, 0, WT + 2.2, 0, M.roof)
    storey(k, WT + 2.55, 3.0, 2.5, 1.8, 1)
    const r = hipRoof(k, { hw: 2.4, hd: 1.95, h: 1.05, curve: 1.6, lift: 0.35, tile: 0.5 }, 0, WT + 4.35, 0, M.roof)
    for (const s of [-1, 1]) shachi(k, s * (r.ridgeHalf + 0.1), WT + 4.35 + 1.1, 0, 0.5)
    k.solidBox(0, 0, 2.7, 2.7, -1, WT + 6, 0, true)
    k.pop()
    greatBanner(k, x + (x === FX1 ? 2.2 : -2.2) * 0, fg + WT + 4.35 + 1.0, z, M.clothRed, 0, 3.0)
  }
  // the gate tower (yaguramon) across the east wall
  {
    k.push(FX1, fg, GZ, Math.PI / 2) // local x along the wall, +z out toward the stairs
    for (const s of [-1, 1]) {
      k.box(M.stone, s * 2.85, -0.3, 0, 1.0, 0.5, 1.6)
      k.box(M.lacquerDark, s * 2.85, 0, 0, 0.7, WT, 1.2)
      k.solidBox(s * 2.85, 0, 0.5, 0.75, -1, WT + 0.3)
      // the great doors stand open against the inside of the wall, studded with iron
      k.push(s * 2.5, 0, -0.7, -s * 1.4)
      k.box(M.woodAged, -s * 1.25, 0.05, 0, 2.45, 3.0, 0.15)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) k.ball(M.metal, -s * (0.4 + i * 0.8), 0.5 + j * 0.72, 0.09, 0.05, 0.05)
      k.solidBox(-s * 1.25, 0, 1.25, 0.12, -0.2, 3.1)
      k.pop()
    }
    k.box(M.woodDark, 0, WT - 0.35, 0, 6.6, 0.35, 1.0)
    storey(k, WT, 10.6, 4.4, 2.4, 4)
    const r = hipRoof(k, { hw: 6.1, hd: 3.1, h: 1.7, curve: 1.6, lift: 0.45, tile: 0.55 }, 0, WT + 2.4, 0, M.roof)
    for (const s of [-1, 1]) shachi(k, s * (r.ridgeHalf + 0.12), WT + 2.4 + 1.8, 0, 0.65)
    k.box(M.lacquerDark, 0, WT + 1.0, 2.22, 1.7, 0.8, 0.05)
    k.box(M.gold, 0, WT + 1.08, 2.25, 1.4, 0.62, 0.02)
    k.solidBox(0, 0, 5.3, 2.2, WT - 0.4, WT + 4.5, 0, true, false)
    k.pop()
    for (const s of [-1, 1]) {
      kasuga(k, FX1 + 1.9, GZ + s * 3.4, 1.2)
      nobori(k, FX1 + 3.2, GZ + s * 4.4, s > 0 ? M.clothRed : M.cloth, Math.PI / 2)
    }
  }
  // the keep (tenshu) on its stone base at the west end, stairs climbing to it from the courtyard
  const KX = -38, kb = fg + 3.2
  {
    k.push(KX, fg, GZ, 0)
    k.add(M.stone, batter(9.6, 9.6, 8.2, 3.7, true), 0, -0.5, 0)
    k.flat('stone', 0, 0, 4.1, 4.1, kb - fg)
    k.box(M.paving, 0, kb - fg - 0.04, 0, 8.2, 0.05, 8.2)
    k.push(-0.7, 0, 0)
    const y0 = kb - fg
    storey(k, y0, 6.4, 6.4, 3.0, 3)
    k.box(M.dark, 3.21, y0, 0, 0.03, 2.2, 1.4)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.ball(M.gold, 3.23, y0 + 0.5 + i * 0.5, -0.45 + j * 0.45, 0.04, 0.04)
    hipRoof(k, { hw: 4.3, hd: 4.3, h: 1.0, curve: 1.6, lift: 0.45, sMin: 0.5, tile: 0.55 }, 0, y0 + 3.0, 0, M.roof)
    // chidori-hafu: little triangular gables on each face of the first roof
    for (let q = 0; q < 4; q++) {
      k.push(0, y0 + 3.05, 0, (q * Math.PI) / 2)
      gableRoof(k, M.roof, 0, 0.12, 3.25, 2.4, 1.5, 0.9, 0.25, 0.2, M.plaster)
      k.pop()
    }
    storey(k, y0 + 3.3, 5.0, 5.0, 2.5, 2)
    hipRoof(k, { hw: 3.6, hd: 3.6, h: 0.9, curve: 1.6, lift: 0.42, sMin: 0.5, tile: 0.5 }, 0, y0 + 5.8, 0, M.roof)
    storey(k, y0 + 6.1, 3.8, 3.8, 2.3, 2)
    k.box(M.woodDark, 0, y0 + 6.05, 0, 5.0, 0.1, 5.0)
    for (const [ax, az, bx, bz] of [[-2.4, -2.4, 2.4, -2.4], [2.4, -2.4, 2.4, 2.4], [2.4, 2.4, -2.4, 2.4], [-2.4, 2.4, -2.4, -2.4]]) railing(k, ax, az, bx, bz, y0 + 6.15, 0.7, M.lacquer, false)
    const r = hipRoof(k, { hw: 3.2, hd: 2.7, h: 1.7, curve: 1.8, lift: 0.55, tile: 0.5 }, 0, y0 + 8.4, 0, M.roof)
    for (const s of [-1, 1]) shachi(k, s * (r.ridgeHalf + 0.12), y0 + 8.4 + 1.8, 0, 0.8)
    k.solidBox(0, 0, 3.3, 3.3, y0 - 0.1, y0 + 11, 0, true)
    k.glow(3.3, y0 + 1.7, 0, 1.2)
    k.pop()
    k.solidBox(0, 0, 4.1, 4.1, -1, kb - fg - 0.6, 0, true)
    k.pop()
    // the keep stairs: from the courtyard up the base's east face
    k.push(KX + 4.75, 0, GZ, -Math.PI / 2) // local z runs west, up the stairs
    const zs0 = -4.6, zs1 = 0.75
    k.ramp('stairs', 0, 1.45, zs0, fg + 0.12, zs1, kb)
    for (let i = 0; i < 16; i++) k.box(M.stone, 0, fg - 0.3, zs0 + ((i + 0.5) * (zs1 - zs0)) / 16, 2.9, fg + 0.12 + ((i + 1) * (kb - fg - 0.12)) / 16 - fg + 0.3, (zs1 - zs0) / 16 + 0.01)
    for (const s of [-1, 1]) {
      k.push(s * 1.75, fg - 0.3, (zs0 + zs1) / 2)
      k.add(M.stone, wedge(0.6, zs1 - zs0, 0.75, kb - fg + 1.0), 0, 0, 0)
      k.pop()
      k.solidSeg(s * 1.8, zs0, s * 1.8, zs1 + 0.3, 0.25, fg - 1, kb + 1)
      onFloor(k, fg + 0.5, () => kasuga(k, s * 2.6, zs0 - 0.6, 1.0))
    }
    k.pop()
    for (const z of [-3.9, 3.9]) railing(k, KX + 4.0, GZ + z, KX + 4.0, GZ + Math.sign(z) * 1.6, kb, 0.8, M.lacquer, true)
  }
  // the courtyard: a great square of dressed stone, open from wall to wall; a dark stone square marks its centre
  const PX0 = -30.5, PX1 = -13.5, PZ0 = -2.9, PZ1 = 15.4, py = fg + 0.12, pcx = (PX0 + PX1) / 2, pcz = (PZ0 + PZ1) / 2
  {
    k.box(M.flag, pcx, py - 0.24, pcz, PX1 - PX0, 0.24, PZ1 - PZ0)
    k.box(M.stoneMoss, pcx, py - 0.23, pcz, 3.3, 0.245, 3.3)
    k.box(M.stone, pcx, py - 0.23, pcz, 1.4, 0.25, 1.4)
    for (const [x, z, w, d] of [[pcx, PZ0 - 0.2, PX1 - PX0 + 0.8, 0.4], [pcx, PZ1 + 0.2, PX1 - PX0 + 0.8, 0.4], [PX0 - 0.2, pcz, 0.4, PZ1 - PZ0], [PX1 + 0.2, pcz, 0.4, PZ1 - PZ0]] as const) k.box(M.stone, x, py - 0.25, z, w, 0.28, d)
    k.flat('stone', pcx, pcz, (PX1 - PX0) / 2 + 0.4, (PZ1 - PZ0) / 2 + 0.4, py)
    // raked gravel between the paving and the walls; nothing grows inside the walls
    k.paintBox((FX0 + FX1) / 2, (FZ0 + FZ1) / 2, (FX1 - FX0) / 2 - 0.6, (FZ1 - FZ0) / 2 - 0.6, '#cfc3a6')
    k.clearBox((FX0 + FX1) / 2, (FZ0 + FZ1) / 2, (FX1 - FX0) / 2 + 1.2, (FZ1 - FZ0) / 2 + 1.2)
    for (const [x, z] of [[PX0 - 1.1, PZ0 - 1.1], [PX0 - 1.1, PZ1 + 1.1], [PX1 + 1.1, PZ0 - 1.1], [PX1 + 1.1, PZ1 + 1.1]]) kasuga(k, x, z, 1.1)
  }
  // viewing galleries along the north and south walls: raised, roofed, railed, with a stair at the gate end
  for (const [zf, zb] of [[15.75, 17.95], [-4.75, -4.75 - 2.2]] as const) {
    const s = Math.sign(zb - zf), x0 = -29.6, x1 = -13.4, len = x1 - x0, xc = (x0 + x1) / 2, zc = (zf + zb) / 2, dep = Math.abs(zb - zf), F = fg + 1.6
    for (let i = 0, n = Math.round(len / 0.32); i < n; i++) k.box(M.woodWarm, x0 + ((i + 0.5) * len) / n, F - 0.1, zc, len / n - 0.015, 0.1, dep)
    for (let i = 0; i <= 7; i++) for (const z of [zf + s * 0.12, zb - s * 0.12]) {
      const x = x0 + 0.12 + ((len - 0.24) * i) / 7
      k.box(M.woodDark, x, fg - 0.2, z, 0.2, F + 2.3 - fg + 0.2, 0.2)
      k.solidCirc(x, z, 0.13, fg - 1, F + 2.3)
    }
    k.box(M.woodDark, xc, F - 0.42, zf + s * 0.12, len, 0.3, 0.24)
    k.box(M.woodDark, xc, F + 2.05, zf + s * 0.12, len, 0.25, 0.24)
    k.push(xc, F + 2.3, zc)
    gableRoof(k, M.roof, 0, 0, 0, len + 0.5, dep + 0.9, 0.85, 0.5, 0.4)
    k.pop()
    railing(k, x0 + 0.2, zf, x1 - 2.05, zf, F, 0.85, M.lacquer, true)
    for (let i = 0; i < 5; i++) hangLantern(k, x0 + 1.6 + i * 3.2, F + 1.6, zf + s * 0.1)
    for (let i = 0; i < 8; i++) k.box(i % 2 ? M.clothRed : M.cloth, x0 + 1.0 + i * 1.9, F, zc + s * 0.3, 0.6, 0.08, 0.6) // cushions
    k.flat('platform', xc, zc, len / 2, dep / 2, F)
    k.solidBox(xc, zc, len / 2, dep / 2, fg - 1, F - 0.2, 0, true)
    // the stair down into the courtyard
    const xs = x1 - 1.05, zs = zf - s * 3.0, shw = 0.85
    k.ramp('stairs', xs, shw, zf, F, zs, py)
    for (let i = 0; i < 9; i++) k.box(M.woodWarm, xs, py + ((i + 1) * (F - py)) / 9 - 0.06, zs + ((i + 0.5) * (zf - zs)) / 9, shw * 2, 0.06, Math.abs(zf - zs) / 9 + 0.02)
    for (const e of [-1, 1]) {
      k.add(M.woodDark, BOX, xs + e * (shw + 0.05), (F + py) / 2 + 0.1, (zf + zs) / 2, 0, 0.08, 0.3, Math.hypot(zf - zs, F - py), s * Math.atan2(F - py, Math.abs(zf - zs)))
      k.solidSeg(xs + e * (shw + 0.08), zf, xs + e * (shw + 0.08), zs, 0.08, fg - 1, F + 1)
    }
    // samurai banners in front of each gallery
    for (let i = 0; i < 5; i++) nobori(k, x0 + 1.4 + i * 2.75, zf - s * 0.7, i % 2 ? M.clothRed : M.cloth, s > 0 ? 0 : Math.PI) // (none in front of the stair)
  }
  // a war drum by the keep stairs and potted pines at the gate
  {
    const x = PX0 + 1.0, z = PZ1 - 2.4
    taiko(k, x, gy(x, z), z)
    for (const s of [-1, 1]) potted(k, FX1 - 1.6, GZ + s * 3.6, 1.3, true)
  }
  // the fortress garden: the pond with a vermilion bridge, lanterns, a basin and benches
  bridge(k, { kind: 'red', a: bil(-27, 22.7), b: bil(-27, 29.4), arch: 0.75, hw: 0.65, L: battle })
  at()
  kasuga(k, -22.8, 25.0, 1.0)
  kasuga(k, -31.4, 25.4, 0.9)
  yukimi(k, -24.3, 28.4, 1.0, 0.4)
  tsukubai(k, -34.6, 23.8, 0.6)
  bench(k, -20.4, 26.6, 0.3, 1.5)
  bench(k, -35.8, 28.4, -0.6, 1.5)

  // ---------- THE OPEN ARENA — the Vermilion Court ----------
  // a red-walled octagon with gold-tiled corner pavilions and great hanging scrolls; a carved stone ring to fight on,
  // tile-capped stands on six sides behind lacquered balustrades, glass lanterns, sakura, and karst spires beyond the wall
  const og = gy(OX, OZ), S1 = S0 + SN * SD, sTop = og + SRISE * SN
  const sh = (poly: P[]): P[] => poly.map(([x, z]) => [x + OX, z + OZ])
  const oa = (r: number, a: number): P => { const [x, z] = P2(r, a); return [OX + x, OZ + z] }
  // the fighting ring: dressed stone with inlaid rings, spokes and a spiral at its heart, on a low kerb
  const disc = (r: number, n = 56): P[] => Array.from({ length: n }, (_, i) => P2(r, (i / n) * TAU))
  k.add(M.flag, prism(sh(disc(FR)), og - 0.4, og + 0.15), 0, 0, 0)
  k.add(M.stone, prism(sh(disc(FR + 0.4)), og - 0.45, og + 0.05), 0, 0, 0)
  const inlay = (r0: number, r1: number) => { const g = new THREE.RingGeometry(r0, r1, 72); g.rotateX(-Math.PI / 2); k.add(M.inlay, g, OX, og + 0.156, OZ) }
  for (const [r0, r1] of [[FR - 0.55, FR - 0.35], [6.2, 6.34], [3.7, 4.0], [2.6, 2.7], [1.45, 1.55]]) inlay(r0, r1)
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, [x, z] = P2(5.1, a); k.box(M.inlay, OX + x, og + 0.15, OZ + z, 0.1, 0.012, 2.2, a) }
  for (let i = 0; i < 48; i++) { const t = i / 48, [x, z] = P2(0.2 + t * 1.15, t * 3.6 * Math.PI); k.box(M.inlay, OX + x, og + 0.15, OZ + z, 0.14, 0.012, 0.22, t * 3.6 * Math.PI + Math.PI / 2) }
  // the way in from the gate
  k.box(M.flag, OX - 11.6, og - 0.3, OZ, 6.8, 0.42, 3.2)
  k.flat('stone', OX - 11.6, OZ, 3.4, 1.6, og + 0.12)
  // the stands: three tile-capped tiers on six sides, open to the gate (west) and the pavilion of honour (east)
  for (const s of STANDS) {
    for (let t = 0; t < SN; t++) {
      const y = og + SRISE * (t + 1)
      k.add(M.trim, prism(sh(octSide(s, S0 + t * SD, S1)), og - 0.3, y - 0.07), 0, 0, 0)
      k.add(M.roofTeal, prism(sh(octSide(s, S0 + t * SD + 0.04, S1)), y - 0.07, y), 0, 0, 0)
    }
    const [p, q] = sh(octSide(s, S1 - 0.12, S1 - 0.12))
    lattice(k, p[0], p[1], q[0], q[1], sTop)
  }
  // the stands' open ends are closed to the walker; the front steps are the way up
  for (const a of [(3 * Math.PI) / 8, (5 * Math.PI) / 8, (11 * Math.PI) / 8, (13 * Math.PI) / 8]) {
    const [ax, az] = oa(S0 / C8, a), [bx, bz] = oa(S1 / C8, a)
    k.solidSeg(ax, az, bx, bz, 0.1, og - 1, sTop + 0.9)
  }
  k.surfs.push({ kind: 'stone', test: (x, z) => {
    const p = local(x, z), dx = p.x - OX, dz = p.z - OZ, r = Math.hypot(dx, dz)
    if (r <= FR) return og + 0.15
    if (r <= FR + 0.4) return og + 0.05
    const o = octR(dx, dz)
    if (o >= S0 && o <= S1 && STANDS.includes(sideOf(dx, dz))) return og + SRISE * (1 + Math.min(SN - 1, Math.floor((o - S0) / SD)))
    return null
  } })
  // glass lanterns at the stands' inner corners
  for (let c = 0; c < 8; c++) {
    const [x, z] = oa((S0 - 0.45) / C8, ((c + 0.5) * Math.PI) / 4), y = gy(x, z)
    k.box(M.stone, x, y - 0.1, z, 0.5, 0.3, 0.5)
    k.box(M.trim, x, y + 0.2, z, 0.18, 1.25, 0.18)
    k.box(M.gold, x, y + 1.42, z, 0.32, 0.06, 0.32)
    k.ball(c % 2 ? M.glassBlue : M.glassGreen, x, y + 1.72, z, 0.25, 0.3)
    k.ball(M.gold, x, y + 2.04, z, 0.12, 0.08)
    k.glow(x, y + 1.72, z, 0.9)
    k.solidCirc(x, z, 0.28, y - 0.5, y + 2.1)
  }
  // the red wall, coped with gold tiles, on a stone plinth; open on the west for the gate
  const wallSeg = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az)
    k.push((ax + bx) / 2, og, (az + bz) / 2, Math.atan2(bx - ax, bz - az))
    k.box(M.stone, 0, -0.7, 0, 1.3, 1.2, len + 0.3)
    k.box(M.redWall, 0, 0.5, 0, 0.8, 3.6, len)
    k.box(M.trim, 0, 4.1, 0, 0.92, 0.18, len)
    for (let d = 1.6; d < len - 1; d += 3.2) for (const e of [-1, 1]) k.box(M.lacquerDark, e * 0.41, 3.2, -len / 2 + d, 0.02, 0.5, 0.9)
    k.push(0, 4.28, 0, Math.PI / 2)
    gableRoof(k, M.roofGold, 0, 0, 0, len + 0.2, 1.2, 0.45, 0.3, 0.1)
    k.pop()
    k.pop()
    k.solidSeg(ax, az, bx, bz, 0.6, og - 2, og + 4.8)
  }
  for (let s = 0; s < 8; s++) if (s !== 6) { const [p, q] = sh(octSide(s, WR, WR)); wallSeg(p[0], p[1], q[0], q[1]) }
  // a gold-roofed pavilion tower at every corner of the wall
  for (let c = 0; c < 8; c++) {
    const a = ((c + 0.5) * Math.PI) / 4, [x, z] = oa(WR / C8, a)
    k.push(x, og, z, a + Math.PI)
    k.box(M.stone, 0, -0.7, 0, 3.0, 1.2, 3.0)
    k.box(M.redWall, 0, 0.5, 0, 2.6, 5.2, 2.6)
    k.box(M.trim, 0, 5.7, 0, 2.75, 0.2, 2.75)
    k.box(M.lacquerDark, 0, 3.9, 1.31, 1.3, 1.0, 0.04)
    for (let i = -2; i <= 2; i++) k.box(M.trim, i * 0.26, 3.9, 1.34, 0.05, 1.0, 0.03)
    const r = hipRoof(k, { hw: 2.2, hd: 2.2, h: 1.4, curve: 1.6, lift: 0.45, tile: 0.45 }, 0, 5.9, 0, M.roofGold)
    for (const e of [-1, 1]) shachi(k, e * (r.ridgeHalf + 0.06), 5.9 + 1.45, 0, 0.35)
    k.solidBox(0, 0, 1.5, 1.5, -1, 7.4)
    k.pop()
  }
  // the gate: a red gatehouse with an arched way, tiered gold roofs and great banners on its piers
  {
    k.push(OX - WR, og, OZ, Math.PI / 2) // local x along the wall, +z into the court
    const GW = 3.2, GH = 4.4, PH = 6.2
    for (const s of [-1, 1]) {
      k.box(M.stone, s * 2.7, -0.7, 0, 2.4, 1.2, 2.2)
      k.box(M.redWall, s * 2.7, 0.5, 0, 2.2, PH - 0.5, 2.0)
      k.solidBox(s * 2.7, 0, 1.1, 1.0, -1, PH + 0.3)
      k.box(M.redWall, s * 4.9, 0.5, 0, 2.2, 4.5, 1.4)
      k.box(M.trim, s * 4.9, 5.0, 0, 2.3, 0.18, 1.5)
      hipRoof(k, { hw: 1.6, hd: 1.2, h: 0.8, curve: 1.5, lift: 0.35, tile: 0.45 }, s * 4.9, 5.18, 0, M.roofGold)
      k.solidBox(s * 4.9, 0, 1.1, 0.7, -1, 6)
      for (const f of [-1, 1]) {
        k.box(M.gold, s * 2.7, 0.75, f * 1.01, 1.5, 4.9, 0.02)
        k.box(M.clothRed, s * 2.7, 0.85, f * 1.025, 1.3, 4.7, 0.02)
        k.box(M.gold, s * 2.7, 3.0, f * 1.04, 0.6, 0.6, 0.01, 0, 0, Math.PI / 4)
        k.box(M.gold, s * 2.7, 1.3, f * 1.04, 0.9, 0.08, 0.01)
      }
    }
    k.box(M.redWall, 0, GH, 0, GW + 0.1, PH - GH, 2.0)
    k.box(M.lacquerDark, 0, GH - 0.02, 0, GW, 0.04, 2.0)
    k.add(M.redWall, CYL, 0, GH, 0, 0, GW / 2, 2.0, 0.55, Math.PI / 2) // the arch's crown
    for (const f of [-1, 1]) {
      k.box(M.lacquerDark, 0, GH + 0.55, f * 1.02, 1.9, 0.95, 0.05)
      k.box(M.gold, 0, GH + 0.63, f * 1.05, 1.6, 0.78, 0.02)
    }
    k.box(M.trim, 0, PH, 0, 9.2, 0.25, 2.3)
    hipRoof(k, { hw: 4.2, hd: 1.9, h: 0.8, curve: 1.6, lift: 0.4, sMin: 0.5, tile: 0.5 }, 0, PH + 0.25, 0, M.roofGold)
    k.box(M.redWall, 0, PH + 0.6, 0, 4.4, 1.5, 1.4)
    for (const f of [-1, 1]) for (const x of [-1.3, 0, 1.3]) k.box(M.lacquerDark, x, PH + 0.95, f * 0.71, 0.7, 0.8, 0.02)
    const tr = hipRoof(k, { hw: 3.4, hd: 1.7, h: 1.6, curve: 1.8, lift: 0.55, tile: 0.5 }, 0, PH + 2.1, 0, M.roofGold)
    for (const s of [-1, 1]) shachi(k, s * (tr.ridgeHalf + 0.1), PH + 2.1 + 1.65, 0, 0.6)
    k.solidBox(0, 0, GW / 2, 1.0, GH - 0.3, PH + 4, 0, true, false)
    k.pop()
  }
  // great hanging scrolls before the wall, facing the ring
  for (const s of STANDS) {
    const a = (s * Math.PI) / 4, [x, z] = oa(WR - 1.1, a), y = gy(x, z)
    k.push(x, y, z, a + Math.PI)
    k.box(M.stone, 0, -0.3, 0, 2.5, 0.7, 0.8)
    k.box(M.trim, 0, 0.4, 0, 2.6, 0.22, 0.9)
    for (const e of [-1, 1]) { k.box(M.woodDark, e * 1.2, 0.4, 0, 0.14, 4.8, 0.14); k.ball(M.gold, e * 1.2, 5.28, 0, 0.11) }
    k.box(M.woodDark, 0, 4.95, 0, 2.7, 0.12, 0.12)
    k.box(M.gold, 0, 0.95, 0.0, 2.3, 0.1, 0.1)
    k.box(M.gold, 0, 1.05, 0.03, 2.0, 3.85, 0.02)
    k.box(s % 2 ? M.clothRed : M.lacquer, 0, 1.2, 0.045, 1.7, 3.55, 0.02)
    k.box(M.gold, 0, 2.6, 0.06, 0.9, 0.9, 0.01, 0, 0, Math.PI / 4)
    k.box(M.clothGreen, 0, 2.82, 0.07, 0.46, 0.46, 0.01, 0, 0, Math.PI / 4)
    for (const yy of [1.6, 4.1]) k.box(M.gold, 0, yy, 0.06, 1.3, 0.07, 0.01)
    k.solidBox(0, 0, 1.3, 0.45, -1, 5.4)
    k.pop()
  }
  // the pavilion of honour across the ring from the gate
  azumaya(k, OX + 12.8, OZ, Math.PI / 2, 3.2, 'pavilion', M.roofGold)
  // the court's ground: a dusk-coloured gravel strewn with fallen petals; no grass inside the wall
  {
    const poly = oct(WR).map(([x, z]) => k.w(OX + x, OZ + z)), r = rng(77), petals: V2[] = []
    for (let i = 0; i < 520; i++) { const a = r() * TAU, d = 9 + r() * 6; petals.push(k.w(...oa(d, a))) }
    k.paints.push((g, toPx, s) => {
      g.save()
      g.fillStyle = '#8e8079'
      g.beginPath()
      poly.forEach(([x, z], i) => { const [px, py] = toPx(x, z); if (i) g.lineTo(px, py); else g.moveTo(px, py) })
      g.fill()
      g.fillStyle = 'rgba(236,160,190,0.75)'
      for (const [x, z] of petals) { const [px, py] = toPx(x, z); g.fillRect(px, py, Math.max(1, 0.12 * s), Math.max(1, 0.08 * s)) }
      g.restore()
    })
    const [cx, cz] = k.w(OX, OZ)
    groundBlocks.push({ L: battle, fn: (x, z) => { const p = bil(x, z); return Math.hypot(x - cx, z - cz) < WR / C8 + 1 && octR(p[0] - OX, p[1] - OZ) < WR + 0.6 } })
  }
  // karst spires on the ridge beyond the wall, grass on their ledges
  for (const [x, z, h, r, sd] of SPIRES) {
    const g = new THREE.CylinderGeometry(r * 0.55, r, h, 9, 10), p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / h + 0.5, a = Math.atan2(p.getZ(i), p.getX(i))
      const f = 1 + 0.2 * Math.sin(a * 3 + sd + y * 5) + 0.14 * Math.sin(y * 17 + sd) + 0.1 * Math.sin(a * 7 + y * 9 + sd)
      p.setXYZ(i, x + p.getX(i) * f, p.getY(i) + h / 2 + gy(x, z) - 1.2, z + p.getZ(i) * f)
    }
    rockSkin(k, g)
    k.solidCirc(x, z, r * 0.9, -50, gy(x, z) + h)
  }

  return k
}

// =================================================================================================
// THE SUMMIT — THE ARENA OF HEAVEN
// =================================================================================================
// a raised white stage on a navy plinth, railed in timber, braziers at its corners; the great hall behind it on a timber
// podium reached by twin stairs; scaffolded grandstands down both sides hung with crest banners; the Gate of Heaven in front
const SZ = 3, SH = 7.5, HZ = -15, PW = 12.5
const GX0 = 12.2, GD = 1.8, GZ0 = -8, GZ1 = 12, GR = 0.45

function summitBuild() {
  const k = new Kit(summit), M = mats()
  layPaths(k, summit)
  k.at(summit.cx, 0, summit.cz, BI.yaw)
  const G = k.gy(0, SZ), C0 = G + 0.06, ST = G + 1.2, V = G + 2.2

  // ---------- the court: dressed flags from the hall to the gate ----------
  k.box(M.flag, 0, G - 0.36, 3, 24.8, 0.42, 26.4)
  k.flat('stone', 0, 3, 12.4, 13.2, C0)
  k.clearBox(0, 1, 18.6, 20.5)

  // ---------- the stage ----------
  k.box(M.navy, 0, G - 0.3, SZ, SH * 2, ST - G - 0.02, SH * 2)
  k.box(M.whiteWall, 0, ST - 0.34, SZ, SH * 2 + 0.04, 0.2, SH * 2 + 0.04)
  k.box(M.marble, 0, ST - 0.14, SZ, SH * 2 + 0.3, 0.14, SH * 2 + 0.3)
  for (const [x, z, w, d] of [[0, SZ - 6.3, 12.6, 0.4], [0, SZ + 6.3, 12.6, 0.4], [-6.3, SZ, 0.4, 12.2], [6.3, SZ, 0.4, 12.2]] as const) k.box(M.navy, x, ST, z, w, 0.012, d)
  {
    const g = new THREE.RingGeometry(3.0, 3.32, 72); g.rotateX(-Math.PI / 2); k.add(M.navy, g, 0, ST + 0.014, SZ)
    for (let i = 0; i < 64; i++) { const t = i / 64, a = t * 3.4 * Math.PI, [x, z] = P2(0.3 + t * 2.3, a); k.box(M.navy, x, ST, SZ + z, 0.26, 0.014, 0.3, a + Math.PI / 2) }
  }
  const E = SH - 0.05
  fence(k, -E, SZ - E, -E, SZ + E, ST)
  fence(k, E, SZ - E, E, SZ + E, ST)
  for (const z of [SZ - E, SZ + E]) { fence(k, -E, z, -1.9, z, ST); fence(k, 1.9, z, E, z, ST) }
  k.solidBox(0, SZ, SH + 0.15, SH + 0.15, G - 1, ST - 0.5)
  k.flat('stone', 0, SZ, SH + 0.15, SH + 0.15, ST)
  // steps down the front to the gate and the back to the hall
  for (const d of [1, -1]) {
    const z0 = SZ + d * (SH + 0.15), z1 = z0 + d * 1.9, n = 4
    k.ramp('stairs', 0, 1.7, z1, C0, z0, ST)
    for (let i = 0; i < n; i++) k.box(M.marble, 0, G, z1 - (d * (i + 0.5) * 1.9) / n, 3.4, C0 + ((i + 1) * (ST - C0)) / n - G, 1.9 / n + 0.01)
    for (const e of [-1, 1]) {
      k.push(e * 1.88, G - 0.1, (z0 + z1) / 2, d > 0 ? 0 : Math.PI)
      k.add(M.navy, wedge(0.36, 1.9, 0.45, ST - G + 0.4), 0, 0, 0)
      k.pop()
      k.solidSeg(e * 1.9, z0, e * 1.9, z1, 0.18, G - 1, ST + 0.5)
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) brazier(k, sx * (SH + 1.3), C0, SZ + sz * (SH + 1.3))

  // ---------- the great hall on its podium ----------
  const PZ0 = HZ + 3.6
  k.box(M.stone, 0, G - 0.5, HZ, PW * 2, 1.1, 7.2)
  k.box(M.woodDark, 0, G + 0.6, HZ, PW * 2 - 0.2, V - G - 0.75, 7.0)
  for (let x = -PW + 0.6; x < PW - 0.3; x += 1.2) k.box(M.woodWarm, x, G + 0.6, PZ0 + 0.02, 0.08, V - G - 0.75, 0.05)
  k.box(M.woodWarm, 0, G + 1.3, PZ0 + 0.02, PW * 2 - 0.2, 0.08, 0.05)
  k.box(M.woodWarm, 0, V - 0.16, HZ, PW * 2 + 0.2, 0.16, 7.4)
  for (let i = 0; i < 5; i++) k.box(M.clothOchre, -2.4 + i * 1.2, V - 0.9, PZ0 + 0.1, 1.08, 0.62, 0.03)
  k.box(M.lacquer, 0, V - 0.3, PZ0 + 0.1, 6.3, 0.12, 0.06)
  k.box(M.lacquerDark, 0, G + 0.6, PZ0 + 0.06, 1.7, 1.0, 0.03)
  k.solidBox(0, HZ, PW, 3.6, G - 1, V - 0.5)
  k.flat('platform', 0, HZ, PW + 0.1, 3.7, V)
  // twin stairs up to the veranda
  for (const s of [-1, 1]) {
    const x = s * 4.6, za = PZ0, zb = PZ0 + 3.8, n = 12, len = Math.hypot(3.8, V - C0), rx = Math.atan2(V - C0, 3.8)
    k.ramp('stairs', x, 1.1, zb, C0, za, V)
    for (let i = 0; i < n; i++) k.box(M.woodWarm, x, G, zb - ((i + 0.5) * 3.8) / n, 2.2, C0 + ((i + 1) * (V - C0)) / n - G, 3.8 / n + 0.02)
    for (const e of [-1, 1]) {
      k.add(M.woodDark, BOX, x + e * 1.16, (C0 + V) / 2 + 0.1, (za + zb) / 2, 0, 0.14, 0.4, len, rx)
      k.add(M.woodWarm, BOX, x + e * 1.16, (C0 + V) / 2 + 0.95, (za + zb) / 2, 0, 0.09, 0.09, len, rx)
      k.box(M.woodDark, x + e * 1.16, G, zb - 0.1, 0.2, 1.25, 0.2)
      k.solidSeg(x + e * 1.2, za, x + e * 1.2, zb, 0.12, G - 1, V + 1.2)
    }
    kamon(k, s * 2.4, C0, PZ0 + 0.6, Math.PI / 2, true)
    kamon(k, s * 7.2, C0, PZ0 + 0.6, Math.PI / 2, false)
  }
  fence(k, -PW + 0.2, PZ0 - 0.1, -5.8, PZ0 - 0.1, V)
  fence(k, -3.4, PZ0 - 0.1, 3.4, PZ0 - 0.1, V)
  fence(k, 5.8, PZ0 - 0.1, PW - 0.2, PZ0 - 0.1, V)
  {
    const hz = HZ - 0.6, hw = 6.6, hd = 2.4, HH = 4.4, zf = hz + hd
    k.box(M.whiteWall, 0, V, hz, hw * 2, HH, hd * 2)
    for (let x = -hw; x <= hw + 0.01; x += 2.2) k.box(M.woodDark, x, V, zf + 0.02, 0.26, HH, 0.14)
    for (const y of [V, V + HH - 0.38]) k.box(M.woodDark, 0, y, zf + 0.03, hw * 2 + 0.2, 0.38, 0.16)
    k.box(M.woodDark, 0, V + 3.2, zf + 0.03, hw * 2 + 0.2, 0.18, 0.16)
    // paper doors across the middle bays, lit from within at night
    k.box(M.washi, 0, V + 0.38, zf + 0.04, 4.2, 2.8, 0.03)
    for (let x = -2.1; x <= 2.11; x += 0.42) k.box(M.lacquer, x, V + 0.38, zf + 0.06, 0.05, 2.8, 0.03)
    for (let y = V + 0.38; y <= V + 3.19; y += 0.56) k.box(M.lacquer, 0, y, zf + 0.06, 4.2, 0.05, 0.03)
    // round windows either side
    for (const s of [-1, 1]) {
      k.add(M.dark, CYL, s * 4.4, V + 2.0, zf + 0.03, 0, 0.72, 0.04, 0.72, Math.PI / 2)
      k.add(M.gold, HOOP, s * 4.4, V + 2.0, zf + 0.07, 0, 4.6, 4.6, 4.6)
      k.box(M.woodWarm, s * 4.4, V + 1.3, zf + 0.06, 0.05, 1.4, 0.03)
      k.box(M.woodWarm, s * 4.4, V + 1.98, zf + 0.06, 1.4, 0.05, 0.03)
    }
    for (let i = 0; i < 4; i++) hangLantern(k, -3.3 + i * 2.2, V + HH - 0.4, zf + 1.2)
    const r = hipRoof(k, { hw: 8.6, hd: 4.4, h: 3.6, curve: 1.8, lift: 0.7, tile: 0.6 }, 0, V + HH, hz, M.roof)
    for (const s of [-1, 1]) shachi(k, s * (r.ridgeHalf + 0.15), V + HH + 3.7, hz, 1.0)
    k.push(0, V + HH + 0.9, zf + 0.6, Math.PI / 2)
    gableRoof(k, M.roof, 0, 0, 0, 2.6, 4.8, 1.5, 0.3, 0.25, M.gold)
    k.pop()
    k.solidBox(0, hz, hw, hd, V - 0.5, V + HH + 4, 0, true)
    k.glow(0, V + 1.6, zf + 0.3, 1.2)
    // the wings
    for (const s of [-1, 1]) {
      const x = s * 9.6, z = HZ - 0.9
      k.box(M.whiteWall, x, V, z, 5.0, 3.0, 4.0)
      for (const px of [-2.5, 0, 2.5]) k.box(M.woodDark, x + px, V, z + 2.02, 0.22, 3.0, 0.12)
      k.box(M.woodDark, x, V + 2.7, z + 2.03, 5.2, 0.3, 0.14)
      for (const px of [-1.25, 1.25]) { k.box(M.dark, x + px, V + 1.0, z + 2.03, 1.4, 1.1, 0.02); for (let j = -2; j <= 2; j++) k.box(M.woodWarm, x + px + j * 0.26, V + 1.0, z + 2.05, 0.04, 1.1, 0.02) }
      const wr = hipRoof(k, { hw: 3.1, hd: 2.6, h: 1.5, curve: 1.6, lift: 0.45, tile: 0.5 }, x, V + 3.0, z, M.roof)
      for (const e of [-1, 1]) shachi(k, x + e * (wr.ridgeHalf + 0.08), V + 3.0 + 1.55, z, 0.5)
      k.solidBox(x, z, 2.5, 2.0, V - 0.5, V + 4.6, 0, true)
    }
  }

  // ---------- the grandstands: three timber tiers each side under a scaffold frame and a light roof ----------
  const gm = (GZ0 + GZ1) / 2, gl = GZ1 - GZ0
  for (const s of [-1, 1]) {
    for (let t = 0; t < 3; t++) {
      const x0 = GX0 + t * GD, xc = s * (x0 + GD / 2), y = C0 + GR * (t + 1)
      k.box(M.woodDark, xc, G, gm, GD, y - G - 0.1, gl)
      k.box(M.woodWarm, xc, y - 0.1, gm, GD + 0.02, 0.1, gl + 0.1)
      k.box(M.woodPale, s * (x0 + 0.05), y - 0.14, gm, 0.1, 0.12, gl + 0.1)
      k.flat('platform', xc, gm, GD / 2, gl / 2, y)
      k.solidBox(xc, gm, GD / 2, gl / 2, G - 1, y - 0.5)
    }
    const xb = s * (GX0 + 3 * GD - 0.1), xm = s * (GX0 + GD), yb = C0 + 3 * GR
    fence(k, xb, GZ0, xb, GZ1, yb, 1.0)
    for (let i = 0; i <= 5; i++) {
      const z = GZ0 + (i * gl) / 5
      k.box(M.woodDark, xb, yb, z, 0.22, 5.0, 0.22)
      k.box(M.woodDark, xm, C0 + GR, z, 0.2, 4.4, 0.2)
      k.box(M.woodDark, (xb + xm) / 2, C0 + 4.9, z, Math.abs(xb - xm) + 0.3, 0.2, 0.16)
      k.solidCirc(xb, z, 0.14, G - 1, C0 + 6)
      k.solidCirc(xm, z, 0.14, G - 1, C0 + 6)
      kamon(k, s * (GX0 + 0.15), C0, z, Math.PI / 2, i % 2 === 0)
      if (i < 5) {
        hangLantern(k, xm, C0 + 4.7, z + gl / 10)
        // cross-braces in the back frame
        const zm = z + gl / 10, bl = Math.hypot(gl / 5, 4.2), br = Math.atan2(4.2, gl / 5)
        for (const e of [-1, 1]) k.add(M.woodDark, BOX, xb, yb + 2.5, zm, 0, 0.1, 0.1, bl, e * br)
      }
    }
    for (const xx of [xb, xm]) k.box(M.woodDark, xx, C0 + 4.8, gm, 0.2, 0.26, gl + 0.3)
    k.push((xb + xm) / 2, C0 + 5.1, gm, Math.PI / 2)
    gableRoof(k, M.roof, 0, 0, 0, gl + 0.8, Math.abs(xb - xm) + 1.4, 0.9, 0.3, 0.2)
    k.pop()
    k.solidSeg(s * (GX0 + 3 * GD), GZ0, s * (GX0 + 3 * GD), GZ1, 0.12, G - 1, C0 + 3)
  }
  for (const s of [-1, 1]) {
    taiko(k, s * 7.6, C0, 14.4, s * 0.5)
    kamon(k, s * 10.6, C0, 15.4, Math.PI / 2, s > 0)
  }

  // ---------- the processional way and the Gate of Heaven ----------
  for (const z of [16.6, 18.4]) for (const s of [-1, 1]) nobori(k, s * 2.6, z, z > 17 ? M.clothRed : M.clothOchre, s < 0 ? 0 : Math.PI)
  for (const s of [-1, 1]) kasuga(k, s * 4.0, 17.4, 1.25)
  {
    const GZ2 = 21.0, gy0 = k.gy(0, GZ2), GH = 4.6
    k.push(0, gy0, GZ2, 0)
    for (const x of [-5.0, -2.35, 2.35, 5.0]) for (const z of [-1.3, 1.3]) {
      k.cyl(M.lacquer, x, -0.3, z, 0.34, GH + 0.3)
      k.box(M.stone, x, -0.4, z, 0.95, 0.5, 0.95)
      k.solidCirc(x, z, 0.42, -1, GH)
    }
    for (const s of [-1, 1]) {
      k.box(M.plaster, s * 3.68, 0, 0, 2.0, 2.9, 0.32)
      for (let i = 0; i < 6; i++) k.box(M.lacquer, s * 3.68 - 0.85 + i * 0.34, 2.9, 0, 0.06, 1.0, 0.06)
      k.box(M.lacquer, s * 3.68, 3.85, 0, 2.1, 0.12, 0.14)
      k.solidBox(s * 3.68, 0, 1.05, 0.3, -1, 3.9)
    }
    for (const z of [-1.3, 1.3]) {
      k.box(M.lacquer, 0, GH - 0.36, z, 10.9, 0.36, 0.32)
      k.box(M.lacquer, 0, GH - 1.0, z, 10.5, 0.22, 0.24)
    }
    hipRoof(k, { hw: 6.7, hd: 2.9, h: 0.9, curve: 1.5, lift: 0.4, sMin: 0.55, tile: 0.6 }, 0, GH, 0, M.roof)
    k.box(M.woodDark, 0, GH + 0.3, 0, 9.8, 0.12, 3.1)
    for (const [ax, az, bx, bz] of [[-4.8, 1.45, 4.8, 1.45], [-4.8, -1.45, 4.8, -1.45], [-4.8, -1.45, -4.8, 1.45], [4.8, -1.45, 4.8, 1.45]]) railing(k, ax, az, bx, bz, GH + 0.42, 0.7, M.lacquer, false)
    k.box(M.lacquer, 0, GH + 0.42, 0, 8.4, 2.3, 2.2)
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(M.plaster, -2.8 + i * 2.8, GH + 0.9, s * 1.11, 1.6, 1.3, 0.02)
    const tr = hipRoof(k, { hw: 7.0, hd: 3.3, h: 2.7, curve: 1.8, lift: 0.7, tile: 0.6 }, 0, GH + 2.72, 0, M.roof)
    for (const s of [-1, 1]) shachi(k, s * (tr.ridgeHalf + 0.15), GH + 2.72 + 2.8, 0, 0.9)
    k.box(M.lacquerDark, 0, GH + 1.0, 1.16, 1.8, 1.0, 0.06)
    k.box(M.gold, 0, GH + 1.1, 1.2, 1.5, 0.8, 0.02)
    k.solidBox(0, 0, 5.5, 1.7, GH - 0.45, GH + 5.6, 0, true, false)
    for (const x of [-1.2, 1.2]) hangLantern(k, x, GH - 1.6, 1.3)
    k.pop()
    for (const s of [-1, 1]) kasuga(k, s * 6.7, 23.4, 1.5)
  }

  // ---------- gardens: the pool by the gate, raked gravel and stones opposite, the falls' springs ----------
  yukimi(k, -12.6, 14.4, 0.9, 0.2)
  bench(k, -16.6, 15.6, -0.7, 1.4, true)
  k.paintEllipse(14.6, 17.0, 3.0, 2.2, '#d9d1bd', 0.5)
  k.clearBox(14.6, 17.0, 3.0, 2.2, 0.5)
  for (const f of BATTLE_FALLS) {
    const p = new THREE.Vector3(f.spring[0], 0, f.spring[1]).applyMatrix4(k.F.clone().invert())
    kasuga(k, p.x + Math.sign(p.x) * 1.9, p.z - 0.8, 0.95)
  }
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.78, -Math.PI * 0.78]) { const [x, z] = P2(25.0, a); bench(k, x, z, a + Math.PI / 2, 1.6, true) }
  return k
}

// =================================================================================================
// VEGETATION & ROCKS (shared instanced systems)
// =================================================================================================
type Pl = [Level, (x: number, z: number) => V2]
const LO: Pl = [battle, bil], HI: Pl = [summit, sml]
const tree = ([L, f]: Pl, kind: TreeKind, x: number, z: number, s = 1) => ({ kind, L, x: f(x, z)[0], z: f(x, z)[1], s, rot: x * 1.7 + z })
export const AR_TREES = [
  // arrival lawns and the plaza
  ...([1, -1] as const).flatMap((s) => [
    tree(LO, 'blossom', s * 6.4, 28.6, 0.95), tree(LO, 'weeping', s * 10.2, 20.4, 0.9), tree(LO, 'pine', s * 11.4, 26.6, 0.85),
    // beside the waterfall pools
    tree(LO, 'maple', s * 15.6, -10.8, 0.8), tree(LO, 'mapleSmall', s * 7.0, -15.8, 0.7),
  ]),
  // the fortress garden and round the walls
  tree(LO, 'blossom', -20.6, 23.0, 0.95), tree(LO, 'weeping', -23.4, 27.4, 0.85), tree(LO, 'blossom', -33.4, 26.6, 0.9), tree(LO, 'pine2', -38.2, 26.2, 0.8),
  tree(LO, 'maple', -30.8, 30.0, 0.75), tree(LO, 'pine', -14.6, 26.8, 0.85), tree(LO, 'green', -42.6, 24.4, 0.7),
  tree(LO, 'cedar', -47.0, 6.0, 0.85), tree(LO, 'cedar', -46.8, -1.5, 0.8), tree(LO, 'cedar', -47.2, 13.5, 0.8),
  tree(LO, 'green', -22.0, -10.2, 0.8), tree(LO, 'maple2', -31.0, -10.6, 0.8), tree(LO, 'green', -39.4, -11.4, 0.75), tree(LO, 'pine2', -26.6, -14.6, 0.8),
  // round the open arena: sakura and maples on the lawns, pines on the ridge behind
  tree(LO, 'blossom', 12.2, 18.8, 0.9), tree(LO, 'blossom', 24.0, 26.2, 0.95), tree(LO, 'maple', 34.6, 24.4, 0.85), tree(LO, 'green', 18.6, 24.8, 0.8),
  tree(LO, 'blossom', 13.4, -13.4, 0.85), tree(LO, 'maple2', 24.8, -19.6, 0.85), tree(LO, 'green', 32.6, -21.4, 0.8),
  tree(LO, 'pine2', 41.4, 15.4, 0.9), tree(LO, 'pine2', 38.6, -16.0, 0.85), tree(LO, 'cedar', 47.6, 2.0, 0.8),
  // inside the Vermilion Court: sakura and maples between the stands and the wall
  ...Array.from({ length: 8 }, (_, c) => { const a = ((c + 0.5) * Math.PI) / 4; const t = tree(LO, (['blossom', 'weeping', 'blossom', 'maple'] as TreeKind[])[c % 4], OX + 13.3 * Math.sin(a), OZ + 13.3 * Math.cos(a), 0.8); return { ...t, y: heightAt(battle, t.x, t.z) } }),
  // pines clinging to the spires' crowns
  ...SPIRES.map(([x, z, h], i) => ({ ...tree(LO, i % 2 ? 'pine2' : 'pine', x, z, 0.42 + h * 0.012), y: heightAt(battle, ...bil(x, z)) - 1.2 + h - 0.3 })),
  // the summit: sakura in the front gardens, great weeping sakura either side of the hall, pines on the sides
  ...([1, -1] as const).flatMap((s) => [
    tree(HI, 'blossom', s * 12.8, 19.4, 0.9), tree(HI, 'weeping', s * 17.2, 15.2, 0.85), tree(HI, 'weeping', s * 15.5, -18.2, 1.0),
    tree(HI, 'pine', s * 22.4, 4.6, 0.8), tree(HI, 'maple', s * 22.0, -8.2, 0.75), tree(HI, 'pine2', s * 19.0, -15.6, 0.75),
  ]),
]
const shrub = ([L, f]: Pl, x: number, z: number, s: number): [Level, number, number, number] => [L, ...f(x, z), s]
export const AR_SHRUBS: [Level, number, number, number][] = [
  ...([1, -1] as const).flatMap((s) => [shrub(LO, s * 8.4, 24.6, 0.5), shrub(LO, s * 9.4, 16.4, 0.45), shrub(LO, s * 14.4, -12.6, 0.5), shrub(HI, s * 10.4, 16.2, 0.45), shrub(HI, s * 15.2, 17.4, 0.4)]),
  shrub(LO, -24.4, 21.4, 0.45), shrub(LO, -30.0, 22.0, 0.5), shrub(LO, -36.4, 21.4, 0.45), shrub(LO, -18.4, 28.6, 0.4),
  shrub(LO, 16.4, 21.6, 0.5), shrub(LO, 37.6, 21.2, 0.45), shrub(LO, 20.0, -16.4, 0.45), shrub(LO, 34.0, -18.4, 0.5),
]
const grove = ([L, f]: Pl, x: number, z: number, r: number, n: number): [Level, number, number, number, number] => [L, ...f(x, z), r, n]
export const AR_GROVES: [Level, number, number, number, number][] = [
  grove(LO, -45.2, -12.0, 1.8, 20), grove(LO, -44.6, 21.6, 1.3, 14), grove(LO, 45.6, 20.6, 1.4, 14), grove(HI, 18.4, -18.4, 1.1, 12), grove(HI, -18.4, -18.4, 1.1, 12),
]
const rock = ([L, f]: Pl, x: number, z: number, s: number, sy = 0.7) => ({ L, x: f(x, z)[0], z: f(x, z)[1], s, sy })
export const AR_ROCKS = [
  // the open arena's ridge: boulders and standing pillars of rock
  rock(LO, 42.8, -10.4, 1.8, 1.1), rock(LO, 44.4, 2.6, 1.5, 1.2), rock(LO, 48.0, 13.6, 0.9, 1.6), rock(LO, 46.8, -11.0, 1.2, 1.9),
  rock(LO, 39.6, -12.6, 1.2, 2.4), rock(LO, 36.4, -19.6, 1.8, 1.0), rock(LO, 41.6, 19.6, 1.6, 1.1), rock(LO, 44.8, 16.8, 0.9, 1.8),
  rock(LO, 12.6, -5.6, 0.9, 0.8), rock(LO, 21.6, 22.4, 0.7, 0.6),
  // the waterfall pools and the fortress pond
  rock(LO, 14.6, -14.6, 0.8, 0.7), rock(LO, 10.2, -15.4, 0.6, 0.6), rock(LO, -14.6, -14.6, 0.8, 0.7), rock(LO, -10.2, -15.4, 0.6, 0.6),
  rock(LO, -24.0, 24.2, 0.55, 0.55), rock(LO, -29.8, 24.0, 0.5, 0.5), rock(LO, -29.4, 28.4, 0.45, 0.6),
  // the summit: the gravel garden's stones and the springs
  rock(HI, 13.8, 17.4, 0.6, 0.8), rock(HI, 15.6, 16.2, 0.45, 0.6), rock(HI, 15.2, 18.4, 0.35, 0.5), rock(HI, -11.2, 15.6, 0.5, 0.6),
]

// ---------- assembly ----------
const out = (k: Kit, L: Level) => (addFeatures(k, L), { L, meshes: k.meshes(), solids: k.solids, surfs: k.surfs, clear: k.clear, paints: k.paints, glows: new Float32Array(k.glows), beds: k.beds })
let cached: ReturnType<typeof out>[] | undefined
export const arenaBuilds = () => (cached ??= [out(battleBuild(), battle), out(summitBuild(), summit)])
for (const L of [battle, summit]) groundBlocks.push({ L, fn: (x, z) => arenaBuilds().find((b) => b.L === L)!.clear.some((b) => inBox(b, x, z)) })
