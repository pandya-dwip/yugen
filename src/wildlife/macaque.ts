// Japanese macaque 日本猿: thick grey-brown fur, bare red face, stump of a tail. Troops that sit about, climb the rocks,
// pick through each other's fur and tussle.
import type * as THREE from 'three'
import { BODY, CHEST, CHP, CHY, FOOT, gait, HDP, HDY, HEAD, leg, NAPE, NECK, NKP, NKY, NPP, PITCH, Skin, TAIL, TLP, Y, Z, EARL, EARR, type Frame, type Pose } from './beast'
import { C, furMaterial, rings, same, type Row, type Tone } from './fur'
import type { Species } from './herd'

const APE: Frame = {
  chest: [0, 0.38, 0.03], neck: [0, 0.4, 0.15], nape: [0, 0.43, 0.185], head: [0, 0.462, 0.21], ear: [0.07, 0.485, 0.215], tail: [0, 0.385, -0.2],
  fore: [[0.08, 0.355, 0.135], [0.092, 0.2, 0.105], [0.082, 0.032, 0.128], [0.082, 0, 0.165]],
  hind: [[0.072, 0.34, -0.14], [0.095, 0.19, -0.07], [0.078, 0.04, -0.17], [0.078, 0, -0.1]],
}
type B = [number, number, number]

function apeGeometry(fine: boolean) {
  const s = new Skin(), seg = fine ? 14 : 7, sub = fine ? 3 : 1, small = fine ? 8 : 5
  const back = C('#745f47'), fur = C('#8d7a60'), pale = C('#bdae94'), red = C('#ad4a3a'), blush = C('#c87a68'), skin = C('#7a5a4c'), dark = C('#140e0b')
  const coat: Tone = [back, fur, pale], T = (w: number): B => [BODY, CHEST, w]
  s.loft(rings([
    [0.365, -0.232, 0.014, 0.014, 0.014, same(red), T(0)], [0.365, -0.214, 0.056, 0.05, 0.062, [back, fur, red], T(0)], [0.367, -0.14, 0.104, 0.074, 0.104, coat, T(0)], [0.37, -0.02, 0.112, 0.08, 0.115, coat, T(0.3)],
    [0.375, 0.09, 0.118, 0.083, 0.112, coat, T(0.85)], [0.378, 0.155, 0.092, 0.072, 0.088, coat, T(1)], [0.38, 0.195, 0.045, 0.04, 0.045, coat, T(1)], [0.38, 0.21, 0.012, 0.012, 0.012, coat, T(1)],
  ]), seg, sub)
  s.loft(rings([[0.385, 0.1, 0.088, 0.08, 0.085, coat, [CHEST, NECK, 0]], [0.412, 0.158, 0.082, 0.077, 0.078, coat, [CHEST, NECK, 0.6]], [0.443, 0.194, 0.072, 0.066, 0.066, coat, [NECK, NAPE, 0.6]], [0.465, 0.214, 0.056, 0.05, 0.05, coat, [NAPE, HEAD, 0.7]]]), seg - 2, sub)
  const H: B = [HEAD, HEAD, 0], face: Tone = [blush, red, blush]
  s.loft(rings([
    [0.482, 0.148, 0.026, 0.024, 0.024, coat, H], [0.484, 0.168, 0.062, 0.055, 0.054, coat, H], [0.485, 0.205, 0.08, 0.067, 0.066, coat, H], [0.482, 0.232, 0.08, 0.062, 0.068, [back, pale, pale], H], [0.48, 0.247, 0.068, 0.054, 0.061, [fur, pale, pale], H], [0.479, 0.25, 0.03, 0.03, 0.03, [fur, pale, pale], H],
    // the bare face starts inside the ruff
    [0.479, 0.24, 0.06, 0.044, 0.055, face, H], [0.478, 0.26, 0.053, 0.036, 0.05, face, H], [0.471, 0.277, 0.043, 0.027, 0.041, face, H], [0.46, 0.293, 0.032, 0.0225, 0.029, [red, blush, blush], H], [0.455, 0.307, 0.0255, 0.0185, 0.0225, same(blush), H], [0.453, 0.313, 0.012, 0.009, 0.011, [skin, blush, red], H],
  ]), small + 6, sub)
  s.loft(rings([[0.392, -0.19, 0.026, 0.024, 0.024, coat, [BODY, TAIL, 0.4]], [0.4, -0.236, 0.021, 0.02, 0.02, coat, [BODY, TAIL, 1]], [0.392, -0.272, 0.014, 0.014, 0.014, coat, [BODY, TAIL, 1]], [0.384, -0.286, 0.003, 0.003, 0.003, coat, [BODY, TAIL, 1]]]), small, sub)
  for (const q of [1, -1]) {
    const l = q > 0 ? 0 : 1, k = l + 2, limb: Tone = [back, fur, pale], hand = same(skin)
    const f = (a: 0 | 1, w: number): B => [leg(l, a), leg(l, (a + 1) as 1 | 2), w], h = (a: 0 | 1, w: number): B => [leg(k, a), leg(k, (a + 1) as 1 | 2), w]
    s.loft(rings([
      [0.405, 0.13, 0.034, 0.05, 0.05, limb, [BODY, leg(l, 0), 0.4], q * 0.068], [0.33, 0.128, 0.042, 0.052, 0.05, limb, [BODY, leg(l, 0), 1], q * 0.084], [0.205, 0.109, 0.033, 0.036, 0.038, limb, f(0, 0.5), q * 0.092], [0.12, 0.116, 0.028, 0.029, 0.03, limb, f(0, 1), q * 0.087],
      [0.05, 0.126, 0.021, 0.021, 0.022, limb, f(1, 0.4), q * 0.082], [0.022, 0.138, 0.0185, 0.02, 0.0165, hand, f(1, 1), q * 0.082], [0.011, 0.165, 0.021, 0.0135, 0.0115, hand, f(1, 1), q * 0.082], [0.007, 0.194, 0.0165, 0.007, 0.007, hand, f(1, 1), q * 0.082], [0.006, 0.203, 0.007, 0.004, 0.004, hand, f(1, 1), q * 0.082],
    ] as Row[]), small, sub)
    s.loft(rings([
      [0.385, -0.13, 0.04, 0.07, 0.068, limb, [BODY, leg(k, 0), 0.3], q * 0.062], [0.31, -0.12, 0.052, 0.076, 0.074, limb, [BODY, leg(k, 0), 0.9], q * 0.078], [0.2, -0.085, 0.042, 0.052, 0.052, limb, h(0, 0.45), q * 0.092], [0.115, -0.125, 0.029, 0.032, 0.032, limb, h(0, 1), q * 0.084],
      [0.05, -0.166, 0.021, 0.022, 0.023, limb, h(1, 0.4), q * 0.078], [0.022, -0.156, 0.0185, 0.022, 0.017, hand, h(1, 1), q * 0.078], [0.012, -0.11, 0.0205, 0.0145, 0.0125, hand, h(1, 1), q * 0.079], [0.008, -0.065, 0.0205, 0.008, 0.008, hand, h(1, 1), q * 0.081], [0.007, -0.052, 0.008, 0.004, 0.004, hand, h(1, 1), q * 0.081],
    ] as Row[]), small, sub)
    s.ball([q * 0.074, 0.484, 0.216], [0.007, 0.015, 0.012], blush, q > 0 ? EARL : EARR, small)
    s.ball([q * 0.0195, 0.4845, 0.2912], [0.0088, 0.0074, 0.0068], C('#7a4a1c'), HEAD, fine ? 8 : 5)
    s.ball([q * 0.0192, 0.4845, 0.2958], [0.0046, 0.0048, 0.0036], dark, HEAD, fine ? 6 : 4)
  }
  return s.geometry()
}

