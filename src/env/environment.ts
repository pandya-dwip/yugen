// Time-of-day keyframes → one set of shared values/uniforms that every light, shader and particle reads.
import * as THREE from 'three'

interface Key {
  h: number
  zenith: string; mid: string; horizon: string
  key: string; keyI: number // directional light (sun by day, moon by night)
  hemiSky: string; hemiGround: string; hemiI: number
  fog: string; hfog: number
  lamps: number; stars: number; rays: number; flies: number
  exposure: number; envI: number; glow: number // glow = brightness of unlit shaders (water, clouds)
  cloudLit: string; cloudShade: string; mtn: string
}

// prettier-ignore
const KEYS: Key[] = [
  { h: 0.0,  zenith: '#040a22', mid: '#0b1a44', horizon: '#1f3263', key: '#a9bfff', keyI: 0.75, hemiSky: '#4462a8', hemiGround: '#1c2233', hemiI: 0.75, fog: '#1b2b55', hfog: 0.38, lamps: 1, stars: 1, rays: 0, flies: 1, exposure: 1.3, envI: 0.35, glow: 0.32, cloudLit: '#56689c', cloudShade: '#1f2a4c', mtn: '#203260' },
  { h: 3.5,  zenith: '#050b25', mid: '#0e1d48', horizon: '#273868', key: '#a9bfff', keyI: 0.6,  hemiSky: '#3d5aa0', hemiGround: '#1c2233', hemiI: 0.7,  fog: '#1e2e58', hfog: 0.4,  lamps: 1, stars: 1, rays: 0, flies: 0.8, exposure: 1.3, envI: 0.35, glow: 0.32, cloudLit: '#52649a', cloudShade: '#1f2a4c', mtn: '#22345f' },
  { h: 5.0,  zenith: '#17245a', mid: '#4a4f8a', horizon: '#d38f8c', key: '#ffb3a0', keyI: 0.2,  hemiSky: '#7d79b8', hemiGround: '#3a3040', hemiI: 0.75, fog: '#8f7fa0', hfog: 0.4,  lamps: 0.85, stars: 0.45, rays: 0.2, flies: 0.3, exposure: 1.2, envI: 0.4, glow: 0.5, cloudLit: '#d9a4a8', cloudShade: '#5d5a88', mtn: '#5a5a8c' },
  { h: 6.0,  zenith: '#4d6db5', mid: '#cf9db4', horizon: '#ffb27c', key: '#ffb47e', keyI: 1.7,  hemiSky: '#cdb6d6', hemiGround: '#6b5848', hemiI: 0.9,  fog: '#f2b99e', hfog: 0.32, lamps: 0.35, stars: 0.05, rays: 1, flies: 0, exposure: 1.05, envI: 0.35, glow: 0.78, cloudLit: '#ffd2b4', cloudShade: '#a98fb0', mtn: '#9a86b0' },
  { h: 8.5,  zenith: '#4886d8', mid: '#9cc8ee', horizon: '#f2e2cc', key: '#fff0d4', keyI: 2.7,  hemiSky: '#cfe2ff', hemiGround: '#7f7b5c', hemiI: 0.9,  fog: '#e9e3d8', hfog: 0.1, lamps: 0, stars: 0, rays: 0.4, flies: 0, exposure: 0.97, envI: 0.38, glow: 1.0, cloudLit: '#ffffff', cloudShade: '#c5cde0', mtn: '#8e9dc4' },
  { h: 12.0, zenith: '#3878d6', mid: '#8fc1ef', horizon: '#e2eef6', key: '#fff8ec', keyI: 3.0,  hemiSky: '#d6e8ff', hemiGround: '#8a8a66', hemiI: 0.92, fog: '#e0eaf2', hfog: 0.06, lamps: 0, stars: 0, rays: 0.12, flies: 0, exposure: 0.92, envI: 0.4, glow: 1.0, cloudLit: '#ffffff', cloudShade: '#c8d2e6', mtn: '#8a9ccc' },
  { h: 15.0, zenith: '#3d7ad2', mid: '#98c3e8', horizon: '#ecead8', key: '#fff1d8', keyI: 2.8,  hemiSky: '#d6e5fb', hemiGround: '#8a8460', hemiI: 0.9, fog: '#e8e6dc', hfog: 0.1, lamps: 0, stars: 0, rays: 0.3, flies: 0, exposure: 0.97, envI: 0.38, glow: 1.0, cloudLit: '#fffcf4', cloudShade: '#c8cfe0', mtn: '#8e9cc4' },
  { h: 17.2, zenith: '#4a76c0', mid: '#b4bcd0', horizon: '#ffc283', key: '#ffad5e', keyI: 3.3,  hemiSky: '#f2cfa6', hemiGround: '#6e5038', hemiI: 0.72, fog: '#f4c99a', hfog: 0.18, lamps: 0.22, stars: 0, rays: 1, flies: 0, exposure: 1.0, envI: 0.32, glow: 0.92, cloudLit: '#ffe0b8', cloudShade: '#b9a0b4', mtn: '#9c8cb0' },
  { h: 18.5, zenith: '#2f4288', mid: '#b97aa0', horizon: '#ff8248', key: '#ff7f45', keyI: 2.4,  hemiSky: '#cf92b4', hemiGround: '#4a3440', hemiI: 0.7,  fog: '#e08a86', hfog: 0.3,  lamps: 0.65, stars: 0.05, rays: 0.85, flies: 0.1, exposure: 1.08, envI: 0.3, glow: 0.76, cloudLit: '#ffa682', cloudShade: '#7d5f90', mtn: '#6f5688' },
  { h: 19.4, zenith: '#131d52', mid: '#3d3a7c', horizon: '#b6627c', key: '#c9a6e0', keyI: 0.5,  hemiSky: '#6a64a8', hemiGround: '#2a2433', hemiI: 0.78, fog: '#4d4578', hfog: 0.45, lamps: 1, stars: 0.45, rays: 0.1, flies: 0.6, exposure: 1.18, envI: 0.4, glow: 0.48, cloudLit: '#a98aa8', cloudShade: '#3b3766', mtn: '#3a3466' },
  { h: 21.0, zenith: '#06102f', mid: '#122358', horizon: '#2e4076', key: '#a9bfff', keyI: 0.75, hemiSky: '#4462a8', hemiGround: '#1c2233', hemiI: 0.75, fog: '#1f2f5a', hfog: 0.4,  lamps: 1, stars: 0.9, rays: 0, flies: 1, exposure: 1.28, envI: 0.35, glow: 0.34, cloudLit: '#5a6ca0', cloudShade: '#1f2a4c', mtn: '#22345f' },
]

