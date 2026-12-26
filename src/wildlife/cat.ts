// Village cats 猫: five coats on one short, round-headed shape. At home among people: they sleep, wash, stretch, and stroll
// over to whoever stands about.
import type * as THREE from 'three'
import { BODY, CHEST, EARL, EARR, HEAD, leg, NAPE, NECK, Skin, TAIL, TIP, type Frame } from './beast'
import { EASE, prowl, stride } from './fox'
import { C, furMaterial, rings, same, type Row, type Tone } from './fur'
import type { Species } from './herd'

const CAT: Frame = {
  chest: [0, 0.24, 0.02], neck: [0, 0.246, 0.1], nape: [0, 0.27, 0.134], head: [0, 0.298, 0.158], ear: [0.034, 0.341, 0.165], tail: [0, 0.25, -0.178], tip: [0, 0.212, -0.31],
  fore: [[0.036, 0.212, 0.102], [0.037, 0.146, 0.074], [0.033, 0.045, 0.09], [0.033, 0, 0.102]],
  hind: [[0.04, 0.222, -0.122], [0.043, 0.145, -0.074], [0.034, 0.072, -0.154], [0.034, 0, -0.122]],
}
type B = [number, number, number]

function catGeometry(fine: boolean) {
  const s = new Skin(), seg = fine ? 14 : 7, sub = fine ? 3 : 1, small = fine ? 8 : 5
  const c = same(C('#c9b9a4')), pink = C('#b9776c'), T = (w: number): B => [BODY, CHEST, w]
  // every ring carries the coat (mark 1)
  const fur = (rows: Row[]) => rings(rows.map((r): Row => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7] ?? 0, 1]))
  s.loft(fur([
    [0.236, -0.206, 0.01, 0.01, 0.01, c, T(0)], [0.236, -0.188, 0.036, 0.032, 0.042, c, T(0)], [0.234, -0.128, 0.053, 0.042, 0.06, c, T(0)], [0.234, -0.03, 0.055, 0.043, 0.062, c, T(0.3)],
    [0.234, 0.055, 0.053, 0.042, 0.062, c, T(0.85)], [0.234, 0.112, 0.045, 0.04, 0.056, c, T(1)], [0.234, 0.146, 0.028, 0.029, 0.038, c, T(1)], [0.234, 0.158, 0.008, 0.008, 0.01, c, T(1)],
  ]), seg, sub)
  s.loft(fur([
    [0.236, 0.06, 0.042, 0.042, 0.05, c, [CHEST, NECK, 0]], [0.254, 0.108, 0.042, 0.041, 0.049, c, [CHEST, NECK, 0.6]], [0.276, 0.138, 0.0385, 0.037, 0.041, c, [NECK, NAPE, 0.6]], [0.293, 0.158, 0.033, 0.03, 0.033, c, [NAPE, HEAD, 0.7]],
  ]), seg - 2, sub)
  const H: B = [HEAD, HEAD, 0]
  s.loft(rings([
    [0.308, 0.13, 0.022, 0.019, 0.019, c, H, 0, 1], [0.309, 0.149, 0.046, 0.037, 0.039, c, H, 0, 1], [0.307, 0.18, 0.0575, 0.043, 0.045, c, H, 0, 1], [0.303, 0.207, 0.0525, 0.039, 0.042, c, H, 0, 1],
    [0.297, 0.228, 0.036, 0.0275, 0.031, c, H, 0, 1], [0.293, 0.241, 0.022, 0.0165, 0.0195, c, H, 0, 0.8], [0.292, 0.248, 0.0125, 0.0095, 0.012, c, H, 0, 0.8], [0.296, 0.2535, 0.005, 0.004, 0.004, same(pink), H],
  ]), small + 6, sub)
  s.loft(fur([
    [0.25, -0.168, 0.015, 0.015, 0.015, c, [BODY, TAIL, 0.4]], [0.243, -0.225, 0.0145, 0.0145, 0.0145, c, [BODY, TAIL, 1]], [0.22, -0.292, 0.0135, 0.0135, 0.0135, c, [TAIL, TIP, 0.3]], [0.207, -0.35, 0.013, 0.013, 0.013, c, [TAIL, TIP, 0.9]],
    [0.205, -0.41, 0.0125, 0.0125, 0.0125, c, [TAIL, TIP, 1]], [0.212, -0.455, 0.009, 0.009, 0.009, c, [TAIL, TIP, 1]], [0.214, -0.464, 0.002, 0.002, 0.002, c, [TAIL, TIP, 1]],
  ]), small, sub)
  for (const q of [1, -1]) {
    const l = q > 0 ? 0 : 1, k = l + 2
    const f = (a: 0 | 1, w: number): B => [leg(l, a), leg(l, (a + 1) as 1 | 2), w], h = (a: 0 | 1, w: number): B => [leg(k, a), leg(k, (a + 1) as 1 | 2), w]
    s.loft(fur([
      [0.238, 0.098, 0.015, 0.025, 0.025, c, [BODY, leg(l, 0), 0.4], q * 0.031], [0.198, 0.096, 0.0195, 0.027, 0.026, c, [BODY, leg(l, 0), 1], q * 0.036], [0.148, 0.078, 0.0165, 0.0185, 0.0195, c, f(0, 0.5), q * 0.037], [0.1, 0.081, 0.0135, 0.014, 0.0145, c, f(0, 1), q * 0.035],
      [0.048, 0.091, 0.0115, 0.0115, 0.012, c, f(1, 0.5), q * 0.033], [0.02, 0.094, 0.013, 0.013, 0.0125, c, f(1, 1), q * 0.033], [0.008, 0.104, 0.0145, 0.0165, 0.01, c, f(1, 1), q * 0.033], [0, 0.109, 0.012, 0.015, 0.013, c, f(1, 1), q * 0.033],
    ]), small, sub)
    s.loft(fur([
      [0.25, -0.12, 0.018, 0.034, 0.031, c, [BODY, leg(k, 0), 0.3], q * 0.033], [0.206, -0.114, 0.0265, 0.046, 0.042, c, [BODY, leg(k, 0), 0.9], q * 0.038], [0.153, -0.092, 0.021, 0.031, 0.031, c, h(0, 0.45), q * 0.04], [0.112, -0.122, 0.0145, 0.0175, 0.017, c, h(0, 1), q * 0.036],
      [0.074, -0.152, 0.0115, 0.014, 0.013, c, h(1, 0.5), q * 0.034], [0.027, -0.134, 0.0115, 0.012, 0.012, c, h(1, 1), q * 0.034], [0.008, -0.122, 0.0145, 0.0165, 0.01, c, h(1, 1), q * 0.034], [0, -0.115, 0.012, 0.015, 0.013, c, h(1, 1), q * 0.034],
    ]), small, sub)
    const e: B = [HEAD, q > 0 ? EARL : EARR, 1], ec: Tone = [c[0], c[0], pink]
    s.loft(rings([[0.33, 0.164, 0.0245, 0.009, 0.012, c, H, q * 0.031, 1], [0.352, 0.166, 0.0215, 0.006, 0.007, ec, e, q * 0.037, 0.75], [0.372, 0.164, 0.012, 0.0035, 0.004, ec, e, q * 0.042, 0.75], [0.387, 0.161, 0.0015, 0.0015, 0.0015, c, e, q * 0.0455, 1]]), small, sub)
    // eyes: a green or amber disc with a slit
    s.ball([q * 0.0225, 0.3095, 0.2305], [0.0108, 0.0098, 0.0082], C('#8f9430'), HEAD, fine ? 10 : 5)
    s.ball([q * 0.0238, 0.3095, 0.2362], [0.0036, 0.0084, 0.0038], C('#060504'), HEAD, fine ? 8 : 4)
  }
  return s.geometry()
}

