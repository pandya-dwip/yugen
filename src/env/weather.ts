// Weather: a handful of eased parameters layered on top of the time-of-day environment.
// Nothing here touches the clock; it only bends what `evaluate` produced for the current hour.
import * as THREE from 'three'
import { env } from './environment'
import { fogUniforms } from './heightFog'
import { windScale } from '../lib/wind'

export const WEATHERS = [
  { id: 'clear', label: 'Clear' },
  { id: 'cloudy', label: 'Cloudy' },
  { id: 'lightRain', label: 'Light rain' },
  { id: 'heavyRain', label: 'Heavy rain' },
  { id: 'fog', label: 'Fog' },
  { id: 'snow', label: 'Snow' },
  { id: 'storm', label: 'Thunderstorm' },
] as const
export type WeatherId = (typeof WEATHERS)[number]['id']

interface P { cloud: number; rain: number; snow: number; fog: number; wind: number; storm: number }
// prettier-ignore
const PRESET: Record<WeatherId, P> = {
  clear:     { cloud: 0,    rain: 0,    snow: 0, fog: 0,    wind: 1,    storm: 0 },
  cloudy:    { cloud: 0.72, rain: 0,    snow: 0, fog: 0.1,  wind: 1.25, storm: 0 },
  lightRain: { cloud: 0.82, rain: 0.35, snow: 0, fog: 0.2,  wind: 1.3,  storm: 0 },
  heavyRain: { cloud: 0.95, rain: 1,    snow: 0, fog: 0.32, wind: 1.7,  storm: 0.25 },
  fog:       { cloud: 0.4,  rain: 0,    snow: 0, fog: 1,    wind: 0.55, storm: 0 },
  snow:      { cloud: 0.6,  rain: 0,    snow: 1, fog: 0.28, wind: 0.85, storm: 0 },
  storm:     { cloud: 1,    rain: 1,    snow: 0, fog: 0.38, wind: 2.1,  storm: 1 },
}
// where automatic weather may wander next from each state (repeats weight the choice)
const NEXT: Record<WeatherId, WeatherId[]> = {
  clear: ['cloudy', 'cloudy', 'cloudy', 'fog'],
  cloudy: ['clear', 'clear', 'lightRain', 'lightRain', 'snow', 'fog'],
  lightRain: ['cloudy', 'cloudy', 'heavyRain'],
  heavyRain: ['lightRain', 'lightRain', 'storm'],
  storm: ['heavyRain'],
  fog: ['clear', 'cloudy'],
  snow: ['cloudy'],
}

export const weather = {
  target: 'clear' as WeatherId,
  auto: false,
  /** 0.3 … 1: scales rain, snow, fog, storm and extra wind */
  intensity: 0.8,
  sound: true,
  /** eased live values (rain/snow already gated by the cloud cover) */
  cur: { cloud: 0, rain: 0, snow: 0, fog: 0, wind: 1, storm: 0 } as P,
  wet: 0,
  cover: 0,
  flash: 0,
  nextAuto: 90,
  nextBolt: 6,
  boltAt: -99,
  /** strength of a silent far-off stroke while no storm is overhead (Dragon Hail's own sky) */
  far: 0,
  /** called when a bolt strikes: delay (s) until thunder and loudness 0..1 */
  onBolt: null as ((delay: number, loud: number) => void) | null,
}

/** shader inputs shared by the sky, water and particles */
export const wu = {
  uCloud: { value: 0 },
  uFlash: { value: 0 },
  uBolt: { value: new THREE.Vector3() }, // azimuth, seed, strength
  uRain: { value: 0 },
}

// ---- tiny store for the panel ----
const listeners = new Set<() => void>()
let snapshot = ''
export const subscribeWeather = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn))
export const getWeatherSnapshot = () => snapshot
function notify() {
  const s = `${weather.target}|${weather.auto}|${weather.intensity}|${weather.sound}`
  if (s !== snapshot) (snapshot = s), listeners.forEach((l) => l())
}
notify()

