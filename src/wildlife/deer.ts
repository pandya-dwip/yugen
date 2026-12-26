// Sika deer 鹿: chestnut summer coat with rows of white spots, dark line down the back, white rump; stags carry antlers.
import * as THREE from 'three'
import { injectFog } from '../env/heightFog'
import type { Species } from './herd'
import { BODY, CHEST, CHP, CHY, EAR, EARL, EARR, FOOT, HDP, HDY, HEAD, leg, NAPE, NECK, NKP, NPP, PITCH, Skin, TAIL, TLP, TLY, Y, Z, gait, type Frame, type Pose, type Ring, type V3 } from './beast'

const DEER: Frame = {
  chest: [0, 0.8, 0.12], neck: [0, 0.82, 0.36], nape: [0, 0.97, 0.5], head: [0, 1.135, 0.6], ear: [0.045, 1.2, 0.595], tail: [0, 0.83, -0.57],
  fore: [[0.1, 0.72, 0.33], [0.1, 0.55, 0.25], [0.092, 0.31, 0.3], [0.092, 0, 0.32]],
  hind: [[0.1, 0.74, -0.37], [0.11, 0.55, -0.25], [0.092, 0.365, -0.465], [0.092, 0, -0.41]],
}
const C = (h: string) => new THREE.Color(h)

