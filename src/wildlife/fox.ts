// Red fox 狐 (the Japanese subspecies): rust coat, white bib and tail tip, dark stockings. Sits and watches, then slips away.
// The walking, sitting and lying poses are shared with the cat, which is built the same way at two thirds the size.
import type * as THREE from 'three'
import { BODY, CHEST, CHP, CHY, EAR, EARL, EARR, FOOT, gait, HDP, HDY, HEAD, leg, NAPE, NECK, NKP, NKY, NPP, PITCH, Skin, TAIL, TIP, TLP, TLY, TPP, TPY, Y, Z, type Frame, type Pose } from './beast'
import { C, furMaterial, rings, same, type Row, type Tone } from './fur'
import type { Species } from './herd'

const FOX: Frame = {
  chest: [0, 0.36, 0.03], neck: [0, 0.37, 0.17], nape: [0, 0.41, 0.22], head: [0, 0.452, 0.262], ear: [0.036, 0.494, 0.268], tail: [0, 0.37, -0.255], tip: [0, 0.27, -0.42],
  fore: [[0.05, 0.32, 0.155], [0.052, 0.225, 0.115], [0.046, 0.07, 0.137], [0.046, 0, 0.152]],
  hind: [[0.055, 0.335, -0.185], [0.06, 0.22, -0.115], [0.048, 0.11, -0.235], [0.048, 0, -0.19]],
}
type B = [number, number, number]

