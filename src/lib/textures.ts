// Procedural canvas textures — no image assets are shipped.
import * as THREE from 'three'
import { fbm2, noise2, rng } from './noise'
import { distToPolyline, heightAt, pondDist, radialT, type Level, streamDist } from '../scene/world'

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

/** Furrowed bark (u round the trunk, v along it); tinted by vertex colour. */
export const barkTexture = () =>
  once('bark', () => {
    const S = 256, ridge = tileableField(S, 91, 8, 4, true), fine = tileableField(S, 92, 16, 3)
    const [c, g] = canvas(S)
    const img = g.createImageData(S, S)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        // stretch the field along the trunk so furrows run lengthwise
        const v = 0.42 + ridge[(Math.floor(y / 4) + S / 2) % S * S + x] * 0.62 + (fine[y * S + x] - 0.5) * 0.3
        const i = (y * S + x) * 4
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 * Math.min(1, v)
        img.data[i + 3] = 255
      }
    g.putImageData(img, 0, 0)
    return tex(c)
  })

/** Flat tile courses between the modelled half-round rows (v runs down the slope). Neutral grey; tinted per roof. */
export const roofTexture = () =>
  once('roof', () => {
    const S = 256, C = 8, h = S / C, blot = tileableField(S, 71, 5, 4), [c, g] = canvas(S), r = rng(9)
    for (let row = 0; row < C; row++) {
      // each course: dark lap line, lit lower lip, tiles of slightly different age
      for (let i = 0; i < 8; i++) {
        const t = 132 + r() * 34, x = (i + (row % 2) * 0.5) * 32
        for (const ox of [0, -S]) {
          const grd = g.createLinearGradient(0, row * h, 0, (row + 1) * h)
          grd.addColorStop(0, `rgb(${t * 0.42},${t * 0.42},${t * 0.44})`)
          grd.addColorStop(0.2, `rgb(${t * 0.82},${t * 0.82},${t * 0.83})`)
          grd.addColorStop(0.86, `rgb(${t},${t},${t})`)
          grd.addColorStop(1, `rgb(${t * 1.18},${t * 1.18},${t * 1.17})`)
          g.fillStyle = grd
          g.fillRect(x + ox, row * h, 32.5, h + 0.5)
          g.fillStyle = 'rgba(20,20,24,0.28)'
          g.fillRect(x + ox, row * h, 1.5, h)
        }
      }
    }
    const img = g.getImageData(0, 0, S, S)
    for (let i = 0; i < S * S; i++) {
      const b = blot[i], lichen = Math.max(0, b - 0.62) * 1.6, k = 0.74 + b * 0.5
      img.data[i * 4] = img.data[i * 4] * k * (1 - lichen * 0.12)
      img.data[i * 4 + 1] = img.data[i * 4 + 1] * k * (1 + lichen * 0.1)
      img.data[i * 4 + 2] = img.data[i * 4 + 2] * k * (1 - lichen * 0.4)
    }
    g.putImageData(img, 0, 0)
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
        const x = B.minX + ((px + 0.5) / LO) * B.size, z = B.minZ + ((py + 0.5) / LO) * B.size
        const n = fbm2(x * 0.22 + L.seed, z * 0.22, 4) * 0.5 + 0.5
        const n2 = noise2(x * 1.3, z * 1.3)
        let col = mix(grassC, grassA, Math.min(1, n * 1.6))
        col = mix(col, grassB, Math.max(0, n - 0.55) * 2.2)
        col = mix(col, dry, Math.max(0, n2 - 0.75) * 1.2)
        // worn turf: bare earth shows through at the rim and on steep banks
        const rt = radialT(L, x, z), bare = noise2(x * 0.9 + 31, z * 0.9)
        if (rt > 0.88) col = mix(col, loam, Math.min(0.85, (rt - 0.88) * 6) * Math.min(1, bare * 1.3))
        if (L.name !== 'mountain' && L.mounds) {
          const sl = slopeAt(px, py)
          if (sl > 0.45) col = mix(col, loam, Math.min(0.6, (sl - 0.45) * 1.4) * bare)
        }
        if (L.veg.tint) col = col.map((v, i) => v * L.veg.tint![i])
        // Mountain River Village: rich mossy green slopes & cool slate/granite cliff strata (no monotonous brown wall!)
        if (L.name === 'mountain') {
          const h0 = H[py * LO + px] - L.topY
          const slope = slopeAt(px, py)
          // rich multi-tone moss/emerald turf across slopes and high plateaus
          const mossTone = mix([62, 88, 46], [100, 122, 62], Math.min(1, n * 1.4))
          if (h0 > 0.9) col = mix(col, mossTone, Math.min(0.75, (h0 - 0.9) * 0.25))
          // crisp cool-slate & warm-granite layered cliffs ONLY on genuinely steep rock faces
          const cliffNoise = fbm2(x * 0.24 + 5, z * 0.24 + 9, 3) * 0.5 + 0.5
          const strata = Math.sin(h0 * 2.1 + cliffNoise * 3.8) * 0.5 + 0.5
          const cliffCol = mix([88, 88, 88], [138, 132, 120], strata * 0.65 + n2 * 0.35)
          const rockMask = Math.min(1, Math.max(0, (slope - 0.64) * 2.2) * (0.65 + cliffNoise * 0.55))
          // moss ledges streak gently across rock strata so cliffs look alive and stylized
          const mossStreak = Math.max(0, Math.sin(h0 * 1.4 + n * 4.0) - 0.35) * 0.45
          col = mix(col, cliffCol, rockMask * (1 - mossStreak) * 0.88)
          // subtle cool alpine highlight on highest peaks
          if (h0 > 12.8 && slope < 0.72) col = mix(col, [112, 134, 92], Math.min(0.55, (h0 - 12.8) * 0.14))
        }
        // pond & stream beds
        const pd = pondDist(L, x, z)
        const sd = streamDist(L, x, z) / L.streamWidth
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
      g.fillStyle = v < 0.5 ? 'rgba(48,66,30,0.2)' : 'rgba(186,196,120,0.12)'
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

    // paths: a soft earth bed (stone paths get modelled flagstones on top, see layPath)
    g.lineCap = g.lineJoin = 'round'
    for (const p of L.paths) {
      const stroke = (w: number, col: string) => {
        g.strokeStyle = col
        g.lineWidth = w * s
        g.beginPath()
        p.pts.forEach(([x, z], i) => (i ? g.lineTo(...toPx(x, z)) : g.moveTo(...toPx(x, z))))
        g.stroke()
      }
      stroke(p.w * 2.5, 'rgba(84,78,44,0.35)')
      stroke(p.w * 2.1, 'rgba(118,102,68,0.75)')
      stroke(p.w * 1.6, '#8d7752')
      {
        // packed earth: worn centre, scattered grit
        stroke(p.w * 0.7, 'rgba(166,142,100,0.5)')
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

/** Dressed stone flags in running bond, greyscale (tint with material.color); one tile spans 4 m when uv is in metres / 4. */
export const flagTexture = () =>
  once('flag', () => {
    const S = 512, r = rng(41), [c, g] = canvas(S), px = S / 4 // 128 px per metre
    g.fillStyle = '#6e6a64'
    g.fillRect(0, 0, S, S)
    let y = 0
    for (const rh of [0.8, 0.7, 0.9, 0.8, 0.8]) { // metres; sums to 4
      const x0 = r() * 1.2
      for (let x = x0; x < x0 + 4 - 1e-6;) {
        let w = 0.9 + r() * 0.8
        if (x0 + 4 - (x + w) < 0.6) w = x0 + 4 - x
        const t = Math.round(205 * (0.82 + r() * 0.16))
        g.fillStyle = `rgb(${t},${t - 4},${t - 10})`
        for (const ox of [0, -4]) g.fillRect((x + ox) * px + 2, y * px + 2, w * px - 4, rh * px - 4)
        x += w
      }
      y += rh
    }
    const img = g.getImageData(0, 0, S, S), n1 = tileableField(S, 44, 8, 3), n2 = tileableField(S, 45, 48, 2)
    for (let i = 0; i < S * S; i++) {
      const n = (n1[i] - 0.5) * 36 + (n2[i] - 0.5) * 22
      img.data[i * 4] += n; img.data[i * 4 + 1] += n; img.data[i * 4 + 2] += n
    }
    g.putImageData(img, 0, 0)
    return tex(c)
  })

/** Large polished slabs with faint veins and fine joints; one tile spans 2 m. */
export const marbleTexture = () =>
  once('marble', () => {
    const S = 512, r = rng(43), [c, g] = canvas(S), n1 = tileableField(S, 46, 4, 4), n2 = tileableField(S, 47, 10, 3)
    const img = g.createImageData(S, S)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = y * S + x, vein = Math.abs(Math.sin((n1[i] * 5 + n2[i] * 1.5) * Math.PI))
        let v = 0.93 + (n2[i] - 0.5) * 0.07 - Math.pow(1 - vein, 16) * 0.14 + (r() - 0.5) * 0.02
        if (x % 256 < 2 || y % 256 < 2) v *= 0.82 // joints every metre
        img.data[i * 4] = 255 * v; img.data[i * 4 + 1] = 252 * v; img.data[i * 4 + 2] = 246 * v; img.data[i * 4 + 3] = 255
      }
    g.putImageData(img, 0, 0)
    return tex(c)
  })

/** Lime plaster: a gentle trowelled mottle, greyscale for tinting; one tile spans 4 m. */
export const plasterTexture = () =>
  once('plaster', () => {
    const S = 256, [c, g] = canvas(S), n = tileableField(S, 48, 6, 4)
    const img = g.createImageData(S, S)
    for (let i = 0; i < S * S; i++) { img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255 * (0.9 + (n[i] - 0.5) * 0.16); img.data[i * 4 + 3] = 255 }
    g.putImageData(img, 0, 0)
    return tex(c)
  })