function deerGeometry(stag: boolean, fine: boolean) {
  const s = new Skin(), seg = fine ? 14 : 7, sub = fine ? 3 : 1, small = fine ? 8 : 5
  const back = C('#4f3019'), coat = C('#8a5631'), pale = C('#c9ab86'), cream = C('#e9dfcc'), leggy = C('#8f6843'), dark = C('#1d1512'), grey = C('#7d5d43')
  const ring = (y: number, z: number, r: [number, number, number], c: [THREE.Color, THREE.Color, THREE.Color], b: [number, number, number], m = 0, x = 0): Ring => ({ p: [x, y, z], r, c, b, m })
  const fur: [THREE.Color, THREE.Color, THREE.Color] = [back, coat, pale], rump: typeof fur = [cream, cream, cream]
  s.loft([
    ring(0.79, -0.6, [0.03, 0.03, 0.04], rump, [BODY, CHEST, 0]),
    ring(0.79, -0.565, [0.1, 0.085, 0.13], rump, [BODY, CHEST, 0]),
    ring(0.79, -0.48, [0.145, 0.11, 0.18], fur, [BODY, CHEST, 0], 0.7),
    ring(0.79, -0.28, [0.16, 0.115, 0.16], fur, [BODY, CHEST, 0], 1),
    ring(0.785, -0.04, [0.178, 0.12, 0.185], fur, [BODY, CHEST, 0.25], 1),
    ring(0.785, 0.18, [0.172, 0.13, 0.205], fur, [BODY, CHEST, 0.75], 1),
    ring(0.785, 0.35, [0.142, 0.125, 0.18], fur, [BODY, CHEST, 1], 0.5),
    ring(0.79, 0.46, [0.09, 0.09, 0.13], fur, [BODY, CHEST, 1]),
    ring(0.79, 0.5, [0.03, 0.03, 0.05], fur, [BODY, CHEST, 1]),
  ], seg, sub)
  const nape: typeof fur = [coat.clone().lerp(back, 0.35), coat, coat], throat: typeof fur = [coat, coat, pale]
  s.loft([
    ring(0.745, 0.2, [0.125, 0.13, 0.14], nape, [CHEST, NECK, 0]),
    ring(0.815, 0.335, [0.118, 0.135, 0.15], nape, [CHEST, NECK, 0.35]),
    ring(0.905, 0.435, [0.09, 0.1, 0.108], [back, coat, coat], [NECK, NAPE, 0.1]),
    ring(1, 0.51, [0.071, 0.077, 0.078], [back, coat, pale], [NECK, NAPE, 0.75]),
    ring(1.085, 0.56, [0.06, 0.062, 0.062], throat, [NAPE, HEAD, 0.25]),
    ring(1.14, 0.59, [0.045, 0.042, 0.04], throat, [NAPE, HEAD, 0.9]),
  ], Math.max(8, seg - 2), sub)
  const face: typeof fur = [grey, coat, cream], muzzle: typeof fur = [grey, grey, pale], nose: typeof fur = [dark, dark, grey]
  const H: [number, number, number] = [HEAD, HEAD, 0]
  s.loft([
    ring(1.150, 0.555, [0.028, 0.025, 0.03], face, H),
    ring(1.163, 0.595, [0.055, 0.048, 0.06], face, H),
    ring(1.158, 0.660, [0.062, 0.05, 0.068], face, H),
    ring(1.136, 0.725, [0.047, 0.042, 0.058], face, H),
    ring(1.105, 0.800, [0.034, 0.032, 0.041], muzzle, H),
    ring(1.080, 0.858, [0.03, 0.028, 0.031], nose, H),
    ring(1.072, 0.882, [0.024, 0.022, 0.022], [dark, dark, dark], H),
    ring(1.066, 0.895, [0.008, 0.008, 0.008], [dark, dark, dark], H),
  ], small + 4, sub)
  s.loft([
    ring(0.845, -0.575, [0.03, 0.022, 0.02], [back, cream, cream], [BODY, TAIL, 0.4]),
    ring(0.79, -0.615, [0.036, 0.022, 0.02], [back, cream, cream], [BODY, TAIL, 1]),
    ring(0.71, -0.635, [0.026, 0.018, 0.016], [back, cream, cream], [BODY, TAIL, 1]),
    ring(0.665, -0.64, [0.006, 0.006, 0.006], [cream, cream, cream], [BODY, TAIL, 1]),
  ], small, sub)
  for (const side of [1, -1]) {
    const l = side > 0 ? 0 : 1, k = l + 2, limb: typeof fur = [coat, coat, coat], shank: typeof fur = [leggy, leggy, pale], hoof: typeof fur = [dark, dark, dark]
    const f = (i: 0 | 1 | 2, w: number, body = false): [number, number, number] => (body ? [BODY, leg(l, 0), w] : i === 2 ? [leg(l, 1), leg(l, 2), w] : [leg(l, 0), leg(l, 1), w])
    const h = (i: 0 | 1 | 2, w: number, body = false): [number, number, number] => (body ? [BODY, leg(k, 0), w] : i === 2 ? [leg(k, 1), leg(k, 2), w] : [leg(k, 0), leg(k, 1), w])
    s.loft([
      ring(0.8, 0.31, [0.04, 0.07, 0.07], limb, f(0, 0.4, true), 0.3, side * 0.09),
      ring(0.68, 0.3, [0.052, 0.085, 0.08], limb, f(0, 1, true), 0, side * 0.1),
      ring(0.56, 0.265, [0.042, 0.052, 0.055], [coat, coat, pale], f(1, 0.4), 0, side * 0.1),
      ring(0.44, 0.275, [0.028, 0.03, 0.034], shank, f(1, 1), 0, side * 0.096),
      ring(0.315, 0.3, [0.025, 0.024, 0.028], shank, f(2, 0.5), 0, side * 0.092),
      ring(0.2, 0.302, [0.0165, 0.018, 0.017], shank, f(2, 1), 0, side * 0.092),
      ring(0.09, 0.305, [0.0175, 0.02, 0.018], shank, f(2, 1), 0, side * 0.092),
      ring(0.045, 0.318, [0.022, 0.026, 0.026], hoof, f(2, 1), 0, side * 0.092),
      ring(0, 0.33, [0.026, 0.034, 0.036], hoof, f(2, 1), 0, side * 0.092),
    ], small, sub)
    s.loft([
      ring(0.83, -0.37, [0.05, 0.1, 0.09], limb, h(0, 0.3, true), 0.6, side * 0.085),
      ring(0.7, -0.35, [0.07, 0.135, 0.125], limb, h(0, 0.9, true), 0.4, side * 0.095),
      ring(0.56, -0.315, [0.052, 0.085, 0.085], [coat, coat, pale], h(1, 0.45), 0, side * 0.102),
      ring(0.45, -0.395, [0.031, 0.044, 0.04], shank, h(1, 1), 0, side * 0.096),
      ring(0.37, -0.462, [0.024, 0.032, 0.03], shank, h(2, 0.5), 0, side * 0.092),
      ring(0.23, -0.447, [0.0175, 0.02, 0.02], shank, h(2, 1), 0, side * 0.092),
      ring(0.09, -0.427, [0.0185, 0.02, 0.02], shank, h(2, 1), 0, side * 0.092),
      ring(0.045, -0.414, [0.022, 0.026, 0.026], hoof, h(2, 1), 0, side * 0.092),
      ring(0, -0.4, [0.026, 0.034, 0.036], hoof, h(2, 1), 0, side * 0.092),
    ], small, sub)
    // ears: broad leaves held out to the side, pale inside
    const e = side > 0 ? EARL : EARR, eb: [number, number, number] = [HEAD, e, 1], ec: typeof fur = [grey, grey, cream]
    const E = (x: number, y: number, z: number, w: number): Ring => ({ p: [side * x, y, z], r: [w, 0.008, 0.008], c: ec, b: eb })
    s.loft([E(0.035, 1.188, 0.602, 0.014), E(0.07, 1.230, 0.580, 0.03), E(0.115, 1.275, 0.560, 0.032), E(0.155, 1.315, 0.545, 0.004)], small, sub)
    s.ball([side * 0.0535, 1.166, 0.678], [0.011, 0.0155, 0.0175], C('#0b0807'), HEAD, fine ? 10 : 5)
    if (stag) {
      const bone = C('#a08a6b'), tip = C('#e6dcc6')
      const tube = (pts: V3[], r0: number) => s.loft(pts.map((p, i) => { const r = r0 * (1 - (i / (pts.length - 1)) * 0.85), c = i < pts.length - 1 ? bone : tip; return { p: [p[0] * side, p[1], p[2]] as V3, r: [r, r, r] as V3, c: [c, c, c] as typeof fur, b: H } }), fine ? 6 : 4, sub)
      tube([[0.028, 1.190, 0.630], [0.06, 1.280, 0.590], [0.13, 1.390, 0.540], [0.17, 1.510, 0.540], [0.15, 1.630, 0.590]], 0.0165)
      tube([[0.05, 1.250, 0.605], [0.066, 1.300, 0.670], [0.07, 1.370, 0.715]], 0.0115)
      tube([[0.135, 1.400, 0.540], [0.17, 1.450, 0.600], [0.18, 1.520, 0.635]], 0.0105)
      tube([[0.17, 1.510, 0.540], [0.205, 1.570, 0.515], [0.215, 1.640, 0.510]], 0.0095)
    }
  }
  return s.geometry()
}