const colorKeys = ['zenith', 'mid', 'horizon', 'key', 'hemiSky', 'hemiGround', 'fog', 'cloudLit', 'cloudShade', 'mtn'] as const
const numKeys = ['keyI', 'hemiI', 'hfog', 'lamps', 'stars', 'rays', 'flies', 'exposure', 'envI', 'glow'] as const
type ColorKey = (typeof colorKeys)[number]
type NumKey = (typeof numKeys)[number]

const parsed = KEYS.map((k) => ({
  h: k.h,
  c: Object.fromEntries(colorKeys.map((n) => [n, new THREE.Color(k[n])])) as Record<ColorKey, THREE.Color>,
  n: Object.fromEntries(numKeys.map((n) => [n, k[n]])) as Record<NumKey, number>,
}))

/** Live environment. `u` holds uniform objects shared by reference with every custom shader. */
export const env = {
  hour: 16.6,
  c: Object.fromEntries(colorKeys.map((n) => [n, new THREE.Color()])) as Record<ColorKey, THREE.Color>,
  n: Object.fromEntries(numKeys.map((n) => [n, 0])) as Record<NumKey, number>,
  sunDir: new THREE.Vector3(),
  moonDir: new THREE.Vector3(),
  keyDir: new THREE.Vector3(), // where the directional light comes from right now
  sunUp: 0, // 0..1 how much the sun is above the horizon
  moonUp: 0,
  u: {
    uSunDir: { value: new THREE.Vector3() },
    uMoonDir: { value: new THREE.Vector3() },
    uKeyDir: { value: new THREE.Vector3() },
    uKeyColor: { value: new THREE.Color() }, // colour × effective intensity
    uZenith: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uCloudLit: { value: new THREE.Color() },
    uCloudShade: { value: new THREE.Color() },
    uMtn: { value: new THREE.Color() },
    uStars: { value: 0 },
    uRays: { value: 0 },
    uFlies: { value: 0 },
    uLamps: { value: 0 },
    uGlow: { value: 1 }, // unlit brightness
    uAmbient: { value: new THREE.Color() }, // tint for unlit shaders
  },
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const WHITE = new THREE.Color(1, 1, 1)

/** Sun rises at 5:30 in the east (+x), crosses the front of the island and sets at 19:00 in the west. */
function sunDirection(h: number, out: THREE.Vector3) {
  const t = (h - 5.5) / 13.5
  const a = t * Math.PI
  return out.set(Math.cos(a) * 0.9, Math.sin(a) * 0.85, 0.5 + Math.sin(a) * 0.15).normalize()
}
function moonDirection(h: number, out: THREE.Vector3) {
  const t = (((h - 19 + 24) % 24) / 10.5)
  const a = t * Math.PI
  return out.set(Math.cos(a) * 0.85, Math.sin(a) * 0.8, 0.55).normalize()
}

/** `bend` may adjust env.c / env.n (weather) before they reach the uniforms. */
export function evaluate(hour: number, bend?: () => void) {
  const h = ((hour % 24) + 24) % 24
  env.hour = h
  let i = parsed.length - 1
  for (let k = 0; k < parsed.length; k++) if (parsed[k].h <= h) i = k
  const a = parsed[i], b = parsed[(i + 1) % parsed.length]
  const span = (b.h - a.h + 24) % 24 || 24
  const t = smooth(((h - a.h + 24) % 24) / span)
  for (const n of colorKeys) env.c[n].copy(a.c[n]).lerp(b.c[n], t)
  for (const n of numKeys) env.n[n] = a.n[n] + (b.n[n] - a.n[n]) * t

  sunDirection(h, env.sunDir)
  moonDirection(h, env.moonDir)
  env.sunUp = THREE.MathUtils.smoothstep(env.sunDir.y, -0.02, 0.1)
  env.moonUp = THREE.MathUtils.smoothstep(env.moonDir.y, -0.02, 0.12)
  // one shadow-casting light: sun when it is up, moon otherwise; intensity dips to 0 at the hand-over
  const sun = env.sunDir.y > 0.0
  env.keyDir.copy(sun ? env.sunDir : env.moonDir)
  const keyScale = sun ? env.sunUp : env.moonUp
  bend?.()

  const u = env.u
  u.uSunDir.value.copy(env.sunDir)
  u.uMoonDir.value.copy(env.moonDir)
  u.uKeyDir.value.copy(env.keyDir)
  u.uKeyColor.value.copy(env.c.key).multiplyScalar(env.n.keyI * keyScale)
  u.uZenith.value.copy(env.c.zenith)
  u.uMid.value.copy(env.c.mid)
  u.uHorizon.value.copy(env.c.horizon)
  u.uCloudLit.value.copy(env.c.cloudLit)
  u.uCloudShade.value.copy(env.c.cloudShade)
  u.uMtn.value.copy(env.c.mtn)
  u.uStars.value = env.n.stars
  u.uRays.value = env.n.rays * env.sunUp
  u.uFlies.value = env.n.flies
  u.uLamps.value = env.n.lamps
  u.uGlow.value = env.n.glow
  u.uAmbient.value.copy(env.c.hemiSky).lerp(WHITE, 0.5).multiplyScalar(env.n.glow)
  return keyScale
}

evaluate(17.2)