const WALK = { reach: 0.12, duty: 0.62 }, RUN = { reach: 0.24, duty: 0.36 }
function apePose(p: Pose, act: string, t: number, phase: number, look: number, seed: number) {
  p.fill(0)
  const breath = Math.sin(t * 1.8 + seed * 6), slow = Math.sin(t * 0.37 + seed * 11)
  const turn = (a: number) => { p[NKY] = a * 0.4; p[HDY] = a * 0.5; p[CHY] = a * 0.06 }
  const foot = (l: number, z: number, y = 0, tilt = 0) => { p[FOOT + l * 3] += z; p[FOOT + l * 3 + 1] += y; p[FOOT + l * 3 + 2] += tilt }
  p[Y] = breath * 0.002
  if (act === 'walk' || act === 'run') {
    const a = phase * Math.PI * 2, run = act === 'run', G = run ? RUN : WALK
    gait(p, phase, run ? [0.5, 0.4, 0, 0.1] : [0.25, 0.75, 0, 0.5], G.duty, G.reach, run ? 0.1 : 0.05, run ? [0.9, 0.7] : [0.6, 0.45])
    p[Y] += Math.sin(a * (run ? 1 : 2)) * (run ? 0.03 : 0.006) - 0.012
    p[PITCH] = run ? Math.sin(a + 0.9) * 0.16 : -0.03; p[CHP] = run ? -Math.sin(a + 0.9) * 0.12 : 0; p[CHY] = run ? 0 : Math.sin(a) * 0.06
    p[NKP] = 0.05; p[HDP] = 0.05; p[TLP] = 0.35; p[HDY] = look * 0.3
    return
  }
  if (act === 'alert' && seed > 0.5) {
    turn(look)
    p[NKP] = -0.12; p[HDP] = 0.12; p[TLP] = 0.5
    foot(0, 0.02); foot(1, -0.02); foot(2, 0.03)
    return
  }
  // everything else is done sitting: back upright, soles out in front, hands where the act needs them
  const lean = act === 'sleep' ? 0.32 : act === 'groom' ? 0.1 : 0
  p[PITCH] = -1.08 + lean; p[Z] = -0.03
  // down until the seat rests on the ground, however far it leans
  p[Y] -= 0.367 - 0.214 * Math.sin(1.08 - lean) - 0.062 * Math.cos(1.08 - lean)
  p[CHP] = 0.1; p[NKP] = 0.42; p[NPP] = 0.2; p[HDP] = 0.34
  foot(2, 0.27, 0.0, -0.1); foot(3, 0.25, 0.0, -0.1)
  p[TLP] = 0.9
  // hands: resting on the knees
  const rest = (l: number) => foot(l, 0.03, 0.16, 0.35)
  turn(look || slow * 0.9)
  if (act === 'sleep') { rest(0); rest(1); p[NKP] = 0.75; p[HDP] = 0.62 + breath * 0.02; p[NKY] = p[HDY] = 0 }
  else if (act === 'eat') {
    // reach down, bring it to the mouth, chew
    const c = (t * 0.32 + seed) % 1, up = c < 0.25 ? 0 : c < 0.4 ? (c - 0.25) / 0.15 : c < 0.8 ? 1 : 1 - (c - 0.8) / 0.2, u = up * up * (3 - 2 * up)
    rest(1); foot(0, 0.09 - u * 0.05, 0.02 + u * 0.41, 0.3 - u * 1.4)
    p[HDP] = 0.55 - u * 0.12 + (u > 0.9 ? Math.sin(t * 11) * 0.03 : 0); p[NKP] = 0.5; p[NKY] *= 0.3; p[HDY] *= 0.2
  } else if (act === 'groom') {
    const a = Math.sin(t * 5.2), b = Math.sin(t * 5.2 + 2), s = Math.sin(t * 0.7) * 0.04
    foot(0, 0.17 + a * 0.02, 0.31 + s + b * 0.012, -0.7); foot(1, 0.17 + b * 0.02, 0.29 + s + a * 0.012, -0.7)
    p[NKP] = 0.52; p[HDP] = 0.5 + s; p[NKY] = s * 2; p[HDY] = 0
  } else if (act === 'groomed') { rest(0); rest(1); p[NKP] = 0.55 + breath * 0.02; p[HDP] = 0.5; p[NKY] = slow * 0.2; p[HDY] = 0 }
  else if (act === 'play') {
    // on their haunches, cuffing at each other
    const a = Math.sin(t * 6.3 + seed * 5), b = Math.sin(t * 5.1 + seed * 9), hop = Math.max(0, Math.sin(t * 3.1 + seed * 4))
    p[PITCH] = -0.95 + a * 0.1; p[Y] += hop * 0.05; p[Z] = b * 0.03; p[CHY] = a * 0.2
    foot(0, 0.16 + a * 0.08, 0.26 + b * 0.1, -0.6); foot(1, 0.16 - a * 0.08, 0.26 - b * 0.1, -0.6)
    p[HDP] = 0.3 + b * 0.1; p[NKY] = a * 0.15; p[HDY] = b * 0.15
  } else { rest(0); rest(1); if (seed > 0.6) foot(1, 0.02, -0.15, -0.3) }
}
const EASE = { sit: 0.7, eat: 0.7, sleep: 1.2, groom: 0.7, groomed: 0.8, play: 0.35, alert: 0.3, walk: 0.4, run: 0.22 }