export function setWeather(id: WeatherId, auto = false) {
  weather.target = id
  weather.auto = auto
  weather.nextAuto = dwell(id)
  notify()
}
/** a far-off stroke at `azimuth`, its thunder a low roll several seconds behind */
export function distantBolt(azimuth: number) {
  if (weather.boltAt >= 0) return
  weather.boltAt = 0
  weather.far = 0.6
  wu.uBolt.value.set(Math.atan2(Math.sin(azimuth), Math.cos(azimuth)), Math.random() * 100, 0)
  weather.onBolt?.(3.5 + Math.random() * 2, 0.16)
}
export function setAutoWeather(on: boolean) {
  weather.auto = on
  weather.nextAuto = dwell(weather.target)
  notify()
}
export function setIntensity(k: number) {
  weather.intensity = k
  notify()
}
export function setSound(on: boolean) {
  weather.sound = on
  notify()
}
const dwell = (id: WeatherId) => (id === 'clear' ? 120 : id === 'storm' ? 55 : 80) + Math.random() * 70

const ease = (a: number, b: number, dt: number, tau: number) => a + (b - a) * (1 - Math.exp(-dt / tau))

/** Advance transitions, automatic weather and lightning. `view` = azimuth the camera faces, so bolts favour the visible sky. */
export function tickWeather(dt: number, view: number) {
  if (weather.auto && (weather.nextAuto -= dt) <= 0) {
    const opts = NEXT[weather.target]
    setWeather(opts[Math.floor(Math.random() * opts.length)], true)
  }
  const p = PRESET[weather.target], k = weather.intensity, c = weather.cur
  // clouds gather first and clear last; precipitation needs a sky to fall from
  c.cloud = ease(c.cloud, p.cloud * (0.7 + 0.3 * k), dt, 5)
  const gate = THREE.MathUtils.smoothstep(c.cloud, 0.35, 0.65)
  c.rain = ease(c.rain, p.rain * k * gate, dt, 6)
  c.snow = ease(c.snow, p.snow * k * gate, dt, 6)
  c.fog = ease(c.fog, p.fog * (0.45 + 0.55 * k), dt, 7)
  c.wind = ease(c.wind, 1 + (p.wind - 1) * k, dt, 5)
  c.storm = ease(c.storm, p.storm * k * gate, dt, 6)
  // surfaces soak quickly and dry slowly; snow settles over ~half a minute and melts a little faster than it built
  weather.wet = ease(weather.wet, Math.min(1, c.rain * 1.6), dt, c.rain * 1.6 > weather.wet ? 10 : 40)
  weather.cover = ease(weather.cover, Math.min(1, c.snow * 1.15), dt, c.snow * 1.15 > weather.cover ? 25 : 18)

  // lightning: a bright stroke, a darker gap and one or two re-strikes
  if (c.storm > 0.3 && (weather.nextBolt -= dt) <= 0) {
    weather.nextBolt = (5 + Math.random() * 12) / c.storm
    weather.boltAt = 0
    weather.far = 0
    const a = view + (Math.random() - 0.5) * 1.6 // azimuth on the sky dome, around the view direction
    wu.uBolt.value.set(Math.atan2(Math.sin(a), Math.cos(a)), Math.random() * 100, 0)
    const near = Math.random()
    weather.onBolt?.(0.4 + (1 - near) * 2.6, 0.45 + near * 0.55)
  }
  let f = 0
  if (weather.boltAt >= 0) {
    const t = (weather.boltAt += dt)
    f = Math.exp(-(((t - 0.03) / 0.045) ** 2)) + 0.75 * Math.exp(-(((t - 0.2) / 0.05) ** 2)) + 0.45 * Math.exp(-Math.max(0, t - 0.2) / 0.22) * +(t > 0.2)
    if (t > 1.5) weather.boltAt = -99
  }
  const power = Math.max(c.storm, weather.far)
  weather.flash = f * (weather.far > c.storm ? weather.far * 0.35 : c.storm)
  wu.uFlash.value = weather.flash
  wu.uBolt.value.z = Math.min(1, f) * power
  wu.uCloud.value = c.cloud
  wu.uRain.value = c.rain
  fogUniforms.uWet.value = weather.wet
  fogUniforms.uSnow.value = weather.cover
  windScale.value = c.wind
}

