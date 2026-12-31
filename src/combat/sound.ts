// The sound of a fight, made on the spot like the weather's: no files. It shares that audio context and its on/off switch.
import { audioBus } from '../env/weatherAudio'
import { LOOKS } from './arsenal'
import type { Fighter, Outcome } from './fighter'

type Bus = NonNullable<ReturnType<typeof audioBus>>
let white: AudioBuffer | null = null, live = 0
const MAX = 18
/** how each material rings: partials, how long, how much of it is knock */
const BODY = {
  steel: { f: [1900, 3110, 5230], len: 0.42, knock: 0.35 }, iron: { f: [620, 1130, 2210], len: 0.5, knock: 0.8 }, wood: { f: [410, 760], len: 0.09, knock: 1 },
  fan: { f: [1250, 2480], len: 0.16, knock: 0.6 }, chain: { f: [2600, 3900, 4700], len: 0.2, knock: 0.35 },
}
/** a source with a quick rise and a falling tail that clears itself away */
function voice(b: Bus, src: AudioScheduledSourceNode, vol: number, len: number, at = 0, rise = 0.004, ...through: AudioNode[]) {
  if (live >= MAX) return
  const { c, out } = b, t = c.currentTime + at, g = c.createGain()
  g.gain.value = 0
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(vol, t + rise)
  g.gain.exponentialRampToValueAtTime(0.0004, t + len)
  let n: AudioNode = src
  for (const k of [...through, g]) n = n.connect(k)
  n.connect(out)
  live++
  src.start(t)
  src.stop(t + len + 0.02)
  src.onended = () => (live--, src.disconnect(), through.forEach((k) => k.disconnect()), g.disconnect())
}
function hiss(b: Bus, from: number, to: number, vol: number, len: number, at = 0, Q = 1.4, rise = len * 0.35) {
  const { c } = b, s = c.createBufferSource(), f = c.createBiquadFilter(), t = c.currentTime + at
  if (!white) {
    white = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = white.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  s.buffer = white
  s.loop = true
  f.type = 'bandpass'
  f.Q.value = Q
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + len)
  voice(b, s, vol, len, at, rise, f)
}
function tone(b: Bus, from: number, to: number, vol: number, len: number, at = 0, type: OscillatorType = 'sine', rise = 0.004) {
  const o = b.c.createOscillator(), t = b.c.currentTime + at
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  voice(b, o, vol, len, at, rise)
}
const clang = (b: Bus, kind: keyof typeof BODY, heft: number, vol: number, long = 1) => {
  const k = BODY[kind], w = (0.96 + Math.random() * 0.08) / Math.sqrt(heft)
  k.f.forEach((f, i) => tone(b, f * w, f * w * 0.985, (vol * 0.5) / (i + 1), k.len * long * (1 - i * 0.2), 0, i ? 'sine' : 'triangle'))
  hiss(b, 2600 * w, 900 * w, vol * k.knock, 0.05, 0, 0.8, 0.002)
}

