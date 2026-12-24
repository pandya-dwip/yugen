// F. Village Caretaker — grandmother of the hamlet: lavender kimono with blossom dye, dusty-pink obi tied in a
// drum bow, cream work apron, sleeves held back by a tasuki cord, silver bun, and a full harvest basket.
import { addArm, addFoot, addHead, addLeg, addNeck, addShoe, hairCap, hairline, Head, headLock } from './anatomy'
import { addSleeve, bodyProf, kimonoTop, knot, robe, sash } from './garments'
import { ball, band, crease, disc, drape, J, lock, mix, ringG, rng, rope, skirtSkin, sweep, torsoSkin, tube, type Geo, type MatKey, type V3 } from './kit'
import { PAT } from './materials'
import { orient, reach, type CharacterDef } from './rig'

const SKIN = '#ddb092', SHADE = '#ae7a5e', LAV = '#8f7fa6', PLUM = '#6d5c85', PINK = '#c98d97', ROSE = '#a9626f', CREAM = '#efe6d2', EARTH = '#7a5a40', SILVER = '#c3c0bd'
const HOLD: V3 = [-0.028, -0.07, 0.004]

export const caretaker: CharacterDef = {
  id: 'caretaker',
  phaseOffset: 4.1,
  scale: 0.9,
  stoop: 0.17,
  stride: 0.7,
  legSwing: 0.68,
  armSwing: 0.7,
  build(m) {
    const pr = bodyProf({ chest: 0.92, waist: 0.97, hip: 1.07, shoulder: 0.88, bust: 0.014, belly: 0.008 })
    const h = new Head({
      skin: SKIN, shade: SHADE, lip: '#bd6f69', blush: '#e08a84', blushAmt: 0.4, brow: '#a8a4a1', iris: '#46352b', age: 0.46,
      jaw: 0.99, cheek: 1.07, width: 0.98, length: 0.965, chin: 0.72, noseL: 0.78, noseW: 0.92, eyeUp: 0.88, eyeLo: 0.5, eyeTilt: -0.02, lash: 0.95,
      browY: 0.14, browW: 0.0052, browTilt: -0.12, browArch: 0.0062, browLen: 0.036, mouthW: 0.0205, smile: 1.5, lipFull: 1.05, bumps: [[0.041, 0.077, 0.017, 0.015, 0.0045], [0.043, 0.055, 0.016, 0.014, 0.003]],
    })
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.82)
    // soft waves drawn back into a bun, held by a lacquer comb and blossom pin
    hairCap(m, h, { col: SILVER, hi: '#eceae7', line: hairline([[0, 0.182], [0.35, 0.176], [0.75, 0.158], [1.1, 0.134], [1.4, 0.112], [1.75, 0.094], [2.2, 0.052], [Math.PI, 0.036]]), th: 0.0165, n: 22, ridge: 0.0026, edge: 0.006, flow: 0.5 })
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.add('hair', headLock(h, [s * (0.12 + i * 0.12), 0.187 - i * 0.004], [s * (1.45 + i * 0.12), 0.128 + i * 0.012], 0.026, 0.011, { off: 0.0135, lift: 0.006, tip: 0.35, root: 0.4, steps: 6 }), 'head', i % 2 ? '#d8d5d2' : '#b5b1ae')
    const B: V3 = [0, J.chin + 0.186, -0.118]
    m.add('hair', ball(B, [0.043, 0.04, 0.036], 14), 'head', '#bdbab6')
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); m.add('hair', lock([[B[0] + c * 0.03, B[1] + s * 0.028, B[2] + 0.022], [B[0] + c * 0.045 - s * 0.012, B[1] + s * 0.042 + c * 0.012, B[2] - 0.002], [B[0] + c * 0.028 - s * 0.026, B[1] + s * 0.026 + c * 0.026, B[2] - 0.031], [B[0] - s * 0.016, B[1] + c * 0.016, B[2] - 0.04]], [c, s, -0.4], 0.027, 0.012, 0.3, 0.7), 'head', i % 2 ? '#dbd8d5' : SILVER) }
    m.add('cloth', ringG([0, B[1] - 0.004, B[2] + 0.024], 0.034, 0.0075, [0.18, 0, 0]), 'head', PINK)
    m.add('wood', sweep([{ p: [0, B[1] + 0.056, -0.062], a: 0.03, b: 0.004, n: 3 }, { p: [0, B[1] + 0.03, -0.07], a: 0.036, b: 0.004, n: 3 }], { seg: 10, sub: 2, caps: 3, thick: 0 }), 'head', '#6b2f27')
    m.add('wood', tube([[0.066, B[1] + 0.024, B[2] + 0.004], [-0.052, B[1] - 0.012, B[2] - 0.004]], [0.0032, 0.002], { seg: 6 }), 'head', '#6b2f27')
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; m.add('silk', ball([0.071, B[1] + 0.026 + Math.sin(a) * 0.0095, B[2] + 0.005 + Math.cos(a) * 0.0095], [0.0035, 0.0078, 0.0078], 7), 'head', '#f0b9c2') }
    m.add('metal', ball([0.075, B[1] + 0.026, B[2] + 0.005], 0.0045, 7), 'head', '#d8b25a')

    // legs are complete beneath the robe
    let lift = 0
    for (const s of [-1, 1]) {
      addLeg(m, s, SKIN, SHADE, 0.9)
      addFoot(m, s, 'tabi', '#f4efe4', SHADE, 0.92)
      lift = addShoe(m, s, 'zori', { sole: '#5a3a2c', bed: '#c8a565', strap: ROSE })
    }
    // under-robe hem, then the kimono wrapped left over right
    m.add('cloth', robe(pr, { y1: 0.095, flare: 0.006, off: 0.004, overlap: 0.45, depth: 0.9, fold: drape(0.006, 5, 9, 0.2, 0.05), seg: 40 }), skirtSkin(), CREAM, { ao: [0.8, 1] })
    m.add('cloth', robe(pr, { y1: 0.13, flare: 0.022, off: 0.014, overlap: 0.62, depth: 0.95, fold: drape(0.008, 5, 11, 0.8, 0.05) }), skirtSkin(), LAV, { pat: [PAT.blossom, '#cdbfd8'], lin: PINK, ao: [0.8, 1.03], face: (_u, v) => (v > 0.95 ? PLUM : undefined) })
    kimonoTop(m, pr, { col: LAV, pat: [PAT.blossom, '#cdbfd8'], collars: [{ col: CREAM, w: 0.032 }, { col: PINK, w: 0.03 }, { col: PLUM, w: 0.044 }], x0: 0.047, end: [-0.1, 1.06] })
    // obi + drum knot at the back, cord with a small clasp
    sash(m, pr, 1.075, 0.15, 0.016, [PINK, '#d39aa3', PINK], { mat: 'silk', pat: [PAT.lattice, '#e9c5ca'], tilt: 0.008 })
    m.add('silk', rope(Array.from({ length: 17 }, (_, i) => pr.pt((i / 16) * Math.PI * 2, 1.078, 0.031).p), 0.005, { sub: 3, loop: true }), torsoSkin, CREAM)
    m.add('metal', disc(0.0115, 0.006, pr.pt(0, 1.078, 0.036).p, [Math.PI / 2, 0, 0]), torsoSkin, '#c9a65a')
    m.add('silk', sweep([{ p: [0, 1.165, -0.145], a: 0.078, b: 0.026, n: 3.4 }, { p: [0, 1.13, -0.158], a: 0.09, b: 0.038, n: 3.4 }, { p: [0, 1.05, -0.162], a: 0.09, b: 0.04, n: 3.4 }, { p: [0, 1.0, -0.152], a: 0.08, b: 0.028, n: 3.4 }], { seg: 20, sub: 3, caps: 3, fold: (p, v) => 0.0022 * Math.sin(v * 16 + p) }), torsoSkin, '#d39aa3', { pat: [PAT.lattice, '#efd2d6'], ao: [0.8, 1.06] })
    for (const s of [-1, 1]) m.add('silk', band([[0.02, 1.0], [0.032, 0.95], [0.04, 0.9]].map(([x, y]) => ({ p: [s * x, y, -0.166] as V3, n: [0, 0.1, -1] as V3 })), [0.05, 0.056, 0.06], 0.006), 'pelvis', PINK, { pat: [PAT.lattice, '#efd2d6'] })

    // apron: gathered at a waistband, bound edges, pocket with trowel and shears
    m.bone('apron', 'pelvis', [0, 1.0, 0.13])
    const aprS = (x: number, y: number, z: number): [string, number][] => skirtSkin(0.96)(x, y, z)
    m.add('cloth', sweep([1.012, 0.94, 0.84, 0.7, 0.56, 0.44].map((y, i) => { const [, a, b, , cz] = pr.row(Math.max(0.86, y)); return { p: [0, y, cz] as V3, a: a + 0.032 + i * 0.004, b: b + 0.032 + i * 0.006, n: 2.3 } }), { seg: 26, sub: 2, arc: [-1.0, 1.0], thick: 0.005, fold: (p, v) => 0.0055 * mix(0.6, 1, v) * Math.sin(p * 15 + 0.6) }), aprS, CREAM, { lin: '#cdbf9f', ao: [0.82, 1.03], pat: [PAT.sashiko, '#d9c9a6'], face: (u, v) => (u < 0.04 || u > 0.96 || v > 0.95 ? EARTH : undefined) })
    m.add('cloth', pr.hoop(1.0, 0.036, 0.034, 0.008), torsoSkin, EARTH)
    knot(m, pr.pt(Math.PI - 0.55, 1.0, 0.038), 0.85, EARTH, torsoSkin, { tails: [0.12, 0.15], spread: 0.15 })
    const Pk = (x: number, y: number, z: number): V3 => [-0.066 + x, 0.83 + y, 0.166 + z], rotP: V3 = [0, -0.36, 0]
    m.add('cloth', sweep([{ p: [0, 0.055, 0], a: 0.05, b: 0.013, n: 4 }, { p: [0, 0, 0.002], a: 0.053, b: 0.016, n: 4 }, { p: [0, -0.055, 0], a: 0.048, b: 0.008, n: 4 }], { seg: 16, sub: 2, caps: 2 }).at(Pk(0, 0, 0), rotP), aprS, '#dccaa4', { face: (_u, v) => (v < 0.13 ? ROSE : undefined) })
    const tool = (mat: MatKey, g: Geo, x: number, rz: number, c: string) => m.add(mat, g.at([0, 0, 0], [0, 0, rz]).at(Pk(x, 0.05, 0.004), rotP), aprS, c)
    tool('wood', tube([[0, 0.0, 0], [0, 0.03, 0], [0, 0.075, 0], [0, 0.088, 0]], [0.0075, 0.0095, 0.0088, 0.005], { seg: 9, sub: 3 }), 0.018, -0.14, '#9a6a3c')
    tool('metal', disc(0.0098, 0.012, [0, 0.004, 0]), 0.018, -0.14, '#8b8d8c')
    for (const q of [-1, 1]) tool('metal', ringG([q * 0.0125, 0.04, 0], 0.012, 0.0032, [0, 0, 0], Math.PI * 2, [0.8, 1.35, 1]), -0.022, 0.12, '#5d6062')
    tool('metal', tube([[0, 0, 0], [0, 0.028, 0]], 0.006, { seg: 6 }), -0.022, 0.12, '#5d6062')

    // tasuki cord crossing the back and gathering the sleeves
    for (const s of [-1, 1]) {
      const path: V3[] = [pr.x(-s * 0.1, 1.17, 0.012, true).p, pr.x(0, 1.29, 0.013, true).p, pr.x(s * 0.09, 1.4, 0.014, true).p, [s * 0.128, 1.442, -0.01], pr.x(s * 0.128, 1.37, 0.014).p, pr.x(s * 0.134, 1.27, 0.012).p, pr.pt(s * 1.5, 1.2, 0.012).p, pr.x(s * 0.1, 1.17, 0.012, true).p]
      m.add('cloth', rope(path, 0.0072, { sub: 7 }), torsoSkin, ROSE)
    }
    knot(m, pr.x(0, 1.29, 0.02, true), 0.8, ROSE, torsoSkin, { tails: [0.07, 0.09] })

    const r = rng(21)
    for (const s of [-1, 1]) {
      addSleeve(m, s, { off: [[1.44, 0.004], [1.3, 0.013], [1.1, 0.026], [1.02, 0.028]], y1: 1.02, bag: [[1.2, 0], [1.02, 0.045]], fold: crease(0.0035, 5, s + 2), foldAmp: 0.005 }, 'cloth', LAV, { pat: [PAT.blossom, '#cdbfd8'], lin: PINK, face: (_u, v) => (v > 0.93 ? PLUM : undefined) })
      addSleeve(m, s, { off: [[1.2, 0.006], [1.05, 0.014], [0.97, 0.016]], y1: 0.975, y0: 1.18 }, 'cloth', CREAM, { lin: '#d8caa8' })
      addArm(m, s, SKIN, SHADE, s > 0 ? 'grip' : 'relaxed', 0.84)
    }

    // harvest basket hanging from the left hand: woven wall, foot, rim and arched handle
    m.bone('basket', 'haL', [J.shX + HOLD[0], J.wrY + HOLD[1], HOLD[2]])
    const O: V3 = [J.shX + HOLD[0], J.wrY + HOLD[1] - 0.235, HOLD[2]], at = (x: number, y: number, z: number): V3 => [O[0] + x, O[1] + y, O[2] + z]
    m.add('straw', sweep([[0.05, 0.142, 0.102], [0.0, 0.134, 0.096], [-0.06, 0.112, 0.08], [-0.082, 0.098, 0.068]].map(([y, a, b]) => ({ p: at(0, y, 0), a, b, n: 2.3 })), { seg: 40, sub: 5, thick: 0.006, caps: 2, fold: (p, v) => 0.0042 * Math.sign(Math.sin(p * 20)) * Math.sin(v * Math.PI * 15), foldAmp: 0.0055 }), 'basket', '#b98f4e', { lin: '#8d6a36', ao: [0.72, 1.06] })
    const loopAt = (y: number, a: number, b: number): V3[] => Array.from({ length: 17 }, (_, i) => { const q = (i / 16) * Math.PI * 2; return at(Math.sin(q) * a, y, Math.cos(q) * b) })
    m.add('straw', rope(loopAt(0.054, 0.142, 0.102), 0.0085, { sub: 3, loop: true }), 'basket', '#8f6a34')
    m.add('straw', rope(loopAt(-0.08, 0.099, 0.069), 0.0075, { sub: 3, loop: true }), 'basket', '#8f6a34')
    m.add('straw', rope([at(-0.138, 0.045, 0), at(-0.128, 0.13, 0), at(-0.075, 0.215, 0), at(0, 0.238, 0), at(0.075, 0.215, 0), at(0.128, 0.13, 0), at(0.138, 0.045, 0)], 0.0088, { sub: 7 }), 'basket', '#a27a3e')
    // contents: daikon, leafy greens, persimmons and cut flowers
    m.add('wood', ball(at(0, 0.02, 0), [0.125, 0.02, 0.088], 12), 'basket', '#4d3a24')
    for (const [x, z, a, L] of [[-0.05, 0.02, 0.95, 0.15], [-0.03, -0.035, 1.1, 0.13]] as const) {
      const dx = Math.sin(a), dy = Math.cos(a), P = (t: number): V3 => at(x + dx * t * L - 0.04, 0.055 + dy * t * L * 0.45, z)
      m.add('skin', tube([P(0), P(0.2), P(0.7), P(1), P(1.05)], [0.004, 0.014, 0.0205, 0.018, 0.008], { seg: 10, sub: 3 }), 'basket', '#f4f1e6')
    }
    for (let i = 0; i < 20; i++) { const q = r() * 6.28, R = 0.03 + r() * 0.055, x = 0.052 + Math.cos(q) * R * 0.75, z = Math.sin(q) * R; m.add('cloth', lock([at(x * 0.8, 0.03, z * 0.8), at(x, 0.075 + r() * 0.02, z), at(x * 1.18 + Math.cos(q) * 0.02, 0.1 + r() * 0.025, z * 1.3), at(x * 1.25 + Math.cos(q) * 0.05, 0.085 + r() * 0.02, z * 1.6)], [Math.cos(q) * 0.6, 1, Math.sin(q) * 0.6], 0.038, 0.004, 0.2, 0.35, { sub: 2 }), 'basket', ['#5f8f45', '#79a854', '#4a7638'][i % 3]) }
    for (const [x, z] of [[-0.085, 0.045], [-0.045, 0.06], [-0.082, -0.03]]) { m.add('leather', ball(at(x, 0.06, z), [0.0245, 0.021, 0.0245], 11), 'basket', '#dd7a30'); m.add('cloth', disc(0.0095, 0.004, at(x, 0.081, z), [0, 0, 0], 5), 'basket', '#5c6b34') }
    for (let i = 0; i < 4; i++) {
      const e = at(-0.02 + i * 0.026, 0.135 + (i % 2) * 0.022, -0.055 - (i % 2) * 0.016)
      m.add('cloth', tube([at(0, 0.04, -0.035), e], 0.0024, { seg: 5 }), 'basket', '#5f8f45')
      for (let k = 0; k < 6; k++) { const q = (k / 6) * 6.283; m.add('silk', ball([e[0] + Math.cos(q) * 0.0125, e[1] + 0.003, e[2] + Math.sin(q) * 0.0125], [0.0105, 0.0035, 0.0068], 6, [0, -q, 0]), 'basket', i % 2 ? '#e79bb0' : '#f3ead9') }
      m.add('cloth', ball([e[0], e[1] + 0.004, e[2]], 0.0062, 7), 'basket', '#d9a63a')
    }
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.35)
    // every little while she looks down and sorts through the basket
    const g = Math.max(0, Math.sin(t * 0.36)) ** 2, pick = Math.sin(t * 2.1) * g
    b.chest.rotation.x += br * 0.012 + g * 0.05
    b.chest.rotation.y = g * 0.12
    b.head.rotation.x += g * 0.3 - (1 - g) * 0.02
    b.head.rotation.y = g * 0.32 + (1 - g) * Math.sin(t * 0.31) * 0.25
    b.head.rotation.z = Math.sin(t * 0.5) * 0.03
    reach(p, 'L', { to: [0.19, 1.115 + br * 0.003, 0.2], pole: [0.9, -1, -0.5], fingers: [-0.15, 0.15, 1], thumb: [-1, 0, -0.1] })
    reach(p, 'R', { to: [mix(-0.1, 0.045, g), mix(1.03, 1.035, g) + pick * 0.022, mix(0.185, 0.29, g)], pole: [-0.9, -1, -0.2], fingers: [mix(1, 0.75, g), mix(-0.25, -0.8, g), mix(0.35, 0.3, g)], thumb: [mix(0, 0.3, g), 1, 0.4] })
  },
  move(p) {
    reach(p, 'L', { to: [0.215, 1.12, 0.19 + p.sn * 0.012], pole: [0.9, -1, -0.5], fingers: [-0.15, 0.15, 1], thumb: [-1, 0, -0.1] })
  },
  props(p) {
    const e = p.b.basket
    e.position.set(...HOLD)
    orient(p, 'basket', [Math.sin(p.t * 1.6) * 0.025, 1, 0.05 * p.sn * Math.min(1, p.speed)], [0.25, 0, 1])
  },
}