function foxGeometry(fine: boolean) {
  const s = new Skin(), seg = fine ? 14 : 7, sub = fine ? 3 : 1, small = fine ? 8 : 5
  const back = C('#8e431c'), rust = C('#b5622c'), sand = C('#c98a54'), white = C('#eee4d3'), sock = C('#2a1c16'), dark = C('#120d0b'), grey = C('#7c5a45')
  const fur: Tone = [back, rust, white], bib: Tone = [back, rust, white], head: Tone = [back, rust, white]
  const T = (w: number): B => [BODY, CHEST, w]
  s.loft(rings([
    [0.352, -0.292, 0.014, 0.014, 0.014, fur, T(0)], [0.352, -0.268, 0.05, 0.045, 0.058, [back, rust, sand], T(0)], [0.35, -0.195, 0.074, 0.056, 0.088, [back, rust, sand], T(0)],
    [0.352, -0.06, 0.073, 0.058, 0.083, fur, T(0.25)], [0.35, 0.065, 0.083, 0.063, 0.103, fur, T(0.8)], [0.348, 0.155, 0.076, 0.062, 0.102, bib, T(1)], [0.35, 0.212, 0.044, 0.045, 0.062, [rust, sand, white], T(1)], [0.35, 0.232, 0.014, 0.014, 0.018, same(white), T(1)],
  ]), seg, sub)
  s.loft(rings([
    [0.35, 0.09, 0.062, 0.062, 0.076, fur, [CHEST, NECK, 0]], [0.378, 0.168, 0.068, 0.064, 0.082, [back, rust, white], [CHEST, NECK, 0.6]], [0.415, 0.22, 0.06, 0.056, 0.066, [back, rust, white], [NECK, NAPE, 0.6]], [0.445, 0.256, 0.047, 0.042, 0.047, [back, rust, white], [NAPE, HEAD, 0.7]],
  ]), seg - 2, sub)
  const H: B = [HEAD, HEAD, 0]
  s.loft(rings([
    [0.462, 0.232, 0.022, 0.02, 0.022, head, H], [0.465, 0.26, 0.051, 0.039, 0.046, head, H], [0.462, 0.294, 0.06, 0.039, 0.05, [back, rust, white], H], [0.453, 0.334, 0.043, 0.032, 0.037, [back, rust, white], H],
    [0.442, 0.372, 0.0245, 0.0215, 0.023, [back, sand, white], H], [0.435, 0.41, 0.0165, 0.0155, 0.016, [grey, sand, white], H], [0.434, 0.43, 0.013, 0.0135, 0.0125, [dark, dark, white], H], [0.435, 0.44, 0.005, 0.0055, 0.0045, same(dark), H],
  ]), small + 4, sub)
  s.loft(rings([
    [0.367, -0.245, 0.02, 0.02, 0.02, [back, rust, sand], [BODY, TAIL, 0.4]], [0.34, -0.315, 0.036, 0.035, 0.036, [back, rust, sand], [BODY, TAIL, 1]], [0.28, -0.405, 0.05, 0.05, 0.05, [back, rust, sand], [TAIL, TIP, 0.4]], [0.215, -0.49, 0.054, 0.054, 0.054, [back, back, rust], [TAIL, TIP, 0.95]],
    [0.17, -0.555, 0.045, 0.046, 0.046, same(white), [TAIL, TIP, 1]], [0.143, -0.605, 0.022, 0.022, 0.022, same(white), [TAIL, TIP, 1]], [0.136, -0.622, 0.004, 0.004, 0.004, same(white), [TAIL, TIP, 1]],
  ]), small + 2, sub)
  for (const q of [1, -1]) {
    const l = q > 0 ? 0 : 1, k = l + 2, limb: Tone = [rust, rust, sand], sk = same(sock)
    const f = (a: 0 | 1, w: number): B => [leg(l, a), leg(l, (a + 1) as 1 | 2), w], h = (a: 0 | 1, w: number): B => [leg(k, a), leg(k, (a + 1) as 1 | 2), w]
    s.loft(rings([
      [0.355, 0.148, 0.02, 0.036, 0.036, limb, [BODY, leg(l, 0), 0.4], q * 0.045], [0.3, 0.145, 0.026, 0.04, 0.038, limb, [BODY, leg(l, 0), 1], q * 0.051], [0.228, 0.122, 0.0205, 0.025, 0.027, limb, f(0, 0.5), q * 0.052], [0.16, 0.122, 0.0155, 0.0165, 0.018, sk, f(0, 1), q * 0.05],
      [0.075, 0.137, 0.0125, 0.0125, 0.0135, sk, f(1, 0.5), q * 0.046], [0.03, 0.142, 0.0135, 0.0135, 0.0135, sk, f(1, 1), q * 0.046], [0.012, 0.155, 0.0165, 0.02, 0.0125, sk, f(1, 1), q * 0.046], [0, 0.163, 0.014, 0.02, 0.016, sk, f(1, 1), q * 0.046],
    ] as Row[]), small, sub)
    s.loft(rings([
      [0.375, -0.18, 0.026, 0.05, 0.046, limb, [BODY, leg(k, 0), 0.3], q * 0.045], [0.31, -0.172, 0.036, 0.068, 0.062, limb, [BODY, leg(k, 0), 0.9], q * 0.052], [0.232, -0.14, 0.027, 0.044, 0.044, limb, h(0, 0.45), q * 0.056], [0.17, -0.185, 0.0165, 0.023, 0.021, limb, h(0, 1), q * 0.051],
      [0.113, -0.232, 0.0125, 0.017, 0.0155, sk, h(1, 0.5), q * 0.048], [0.04, -0.207, 0.0125, 0.0135, 0.0135, sk, h(1, 1), q * 0.048], [0.012, -0.19, 0.0165, 0.02, 0.0125, sk, h(1, 1), q * 0.048], [0, -0.182, 0.014, 0.02, 0.016, sk, h(1, 1), q * 0.048],
    ] as Row[]), small, sub)
    const e: B = [HEAD, q > 0 ? EARL : EARR, 1], ec: Tone = [dark, dark, white]
    s.loft(rings([[0.478, 0.264, 0.029, 0.01, 0.014, head, H, q * 0.032], [0.506, 0.267, 0.0275, 0.007, 0.009, ec, e, q * 0.0395], [0.534, 0.265, 0.0165, 0.004, 0.005, ec, e, q * 0.047], [0.557, 0.261, 0.002, 0.002, 0.002, same(dark), e, q * 0.053]]), small, sub)
    s.ball([q * 0.039, 0.4695, 0.3235], [0.0066, 0.007, 0.0095], C('#170d06'), HEAD, fine ? 8 : 5)
  }
  return s.geometry()
}

