// Small deterministic noise toolkit: seeded RNG, value noise 2D/3D, fbm.

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** the hash of a lattice point, from the sum of its three scrambled coordinates */
function hash(h: number) {
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const HX = 374761393, HY = 668265263, HZ = 2147483647

/** Value noise in [0,1]. */
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let u = x - xi, v = y - yi, w = z - zi
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  w = w * w * (3 - 2 * w)
  // called tens of millions of times while the world is built: written out, no closures
  const X = Math.imul(xi, HX), Y = Math.imul(yi, HY), Z = Math.imul(zi, HZ), Y1 = (Y + HY) | 0, Z1 = (Z + HZ) | 0
  const o00 = (Y + Z) | 0, o10 = (Y1 + Z) | 0, o01 = (Y + Z1) | 0, o11 = (Y1 + Z1) | 0, X1 = (X + HX) | 0
  const a = hash((X + o00) | 0), b = hash((X + o10) | 0), c = hash((X + o01) | 0), d = hash((X + o11) | 0)
  const a1 = a + (hash((X1 + o00) | 0) - a) * u, b1 = b + (hash((X1 + o10) | 0) - b) * u
  const c1 = c + (hash((X1 + o01) | 0) - c) * u, d1 = d + (hash((X1 + o11) | 0) - d) * u
  const e = a1 + (b1 - a1) * v, f = c1 + (d1 - c1) * v
  return e + (f - e) * w
}

export const noise2 = (x: number, y: number) => noise3(x, y, 0.5)

/** Fractal value noise in roughly [-1,1]. */
export function fbm3(x: number, y: number, z: number, octaves = 4) {
  let sum = 0, amp = 0.5, f = 1
  for (let i = 0; i < octaves; i++) {
    sum += amp * (noise3(x * f, y * f, z * f) * 2 - 1)
    f *= 2.03
    amp *= 0.5
  }
  return sum * 1.07
}

export const fbm2 = (x: number, y: number, octaves = 4) => fbm3(x, y, 0.37, octaves)

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
