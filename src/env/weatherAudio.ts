// Weather ambience synthesised with Web Audio: no sound files. Four looping noise beds (wind, light rain, heavy rain,
// snow hush) are created once and only their gains move, so changing weather never stacks sources; thunder is a short
// one-shot that disconnects itself when it ends.
import { windGust } from '../lib/wind'
import { weather } from './weather'

let ctx: AudioContext | null = null
let master: GainNode
const bed: Record<'wind' | 'light' | 'heavy' | 'snow', { g: GainNode; f: BiquadFilterNode }> = {} as never
let brown: AudioBuffer, live = 0, since = 0

/** 4 s of stereo noise; brown (integrated) for wind and thunder, pink for rain */
function noise(c: AudioContext, kind: 'pink' | 'brown') {
  const b = c.createBuffer(2, c.sampleRate * 4, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let b0 = 0, b1 = 0, b2 = 0, last = 0
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1
      if (kind === 'brown') d[i] = last = (last + 0.02 * w) / 1.02
      else {
        b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11
      }
    }
    if (kind === 'brown') for (let i = 0; i < d.length; i++) d[i] *= 3.2
  }
  return b
}

function loop(buf: AudioBuffer, type: BiquadFilterType, freq: number, q = 0.7, hp = 0) {
  const c = ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = buf
  s.loop = true
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  g.gain.value = 0
  let tail: AudioNode = f
  if (hp) {
    const h = c.createBiquadFilter()
    h.type = 'highpass'
    h.frequency.value = hp
    f.connect(h)
    tail = h
  }
  s.connect(f)
  tail.connect(g).connect(master)
  s.start(0, Math.random() * 4)
  return { g, f }
}

export function startAudio() {
  if (ctx) return void (ctx.state === 'suspended' && ctx.resume())
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  brown = noise(ctx, 'brown')
  const pink = noise(ctx, 'pink')
  bed.wind = loop(brown, 'lowpass', 400, 0.9)
  bed.light = loop(pink, 'lowpass', 6500, 0.5, 1100)
  bed.heavy = loop(pink, 'lowpass', 2600, 0.6, 150)
  bed.snow = loop(brown, 'bandpass', 520, 0.6)
}

/** for other sounds of the world: null while sound is off or not yet allowed */
export const audioBus = () => (ctx && weather.sound && ctx.state === 'running' ? { c: ctx, out: master } : null)

// browsers only allow audio after a gesture: the first click or key in the world starts it
const wake = () => weather.sound && startAudio()
addEventListener('pointerdown', wake)
addEventListener('keydown', wake)
document.addEventListener('visibilitychange', () => ctx && (document.hidden ? ctx.suspend() : ctx.resume()))

/** A rumble that rolls in after the flash: sharper and louder when the strike is near. */
function thunder(delay: number, loud: number) {
  if (!ctx || !weather.sound || live >= 3) return
  const c = ctx, t0 = c.currentTime + delay, dur = 4 + loud * 3
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = brown
  s.loop = true
  f.type = 'lowpass'
  f.frequency.setValueAtTime(300 + loud * 900, t0)
  f.frequency.exponentialRampToValueAtTime(90, t0 + dur * 0.6)
  const peak = 0.25 + loud * 0.6
  g.gain.setValueAtTime(0, t0)
  g.gain.linearRampToValueAtTime(peak, t0 + 0.04 + (1 - loud) * 0.3)
  // two or three swells as the sound rolls off distant cloud
  g.gain.setTargetAtTime(peak * 0.45, t0 + 0.3, 0.25)
  g.gain.setTargetAtTime(peak * 0.7, t0 + 1.1 + Math.random() * 0.6, 0.3)
  g.gain.setTargetAtTime(0, t0 + 1.9 + Math.random(), dur * 0.22)
  s.connect(f).connect(g).connect(master)
  s.start(t0, Math.random() * 3)
  s.stop(t0 + dur + 1)
  live++
  s.onended = () => (live--, s.disconnect(), f.disconnect(), g.disconnect())
}
weather.onBolt = thunder

/** A small bird's call: a few quick whistles. `near` 0-1 sets the loudness; kind 0 sparrow, 1 white-eye, 2 tit. */
export function chirp(near: number, kind: number) {
  if (!ctx || !weather.sound || ctx.state !== 'running' || near <= 0) return
  const c = ctx, g = c.createGain(), o = c.createOscillator(), n = 2 + Math.floor(Math.random() * 3), vol = 0.022 * near * near, base = [3300, 4300, 3900][kind] * (0.94 + Math.random() * 0.12)
  const t0 = c.currentTime + 0.02
  let t = t0
  g.gain.value = 0 // a new gain stands at full volume until its first event
  g.gain.setValueAtTime(0, t)
  for (let i = 0; i < n; i++) {
    const len = [0.07, 0.11, 0.09][kind] * (0.8 + Math.random() * 0.4), up = kind === 2 ? (i % 2 ? 0.76 : 1.12) : 1 + Math.random() * 0.15
    o.frequency.setValueAtTime(base * up * 1.22, t)
    o.frequency.exponentialRampToValueAtTime(base * up * (kind === 1 ? 1.1 : 0.84), t + len)
    g.gain.linearRampToValueAtTime(vol, t + len * 0.25)
    g.gain.linearRampToValueAtTime(0, t + len)
    t += len + 0.05 + Math.random() * 0.06
    g.gain.setValueAtTime(0, t)
  }
  o.connect(g).connect(master)
  o.start(t0)
  o.stop(t + 0.05)
  o.onended = () => (o.disconnect(), g.disconnect())
}

/** Ease the beds toward the current weather (~10 times a second is plenty). */
export function tickAudio(dt: number) {
  if (!ctx || (since += dt) < 0.1) return
  since = 0
  const c = weather.cur, t = ctx.currentTime, k = 0.6 // seconds to settle
  const set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, k)
  set(master.gain, weather.sound ? 0.9 : 0)
  const gust = Math.min(1.6, windGust.value / Math.max(c.wind, 0.5))
  set(bed.wind.g.gain, (0.035 + 0.05 * Math.max(0, c.wind - 1) + 0.03 * c.storm) * (0.55 + 0.45 * gust))
  set(bed.wind.f.frequency, 260 + gust * 260 + c.storm * 200)
  const heavy = Math.max(0, Math.min(1, (c.rain - 0.35) / 0.55))
  set(bed.light.g.gain, 0.2 * Math.min(1, c.rain * 2.6) * (1 - heavy * 0.4))
  set(bed.heavy.g.gain, 0.34 * heavy)
  set(bed.snow.g.gain, 0.06 * c.snow)
}

if (import.meta.env.DEV) Object.assign(window, { wxAudio: () => ({ state: ctx?.state, live, beds: ctx && Object.fromEntries(Object.entries(bed).map(([k, v]) => [k, +v.g.gain.value.toFixed(3)])) }) })