export const STEP = { walkReach: 0.1, walkDuty: 0.62, runReach: 0.2, runDuty: 0.34 }
export const stride = (k: number) => ({ walk: STEP.walkDuty / (2 * STEP.walkReach * k), run: STEP.runDuty / (2 * STEP.runReach * k) })
/** fills `p` for a fox (k = 1) or a cat (k = 0.66, up = tail carried high) */
export function prowl(p: Pose, act: string, t: number, phase: number, look: number, seed: number, k: number, up: number) {
  p.fill(0)
  const breath = Math.sin(t * 2.1 + seed * 6), slow = Math.sin(t * 0.31 + seed * 11), flick = Math.max(0, Math.sin(t * 1.3 + seed * 9) - 0.93) * 14
  const turn = (a: number) => { p[NKY] = a * 0.45; p[HDY] = a * 0.4; p[CHY] = a * 0.05 }
  const feet = (l: number, dz: number, dy = 0, tilt = 0) => { p[FOOT + l * 3] += dz * k; p[FOOT + l * 3 + 1] += dy * k; p[FOOT + l * 3 + 2] += tilt }
  p[Y] = breath * 0.0018 * k
  p[EAR] = flick * 0.3 * Math.sin(t * 26)
  p[TLY] = Math.sin(t * 0.8 + seed * 5) * 0.12
  p[TPY] = Math.sin(t * 0.8 + seed * 5 - 0.8) * 0.25
  if (act === 'sit' || act === 'groom' || act === 'watch' || act === 'greet') {
    p[PITCH] = -0.82; p[Y] -= 0.106 * k; p[Z] = 0.0
    p[CHP] = -0.08; p[NKP] = 0.28; p[NPP] = 0.22; p[HDP] = 0.38
    feet(0, -0.05); feet(1, -0.06); feet(2, 0.17); feet(3, 0.16)
    // the tail comes round to the side and lies on the ground
    p[TLP] = 0.95 + (up ? 0.2 : 0); p[TPP] = 0.5; p[TLY] += seed > 0.5 ? 0.55 : -0.55; p[TPY] += seed > 0.5 ? 0.8 : -0.8
    if (act === 'groom') {
      const lick = Math.sin(t * 7), on = Math.max(0, Math.sin(t * 0.5 + seed * 3)) > 0.2 ? 1 : 0.5
      p[NKP] = 0.62; p[HDP] = 0.62 + lick * 0.09 * on; p[NKY] = 0.12; p[HDY] = 0.1
      feet(0, 0.075, 0.205 + lick * 0.012 * on, -1.1)
    } else if (act === 'sit') turn(look ? look * 0.9 : slow * 0.8)
    else turn(look), (p[HDP] -= act === 'greet' ? 0.22 : 0), (p[EAR] -= 0.12)
  } else if (act === 'sleep') {
    // curled up: chin on the flank, tail over the nose
    const q = seed > 0.5 ? 1 : -1
    p[Y] = -0.268 * k + breath * 0.004 * k; p[CHY] = q * 0.4; p[NKY] = q * 1.1; p[HDY] = q * 0.8
    p[NKP] = 0.5; p[NPP] = 0.28; p[HDP] = 0.05; p[CHP] = 0.06
    p[TLP] = 0.42; p[TPP] = 0.52; p[TLY] = q * 1.25; p[TPY] = q * 1.15; p[EAR] = 0.1 + flick * 0.1
    for (let l = 0; l < 4; l++) feet(l, l < 2 ? -0.2 : 0.17, 0.018, l < 2 ? 1.45 : -1.35)
  } else if (act === 'loaf') {
    p[Y] = -0.246 * k + breath * 0.003 * k; p[PITCH] = -0.05
    p[NKP] = -0.06; p[HDP] = 0.12 + Math.max(0, slow) * 0.16
    turn(look * 0.8 || slow * 0.5)
    p[TLP] = 0.45; p[TPP] = 0.5; p[TLY] = seed > 0.5 ? 1.1 : -1.1; p[TPY] = seed > 0.5 ? 1 : -1
    for (let l = 0; l < 4; l++) feet(l, l < 2 ? -0.13 : 0.15, 0.016, l < 2 ? 1.45 : -1.35)
  } else if (act === 'stretch') {
    const a = 0.5 - 0.5 * Math.cos(Math.min(1, (t * 0.4) % 1.6) * Math.PI * 2)
    p[PITCH] = 0.52 * a; p[Y] -= 0.03 * a * k; p[CHP] = 0.12 * a; p[NKP] = -0.35 * a; p[HDP] = -0.12 * a; p[EAR] = 0.3 * a
    feet(0, 0.16 * a); feet(1, 0.14 * a); feet(2, -0.03 * a); feet(3, -0.02 * a)
    p[TLP] = 0.5 + 0.7 * a * up; p[TPP] = 0.5 * a
  } else if (act === 'sniff') {
    const s = Math.sin(t * 0.9 + seed * 5)
    p[PITCH] = 0.12; p[Y] -= 0.012 * k; p[CHP] = 0.2; p[NKP] = 0.82; p[NPP] = 0.3; p[HDP] = -0.18 + Math.sin(t * 9) * 0.02; p[NKY] = s * 0.35; p[HDY] = s * 0.2
    feet(0, 0.04); feet(1, -0.03); feet(2, 0.03); feet(3, -0.03)
    p[TLP] = 0.12
  } else if (act === 'walk') {
    const a = phase * Math.PI * 2
    gait(p, phase, [0.25, 0.75, 0, 0.5], STEP.walkDuty, STEP.walkReach * k, 0.045 * k, [0.9, 0.5])
    p[Y] += Math.sin(a * 2) * 0.004 * k - 0.006 * k; p[CHY] = Math.sin(a) * 0.05
    p[NKP] = up ? 0.12 : 0.34; p[HDP] = up ? 0 : -0.16; p[HDY] = look * 0.3
    p[TLP] = up ? 1.35 * up : 0.12; p[TPP] = up ? 0.5 * up : 0.3; p[TLY] = Math.sin(a) * 0.1; p[TPY] = Math.sin(a - 0.8) * 0.16
  } else if (act === 'run') {
    const a = phase * Math.PI * 2
    gait(p, phase, [0.48, 0.38, 0, 0.1], STEP.runDuty, STEP.runReach * k, 0.09 * k, [1.2, 0.8])
    p[Y] += (0.005 + Math.sin(a - 0.6) * 0.03) * k; p[PITCH] = Math.sin(a + 0.9) * 0.15; p[CHP] = -Math.sin(a + 0.9) * 0.14
    p[NKP] = 0.42 - Math.sin(a + 0.9) * 0.1; p[HDP] = -0.3; p[EAR] = 0.4; p[TLP] = 0.42; p[TPP] = 0.36; p[TPY] = Math.sin(a) * 0.12
  } else if (act === 'hide') {
    p[Y] = -0.2 * k; p[NKP] = 0.4; p[TLP] = 0.4
    for (let l = 0; l < 4; l++) feet(l, l < 2 ? -0.05 : 0.12, 0.02, l < 2 ? 1.2 : -1.2)
  } else {
    // stand, and alert: head up, ears forward
    const on = act === 'alert'
    turn(on ? look : slow * 0.5)
    p[NKP] = on ? -0.12 : 0.14; p[HDP] = on ? 0.1 : -0.04; p[EAR] -= on ? 0.16 : 0
    feet(0, 0.03); feet(1, -0.01); feet(2, 0.03); feet(3, -0.04)
    p[TLP] = on ? 0.1 : up ? 0.25 : 0.02; p[TPP] = 0.25
  }
}
export const EASE = { stand: 0.5, alert: 0.25, sit: 0.8, watch: 0.8, greet: 0.7, groom: 0.6, sleep: 1.5, loaf: 1.3, stretch: 0.6, sniff: 0.7, walk: 0.4, run: 0.2, hide: 0.8 }

