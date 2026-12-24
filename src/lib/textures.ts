// Procedural canvas textures — no image assets are shipped.
import * as THREE from 'three'
import { fbm2, noise2, rng } from './noise'
import { distToPolyline, heightAt, pondDist, type Level } from '../scene/world'

function canvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function tex(c: HTMLCanvasElement, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const cache = new Map<string, THREE.Texture>()
const once = (key: string, make: () => THREE.Texture) => {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)!
}

/** Light, neutral wood grain; tint with material.color. */
export const woodTexture = () =>
  once('wood', () => {
    const [c, g] = canvas(256)
    const img = g.createImageData(256, 256)
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const plank = Math.floor(x / 64)
        const grain = Math.sin((x + fbm2(x * 0.02, y * 0.004 + plank * 7, 3) * 40) * 0.35) * 0.5 + 0.5
        const knot = noise2(x * 0.05 + plank * 3, y * 0.05)
        let v = 0.78 + grain * 0.14 + (knot - 0.5) * 0.12 + (plank % 2) * 0.04
        if (x % 64 < 2) v *= 0.55 // plank seams
        const i = (y * 256 + x) * 4
        img.data[i] = 255 * v
        img.data[i + 1] = 235 * v
        img.data[i + 2] = 210 * v
        img.data[i + 3] = 255
      }
    g.putImageData(img, 0, 0)
    return tex(c)
  })