const grey = new THREE.Color(), tmp = new THREE.Color(), cool = new THREE.Color('#dfe8ff'), bolt = new THREE.Color(0.55, 0.6, 0.85)
const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
/** keeps a trace of the hour's hue (warm dawn, golden snow light) while draining it toward a cloud grey */
const overcast = (c: THREE.Color, keep: number, dark: number) => {
  const l = lum(c)
  return tmp.setRGB(l * 0.94, l * 0.98, l * 1.04).lerp(c, keep).multiplyScalar(dark)
}

/** Bend the evaluated time-of-day environment by the current weather (runs inside `evaluate`, before uniforms sync). */
export function applyWeather() {
  const { cloud, rain, snow, fog, storm } = weather.cur
  if (cloud + fog + snow < 0.002) return
  const { c, n } = env
  const dark = 1 - 0.2 * cloud - 0.15 * rain - 0.4 * storm
  // one overcast tone for the whole dome, a shade lighter at the horizon
  grey.copy(overcast(tmp.copy(c.horizon).lerp(c.mid, 0.5), 0.28 + 0.2 * snow, dark))
  c.zenith.lerp(tmp.copy(grey).multiplyScalar(0.82), cloud * 0.85)
  c.mid.lerp(grey, cloud * 0.85)
  c.horizon.lerp(tmp.copy(grey).multiplyScalar(1.08), cloud * 0.8)
  c.cloudLit.lerp(tmp.copy(grey).multiplyScalar(1.15), Math.min(1, cloud * 0.6 + storm * 0.3))
  c.cloudShade.lerp(tmp.copy(grey).multiplyScalar(0.55 - 0.2 * storm), cloud * 0.75)
  // mist keeps the hour's colour (rosy at dawn, gold at dusk), only softened
  c.fog.lerp(overcast(c.fog, 0.55, dark), Math.min(1, cloud * 0.6 + storm * 0.4)).lerp(tmp.copy(c.horizon).lerp(c.fog, 0.5), fog * 0.35)
  // in fog the dome itself dissolves into the mist
  c.zenith.lerp(c.fog, fog * 0.55)
  c.mid.lerp(c.fog, fog * 0.75)
  c.horizon.lerp(c.fog, fog * 0.85)
  c.mtn.lerp(c.fog, Math.min(1, cloud * 0.35 + fog * 0.6))
  c.hemiSky.lerp(overcast(c.hemiSky, 0.45, 1), cloud * 0.5)
  c.hemiGround.lerp(overcast(c.hemiGround, 0.5, 1), cloud * 0.4)
  // snow: a cold light, but a low sun still warms it
  c.key.lerp(cool, snow * 0.3 * (1 - env.sunUp * 0.4))
  c.hemiSky.lerp(cool, snow * 0.25)
  n.keyI *= 1 - 0.72 * cloud - 0.15 * storm
  n.hemiI *= 1 + 0.22 * cloud - 0.22 * rain - 0.38 * storm + 0.1 * snow
  n.glow *= 1 - 0.18 * cloud - 0.12 * rain - 0.3 * storm
  n.envI *= 1 - 0.15 * rain - 0.3 * storm
  n.exposure *= 1 - 0.04 * rain - 0.1 * storm
  n.stars *= 1 - cloud
  n.rays *= Math.max(0, 1 - cloud * 1.2) + fog * 0.35 // shafts survive in thin mist
  n.flies *= 1 - Math.min(1, rain * 2 + snow * 2 + storm)
  n.lamps = Math.max(n.lamps, storm * 0.45 + rain * 0.15) // the village lights its lanterns against a storm
  n.hfog = Math.min(0.95, n.hfog + fog * 0.6 + rain * 0.08 + cloud * 0.04)
  // lightning: a cold white light from the whole sky for a fraction of a second
  const fl = weather.flash
  if (fl > 0.01) {
    tmp.copy(bolt).multiplyScalar(fl)
    c.hemiSky.add(tmp)
    c.cloudLit.add(tmp)
    c.fog.add(tmp.multiplyScalar(0.35))
  }
}

// dev: settle a transition at once (wxSettle()) for screenshots
if (import.meta.env.DEV) Object.assign(window, { weather, setWeather, wxSettle: () => { for (let i = 0; i < 400; i++) tickWeather(0.5, 0) } })