// weights for: sit, eat, groom, play, walk, sleep
const DAY = [2, 2.2, 3.5, 1.3, 4, 0.2], NOON = [3, 1.2, 4, 0.6, 2, 1.5], NIGHT = [1, 0, 0.6, 0, 0.5, 8]
export function macaque(): Species {
  const geo: [THREE.BufferGeometry, THREE.BufferGeometry] = [apeGeometry(true), apeGeometry(false)], mats = [furMaterial('plain', 75), furMaterial('plain', 75, '#e2d4c4'), furMaterial('plain', 75, '#f6e6cf')]
  return {
    frame: APE, reach: 0.75, tall: 0.4, arm: 0.16, sight: 70, near: 9, ease: EASE, walk: 0.8, run: 4.2, turn: 3, stride: { walk: WALK.duty / (2 * WALK.reach), run: RUN.duty / (2 * RUN.reach) },
    who: (i, r) => ({ geo, mat: mats[i % 3], size: [1.18, 1.02, 0.66, 0.98, 0.72][i % 5] + r() * 0.05 }),
    pose: apePose,
    choice: [['sit', 6, 8], ['eat', 9, 9], ['groom', 14, 14], ['play', 5, 5], ['walk', 0, 0], ['sleep', 20, 20]],
    day: (h) => (h > 19.5 || h < 5 ? NIGHT : h > 11 && h < 14.5 ? NOON : DAY),
    idle: 'sit', low: ['groom', 'groomed', 'sleep', 'play', 'eat'], wary: [5, 2.2, 4.5],
    dispose: () => [...geo, ...mats].forEach((x) => x.dispose()),
  }
}