/** short coat with a grain, and the sika's rows of white spots, painted on the resting shape so they move with the skin */
function deerMaterial(tint: string, spots: number) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, color: tint })
  const u = { value: spots }
  m.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uSpots = u
    s.vertexShader = 'attribute float mark;\nvarying float vMark;\nvarying vec3 vRest;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = mark; vRest = position;')
    s.fragmentShader = `uniform float uSpots;\nvarying float vMark;\nvarying vec3 vRest;
      float bh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float bn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(bh(i), bh(i+vec2(1,0)), f.x), mix(bh(i+vec2(0,1)), bh(i+vec2(1,1)), f.x), f.y); }\n` +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float side = vRest.x > 0.0 ? 3.0 : 9.0;
        vec2 fp = vec2(vRest.z + vRest.y * 0.35, vRest.y);
        diffuseColor.rgb *= 0.84 + 0.2 * bn(fp * vec2(60.0, 190.0) + side) + 0.14 * bn(fp * 14.0 + side);
        if (vMark > 0.05) {
          // loose rows along the flank, none on the belly
          vec2 g = vec2(vRest.z * 13.0, vRest.y * 17.0 + sin(vRest.z * 5.0) * 0.35), c = floor(g);
          vec2 o = fract(g) - 0.5 - (vec2(bh(c + side), bh(c + side + 4.7)) - 0.5) * 0.55;
          float r = 0.11 + 0.1 * bh(c + 8.3);
          float sp = smoothstep(r + 0.09, r - 0.03, length(o * vec2(0.8, 1.0))) * step(0.22, bh(c + 2.9 + side));
          sp *= smoothstep(0.64, 0.72, vRest.y) * smoothstep(0.012, 0.035, abs(vRest.x)) * min(1.0, vMark * 1.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.72, 0.58), sp * uSpots);
        }`)
  }
  m.customProgramCacheKey = () => 'deer'
  return m
}

// ---------- poses ----------
type Act = 'stand' | 'graze' | 'look' | 'alert' | 'rest' | 'walk' | 'run'
/** seconds taken to ease into each act */
const EASE: Record<Act, number> = { stand: 0.6, graze: 1, look: 0.7, alert: 0.22, rest: 1.7, walk: 0.45, run: 0.22 }
const WALK = 0.75, RUN = 6
const WALK_REACH = 0.19, WALK_DUTY = 0.64, RUN_REACH = 0.4, RUN_DUTY = 0.34
/** strides per metre, so that planted feet stay planted */
const STRIDE = { walk: WALK_DUTY / (2 * WALK_REACH), run: RUN_DUTY / (2 * RUN_REACH) }

/** fills `p`; t = own clock, phase = strides taken, look = yaw toward whatever has its attention */
function deerPose(p: Pose, act: string, t: number, phase: number, look: number, seed: number) {
  p.fill(0)
  const flick = Math.max(0, Math.sin(t * 1.7 + seed * 9) - 0.93) * 14, breath = Math.sin(t * 1.9 + seed)
  p[Y] = breath * 0.003
  p[EAR] = flick * 0.3 * Math.sin(t * 24)
  p[TLY] = Math.max(0, Math.sin(t * 0.9 + seed * 5) - 0.8) * 3 * Math.sin(t * 17)
  const turn = (a: number) => { p[NKP + 1] = a * 0.42; p[HDY] = a * 0.35; p[CHY] = a * 0.06 }
  if (act === 'stand' || act === 'look') {
    const s = Math.sin(t * 0.33 + seed * 3)
    turn(act === 'look' ? Math.sign(s) * Math.min(1, Math.abs(s) * 2.2) * 1.1 : s * 0.25)
    p[NKP] = act === 'look' ? -0.08 : 0.22
    p[HDP] = act === 'look' ? 0.02 : -0.05
    p[FOOT + 6] = 0.05; p[FOOT + 9] = -0.06; p[FOOT] = 0.03
  } else if (act === 'graze') {
    const chew = Math.sin(t * 5.2), sweep = Math.sin(t * 0.55 + seed * 4)
    p[PITCH] = 0.13; p[Y] -= 0.05; p[CHP] = 0.26; p[NKP] = 1.12 + 0.03 * sweep; p[NPP] = 0.72; p[HDP] = -0.35 + chew * 0.035
    p[NKP + 1] = sweep * 0.22; p[HDY] = sweep * 0.12
    p[FOOT] = 0.13; p[FOOT + 3] = -0.07; p[FOOT + 6] = -0.05; p[FOOT + 9] = 0.06
  } else if (act === 'alert') {
    turn(look)
    p[NKP] = -0.2; p[NPP] = -0.06; p[HDP] = 0.16; p[EAR] = -0.25; p[TLP] = 1.5
    p[FOOT] = 0.05
  } else if (act === 'rest') {
    const s = Math.sin(t * 0.21 + seed * 7)
    p[Y] = -0.5 + breath * 0.006; p[PITCH] = -0.03
    turn(s * 0.5)
    p[NKP] = 0.12 + Math.max(0, s) * 0.2; p[HDP] = Math.sin(t * 4) * 0.02
    for (let l = 0; l < 4; l++) { const q = FOOT + l * 3, fore = l < 2; p[q] = fore ? -0.16 + l * 0.05 : 0.4 - (l - 2) * 0.08; p[q + 1] = 0.045; p[q + 2] = fore ? 1.5 : -1.42 }
  } else if (act === 'walk') {
    const a = phase * Math.PI * 2
    gait(p, phase, [0.25, 0.75, 0, 0.5], WALK_DUTY, WALK_REACH, 0.075, [0.75, 0.4])
    p[Y] += Math.sin(a * 2) * 0.008 - 0.012
    p[NKP] = 0.24 + Math.sin(a * 2 + 0.6) * 0.045; p[HDP] = -0.08 - Math.sin(a * 2 + 0.6) * 0.03; p[CHY] = Math.sin(a) * 0.03
  } else {
    // a bounding gallop: the hind pair drives, the fore pair catches, the back flexes between
    const a = phase * Math.PI * 2
    gait(p, phase, [0.46, 0.38, 0, 0.09], RUN_DUTY, RUN_REACH, 0.2, [1.25, 0.8])
    p[Y] += 0.03 + Math.sin(a - 0.6) * 0.07; p[PITCH] = Math.sin(a + 0.9) * 0.13
    p[CHP] = -Math.sin(a + 0.9) * 0.08; p[NKP] = 0.3 - Math.sin(a + 0.9) * 0.14; p[HDP] = -0.16
    p[TLP] = 2.1; p[EAR] = 0.35; p[Z] = 0
  }
}

/** weights for: graze, look, stand, walk, rest */
const DAWN = [6, 2, 1, 5, 0.6], NOON = [3, 1.5, 1.5, 2, 4], NIGHT = [1, 1, 1, 0.8, 8]
/** shapes and coats shared by every herd: a stag leads, the third is a fawn */
export function deer(): Species {
  const two = (stag: boolean): [THREE.BufferGeometry, THREE.BufferGeometry] => [deerGeometry(stag, true), deerGeometry(stag, false)]
  const stag = two(true), hind = two(false), mats = [deerMaterial('#d8c4b6', 0.7), deerMaterial('#ffffff', 0.9), deerMaterial('#ffe9d6', 1)]
  return {
    frame: DEER, reach: 1.25, tall: 0.7, arm: 0.4, sight: 95, near: 11, pose: deerPose, ease: EASE, walk: WALK, run: RUN, turn: 2.4, stride: STRIDE,
    who: (i, r) => (i === 0 ? { geo: stag, mat: mats[0], size: 1.08 } : i === 2 ? { geo: hind, mat: mats[2], size: 0.62 } : { geo: hind, mat: mats[1], size: 0.9 + r() * 0.1 }),
    choice: [['graze', 9, 9], ['look', 3, 3], ['stand', 4, 5], ['walk', 0, 0], ['rest', 16, 18]],
    day: (h) => (h > 20.5 || h < 4.8 ? NIGHT : h > 10.5 && h < 15.5 ? NOON : DAWN),
    idle: 'graze', low: ['rest'], wary: [9, 3.6, 6.5],
    dispose: () => [...stag, ...hind, ...mats].forEach((x) => x.dispose()),
  }
}