// weights for: sit, stand, sniff, walk, sleep — a fox is up at dusk, in the night and at first light
const DAY = [2.5, 1, 1.2, 2, 3.5], DUSK = [2.5, 1.4, 2.6, 5.5, 0.2]
export function fox(): Species {
  const geo: [THREE.BufferGeometry, THREE.BufferGeometry] = [foxGeometry(true), foxGeometry(false)], mats = [furMaterial('plain', 110), furMaterial('plain', 110, '#f2d9c4')]
  return {
    frame: FOX, reach: 0.75, tall: 0.35, arm: 0.2, sight: 70, near: 11, ease: EASE, walk: 0.85, run: 5.2, turn: 3.2, stride: stride(1),
    who: (i, r) => ({ geo, mat: mats[i % 2], size: 1.02 - i * 0.07 + r() * 0.06 }),
    pose: (p, act, t, phase, look, seed) => prowl(p, act === 'alert' && seed > 0.45 ? 'watch' : act, t, phase, look, seed, 1, 0),
    choice: [['sit', 6, 8], ['stand', 2, 3], ['sniff', 3, 4], ['walk', 0, 0], ['sleep', 18, 20]],
    day: (h) => (h > 16.5 || h < 8 ? DUSK : DAY),
    idle: 'sit', low: ['sleep'], wary: [11, 3.2, 6], patience: 5,
    dispose: () => [...geo, ...mats].forEach((x) => x.dispose()),
  }
}
