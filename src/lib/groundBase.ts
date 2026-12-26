// The soft ground colours of an island, before paths and details are painted on. Pure arithmetic, so it can run in a worker.
import { fbm2, noise2 } from './noise'
import { heightAt, pondDist, radialT, streamDist, type Level } from '../scene/world'

export interface GroundBounds { minX: number; minZ: number; size: number }
/** texels along each side of the base picture */
export const LO = 256

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)

/** `mix` into its first argument */
const blend = (a: number[], b: number[], t: number) => { for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * t }

export function groundBase(L: Level, B: GroundBounds) {
  const data = new Uint8ClampedArray(LO * LO * 4)
  const grassA = [92, 118, 54], grassB = [122, 142, 68], grassC = [70, 98, 48], dry = [148, 140, 84], loam = [112, 90, 62]
  const sand = [164, 148, 114], mud = [84, 88, 62], deep = [44, 62, 56]
  // heights on the same grid, once; slopes come from neighbouring texels
  const step = B.size / LO, H = new Float32Array(LO * LO).fill(L.topY)
  for (let i = 0; i < LO * LO; i++) {
    const x = B.minX + ((i % LO) + 0.5) * step, z = B.minZ + (Math.floor(i / LO) + 0.5) * step
    if (radialT(L, x, z) < 1.12) H[i] = heightAt(L, x, z)
  }
  const slopeAt = (px: number, py: number) => {
    const a = Math.max(1, px), b = Math.max(1, py), e = Math.min(LO - 2, a) + b * LO, f = a + Math.min(LO - 2, b) * LO
    return Math.hypot(H[e + 1] - H[e - 1], H[f + LO] - H[f - LO]) / (2 * step)
  }
  for (let py = 0; py < LO; py++)
    for (let px = 0; px < LO; px++) {
      const x = B.minX + ((px + 0.5) / LO) * B.size, z = B.minZ + ((py + 0.5) / LO) * B.size, i = (py * LO + px) * 4, rt = radialT(L, x, z)
      // beyond the rim only the average tone counts (it shows in the mip levels): one texel in sixteen is worked out
      if (rt > 1.15 && (px & 3 || py & 3)) {
        const j = ((py & ~3) * LO + (px & ~3)) * 4
        if (data[j + 3]) { data.copyWithin(i, j, j + 4); continue }
      }
      const n = fbm2(x * 0.22 + L.seed, z * 0.22, 4) * 0.5 + 0.5
      const n2 = noise2(x * 1.3, z * 1.3)
      const col = mix(grassC, grassA, Math.min(1, n * 1.6))
      blend(col, grassB, Math.max(0, n - 0.55) * 2.2)
      blend(col, dry, Math.max(0, n2 - 0.75) * 1.2)
      // worn turf: bare earth shows through at the rim and on steep banks
      const bare = noise2(x * 0.9 + 31, z * 0.9)
      if (rt > 0.88) blend(col, loam, Math.min(0.85, (rt - 0.88) * 6) * Math.min(1, bare * 1.3))
      if (L.name !== 'mountain' && L.mounds) {
        const sl = slopeAt(px, py)
        if (sl > 0.45) blend(col, loam, Math.min(0.6, (sl - 0.45) * 1.4) * bare)
      }
      if (L.veg.tint) for (let q = 0; q < 3; q++) col[q] *= L.veg.tint[q]
      // Dragon Hail: dark volcanic ground, bare in broad patches, with moss only where it can hold
      if (L.name === 'dragon') {
        const bed = fbm2(x * 0.1 + 71, z * 0.1, 3) * 0.5 + 0.5
        blend(col, mix([66, 63, 72], [104, 98, 102], n2 * 0.6 + n * 0.4), Math.min(0.94, 0.35 + bed * 0.9))
      }
      // Mountain River Village: rich mossy green slopes & cool slate/granite cliff strata (no monotonous brown wall!)
      if (L.name === 'mountain') {
        const h0 = H[py * LO + px] - L.topY
        const slope = slopeAt(px, py)
        // rich multi-tone moss/emerald turf across slopes and high plateaus
        const mossTone = mix([62, 88, 46], [100, 122, 62], Math.min(1, n * 1.4))
        if (h0 > 0.9) blend(col, mossTone, Math.min(0.75, (h0 - 0.9) * 0.25))
        // crisp cool-slate & warm-granite layered cliffs ONLY on genuinely steep rock faces
        const cliffNoise = fbm2(x * 0.24 + 5, z * 0.24 + 9, 3) * 0.5 + 0.5
        const strata = Math.sin(h0 * 2.1 + cliffNoise * 3.8) * 0.5 + 0.5
        const cliffCol = mix([88, 88, 88], [138, 132, 120], strata * 0.65 + n2 * 0.35)
        const rockMask = Math.min(1, Math.max(0, (slope - 0.64) * 2.2) * (0.65 + cliffNoise * 0.55))
        // moss ledges streak gently across rock strata so cliffs look alive and stylized
        const mossStreak = Math.max(0, Math.sin(h0 * 1.4 + n * 4.0) - 0.35) * 0.45
        blend(col, cliffCol, rockMask * (1 - mossStreak) * 0.88)
        // subtle cool alpine highlight on highest peaks
        if (h0 > 12.8 && slope < 0.72) blend(col, [112, 134, 92], Math.min(0.55, (h0 - 12.8) * 0.14))
      }
      // pond & stream beds
      const pd = pondDist(L, x, z)
      const sd = streamDist(L, x, z) / L.streamWidth
      const wet = Math.min(pd, sd)
      if (wet < 1.25) blend(col, mud, Math.min(1, (1.25 - wet) * 3) * 0.6)
      if (wet < 1.05) blend(col, sand, Math.min(1, (1.05 - wet) * 6))
      if (wet < 0.75) blend(col, deep, Math.min(1, (0.75 - wet) * 2.5))
      data[i] = col[0]
      data[i + 1] = col[1]
      data[i + 2] = col[2]
      data[i + 3] = 255
    }
  return data
}