/** Shoji screen: rice paper with a kumiko lattice. */
export const shojiTexture = () =>
  once('shoji', () => {
    const [c, g] = canvas(256, 512)
    const grd = g.createLinearGradient(0, 0, 0, 512)
    grd.addColorStop(0, '#fff6e2')
    grd.addColorStop(1, '#f3e4c4')
    g.fillStyle = grd
    g.fillRect(0, 0, 256, 512)
    const r = rng(4)
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(190,160,110,${r() * 0.05})`
      g.fillRect(r() * 256, r() * 512, 3 + r() * 10, 2)
    }
    g.fillStyle = '#5a3a22'
    for (let x = 0; x <= 4; x++) g.fillRect(x * 64 - 4, 0, 8, 512)
    for (let y = 0; y <= 8; y++) g.fillRect(0, y * 64 - 4, 256, 8)
    g.fillRect(0, 0, 256, 14)
    g.fillRect(0, 498, 256, 14)
    g.fillRect(0, 0, 12, 512)
    g.fillRect(244, 0, 12, 512)
    g.fillStyle = '#7b5232'
    g.fillRect(0, 384, 256, 128) // wooden kick-panel at the bottom
    g.fillStyle = '#4a2e1a'
    g.fillRect(0, 380, 256, 8)
    return tex(c, false)
  })

/** Kawara roof tiles: u runs along the eave, v down the slope. */
export const roofTexture = () =>
  once('roof', () => {
    const [c, g] = canvas(256)
    g.fillStyle = '#3d4a58'
    g.fillRect(0, 0, 256, 256)
    for (let x = 0; x < 256; x += 32) {
      const grd = g.createLinearGradient(x, 0, x + 32, 0)
      grd.addColorStop(0, '#232c36')
      grd.addColorStop(0.35, '#55657a')
      grd.addColorStop(0.6, '#495869')
      grd.addColorStop(1, '#1e262e')
      g.fillStyle = grd
      g.fillRect(x, 0, 32, 256)
    }
    for (let y = 0; y < 256; y += 32) {
      g.fillStyle = 'rgba(15,20,26,0.55)'
      g.fillRect(0, y, 256, 4)
      g.fillStyle = 'rgba(255,255,255,0.08)'
      g.fillRect(0, y + 4, 256, 3)
    }
    const r = rng(9)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(110,140,90,0.18)' : 'rgba(0,0,0,0.12)'
      g.beginPath()
      g.arc(r() * 256, r() * 256, 1 + r() * 4, 0, 7)
      g.fill()
    }
    return tex(c)
  })

/** Straw thatch for the lower hut. */
export const thatchTexture = () =>
  once('thatch', () => {
    const [c, g] = canvas(256)
    g.fillStyle = '#8a7244'
    g.fillRect(0, 0, 256, 256)
    const r = rng(5)
    for (let i = 0; i < 2600; i++) {
      const x = r() * 256, y = r() * 256, l = 14 + r() * 26
      const s = 110 + r() * 90
      g.strokeStyle = `rgba(${s + 30},${s + 5},${s * 0.55},${0.35 + r() * 0.5})`
      g.lineWidth = 1 + r() * 1.5
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (r() - 0.5) * 3, y + l)
      g.stroke()
    }
    for (let y = 0; y < 256; y += 64) {
      g.fillStyle = 'rgba(40,28,12,0.35)'
      g.fillRect(0, y, 256, 5)
    }
    return tex(c)
  })

/** Soft cloud puff / glow sprite. */
export const puffTexture = () =>
  once('puff', () => {
    const [c, g] = canvas(128)
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grd.addColorStop(0, 'rgba(255,255,255,1)')
    grd.addColorStop(0.45, 'rgba(255,255,255,0.6)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 128, 128)
    return tex(c, false, false)
  })

/** Lumpy cumulus sprite made of overlapping puffs. */
export const cloudTexture = () =>
  once('cloud', () => {
    const [c, g] = canvas(256, 128)
    const r = rng(3)
    for (let i = 0; i < 26; i++) {
      const x = 40 + r() * 176, y = 56 + r() * 40 - Math.abs(x - 128) * 0.12, rad = 18 + r() * 30
      const grd = g.createRadialGradient(x, y, 0, x, y, rad)
      grd.addColorStop(0, 'rgba(255,255,255,0.85)')
      grd.addColorStop(0.6, 'rgba(255,255,255,0.45)')
      grd.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grd
      g.beginPath()
      g.arc(x, y, rad, 0, 7)
      g.fill()
    }
    return tex(c, false, false)
  })

// ---------- ground painting ----------
export interface GroundBounds { minX: number; minZ: number; size: number }

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)

/** Paints grass tones, pond beds, paths and flagstones for one level. UV = (x-minX)/size, (z-minZ)/size. */
export function groundTexture(L: Level, B: GroundBounds, extra?: (g: CanvasRenderingContext2D, toPx: (x: number, z: number) => [number, number], s: number) => void) {
  return once('ground-' + L.name, () => {
    const LO = 256, HI = B.size > 30 ? 2048 : 1024
    const [lc, lg] = canvas(LO)
    const img = lg.createImageData(LO, LO)
    const grassA = [92, 140, 52], grassB = [130, 168, 64], grassC = [64, 112, 50], dry = [160, 160, 80]
    const sand = [176, 160, 120], mud = [70, 92, 70], deep = [32, 70, 72]
    for (let py = 0; py < LO; py++)
      for (let px = 0; px < LO; px++) {
        const x = B.minX + ((px + 0.5) / LO) * B.size, z = B.minZ + ((py + 0.5) / LO) * B.size
        const n = fbm2(x * 0.22 + L.seed, z * 0.22, 4) * 0.5 + 0.5
        const n2 = noise2(x * 1.3, z * 1.3)
        let col = mix(grassC, grassA, Math.min(1, n * 1.6))
        col = mix(col, grassB, Math.max(0, n - 0.55) * 2.2)
        col = mix(col, dry, Math.max(0, n2 - 0.75) * 1.2)
        if (L.veg.tint) col = col.map((v, i) => v * L.veg.tint![i])
        // Mountain River Village: rich mossy green slopes & cool slate/granite cliff strata (no monotonous brown wall!)
        if (L.name === 'mountain') {
          const h0 = heightAt(L, x, z) - L.topY
          const gx = (heightAt(L, x + 0.6, z) - heightAt(L, x - 0.6, z)) / 1.2
          const gz = (heightAt(L, x, z + 0.6) - heightAt(L, x, z - 0.6)) / 1.2
          const slope = Math.hypot(gx, gz)
          // rich multi-tone moss/emerald turf across slopes and high plateaus
          const mossTone = mix([54, 96, 44], [98, 138, 56], Math.min(1, n * 1.4))
          if (h0 > 0.9) col = mix(col, mossTone, Math.min(0.75, (h0 - 0.9) * 0.25))
          // crisp cool-slate & warm-granite layered cliffs ONLY on genuinely steep rock faces
          const cliffNoise = fbm2(x * 0.24 + 5, z * 0.24 + 9, 3) * 0.5 + 0.5
          const strata = Math.sin(h0 * 2.1 + cliffNoise * 3.8) * 0.5 + 0.5
          const cliffCol = mix([78, 86, 94], [128, 130, 126], strata * 0.65 + n2 * 0.35)
          const rockMask = Math.min(1, Math.max(0, (slope - 0.64) * 2.2) * (0.65 + cliffNoise * 0.55))
          // moss ledges streak gently across rock strata so cliffs look alive and stylized
          const mossStreak = Math.max(0, Math.sin(h0 * 1.4 + n * 4.0) - 0.35) * 0.45
          col = mix(col, cliffCol, rockMask * (1 - mossStreak) * 0.88)
          // subtle cool alpine highlight on highest peaks
          if (h0 > 12.8 && slope < 0.72) col = mix(col, [112, 134, 92], Math.min(0.55, (h0 - 12.8) * 0.14))
        }
        // pond & stream beds
        const pd = pondDist(L, x, z)
        const sd = distToPolyline(x, z, L.stream) / L.streamWidth
        const wet = Math.min(pd, sd)
        if (wet < 1.25) col = mix(col, mud, Math.min(1, (1.25 - wet) * 3) * 0.6)
        if (wet < 1.05) col = mix(col, sand, Math.min(1, (1.05 - wet) * 6))
        if (wet < 0.75) col = mix(col, deep, Math.min(1, (0.75 - wet) * 2.5))
        const i = (py * LO + px) * 4
        img.data[i] = col[0]
        img.data[i + 1] = col[1]
        img.data[i + 2] = col[2]
        img.data[i + 3] = 255
      }
    lg.putImageData(img, 0, 0)

    const [c, g] = canvas(HI)
    g.imageSmoothingEnabled = true
    g.drawImage(lc, 0, 0, HI, HI)
    const s = HI / B.size
    const toPx = (x: number, z: number): [number, number] => [(x - B.minX) * s, (z - B.minZ) * s]
    const r = rng(L.seed)

    // grass speckle for texture at close range
    const area = (HI / 1024) ** 2
    for (let i = 0; i < 22000 * area; i++) {
      const v = r()
      g.fillStyle = v < 0.5 ? 'rgba(40,80,30,0.18)' : 'rgba(190,220,120,0.14)'
      g.fillRect(r() * HI, r() * HI, 1 + r() * 2, 1 + r() * 3)
    }
    // pebbles along water rims
    for (let i = 0; i < 9000 * area; i++) {
      const x = B.minX + r() * B.size, z = B.minZ + r() * B.size
      const wet = Math.min(pondDist(L, x, z), distToPolyline(x, z, L.stream) / L.streamWidth)
      if (wet > 0.85 && wet < 1.08) {
        const [px, py] = toPx(x, z)
        const k = 120 + r() * 80
        g.fillStyle = `rgb(${k},${k * 0.97},${k * 0.9})`
        g.beginPath()
        g.ellipse(px, py, 1.5 + r() * 3, 1.2 + r() * 2.5, r() * 3, 0, 7)
        g.fill()
      }
    }

    // tiny flowers painted into the turf
    const flowerCols = ['#fff7e8', '#ffe07a', '#f7b6c8', '#c9b6f2']
    for (let i = 0; i < 2600 * area; i++) {
      g.fillStyle = flowerCols[i % 4]
      const x = r() * HI, y = r() * HI
      g.fillRect(x, y, 2, 2)
    }
    // paths: soft earth bed, then flagstones
    g.lineCap = g.lineJoin = 'round'
    for (const p of L.paths) {
      const stroke = (w: number, col: string) => {
        g.strokeStyle = col
        g.lineWidth = w * s
        g.beginPath()
        p.pts.forEach(([x, z], i) => (i ? g.lineTo(...toPx(x, z)) : g.moveTo(...toPx(x, z))))
        g.stroke()
      }
      stroke(p.w * 2.5, 'rgba(90,80,45,0.35)')
      stroke(p.w * 2, '#a48c62')
      stroke(p.w * 1.3, '#b39b70')
      if (p.earth) {
        // packed earth: worn centre, scattered grit, no flagstones
        stroke(p.w * 0.7, 'rgba(196,172,128,0.55)')
        for (let i = 0; i < p.pts.length - 1; i++) {
          const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1]
          const len = Math.hypot(bx - ax, bz - az)
          for (let d = 0; d < len; d += 0.05) {
            const t = d / len
            const [px, py] = toPx(ax + (bx - ax) * t + (r() - 0.5) * p.w * 1.8, az + (bz - az) * t + (r() - 0.5) * p.w * 1.8)
            const k = 120 + r() * 70
            g.fillStyle = `rgba(${k},${k * 0.9},${k * 0.72},0.7)`
            g.fillRect(px, py, 1.5 + r() * 2, 1.5 + r() * 2)
          }
        }
        continue
      }
      // flagstones
      for (let i = 0; i < p.pts.length - 1; i++) {
        const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1]
        const len = Math.hypot(bx - ax, bz - az)
        for (let d = 0; d < len; d += 0.42) {
          const t = d / len
          const x = ax + (bx - ax) * t + (r() - 0.5) * p.w * 0.6
          const z = az + (bz - az) * t + (r() - 0.5) * p.w * 0.6
          const [px, py] = toPx(x, z)
          const k = 140 + r() * 50
          g.fillStyle = 'rgba(60,50,40,0.45)'
          g.beginPath()
          g.ellipse(px + 2, py + 2, (0.16 + r() * 0.08) * s, (0.12 + r() * 0.06) * s, r() * 3, 0, 7)
          g.fill()
          g.fillStyle = `rgb(${k},${k * 0.96},${k * 0.88})`
          g.beginPath()
          g.ellipse(px, py, (0.15 + r() * 0.08) * s, (0.11 + r() * 0.06) * s, r() * 3, 0, 7)
          g.fill()
        }
      }
    }
    extra?.(g, toPx, s)
    const t = tex(c, false)
    t.flipY = false
    return t
  })
}

// ---------- tileable detail maps (generated once) ----------
/** Periodic fbm over a `size` grid that wraps seamlessly. */
function tileableField(size: number, seed: number, base: number, octaves: number, ridged = false) {
  const out = new Float32Array(size * size)
  const r = rng(seed)
  const lat: Float32Array[] = []
  for (let o = 0; o < octaves; o++) {
    const p = base << o
    const g = new Float32Array(p * p)
    for (let i = 0; i < g.length; i++) g[i] = r()
    lat.push(g)
  }
  const sm = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0, amp = 0.5, norm = 0
      for (let o = 0; o < octaves; o++) {
        const p = base << o, g = lat[o]
        const fx = (x / size) * p, fy = (y / size) * p
        const xi = Math.floor(fx), yi = Math.floor(fy)
        const u = sm(fx - xi), w = sm(fy - yi)
        const at = (a: number, b: number) => g[((b + p) % p) * p + ((a + p) % p)]
        let n = (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - w) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * w
        if (ridged) n = 1 - Math.abs(n * 2 - 1)
        v += n * amp
        norm += amp
        amp *= 0.5
      }
      out[y * size + x] = v / norm
    }
  return out
}

function normalFromHeight(h: Float32Array, size: number, strength: number) {
  const [c, g] = canvas(size)
  const img = g.createImageData(size, size)
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const l = Math.hypot(dx, dy, 1)
      const i = (y * size + x) * 4
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return tex(c, true, false)
}

function heightToTexture(h: Float32Array, size: number) {
  const [c, g] = canvas(size)
  const img = g.createImageData(size, size)
  for (let i = 0; i < h.length; i++) {
    const v = h[i] * 255
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return tex(c, true, false)
}

/** Rock detail: craggy height (albedo/cavity) + matching normal map, both tileable. */
export function rockDetail() {
  const S = 256
  const h = once('rockH', () => {
    const a = tileableField(S, 61, 4, 5)
    const b = tileableField(S, 62, 8, 3, true)
    const m = a.map((v, i) => v * 0.6 + b[i] * 0.4)
    const t = heightToTexture(m, S)
    ;(t.userData as { field: Float32Array }).field = m
    return t
  })
  const n = once('rockN', () => normalFromHeight((h.userData as { field: Float32Array }).field, S, 9))
  return { height: h, normal: n }
}

/** Gentle wave normals for water surfaces. */
export const waterNormal = () =>
  once('waterN', () => {
    const S = 256
    const a = tileableField(S, 71, 4, 4)
    const b = tileableField(S, 72, 16, 2)
    return normalFromHeight(a.map((v, i) => v * 0.7 + b[i] * 0.3), S, 6)
  })