// weights for: sit, wash, sleep, loaf, stretch, stand, walk — naps through the middle of the day, about in the evening
const DAY = [2.5, 2, 4, 4, 1, 0.6, 2], LIVELY = [3, 2, 0.6, 1.8, 1, 1, 5], NIGHT = [2, 1, 4.5, 2.5, 0.5, 0.6, 1.6]
const COAT = ['tabby', 'calico', 'black', 'ginger', 'white'] as const
export function cat(): Species {
  const geo: [THREE.BufferGeometry, THREE.BufferGeometry] = [catGeometry(true), catGeometry(false)], mats = COAT.map((c) => furMaterial(c, 130))
  let next = 0
  return {
    frame: CAT, reach: 0.55, tall: 0.22, arm: 0.12, sight: 48, near: 9, ease: EASE, walk: 0.62, run: 3.6, turn: 3.5, stride: stride(0.66),
    who: (_, r) => ({ geo, mat: mats[next++ % 5], size: 0.95 + r() * 0.14 }),
    pose: (p, act, t, phase, look, seed) => prowl(p, act === 'alert' ? 'greet' : act, t, phase, look, seed, 0.66, 1),
    choice: [['sit', 6, 9], ['groom', 5, 6], ['sleep', 22, 30], ['loaf', 12, 14], ['stretch', 2.4, 0.1], ['stand', 2, 2], ['walk', 0, 0]],
    day: (h) => (h > 21 || h < 5 ? NIGHT : h > 10 && h < 15.5 ? DAY : LIVELY),
    idle: 'sit', low: ['sleep', 'loaf'], wary: [1.7, 0, 2], friendly: true,
    dispose: () => [...geo, ...mats].forEach((x) => x.dispose()),
  }
}