/** the weapon cutting the air */
export function swish(f: Fighter, near: number) {
  const b = audioBus()
  if (!b) return
  const L = LOOKS[f.id], big = f.heavy ? 1.5 + f.charge : 1, h = L.heft, len = (0.13 + 0.07 * h) * Math.sqrt(big), v = near * 0.13 * Math.sqrt(big * h), hi = 2500 / h / Math.sqrt(big)
  hiss(b, hi * 0.5, hi, v, len)
  if (L.sound === 'fan') for (let i = 1; i < 4; i++) hiss(b, 1500, 700, v * 0.6, 0.05, i * 0.035, 1)
  if (L.sound === 'chain') for (let i = 0; i < 5; i++) tone(b, 2700 + 1900 * Math.random(), 2500, near * 0.014, 0.05, i * 0.03, 'triangle')
  if (L.sound === 'steel' && !f.heavy) tone(b, 3600 / h, 4400 / h, near * 0.008, len * 1.3)
  if (f.id === 'twinBlades') hiss(b, hi * 0.7, hi * 1.2, v * 0.7, len, 0.06)
  if (f.charge > 0.3) {
    tone(b, 240, 60, near * 0.2 * f.charge, 0.4)
    hiss(b, 400, 2600, near * 0.12 * f.charge, 0.35)
  }
}
export function struck(o: Outcome, a: Fighter, d: Fighter, near: number, heavy: boolean, charge: number) {
  const b = audioBus()
  if (!b || o === 'evade') return
  const A = LOOKS[a.id], G = LOOKS[d.id], h = A.heft, big = heavy ? 1.5 + charge : 1
  if (o === 'parry') {
    clang(b, G.sound === 'wood' ? 'wood' : 'steel', 0.6, near * 0.2, 2.2)
    return tone(b, 2640, 2620, near * 0.09, 0.9, 0.01)
  }
  if (o === 'block') {
    clang(b, G.sound, h, near * 0.1 * Math.sqrt(big))
    if (A.sound !== G.sound) clang(b, A.sound, h, near * 0.06)
    if (heavy) tone(b, 150 / h, 55, near * 0.2, 0.2)
    return
  }
  if (o === 'break') {
    clang(b, G.sound, 1.5, near * 0.2, 1.4)
    hiss(b, 1800, 200, near * 0.3, 0.35, 0, 0.6, 0.004)
    return tone(b, 130, 38, near * 0.4, 0.45)
  }
  tone(b, (heavy ? 150 : 210) / Math.sqrt(h), 48, near * 0.15 * Math.sqrt(big * h), 0.1 + 0.07 * big)
  hiss(b, A.sound === 'wood' || A.sound === 'iron' ? 700 : 2400, 380, near * 0.12 * Math.sqrt(big), 0.09, 0, 0.7, 0.002)
  if (heavy) clang(b, A.sound, h, near * 0.045 * big)
  if (o === 'down') {
    tone(b, 98, 33, near * 0.34, 0.9, 0.12)
    tone(b, 392, 389, near * 0.05, 2.2, 0.1)
  }
}
/** a step or a landing on whatever is there: boards knock, stone clicks, earth and grass only brush */
export function footfall(kind: string, force: number) {
  const b = audioBus()
  if (!b) return
  const v = 0.05 * force
  if (kind === 'planks' || kind === 'bridge' || kind === 'house') tone(b, 190 + 40 * Math.random(), 95, v * 1.6, 0.09), hiss(b, 900, 500, v * 0.5, 0.05, 0, 0.8, 0.002)
  else if (kind === 'stairs' || kind === 'rock' || kind === 'battle') hiss(b, 2300, 1200, v * 0.8, 0.045, 0, 1, 0.002), tone(b, 150, 70, v, 0.06)
  else hiss(b, 1500 + 500 * Math.random(), 700, v * 0.8, 0.09, 0, 0.6, 0.02)
  if (force > 0.9) tone(b, 105, 45, v * 2.4, 0.16)
}
export function slip(near: number) {
  const b = audioBus()
  if (b) hiss(b, 380, 1100, near * 0.09, 0.24, 0, 0.8)
}
export function brim(f: Fighter, near: number) {
  const b = audioBus()
  if (b) (tone(b, 880 / LOOKS[f.id].heft, 890 / LOOKS[f.id].heft, near * 0.07, 0.7), tone(b, 1320 / LOOKS[f.id].heft, 1325 / LOOKS[f.id].heft, near * 0.045, 0.5, 0.04))
}

/** the rising hum of a blow being gathered: one per side, started and stopped with the charge */
const hums: ({ o: OscillatorNode; g: GainNode } | null)[] = [null, null]
export function hum(i: number, f: Fighter | null, near = 1) {
  const b = audioBus(), on = !!b && f?.state === 'charge', h = hums[i]
  if (on && !h) {
    const o = b.c.createOscillator(), g = b.c.createGain(), l = b.c.createBiquadFilter()
    o.type = 'sawtooth'
    l.type = 'lowpass'
    l.frequency.value = 520
    g.gain.value = 0
    o.connect(l).connect(g).connect(b.out)
    o.start()
    o.onended = () => (o.disconnect(), l.disconnect(), g.disconnect())
    hums[i] = { o, g }
  } else if (on && h) {
    h.o.frequency.setTargetAtTime((70 + 90 * f.charge) / Math.sqrt(LOOKS[f.id].heft), b.c.currentTime, 0.05)
    h.g.gain.setTargetAtTime(near * (0.015 + 0.06 * f.charge), b.c.currentTime, 0.05)
  } else if (h) {
    const t = h.o.context.currentTime
    h.g.gain.setTargetAtTime(0, t, 0.03)
    h.o.stop(t + 0.2)
    hums[i] = null
  }
}
