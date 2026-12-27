// The dragon's surfaces, painted once at load into one small tiling texture array: a single lookup per pixel gives the
// bump, tone and gloss of whatever is being drawn. rg = normal, b = tone (0.5 = unchanged), a = roughness.
import * as THREE from 'three'
import { rng } from '../lib/noise'

export const TEX = { scales: 0, belly: 1, hair: 2, horn: 3, plain: 4 }
/** scales across and along one tile */
const S = 512, N = 8

/** value noise that repeats after px × py cells */
function noise(seed: number, px: number, py: number) {
  const r = rng(seed), g = Float32Array.from({ length: px * py }, () => r()), e = (t: number) => t * t * (3 - 2 * t)
  return (u: number, v: number) => {
    const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y), fx = e(x - xi), fy = e(y - yi)
    const at = (a: number, b: number) => g[(((b % py) + py) % py) * px + (((a % px) + px) % px)]
    return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy
  }
}
type Texel = [height: number, tone: number, rough: number]
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

function painters(): [(u: number, v: number) => Texel, bump: number][] {
  const r = rng(5), tint = Float32Array.from({ length: N * N }, () => r()), fine = noise(1, 128, 128), soft = noise(2, 12, 12)
  /** lapped scales, their rounded lips toward the tail (−v), a keel down each, pale worn edges and a shadow under every lip */
  const scales = (u: number, v: number): Texel => {
    const y = v * N, k0 = Math.floor(y)
    const cell = (k: number) => { const x = u * N + (k & 1) * 0.5, c = Math.floor(x); return { x: x - c - 0.5, c: ((c % N) + N) % N } }
    const lip = (x: number) => -0.62 * Math.sqrt(Math.max(0, 1 - 4 * x * x))
    const up = cell(k0 + 1), top = y - (k0 + 1) > lip(up.x), k = top ? k0 + 1 : k0, q = top ? up : cell(k0), t = y - k
    const rim = t - lip(q.x), shade = top ? 0 : 1 - step(0, 0.22, lip(up.x) - (y - k0 - 1))
    const id = tint[(((k % N) + N) % N) * N + q.c], keel = Math.exp(-q.x * q.x * 190) * step(0.02, 0.3, rim), ribs = Math.sin(q.x * 58 + t * 3) * 0.5
    const h = 0.62 - t * 0.42 - q.x * q.x * 0.9 + keel * 0.13 + ribs * 0.012 - (1 - step(0, 0.09, rim)) * 0.12
    const worn = (1 - step(0.02, 0.13, rim)) * 0.5 + keel * 0.2
    return [h, (0.36 + 0.24 * id) * (1 - 0.72 * shade) + worn * (0.5 + 0.5 * fine(u, v)) + (fine(u, v) - 0.5) * 0.09, 0.36 + 0.3 * id + 0.25 * shade - worn * 0.12]
  }
  /** broad plates across the belly, each lapping the next */
  const belly = (u: number, v: number): Texel => {
    const x = u - 0.5, y = v * 4 + 0.5 * x * x * 4, t = y - Math.floor(y), lipD = t, crease = 1 - step(0, 0.1, 1 - t)
    return [0.55 - t * 0.5 - (1 - step(0, 0.07, lipD)) * 0.14 - x * x * 0.3 + fine(u * 0.5, v) * 0.02, 0.44 + 0.22 * (1 - step(0.03, 0.2, lipD)) - 0.3 * crease + (soft(u, v) - 0.5) * 0.16 + (fine(u * 0.25, v) - 0.5) * 0.12, 0.5 + 0.2 * crease]
  }
  const s1 = noise(11, 26, 3), s2 = noise(12, 64, 5), s3 = noise(13, 128, 6)
  const hair = (u: number, v: number): Texel => {
    const h = s1(u, v) * 0.5 + s2(u, v) * 0.32 + s3(u, v) * 0.18
    return [h * 0.8, 0.12 + h * 0.78, 0.5 + 0.25 * (1 - h)]
  }
  const g1 = noise(21, 14, 2), g2 = noise(22, 48, 6), g3 = noise(23, 5, 9)
  const horn = (u: number, v: number): Texel => {
    const ring = Math.abs(Math.sin((v * 7 + g3(u, v) * 0.35) * Math.PI)), groove = g1(u, v) * 0.65 + g2(u, v) * 0.35
    return [groove * 0.45 + ring * 0.2, 0.2 + groove * 0.42 + ring * 0.1, 0.42 + 0.3 * (1 - groove)]
  }
  return [[scales, 26], [belly, 26], [hair, 13], [horn, 12], [(u, v) => [0, 0.47 + soft(u, v) * 0.06, 0.5], 0]]
}

let cache: THREE.DataArrayTexture | undefined
export function dragonTexture() {
  if (cache) return cache
  const list = painters(), px = new Uint8Array(S * S * 4 * list.length), h = new Float32Array(S * S)
  list.forEach(([paint, bump], l) => {
    const at = l * S * S * 4
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      const [a, tone, rough] = paint((x + 0.5) / S, (y + 0.5) / S)
      h[i] = a
      px[at + i * 4 + 2] = Math.min(1, Math.max(0, tone)) * 255
      px[at + i * 4 + 3] = Math.min(1, rough) * 255
    }
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * bump * 0.5, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * bump * 0.5, n = 127 / Math.sqrt(dx * dx + dy * dy + 1)
      px[at + i * 4] = 128 - dx * n
      px[at + i * 4 + 1] = 128 - dy * n
    }
  })
  cache = new THREE.DataArrayTexture(px, S, S, list.length)
  cache.wrapS = cache.wrapT = THREE.RepeatWrapping
  cache.minFilter = THREE.LinearMipmapLinearFilter
  cache.magFilter = THREE.LinearFilter
  cache.generateMipmaps = true
  cache.anisotropy = 4
  cache.needsUpdate = true
  return cache
}
