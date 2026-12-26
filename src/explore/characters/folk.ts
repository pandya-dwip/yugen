// The nine townsfolk: people met on the islands who are not playable. Each is its own design (face, build,
// hair, clothes, belongings, habits) assembled from the same anatomy, garment and material kit as the roster.
import * as THREE from 'three'
import { addArm, addFoot, addHead, addLeg, addNeck, addShoe, armRings, cheekLock, hairCap, hairline, Head, headLock, legHoop, legRings, trouser, type FaceO } from './anatomy'
import { addSleeve, beads, bodyProf, coat, crossStrap, curve, kimonoTop, knot, robe, sash, tail } from './garments'
import { armSkin, ball, band, block, crease, disc, drape, fromThree, J, legSkin, lock, mix, pleats, ringG, rng, rope, seatSkin, skirtSkin, sleeveSkin, smoothstep, sweep, torsoSkin, tube, type Geo, type MatKey, type Model, type Prof, type SP, type V3 } from './kit'
import { PAT } from './materials'
import { kneel, seiza } from './acts'
import { boneMatrix, orient, plant, reach, type CharacterDef, type Pose, type Reach } from './rig'

// ---------- Shared pieces ----------
type Q2 = [number, number][]
const LINE: Q2 = [[0, 0.188], [0.45, 0.18], [0.85, 0.158], [1.15, 0.13], [1.45, 0.112], [1.8, 0.098], [2.2, 0.05], [Math.PI, 0.03]]
/** centre of a closed fist */
const fist = (s: number): V3 => [s * (J.shX - 0.028), J.wrY - 0.07, 0.004]
/** A thing held in one hand, authored around the grip with +Y up. */
function held(m: Model, name: string, s: number) {
  const G = fist(s)
  m.bone(name, s > 0 ? 'haL' : 'haR', G)
  return (mat: MatKey, g: Geo, col: string, ao: [number, number] = [0.85, 1.08]) => m.add(mat, g.at(G), name, col, { ao })
}
export const seat = (m: Model, pr: Prof, col: string) => m.add('cloth', sweep(pr.rings([1.02, 0.96, 0.9], -0.015).concat([{ p: [0, 0.845, 0], a: 0.13, b: 0.07, b2: 0.085 }, { p: [0, 0.82, 0], a: 0.05, b: 0.03 }]), { seg: 24, sub: 1 }), seatSkin, col)
const hakama = (m: Model, s: number, col: string, lin: string, pat?: [number, string], hem?: string) =>
  m.add('cloth', trouser(s, [[0.985, -0.004], [0.9, 0], [0.7, 0.034], [0.4, 0.06], [0.1, 0.08]], 0.085, { fold: pleats(0.0085, 9, 0.35), foldAmp: 0.01, seg: 27 }), legSkin(s, 0.1), col, { lin, pat, ao: [0.82, 1.05], face: hem ? (_u, v) => (v > 0.96 ? hem : undefined) : undefined })
/** Cone hat, opening downward, rim at y = 0. */
const kasa = (R: number, H: number) => sweep([{ p: [0, H, 0], a: 0.004, b: 0.004 }, { p: [0, H * 0.86, 0], a: R * 0.2, b: R * 0.2 }, { p: [0, H * 0.42, 0], a: R * 0.63, b: R * 0.63 }, { p: [0, 0.012, 0], a: R, b: R }, { p: [0, 0, 0], a: R * 0.99, b: R * 0.99 }], { seg: 36, sub: 3, thick: 0.007, fold: (p, v) => 0.0016 * Math.sin(p * 18) + 0.0012 * Math.sin(v * 60), foldAmp: 0.004 })
/** Hat worn on the head with its chin cord. */
function wearKasa(m: Model, R: number, H: number, col: string, cord: string) {
  m.add('straw', kasa(R, H).at([0, J.chin + 0.168, -0.012], [-0.07, 0, 0]), 'head', col, { lin: '#8d6f3c', ao: [0.82, 1.1] })
  for (const s of [-1, 1]) m.add('silk', tube([[s * 0.09, J.chin + 0.19, 0], [s * 0.081, J.chin + 0.09, 0.012], [s * 0.045, J.chin + 0.006, 0.045], [0, J.chin - 0.012, 0.064]], 0.0032, { seg: 5, sub: 2 }), 'head', cord)
  knot(m, { p: [0, J.chin - 0.014, 0.062], n: [0, 0, 1] }, 0.45, cord, 'head', { mat: 'silk', tails: [0.09, 0.11], spread: 0.2 })
}
function headband(m: Model, h: Head, y: number, w: number, col: string, tails: [number, number], off = 0.0165) {
  const pts: SP[] = Array.from({ length: 17 }, (_, i) => { const a = -Math.PI + (i / 16) * Math.PI * 2; return { p: h.at(a, y - 0.01 * (1 - Math.cos(a)), off).toArray() as V3, n: h.out(a, 0.15) } })
  m.add('cloth', band(pts, w, 0.006, { sub: 2, caps: 0, loop: true }), 'head', col)
  knot(m, { p: h.at(Math.PI, y - 0.02, off).toArray() as V3, n: [0, 0, -1] }, 0.75, col, 'head', { tails, spread: 0.25 })
}
/** Hair falling down the back on two swinging bones. */
export function longHair(m: Model, L: number, col: string, hi: string, seed: number, half = 7) {
  m.bone('hair', 'head', [0, J.chin + 0.09, -0.09])
  m.bone('hair2', 'hair', [0, J.chin - 0.13, -0.115])
  const sk = (_x: number, y: number): [string, number][] => { const a = smoothstep(J.chin + 0.11, J.chin + 0.05, y), c = smoothstep(J.chin - 0.07, J.chin - 0.19, y); return [['head', 1 - a], ['hair', a * (1 - c)], ['hair2', a * c]] }
  const r = rng(seed)
  for (let i = -half; i <= half; i++) {
    const x = i * 0.0125, z = -0.092 + Math.abs(x) * 0.36, l = L - Math.abs(x) * 0.6 + r() * 0.02, w = Math.abs(i) % 2
    m.add('hair', lock([[x * 0.85, J.chin + 0.12, z + 0.002], [x, J.chin + 0.03, z - 0.012 - w * 0.004], [x * 1.12, J.chin - l * 0.35, z - 0.032 - w * 0.005], [x * 0.9, J.chin - l * 0.7, z - 0.034], [x * 0.66, J.chin - l, z - 0.024]], [x * 5, 0, -1], 0.028, 0.014, 0.12, 0.85, { sub: 3 }), sk, i % 3 ? col : hi, { ao: [0.88, 1.1] })
  }
}
const HAIR_SWING = [{ bone: 'hair', rest: 0.16, gain: 0.7, max: 0.75, wind: 0.035 }, { bone: 'hair2', rest: 0.02, gain: 0.3, max: 0.35, wind: 0.05, phase: 1.4 }]
export function moustache(m: Model, h: Head, col: string, L = 1) {
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) m.add('hair', lock([h.front(s * 0.003, 0.0655 - k * 0.003, 0.003), h.front(s * 0.017, 0.0615 - k * 0.003, 0.006), h.front(s * 0.03 * L, 0.051 - k * 0.004, 0.006)], [s * 0.35, 0.1, 1], 0.012, 0.008, 0.08, 0.6), 'head', col)
}
/** Sitting: hips drop to the seat, thighs forward, soles flat on the ground. Runs after the standing legs. */
function sit({ b, r }: Pose, spread: number, tuck = 0) {
  const hip = -1.42, kn = 1.42 + tuck, L1 = J.hipY - J.kneeY, L2 = J.kneeY - J.ankY
  b.body.position.y = L1 * Math.cos(hip) + L2 * Math.cos(hip + kn) + J.ankY + r.lift - J.hipY
  for (const [K, s] of [['L', 1], ['R', -1]] as const) {
    b['hip' + K].rotation.set(hip, s * spread, 0, 'YXZ')
    b['kn' + K].rotation.x = kn
    b['an' + K].rotation.set(-hip - kn, 0, 0)
  }
}
export const dressed = (f: Partial<FaceO> & Pick<FaceO, 'skin' | 'shade'>): FaceO => ({ lip: '#b9705c', blush: '#d98a70', blushAmt: 0.25, brow: '#201814', iris: '#3f2a1c', ...f })

// ---------- 1. Eshin, elderly monk ----------
/** palms together inside the loop of beads */
const gassho = (p: Pose, y = 0) => { for (const [K, s] of [['L', 1], ['R', -1]] as const) reach(p, K, { to: [s * 0.013, 1.19 + y, 0.285], pole: [s, -0.75, -0.2], fingers: [0, 1, 0.12], thumb: [0, 0.1, -1] }) }
export const monk: CharacterDef = {
  id: 'monk', phaseOffset: 3.1, scale: 0.955, stoop: 0.1,
  build(m) {
    const SKIN = '#d3a27c', SHADE = '#9f6f50', CHAR = '#4a4a52', OCHRE = '#c98a2e', DEEP = '#93571c'
    const pr = bodyProf({ chest: 1.06, waist: 1.17, hip: 1.08, depth: 1.05, belly: 0.05 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, brow: '#d9d6cf', age: 0.75, jaw: 1.16, cheek: 1.1, width: 1.04, length: 0.97, noseW: 1.25, noseL: 0.95, eyeUp: 0.5, eyeLo: 0.5, eyeTilt: -0.1, lash: 0.7, browW: 0.012, browArch: 0.007, browTilt: -0.35, mouthW: 0.024, smile: 0.9 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 1.12)
    kimonoTop(m, pr, { col: CHAR, collars: [{ col: '#f1ece0', w: 0.032 }, { col: '#3b3b43', w: 0.042 }], x0: 0.05, end: [-0.09, 1.05] })
    m.add('cloth', robe(pr, { y1: 0.13, flare: 0.075, off: 0.012 }), skirtSkin(), CHAR, { ao: [0.76, 1.02], lin: '#303037' })
    // kesa: patched ochre cloth over the left shoulder, wrapped round the body
    const y = (x: number) => 1.44 + (x - 0.06) * 1.62
    m.add('cloth', sweep(pr.rings([1.455, 1.43, 1.4, 1.35, 1.28, 1.2, 1.12, 1.04], 0.017), { seg: 60, sub: 3, thick: 0.004, fold: (p, v) => 0.0035 * Math.sin(p * 4 + v * 10), foldAmp: 0.006 }), torsoSkin, OCHRE, { pat: [PAT.lattice, '#dda44c'], lin: DEEP, face: (_u, _v, x, yy) => (yy > y(x) + 0.004 ? 'cut' : undefined) })
    m.add('cloth', robe(pr, { y0: 1.08, y1: 0.47, flare: 0.075, off: 0.024, overlap: 0.7 }), skirtSkin(), OCHRE, { pat: [PAT.lattice, '#dda44c'], lin: DEEP, ao: [0.8, 1.02], face: (_u, v) => (v > 0.93 ? DEEP : undefined) })
    crossStrap(m, pr, 0.025, [0.06, 1.44], [-0.165, 1.075], 0.036, 'cloth', DEEP)
    const c = pr.x(0.0, 1.335, 0.036)
    m.add('wood', ringG(c.p, 0.021, 0.0052), torsoSkin, '#7a4a26')
    let lift = 0
    for (const s of [-1, 1]) {
      addSleeve(m, s, { off: [[1.44, 0.008], [1.3, 0.02], [1.1, 0.034], [0.93, 0.04]], y1: 0.94, bag: [[1.25, 0], [1.1, 0.06], [0.94, 0.15]] }, 'cloth', CHAR, { lin: '#303037' })
      if (s > 0) addSleeve(m, s, { off: [[1.44, 0.017], [1.3, 0.034], [1.12, 0.05]], y1: 1.1 }, 'cloth', OCHRE, { pat: [PAT.lattice, '#dda44c'], lin: DEEP, face: (_u, v) => (v > 0.92 ? DEEP : undefined) })
      addArm(m, s, SKIN, SHADE, 'open', 1.04)
      addLeg(m, s, SKIN, SHADE, 1.05, 0.4)
      addFoot(m, s, 'tabi', '#eee8da', SHADE)
      lift = addShoe(m, s, 'zori', { sole: '#6d5434', bed: '#c4a66c', strap: '#eee8da' })
    }
    // prayer beads looped over the joined hands, travelling hat on the back
    beads(m, curve([[0, 1.275, 0.268], [0.043, 1.24, 0.3], [0.04, 1.14, 0.32], [0, 1.08, 0.318], [-0.04, 1.14, 0.32], [-0.043, 1.24, 0.3], [0, 1.275, 0.268]], 40), 0.0095, 'chest', ['#5b2f1d', '#c69a4c'])
    m.add('straw', kasa(0.2, 0.1).at([0, 1.27, -0.172], [-Math.PI / 2 + 0.08, 0, 0]), 'chest', '#c9a868', { lin: '#8d6f3c' })
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 0.9)
    b.chest.rotation.x += br * 0.016
    b.head.rotation.x += 0.1 + Math.max(0, Math.sin(t * 0.3)) ** 3 * 0.12
    b.head.rotation.y = Math.sin(t * 0.17) * 0.12
    gassho(p, br * 0.003)
  },
  move: (p) => gassho(p),
  acts: {
    meditate: {
      low: true,
      upper(p) { // long breaths; every so often he straightens and settles again
        const { b, t } = p, br = Math.sin(t * 0.55), shift = Math.max(0, Math.sin(t * 0.12)) ** 10
        b.spine.rotation.x -= 0.06 + shift * 0.08
        b.spine.rotation.z = shift * 0.05 * Math.sin(t * 1.3)
        b.chest.rotation.x += br * 0.025
        b.head.rotation.x += 0.2 - shift * 0.12
        gassho(p, br * 0.004)
      },
      legs(p) {
        seiza(p)
        p.b.lid.rotation.x = 0.95 * (1 - p.r.talk)
      },
    },
  },
}

// ---------- 2. Tokuji, merchant ----------
const ABACUS: V3 = [0.015, 1.105, 0.315], TILT: V3 = [-0.95, 0, 0]
const ABACUS_HOLD: Reach = { to: [0.17, 1.075, 0.265], pole: [1, -0.8, -0.3], fingers: [-0.55, 0.1, 0.8], thumb: [0.1, 1, 0.1] }
export const merchant: CharacterDef = {
  id: 'merchant', phaseOffset: 0.9, scale: 0.97,
  build(m) {
    const SKIN = '#e0ac86', SHADE = '#b27757', HAIR = '#1d1715', TEAL = '#1f5a5e', RUST = '#a44a2a', CREAM = '#eadfc6'
    const pr = bodyProf({ chest: 1.1, waist: 1.24, hip: 1.12, depth: 1.08, belly: 0.07 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, blush: '#dd7a60', blushAmt: 0.5, jaw: 1.24, cheek: 1.12, width: 1.05, length: 0.96, chin: 1.2, noseW: 1.3, eyeUp: 0.95, eyeLo: 0.75, browW: 0.0105, browArch: 0.008, browTilt: -0.15, mouthW: 0.026, smile: 1.1, age: 0.25 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 1.2)
    hairCap(m, h, { col: HAIR, hi: '#3a2c26', line: hairline([[0, 0.196], [0.5, 0.188], [0.9, 0.16], [1.2, 0.13], [1.5, 0.112], [1.8, 0.1], [2.2, 0.05], [Math.PI, 0.03]]), th: 0.01, n: 34, flow: 0.4 })
    // oiled topknot folded forward over the crown
    m.add('hair', tube([[0, J.chin + 0.18, -0.108], [0, J.chin + 0.232, -0.092], [0, J.chin + 0.258, -0.05], [0, J.chin + 0.25, 0.0], [0, J.chin + 0.243, 0.022]], [0.017, 0.016, 0.0175, 0.019, 0.011], { seg: 10 }), 'head', HAIR)
    m.add('silk', ringG([0, J.chin + 0.235, -0.09], 0.016, 0.0045, [0.9, 0, 0]), 'head', CREAM)
    moustache(m, h, HAIR, 1.25)
    headband(m, h, 0.17, 0.026, RUST, [0.07, 0.09])
    kimonoTop(m, pr, { col: '#d9b36a', pat: [PAT.kasuri, '#f0dcae'], collars: [{ col: CREAM, w: 0.03 }, { col: '#8a5a2c', w: 0.042 }], x0: 0.052, end: [-0.09, 1.05] })
    m.add('cloth', robe(pr, { y1: 0.36, flare: 0.05, off: 0.012 }), skirtSkin(), '#d9b36a', { pat: [PAT.kasuri, '#f0dcae'], ao: [0.8, 1.02] })
    coat(m, pr, { y1: 0.6, off: 0.022, gap: (y) => mix(0.66, 0.86, (1.46 - y) / 0.86), flare: 0.05, col: TEAL, lin: '#143c40', pat: [PAT.stripe, '#5fa0a0'], follow: 0.9, band: { col: '#12393d', w: 0.044, edge: '#d9b36a' }, hem: { col: '#12393d', h: 0.026 } })
    sash(m, pr, 1.02, 0.1, 0.014, [RUST, '#8a3c22', RUST])
    // shop apron with a printed crest, coin purse and ledger at the belt
    m.add('cloth', sweep(pr.rings([1.0, 0.93], 0.034).concat([0.82, 0.7, 0.57].map((y, i) => ({ p: [0, y, 0] as V3, a: 0.236 + i * 0.012, b: 0.196 + i * 0.012, b2: 0.2, n: 2.3 }))), { seg: 24, sub: 3, arc: [-0.62, 0.62], thick: 0.004, fold: drape(0.005, 9, 15) }), skirtSkin(), '#24365c', { ao: [0.84, 1.04], face: (_u, v) => (v > 0.94 ? CREAM : undefined) })
    m.add('cloth', ringG([0, 0.79, 0.213], 0.043, 0.006, [-0.05, 0, 0], Math.PI * 2, [1, 1, 0.5]), skirtSkin(), CREAM)
    m.add('cloth', block(0.034, 0.034, 0.006, [0, 0.79, 0.213], [0, 0, Math.PI / 4]), skirtSkin(), CREAM)
    const q = pr.pt(-1.15, 0.965, 0.075).p
    m.add('leather', sweep([{ p: [0, 0.035, 0], a: 0.02, b: 0.012 }, { p: [0, 0, 0], a: 0.034, b: 0.026 }, { p: [0, -0.045, 0], a: 0.038, b: 0.03 }, { p: [0, -0.066, 0], a: 0.018, b: 0.014 }], { seg: 14, caps: 3 }).at(q, [0, -1.15, 0]), 'pelvis', '#7c4a26')
    let lift = 0
    for (const s of [-1, 1]) {
      addSleeve(m, s, { off: [[1.44, 0.014], [1.3, 0.026], [1.1, 0.038], [0.98, 0.042]], y1: 0.985, bag: [[1.25, 0], [1.1, 0.05], [0.985, 0.12]] }, 'cloth', TEAL, { pat: [PAT.stripe, '#5fa0a0'], lin: '#143c40', face: (_u, v) => (v > 0.93 ? '#12393d' : undefined) })
      addArm(m, s, SKIN, SHADE, s > 0 ? 'grip' : 'pluck', 1.12)
      m.add('cloth', sweep(legRings(s, 0.012, 0.5, 0.09, 1.08), { seg: 16, sub: 3, fold: crease(0.003, 6, s) }), legSkin(s), '#3a3f4c')
      addFoot(m, s, 'tabi', '#2c303c', SHADE)
      lift = addShoe(m, s, 'zori', { sole: '#33271c', bed: '#c4a66c', strap: RUST })
    }
    // soroban, resting on the belly and steadied by the left hand
    const a = (mat: MatKey, g: Geo, c: string) => m.add(mat, g.at(ABACUS, TILT), 'chest', c, { ao: [0.85, 1.1] })
    for (const y of [-0.052, 0.018, 0.052]) a('wood', block(0.25, 0.01, 0.018, [0, y, 0]), '#5a2f1a')
    for (const x of [-0.125, 0.125]) a('wood', block(0.011, 0.114, 0.02, [x, 0, 0]), '#5a2f1a')
    for (let i = 0; i < 9; i++) {
      const x = -0.1 + i * 0.025
      a('wood', tube([[x, -0.05, 0], [x, 0.05, 0]], 0.0016, { seg: 4, sub: 1 }), '#c99a5a')
      for (const y of [-0.04, -0.028, -0.016 + (i % 3) * 0.006, 0.003 + (i % 2) * 0.005, 0.034 + (i % 2) * 0.007]) a('wood', ball([x, y, 0], [0.0108, 0.0056, 0.0108], 7), i % 4 === 2 ? '#c4552f' : '#caa066')
    }
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.5), k = smoothstep(-0.2, 0.2, Math.sin(t * 0.4)) * (1 - p.r.talk)
    b.chest.rotation.x += br * 0.013 - 0.05
    b.head.rotation.set(0.08 + k * 0.22, (1 - k) * Math.sin(t * 0.5) * 0.35, 0.03 * Math.sin(t * 0.7))
    reach(p, 'L', ABACUS_HOLD)
    const tap = k * Math.max(0, Math.sin(t * 9)) * 0.014
    reach(p, 'R', { to: [-0.115 + k * 0.05 * Math.sin(t * 1.3), 1.17 + tap + p.r.talk * 0.06, 0.25 + p.r.talk * 0.05 * Math.sin(t * 3)], pole: [-1, -0.7, -0.3], fingers: [0.5, -0.5 + p.r.talk, 0.7], thumb: [0.6, 0.6, 0.1] })
  },
  move: (p) => reach(p, 'L', ABACUS_HOLD),
  acts: {
    arrange: {
      upper(p) { // bends to the goods, sets one straight, looks the row over
        const { b, t } = p, go = 1 - p.r.talk, d = smoothstep(-0.25, 0.25, Math.sin(t * 0.7)) * go, x = Math.sin(t * 0.31) * 0.16
        b.spine.rotation.x += d * 0.2
        b.chest.rotation.x += d * 0.14
        b.head.rotation.set(0.1 + d * 0.22, -x * 1.4 + (1 - d) * go * 0.4 * Math.sin(t * 0.43), 0)
        reach(p, 'L', ABACUS_HOLD)
        reach(p, 'R', { to: [-0.17 + x, mix(1.05, 1.02 + 0.03 * Math.sin(t * 5), d), mix(0.2, 0.5, d)], pole: [-1, -0.6, -0.3], fingers: [0.15, -0.5, 0.85], thumb: [0.7, 0.5, 0.1] })
      },
    },
  },
}

// ---------- 3. Sayo, shrine maiden ----------
export const maiden: CharacterDef = {
  id: 'maiden', phaseOffset: 4.4, scale: 0.945, legSwing: 0.85,
  build(m) {
    const SKIN = '#f0cdb4', SHADE = '#c6937a', HAIR = '#14121a', WHITE = '#f5f1ea', RED = '#b3242a', GOLD = '#d5ab4e'
    const pr = bodyProf({ chest: 0.88, waist: 0.8, hip: 0.92, shoulder: 0.86, depth: 0.9, bust: 0.014 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, lip: '#c94a4a', blush: '#ee9a8c', blushAmt: 0.45, brow: '#1c1820', iris: '#4a3040', jaw: 0.86, cheek: 0.98, width: 0.95, length: 0.97, chin: 0.8, noseL: 0.78, noseW: 0.75, eyeR: 0.0168, eyeUp: 1.12, eyeLo: 0.95, eyeTilt: 0.1, lash: 1.7, browY: 0.1405, browW: 0.0052, browArch: 0.005, mouthW: 0.017, smile: 0.55, lipFull: 1.15 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.8)
    hairCap(m, h, { col: HAIR, hi: '#2e2a40', line: hairline(LINE), th: 0.012, n: 38, ridge: 0.0016, flow: 0.3 })
    // straight fringe, cheek-length side locks, long tail tied with white paper
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.17; m.add('hair', headLock(h, [a * 0.8, 0.212], [a, 0.147 + Math.abs(i - 4) * 0.0008], 0.031, 0.011, { off: 0.008, lift: 0.008, tip: 0.55 }), 'head', i % 2 ? HAIR : '#201d2a') }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const a = h.at(s * (0.92 + k * 0.13), 0.155, 0.01), z = h.at(s * (1.0 + k * 0.12), 0.06, 0.011); m.add('hair', lock([[a.x, a.y + 0.02, a.z], [z.x, z.y, z.z], [z.x * 0.98, J.chin - 0.02 - k * 0.01, z.z]], [s, 0, 0.5], 0.027, 0.011, 0.6, 0.7, { sub: 3 }), 'head', HAIR) }
    longHair(m, 0.62, HAIR, '#26222f', 5, 5)
    m.add('cloth', tube([[-0.05, J.chin - 0.05, -0.118], [0, J.chin - 0.052, -0.142], [0.05, J.chin - 0.05, -0.118]], [0.012, 0.017, 0.012], { seg: 8 }), 'hair', WHITE)
    knot(m, { p: [0, J.chin - 0.05, -0.14], n: [0, 0, -1] }, 1.15, WHITE, 'hair', { tails: [0.11, 0.13], spread: 0.35 })
    // gilt hair ornament with hanging drops
    for (const s of [-1, 1]) {
      const o = h.at(s * 0.95, 0.196, 0.014)
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; m.add('metal', ball([o.x + s * 0.004, o.y + Math.sin(a) * 0.012, o.z + Math.cos(a) * 0.012], [0.004, 0.008, 0.008], 7), 'head', GOLD) }
      m.add('metal', ball([o.x + s * 0.008, o.y, o.z], 0.0055, 7), 'head', RED)
      for (let k = -1; k < 2; k++) m.add('metal', tube([[o.x + s * 0.007, o.y - 0.012, o.z + k * 0.009], [o.x + s * 0.011, o.y - 0.052, o.z + k * 0.011]], [0.0014, 0.0034], { seg: 5, sub: 1 }), 'head', GOLD)
    }
    kimonoTop(m, pr, { col: WHITE, off: 0.003, collars: [{ col: RED, w: 0.028 }, { col: WHITE, w: 0.04 }], x0: 0.045, end: [-0.075, 1.06], ao: [0.9, 1.02] })
    seat(m, pr, RED)
    m.add('cloth', pr.hoop(1.045, 0.085, 0.01, 0.007), torsoSkin, RED, { ao: [0.9, 1.05] })
    knot(m, pr.pt(0, 1.05, 0.022), 1.25, '#c9343a', torsoSkin, { tails: [0.24, 0.28], spread: 0.08 })
    let lift = 0
    for (const s of [-1, 1]) {
      hakama(m, s, RED, '#6d1418', undefined, '#8d1a20')
      addSleeve(m, s, { off: [[1.44, 0.006], [1.3, 0.016], [1.1, 0.03], [0.91, 0.036]], y1: 0.92, bag: [[1.28, 0], [1.12, 0.09], [0.92, 0.24]] }, 'cloth', WHITE, { lin: '#dcd5cb', ao: [0.88, 1.02], face: (_u, v) => (v > 0.955 ? RED : undefined) })
      addArm(m, s, SKIN, SHADE, s > 0 ? 'open' : 'grip', 0.8)
      addFoot(m, s, 'tabi', WHITE, SHADE)
      lift = addShoe(m, s, 'zori', { sole: '#d9c9a8', bed: '#ead9b4', strap: RED })
    }
    // gohei: wand with folded paper streamers
    const a = held(m, 'wand', -1)
    a('wood', tube([[0, -0.13, 0], [0, 0.42, 0]], [0.0075, 0.0068], { seg: 8, sub: 1 }), '#d0a874')
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) a('cloth', block(0.052, 0.072, 0.003, [s * (0.032 + (i % 2) * 0.026 + i * 0.006), 0.375 - i * 0.062, 0.004 - i * 0.002], [0, s * 0.25, s * (i % 2 ? 0.28 : -0.12)], 0.1), '#fbf9f4', [0.94, 1.03])
    a('silk', ringG([0, 0.39, 0], 0.01, 0.005, [Math.PI / 2, 0, 0]), RED)
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.2), bless = Math.max(0, Math.sin(t * 0.33)) ** 4 * (1 - p.r.talk)
    b.chest.rotation.x += br * 0.011
    b.head.rotation.set(0.07 + bless * 0.12, Math.sin(t * 0.26) * 0.18, 0.035 * Math.sin(t * 0.4))
    reach(p, 'R', { to: [-0.235, 1.12 + bless * 0.13, 0.24], pole: [-1, -0.9, -0.2], fingers: [0.35, -0.1, 0.9], thumb: [bless * 0.3 * Math.sin(t * 3), 1, 0.05] })
    reach(p, 'L', { to: [0.085, 1.09, 0.165], pole: [1, -0.9, -0.2], fingers: [-1, 0.05, 0.15], thumb: [0, 1, 0.2] })
  },
  move: (p) => reach(p, 'R', { to: [-0.235, 1.12, 0.22 - p.sn * 0.02], pole: [-1, -0.9, -0.2], fingers: [0.35, -0.1, 0.9], thumb: [0, 1, 0.05] }),
  acts: {
    pray: {
      upper(p) { // two bows and a slow sweep of the wand
        const { b, t } = p, c = (t * 0.09) % 1, go = 1 - p.r.talk, bow = (smoothstep(0.05, 0.13, c) - smoothstep(0.2, 0.28, c) + smoothstep(0.32, 0.4, c) - smoothstep(0.47, 0.55, c)) * go, wave = smoothstep(0.6, 0.68, c) * (1 - smoothstep(0.92, 1, c)) * go
        b.spine.rotation.x += bow * 0.45
        b.chest.rotation.x += bow * 0.22
        b.head.rotation.x += 0.08 + bow * 0.2
        reach(p, 'R', { to: [-0.2 + wave * 0.16 * Math.sin(t * 1.8), 1.12 + wave * 0.16, 0.26 + wave * 0.05], pole: [-1, -0.9, -0.2], fingers: [0.35, -0.1, 0.9], thumb: [0, 1, 0.05] })
        reach(p, 'L', { to: [0.085, 1.09, 0.165], pole: [1, -0.9, -0.2], fingers: [-1, 0.05, 0.15], thumb: [0, 1, 0.2] })
      },
    },
  },
  props: (p) => orient(p, 'wand', [-0.22 + 0.03 * Math.sin(p.t * 0.7), 1, 0.12], [0, 0, 1]),
  swing: HAIR_SWING,
}

// ---------- 4. Haruto, young apprentice ----------
/** wooden sword resting on the right shoulder */
const shoulder = (p: Pose) => reach(p, 'R', { to: [-0.2, 1.2, 0.2], pole: [-0.8, -1, -0.2], fingers: [0.2, 0.75, 0.6], thumb: [-0.12, 0.62, -0.78] })
export const apprentice: CharacterDef = {
  id: 'apprentice', phaseOffset: 1.2, scale: 0.77,
  build(m) {
    const SKIN = '#efbf98', SHADE = '#c08561', HAIR = '#6d4022', WHITE = '#efeadd', NAVY = '#2b3a63', RED = '#c7352c'
    const pr = bodyProf({ chest: 0.88, waist: 0.88, hip: 0.88, shoulder: 0.85, depth: 0.9 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, blush: '#ee8b6c', blushAmt: 0.6, brow: '#5a3218', iris: '#5e3a1a', jaw: 1.05, cheek: 1.08, width: 1.04, length: 0.92, chin: 0.7, noseL: 0.62, noseW: 0.85, eyeR: 0.0178, eyeUp: 1.2, eyeLo: 1.05, lash: 1.2, browY: 0.142, browW: 0.008, browTilt: 0.3, mouthW: 0.021, smile: 1.1 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.78)
    hairCap(m, h, { col: HAIR, hi: '#8d5a33', line: hairline(LINE), th: 0.012, n: 24, ridge: 0.003 })
    const r = rng(31)
    for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) { // unruly crop: every tip flicks out
      const a = -2.9 + (i / 13) * 5.8 + row * 0.2 + r() * 0.15, f = Math.max(0, Math.cos(a)), y1 = Math.max(mix(0.07, 0.165, f), 0.185 - row * 0.045), n = h.out(a, 0.12), k = 0.02 + r() * 0.018
      m.add('hair', headLock(h, [a * 0.85, 0.224 - row * 0.02], [a + 0.12, y1], 0.045, 0.018, { off: 0.011, lift: 0.007, tip: 0.04, drop: [n[0] * k, 0.004 + r() * 0.014, n[2] * k] }), 'head', (i + row) % 3 ? HAIR : '#7f4d2a', { ao: [0.82, 1.12] })
    }
    for (const [a, b, y] of [[-0.45, -0.62, 0.15], [-0.15, -0.3, 0.143], [0.12, 0.02, 0.149], [0.42, 0.4, 0.145]]) m.add('hair', headLock(h, [a, 0.21], [b, y], 0.036, 0.014, { off: 0.011, lift: 0.014, tip: 0.05 }), 'head', HAIR)
    headband(m, h, 0.172, 0.024, RED, [0.15, 0.19], 0.02)
    kimonoTop(m, pr, { col: WHITE, pat: [PAT.sashiko, '#d9d2bf'], collars: [{ col: '#e2dbc9', w: 0.046 }], x0: 0.056, end: [-0.085, 1.05] })
    seat(m, pr, NAVY)
    sash(m, pr, 1.03, 0.075, 0.008, [NAVY, '#22305a'])
    knot(m, pr.pt(0.1, 1.03, 0.018), 0.9, NAVY, torsoSkin, { tails: [0.14, 0.17], spread: 0.15 })
    let lift = 0
    for (const s of [-1, 1]) {
      hakama(m, s, NAVY, '#1a2545')
      addSleeve(m, s, { off: [[1.44, 0.005], [1.3, 0.016], [1.1, 0.028], [1.03, 0.03]], y1: 1.04, bag: [[1.2, 0], [1.04, 0.03]] }, 'cloth', WHITE, { pat: [PAT.sashiko, '#d9d2bf'], lin: '#cfc7b4' })
      addArm(m, s, SKIN, SHADE, 'grip', 0.84)
      // bandaged wrists: he practises a lot
      m.add('cloth', sweep(armRings(s, 0.004, 0.97, J.wrY, 0.84), { seg: 12, sub: 5, fold: (p, v) => 0.002 * (((v * 7 + p / 6.28) % 1 + 1) % 1), foldAmp: 0.002 }), sleeveSkin(s, 0.03), '#e8e1d0')
      addFoot(m, s, 'bare', SKIN, SHADE)
      lift = addShoe(m, s, 'waraji', { sole: '#a08350', bed: '#c9aa6e', strap: '#9a7a48' })
    }
    m.add('skin', band([-1, 0, 1].map((t) => ({ p: h.front(t * 0.013, 0.094, 0.002), n: [t * 0.3, 0.1, 1] as V3 })), 0.009, 0.002), 'head', '#f3e6cc') // plaster on the nose
    const a = held(m, 'bokken', -1)
    a('wood', sweep([{ p: [0, -0.2, 0], a: 0.0135, b: 0.016 }, { p: [0, 0.05, 0], a: 0.013, b: 0.016 }, { p: [0, 0.3, 0.008], a: 0.0115, b: 0.0155 }, { p: [0, 0.6, 0.004], a: 0.0105, b: 0.0145 }, { p: [0, 0.82, -0.018], a: 0.009, b: 0.012 }, { p: [0, 0.845, -0.028], a: 0.003, b: 0.004 }], { seg: 10, sub: 2, caps: 3 }), '#8a5a30')
    a('leather', disc(0.034, 0.008, [0, 0.055, 0]), '#3a2618')
    return lift
  },
  idle(p) {
    const { b, t } = p, c = (t * 0.42) % 1, go = 1 - p.r.talk
    // raise, hold a breath, cut, settle
    const up = (smoothstep(0.1, 0.42, c) - smoothstep(0.55, 0.63, c)) * go, ang = mix(1.12, -0.55, up), d: V3 = [0, Math.cos(ang), Math.sin(ang)]
    b.chest.rotation.x += -up * 0.12 + 0.05 * smoothstep(0.55, 0.63, c) * (1 - smoothstep(0.7, 0.95, c)) * go
    b.head.rotation.set(-0.02 - 0.1 * up, 0.06 * Math.sin(t * 0.7), 0)
    const hand: V3 = [-0.012, mix(1.1, 1.53, up), mix(0.29, 0.2, up)], fingers: V3 = [0, -d[2], d[1]]
    reach(p, 'R', { to: [hand[0] - 0.022, hand[1], hand[2]], pole: [-0.9, -0.8, 0], fingers: [0.25, fingers[1], fingers[2]], thumb: d })
    reach(p, 'L', { to: [hand[0] + 0.03, hand[1] - d[1] * 0.12, hand[2] - d[2] * 0.12], pole: [0.9, -0.8, 0], fingers: [-0.25, fingers[1], fingers[2]], thumb: d })
  },
  move: shoulder,
  acts: {
    stand: {
      upper(p) {
        const { b, t } = p
        b.head.rotation.set(-0.04 + 0.05 * Math.sin(t * 0.8), 0.55 * Math.sin(t * 0.45) * (1 - p.r.talk), 0.05 * Math.sin(t * 0.6))
        b.elL.rotation.x = -0.25
        b.shL.rotation.z = 0.1
        shoulder(p)
      },
    },
    rest: {
      low: true,
      upper(p) { // out of breath, wooden sword across his knees
        const { b, t } = p, br = Math.sin(t * 2.4)
        b.spine.rotation.x += 0.1
        b.chest.rotation.x += 0.05 + br * 0.03
        b.head.rotation.set(-0.02 + br * 0.02, 0.4 * Math.sin(t * 0.37) * (1 - p.r.talk), 0.06 * Math.sin(t * 0.5))
        for (const [K, s] of [['R', -1], ['L', 1]] as const) reach(p, K, { to: [s * 0.14, 1.03, 0.24], pole: [s, -0.6, -0.4], fingers: [s * -0.1, -0.35, 1], thumb: [1, 0.1, 0.1] })
      },
      legs: seiza,
    },
  },
  props(p) {
    p.b.head.scale.setScalar(1.27)
    const e = boneMatrix(p.b.haR, new THREE.Matrix4()).elements // blade follows the thumb line
    orient(p, 'bokken', [e[8], e[9], e[10]], [-e[4], -e[5], -e[6]])
  },
}

// ---------- 5. Yomogi, herbalist ----------
export const herbalist: CharacterDef = {
  id: 'herbalist', phaseOffset: 2.8, scale: 0.95, stoop: 0.05,
  build(m) {
    const SKIN = '#d8a37b', SHADE = '#a86f4e', HAIR = '#7a3a1e', GREEN = '#5d7a45', DARK = '#34492c', CREAM = '#ebe2c9', STRAW = '#cda95f'
    const pr = bodyProf({ chest: 0.96, waist: 0.95, hip: 1.05, shoulder: 0.9, bust: 0.018 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, lip: '#b8604f', blush: '#dd8060', blushAmt: 0.45, brow: '#5a2c18', iris: '#4c5a2c', age: 0.35, jaw: 0.98, cheek: 1.06, width: 0.99, length: 0.99, chin: 0.85, noseL: 0.92, noseW: 0.95, eyeUp: 0.92, eyeLo: 0.8, eyeTilt: -0.02, lash: 1.2, browW: 0.0064, browArch: 0.006, mouthW: 0.0215, smile: 0.95 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.86)
    hairCap(m, h, { col: HAIR, hi: '#a05a30', line: hairline(LINE), th: 0.012, n: 30, ridge: 0.0024 })
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) m.add('hair', headLock(h, [s * 0.12, 0.2], [s * (0.95 + k * 0.12), 0.11 - k * 0.03], 0.036, 0.013, { off: 0.008, lift: 0.01, tip: 0.2 }), 'head', k ? '#8d4826' : HAIR)
    // plait over the left shoulder
    const path = curve([[0.03, J.chin + 0.05, -0.095], [0.075, J.chin - 0.01, -0.07], [0.1, 1.45, 0.02], [0.1, 1.36, 0.125], [0.092, 1.24, 0.148], [0.088, 1.13, 0.148]], 21)
    path.forEach((q, i) => m.add('hair', ball([q[0] + (i % 2 ? 0.006 : -0.006), q[1], q[2]], [0.021 - i * 0.0003, 0.0225, 0.017], 8, [0, 0, i % 2 ? 0.6 : -0.6]), (_x, y) => { const t = smoothstep(J.chin + 0.03, 1.44, y); return [['head', 1 - t], ['chest', t]] }, i % 2 ? HAIR : '#8d4826'))
    m.add('silk', ringG([0.088, 1.125, 0.148], 0.011, 0.005, [Math.PI / 2, 0, 0]), torsoSkin, '#d8b13e')
    m.add('hair', lock([[0.088, 1.13, 0.148], [0.09, 1.09, 0.15], [0.086, 1.045, 0.15]], [0, 0, 1], 0.026, 0.018, 0.1, 0.8), torsoSkin, HAIR)
    wearKasa(m, 0.235, 0.135, STRAW, DARK)
    kimonoTop(m, pr, { col: GREEN, pat: [PAT.kasuri, '#a9bd82'], collars: [{ col: CREAM, w: 0.03 }, { col: DARK, w: 0.04 }], x0: 0.05, end: [-0.085, 1.05] })
    m.add('cloth', robe(pr, { y1: 0.66, flare: 0.05, off: 0.012, seg: 44 }), skirtSkin(0.9), GREEN, { pat: [PAT.kasuri, '#a9bd82'], lin: DARK, face: (_u, v) => (v > 0.92 ? DARK : undefined) })
    m.add('cloth', sweep(pr.rings([1.0, 0.93], 0.026).concat([0.84, 0.75, 0.66].map((y, i) => ({ p: [0, y, 0] as V3, a: 0.212 + i * 0.012, b: 0.155 + i * 0.012, b2: 0.16, n: 2.3 }))), { seg: 24, sub: 3, arc: [-0.95, 0.95], thick: 0.004, fold: drape(0.006, 9, 15) }), skirtSkin(0.95), CREAM, { ao: [0.84, 1.02], tint: (c, _x, y, _z, u) => c.lerp(new THREE.Color('#8a9a52'), 0.4 * smoothstep(0.8, 0.66, y) * (0.5 + 0.5 * Math.sin(u * 23))) })
    sash(m, pr, 1.02, 0.085, 0.018, ['#c08a34', '#a57428'])
    // herb pouches along the sash
    for (const [i, c] of ['#8a5a3a', '#6b7a4a', '#a4763e'].entries()) { const q = pr.pt(-0.75 - i * 0.34, 0.95, 0.055).p; m.add('leather', sweep([{ p: [0, 0.03, 0], a: 0.014, b: 0.01 }, { p: [0, 0.016, 0], a: 0.009, b: 0.008 }, { p: [0, -0.012, 0], a: 0.024, b: 0.02 }, { p: [0, -0.04, 0], a: 0.014, b: 0.012 }], { seg: 10, caps: 3 }).at(q), 'pelvis', c) }
    seat(m, pr, '#5a4a3c')
    let lift = 0
    for (const s of [-1, 1]) {
      m.add('cloth', trouser(s, [[0.985, 0.004], [0.9, 0.008], [0.7, 0.03], [0.4, 0.04], [0.2, 0.024], [0.12, 0.004]], 0.12, { fold: crease(0.004, 6, s) }), legSkin(s, 0.08), '#5a4a3c', { pat: [PAT.stripe, '#75624e'] })
      addSleeve(m, s, { off: [[1.44, 0.006], [1.3, 0.014], [1.1, 0.02], [1.04, 0.012]], y1: 1.04, fold: crease(0.004, 5, s) }, 'cloth', GREEN, { pat: [PAT.kasuri, '#a9bd82'], lin: DARK })
      m.add('cloth', sweep(armRings(s, 0.006, 1.06, J.wrY, 0.88), { seg: 14, sub: 3, fold: crease(0.0016, 7, s) }), sleeveSkin(s, 0.04), CREAM)
      addArm(m, s, SKIN, SHADE, 'grip', 0.88)
      addFoot(m, s, 'tabi', '#d9cfb4', SHADE)
      lift = addShoe(m, s, 'waraji', { sole: '#a08350', bed: '#c4a66c', strap: '#6d7a42' })
      crossStrapY(m, pr, s, '#7a5a34')
    }
    // woven back basket overflowing with greenery
    m.add('straw', sweep([{ p: [0, 1.4, -0.225], a: 0.15, b: 0.098, n: 2.8 }, { p: [0, 1.36, -0.225], a: 0.143, b: 0.094, n: 2.8 }, { p: [0, 1.2, -0.215], a: 0.13, b: 0.086, n: 3 }, { p: [0, 1.04, -0.205], a: 0.112, b: 0.074, n: 3 }], { seg: 32, sub: 7, thick: 0.007, caps: 2, fold: (p, v) => 0.0036 * Math.sin(p * 16) * Math.sin(v * 66), foldAmp: 0.0036 }), 'chest', '#b98d4c')
    m.add('straw', rope(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.sin(a) * 0.149, 1.4, -0.225 + Math.cos(a) * 0.097] as V3 }), 0.0085, { loop: true }), 'chest', '#8d6630')
    const r = rng(8)
    for (let i = 0; i < 42; i++) {
      const a = r() * 6.28, q = Math.sqrt(r()), x = Math.sin(a) * q * 0.12, z = -0.225 + Math.cos(a) * q * 0.07, L = 0.08 + r() * 0.12, dx = Math.sin(a) * L * 0.7, dz = Math.cos(a) * L * 0.55 - 0.02
      m.add('hair', lock([[x, 1.37, z], [x + dx * 0.4, 1.4 + L * 0.5, z + dz * 0.4], [x + dx, 1.39 + L * 0.8, z + dz]], [0.3, 0.6, 1], 0.03, 0.005, 0.1, 0.5), 'chest', ['#5f8a3a', '#7ea548', '#486e33', '#9bb35c'][i % 4], { ao: [0.7, 1.15] })
      if (i % 6 === 0) m.add('cloth', ball([x + dx, 1.4 + L * 0.8, z + dz], 0.0125, 6), 'chest', ['#e8d36a', '#d88fb0', '#f2ead8'][(i / 6) % 3 | 0])
    }
    const g = held(m, 'sprig', -1)
    g('wood', tube([[0, -0.05, 0], [0, 0.1, 0.004], [0.006, 0.22, 0.012]], [0.0035, 0.003, 0.0015], { seg: 5 }), '#6b7a3a')
    for (let i = 0; i < 9; i++) { const y = 0.06 + i * 0.019, s = i % 2 ? 1 : -1; g('hair', lock([[0, y, 0.004], [s * 0.026, y + 0.022, 0.012], [s * 0.05, y + 0.026, 0.006]], [0, 0.4, 1], 0.024, 0.004, 0.1, 0.4), i % 3 ? '#6f9a44' : '#8fb45a') }
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.4), look = smoothstep(-0.1, 0.3, Math.sin(t * 0.31)) * (1 - p.r.talk)
    b.chest.rotation.x += br * 0.012
    b.spine.rotation.z = 0.02 * Math.sin(t * 0.5)
    b.head.rotation.set(0.04 + look * 0.2, mix(Math.sin(t * 0.4) * 0.35, -0.22, look), 0.05 * look)
    reach(p, 'R', { to: [-0.12, 1.12 + look * 0.09, 0.24], pole: [-0.9, -1, -0.2], fingers: [0.6, 0, 0.8], thumb: [0.1 + 0.25 * look * Math.sin(t * 1.6), 1, 0.15] })
    reach(p, 'L', { to: [0.118, 1.2 + br * 0.003, 0.155], pole: [1, -1, 0], fingers: [-0.6, 0.55, 0.1], thumb: [0, 1, 0.3] })
  },
  move: (p) => reach(p, 'L', { to: [0.118, 1.2, 0.155], pole: [1, -1, 0], fingers: [-0.6, 0.55, 0.1], thumb: [0, 1, 0.3] }),
  acts: {
    gather: {
      low: true,
      upper(p) { // down among the stems, then up to the light for a look
        const { b, t } = p, go = 1 - p.r.talk, d = smoothstep(-0.2, 0.35, Math.sin(t * 0.55)) * go, pick = d * Math.sin(t * 3.1)
        b.spine.rotation.x += 0.1 + d * 0.3
        b.chest.rotation.x += d * 0.2
        b.head.rotation.set(0.12 + d * 0.12, -0.12, 0.06 * Math.sin(t * 0.4))
        reach(p, 'R', { to: [-0.12 + 0.03 * pick, mix(1.17, 0.9, d) + pick * 0.02, mix(0.25, 0.42, d)], pole: [-0.9, -0.6, -0.2], fingers: [0.3, mix(0, -0.9, d), 0.6], thumb: [0.2, 1, 0.3] })
        reach(p, 'L', { to: [0.16, mix(1.06, 0.95, d), mix(0.22, 0.36, d)], pole: [1, -0.5, -0.2], fingers: [-0.3, -0.6, 0.8], thumb: [-0.6, 0.5, 0.2] })
      },
      legs: kneel,
    },
  },
  props: (p) => orient(p, 'sprig', [0.15 + 0.12 * Math.sin(p.t * 1.6), 1, 0.3]),
}
/** Pack strap over one shoulder. */
function crossStrapY(m: Model, pr: Prof, s: number, col: string) {
  const pts: SP[] = [1.08, 1.16, 1.25, 1.34, 1.4].map((y) => pr.x(s * 0.1, y, 0.014))
  pts.push({ p: [s * 0.1, 1.452, -0.01], n: [s * 0.3, 1, 0] }, pr.x(s * 0.095, 1.39, 0.018, true), pr.x(s * 0.09, 1.3, 0.018, true))
  m.add('straw', band(pts, 0.03, 0.008), torsoSkin, col)
}

// ---------- 6. Kyuemon, old storyteller ----------
const SCROLL: V3 = [0, 1.14, 0.3]
/** fan lowered, other hand behind the back */
function stroll(p: Pose) {
  reach(p, 'R', { to: [-0.22, 0.97, 0.17], pole: [-0.8, -1, -0.4], fingers: [0.3, -0.5, 0.8], thumb: [0, 1, 0.3] })
  reach(p, 'L', { to: [0.05, 1.03, -0.17], pole: [1, -0.4, -0.5], fingers: [-1, -0.1, 0], thumb: [0, 1, -0.2] })
}
const show = (p: Pose, scroll: boolean) => { p.b.scroll.scale.setScalar(scroll ? 1 : 0.001); p.b.fan.scale.setScalar(scroll ? 0.001 : 1) }
export const storyteller: CharacterDef = {
  id: 'storyteller', phaseOffset: 5.9, scale: 0.94, stoop: 0.34,
  build(m) {
    const SKIN = '#dcb090', SHADE = '#a67658', WHITE = '#eeebe4', PLUM = '#5d2f52', GREY = '#8b8792', GOLD = '#c39a4a'
    const pr = bodyProf({ chest: 0.88, waist: 0.88, hip: 0.94, shoulder: 0.86, depth: 0.94 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, brow: WHITE, iris: '#5a6470', age: 1.15, jaw: 0.88, cheek: 1.08, width: 0.97, length: 1.05, chin: 1.15, noseL: 1.3, noseW: 1.05, eyeUp: 0.82, eyeLo: 0.62, eyeTilt: -0.14, lash: 0.6, browW: 0.0135, browArch: 0.009, browTilt: -0.3, browY: 0.142, mouthW: 0.024, smile: 0.85, lipFull: 0.6 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.82)
    // bald crown, white fringe from ear to ear, wispy goatee
    const side = (p: number) => smoothstep(1.02, 1.3, Math.abs(p))
    m.add('hair', h.shell(60, (p, v) => mix(0.168, hairline(LINE)(p) * 0.9, v), 9, (p, v) => mix(-0.006, 0.014 * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.12)) + 0.0025 * Math.sin(p * 30), side(p)) - (v === 1 || v === 0 ? 0.008 : 0), 0, (p) => 1 + 0.14 * Math.sin(p * 30)), 'head', WHITE)
    const r = rng(17)
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const o = h.at(s * (1.25 + i * 0.2), 0.115 + r() * 0.03, 0.01), n = h.out(s * (1.25 + i * 0.2), 0.12); m.add('hair', lock([o.toArray() as V3, [o.x + n[0] * 0.022, o.y - 0.02, o.z + n[2] * 0.022], [o.x + n[0] * 0.03, o.y - 0.055 - r() * 0.02, o.z + n[2] * 0.026]], n, 0.03, 0.015, 0.1, 0.8), 'head', i % 2 ? '#dcd8d0' : WHITE) }
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, o = h.at(u * 0.32, 0.016, 0.001), L = 0.1 - Math.abs(u) * 0.035; m.add('hair', lock([[o.x, o.y + 0.004, o.z - 0.002], [o.x * 0.8, o.y - L * 0.5, o.z + 0.008], [o.x * 0.25, o.y - L, o.z - 0.004]], [u, 0, 1], 0.015, 0.01, 0.05, 0.8), 'head', i % 2 ? '#dcd8d0' : WHITE) }
    moustache(m, h, WHITE)
    for (const s of [-1, 1]) {
      m.add('metal', ringG([s * 0.0325, J.chin + 0.112 * 1.05 - 0.007, 0.0905], 0.0205, 0.0017), 'head', GOLD)
      m.add('metal', tube([[s * 0.053, J.chin + 0.113, 0.089], [s * 0.076, J.chin + 0.118, 0.04], [s * 0.082, J.chin + 0.112, -0.008]], 0.0015, { seg: 5 }), 'head', GOLD)
    }
    m.add('metal', tube([[-0.013, J.chin + 0.113, 0.092], [0, J.chin + 0.117, 0.099], [0.013, J.chin + 0.113, 0.092]], 0.0017, { seg: 5 }), 'head', GOLD)
    kimonoTop(m, pr, { col: '#b9ab96', collars: [{ col: WHITE, w: 0.03 }, { col: '#8a7a66', w: 0.04 }], x0: 0.048, end: [-0.085, 1.05] })
    coat(m, pr, { y1: 0.72, off: 0.022, gap: (y) => mix(0.64, 1.3, (1.46 - y) / 0.74), flare: 0.06, mat: 'silk', col: PLUM, lin: '#a8884a', pat: [PAT.waves, '#7d4a70'], follow: 0.42, band: { col: '#3e1d37', w: 0.044, edge: GOLD }, hem: { col: '#3e1d37', h: 0.026 } })
    { const c = pr.pt(Math.PI, 1.34, 0.026); m.add('cloth', disc(0.024, 0.003, c.p, [Math.PI / 2 + 0.06, 0, 0], 18), torsoSkin, WHITE) }
    sash(m, pr, 1.02, 0.09, 0.01, [GOLD, '#a8823a'], { mat: 'silk' })
    seat(m, pr, GREY)
    let lift = 0
    for (const s of [-1, 1]) {
      hakama(m, s, GREY, '#5c5964', [PAT.stripe, '#6f6b78'])
      addSleeve(m, s, { off: [[1.44, 0.012], [1.3, 0.024], [1.1, 0.038], [0.95, 0.044]], y1: 0.955, bag: [[1.28, 0], [1.12, 0.07], [0.955, 0.16]] }, 'silk', PLUM, { pat: [PAT.waves, '#7d4a70'], lin: '#a8884a', face: (_u, v) => (v > 0.94 ? '#3e1d37' : undefined) })
      addArm(m, s, SKIN, SHADE, s > 0 ? 'relaxed' : 'grip', 0.8)
      addFoot(m, s, 'tabi', WHITE, SHADE)
      lift = addShoe(m, s, 'zori', { sole: '#3a2a26', bed: '#c4a66c', strap: PLUM })
    }
    // painted fan, half a sun over waves
    const f = held(m, 'fan', -1)
    for (let i = 0; i < 13; i++) {
      const a = (i - 6) * 0.185, at = (g: Geo) => g.at([0, 0.02, 0], [0, i % 2 ? 0.28 : -0.28, 0]).at([0, 0, 0], [0, 0, -a])
      f('wood', at(tube([[0, -0.03, 0], [0, 0.23, 0]], [0.0042, 0.0022], { seg: 4, sub: 1 })), '#7a4a2a')
      f('cloth', at(block(0.046, 0.125, 0.002, [0, 0.172, 0], [0, 0, 0], 0.1)), Math.abs(i - 6) < 3 ? '#cf4030' : '#f0e4c8', [0.96, 1.04])
      f('cloth', at(block(0.05, 0.02, 0.0028, [0, 0.235, 0], [0, 0, 0], 0.1)), GOLD)
    }
    // a scroll he unrolls to read (shown only then)
    m.bone('scroll', 'chest', SCROLL)
    m.add('cloth', block(0.25, 0.17, 0.003, SCROLL, [-0.75, 0, 0]), 'scroll', '#efe4c6', { ao: [0.96, 1.04] })
    for (let i = 0; i < 7; i++) m.add('cloth', block(0.004, 0.12, 0.0045, [SCROLL[0] - 0.09 + i * 0.03, SCROLL[1], SCROLL[2]], [-0.75, 0, 0]), 'scroll', '#4a4038')
    for (const s of [-1, 1]) m.add('wood', tube([[s * 0.13, SCROLL[1] - 0.075, SCROLL[2] - 0.07], [s * 0.13, SCROLL[1] + 0.075, SCROLL[2] + 0.07]], 0.014, { seg: 8, sub: 1 }), 'scroll', '#5a2f1a')
    // three-legged stool, and a stack of scrolls beside it
    m.bone('ground', '', [0, 0, 0])
    m.add('wood', disc(0.185, 0.04, [0, 0.405, -0.05], [0, 0, 0], 24), 'ground', '#7a5230')
    m.add('cloth', disc(0.17, 0.028, [0, 0.436, -0.05], [0, 0, 0], 20), 'ground', '#8c3a34')
    for (const a of [0.6, 2.7, 4.8]) m.add('wood', tube([[Math.sin(a) * 0.12, 0.39, -0.05 + Math.cos(a) * 0.12], [Math.sin(a) * 0.17, -0.02, -0.05 + Math.cos(a) * 0.17]], [0.02, 0.016], { seg: 8, sub: 1 }), 'ground', '#66421f')
    for (const [x, y, z, a, c] of [[0.4, 0.035, 0.02, 0.15, '#efe4c6'], [0.4, 0.035, 0.095, 0.05, '#e2d3ac'], [0.4, 0.095, 0.058, -0.1, '#efe4c6']] as const) {
      m.add('cloth', tube([[-0.13, 0, 0], [0.13, 0, 0]], 0.034, { seg: 12, sub: 1 }).at([x, y, z], [0, a + 1.2, 0]), 'ground', c)
      m.add('wood', tube([[-0.155, 0, 0], [0.155, 0, 0]], 0.012, { seg: 8, sub: 1 }).at([x, y, z], [0, a + 1.2, 0]), 'ground', '#5a2f1a')
      m.add('silk', ringG([0, 0, 0], 0.035, 0.004, [0, Math.PI / 2, 0]).at([x, y, z], [0, a + 1.2, 0]), 'ground', '#a8322c')
    }
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.0), tell = smoothstep(-0.3, 0.3, Math.sin(t * 0.36))
    b.chest.rotation.x += br * 0.014
    b.spine.rotation.z = 0.03 * Math.sin(t * 0.55) * tell
    b.head.rotation.x += 0.05 * Math.sin(t * 1.1) * tell
    b.head.rotation.y = 0.35 * Math.sin(t * 0.42)
    const w = Math.sin(t * 2.2) * tell
    reach(p, 'R', { to: [-0.16 + 0.02 * w, 1.17 + 0.05 * tell, 0.27], pole: [-0.8, -1, -0.1], fingers: [0.5, 0.1, 0.85], thumb: [-0.25 + 0.2 * w, 1, 0.1] })
    reach(p, 'L', { to: [0.15, 0.985, 0.3], pole: [1, -0.5, -0.3], fingers: [-0.1, -0.25, 1], thumb: [-0.7, 0.5, 0.2] })
  },
  move: stroll,
  legs: (p) => sit(p, 0.2),
  acts: {
    stand: {
      upper(p) {
        p.b.chest.rotation.x += Math.sin(p.t) * 0.014
        p.b.head.rotation.y = 0.5 * Math.sin(p.t * 0.35) * (1 - p.r.talk)
        stroll(p)
      },
    },
    read: {
      low: true,
      upper(p) { // along the line, and back to the next
        const { b, t } = p, c = (t * 0.16) % 1, up = Math.max(0, Math.sin(t * 0.19)) ** 8
        b.chest.rotation.x += Math.sin(t) * 0.012
        b.head.rotation.x += 0.24 - up * 0.3
        b.head.rotation.y = mix(-0.14, 0.14, c < 0.85 ? c / 0.85 : (1 - c) / 0.15)
        for (const [K, s] of [['L', 1], ['R', -1]] as const) reach(p, K, { to: [s * 0.17, 1.075, 0.225], pole: [s, -0.8, -0.3], fingers: [-s * 0.3, 0.45, 0.8], thumb: [-s, 0.5, 0] })
      },
      legs: (p) => sit(p, 0.2),
      props: (p) => show(p, true),
    },
  },
  props(p, w) {
    show(p, false)
    const up = p.r.act ? 1 : w
    orient(p, 'fan', [mix(-0.25 + 0.2 * Math.sin(p.t * 2.2), -0.2, up), mix(1, 0.35, up), mix(0.1, 1, up)], [0.15, up, 1 - up])
  },
}

// ---------- 7. Isaku, fisherman ----------
/** rod over the shoulder, pointing back and up */
const shoulderRod = (p: Pose) => reach(p, 'R', { to: [-0.2, 1.23, 0.21], pole: [-0.8, -1, -0.2], fingers: [0.2, 0.75, 0.6], thumb: [-0.06, 0.62, -0.78] })
const rodAt = (p: Pose, up: V3, front: V3) => {
  orient(p, 'rod', up, front)
  orient(p, 'line', [0.02 * Math.sin(p.t * 0.8), 1, 0.02 * Math.cos(p.t * 0.7)])
}
const rodBack = (p: Pose) => rodAt(p, [-0.08, 0.55, -0.83], [0, 0.83, 0.55])
const ROD = 2.0
export const fisherman: CharacterDef = {
  id: 'fisherman', phaseOffset: 2.0, scale: 1.01, stoop: 0.16, bound: 2.6,
  build(m) {
    const SKIN = '#b57a50', SHADE = '#81502f', HAIR = '#2a2420', BLUE = '#2f6b8f', WHITE = '#e8eef0', STRAW = '#bf9a52'
    const pr = bodyProf({ chest: 1.1, waist: 1.0, hip: 1.0, shoulder: 1.08, depth: 1.05 })
    const stubble = new THREE.Color('#5b4132')
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, lip: '#9a5b45', blush: '#c26a4c', blushAmt: 0.4, brow: HAIR, age: 0.5, jaw: 1.18, cheek: 1.05, width: 1.02, chin: 1.4, noseL: 1.1, noseW: 1.2, eyeUp: 0.66, eyeLo: 0.55, eyeTilt: -0.04, browW: 0.0125, browTilt: 0.15, mouthW: 0.024, smile: 0.35, tint: (c, x, y) => { c.lerp(stubble, 0.34 * smoothstep(0.075, 0.045, y - Math.abs(x) * 0.25)) } }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 1.22)
    hairCap(m, h, { col: HAIR, hi: '#6b625a', grey: '#a8a299', line: hairline(LINE), th: 0.012, n: 26, ridge: 0.003 })
    for (let i = 0; i < 12; i++) m.add('hair', headLock(h, [1.7 + i * 0.27, 0.11], [1.75 + i * 0.27, 0.02], 0.034, 0.015, { off: 0.009, lift: 0.006, tip: 0.1 }), 'head', i % 3 ? HAIR : '#4a413a')
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) m.add('hair', cheekLock(h, s * (1.05 + i * 0.1), 0.055 + i * 0.012, 0.035, 0.018, 0.006, 0.002), 'head', HAIR)
    wearKasa(m, 0.27, 0.115, STRAW, '#7a2f28')
    // sleeveless wave-pattern coat on bare chest, belly band, rolled shorts
    m.add('skin', sweep(pr.rings([1.45, 1.43, 1.4, 1.35, 1.28, 1.2, 1.12, 1.04, 0.98], -0.006), { seg: 32, sub: 2 }), torsoSkin, SKIN, { tint: (c, x, y, z) => { if (z > 0) c.lerp(new THREE.Color(SHADE), 0.55 * Math.exp(-((x / 0.008) ** 2)) * smoothstep(1.4, 1.34, y) + 0.5 * Math.exp(-(((y - 1.275 - Math.abs(x) * 0.12) / 0.009) ** 2)) * smoothstep(0.13, 0.1, Math.abs(x))) } })
    coat(m, pr, { y1: 0.83, off: 0.014, gap: (y) => mix(0.5, 0.75, (1.46 - y) / 0.6), flare: 0.035, col: BLUE, lin: '#1d4560', pat: [PAT.waves, '#a9cfdd'], follow: 0.3, band: { col: '#173a52', w: 0.044, edge: WHITE }, hem: { col: WHITE, h: 0.02 } })
    m.add('cloth', pr.hoop(1.04, 0.17, 0.0, 0.006, { fold: (p, v) => 0.0016 * Math.sin(v * 30 + p * 2) }), torsoSkin, '#e6dcc4')
    m.add('silk', rope(Array.from({ length: 17 }, (_, i) => pr.pt((i / 16) * Math.PI * 2, 1.0, 0.016).p), 0.007, { sub: 3, loop: true }), torsoSkin, '#a3392e')
    seat(m, pr, '#3b4650')
    let lift = 0
    for (const s of [-1, 1]) {
      const X = s * J.shX
      m.add('cloth', sweep([{ p: [X - s * 0.045, 1.43, -0.004], a: 0.03, b: 0.05 }, { p: [X, 1.405, -0.004], a: 0.058, b: 0.07 }, { p: [X + s * 0.012, 1.35, -0.002], a: 0.062, b: 0.074 }, { p: [X + s * 0.014, 1.315, 0], a: 0.064, b: 0.076 }], { seg: 18, sub: 2, thick: 0.005, caps: 1 }), armSkin(s), BLUE, { pat: [PAT.waves, '#a9cfdd'], lin: '#1d4560', face: (_u, v) => (v > 0.9 ? WHITE : undefined) })
      addArm(m, s, SKIN, SHADE, 'grip', 1.16, 1.43)
      m.add('cloth', trouser(s, [[0.985, 0.004], [0.9, 0.008], [0.7, 0.018], [0.54, 0.022]], 0.545, { fold: crease(0.003, 5, s) }), legSkin(s, 0.05), '#3b4650', { lin: '#262e36', face: (_u, v) => (v > 0.88 ? '#54626e' : undefined) })
      addLeg(m, s, SKIN, SHADE, 1.08, 0.62)
      addFoot(m, s, 'bare', SKIN, SHADE)
      lift = addShoe(m, s, 'waraji', { sole: '#8f7444', bed: '#b8985c', strap: '#7a6238' })
    }
    // bamboo rod; the line hangs from its tip on a bone of its own
    const a = held(m, 'rod', -1), G = fist(-1), bend = (y: number): V3 => [0, y, 0.1 * (y / ROD) ** 2.4]
    a('wood', tube([-0.42, -0.1, 0.4, 0.9, 1.4, ROD].map(bend).map((q, i) => (i < 2 ? [0, q[1] || -0.42, 0] as V3 : q)), [0.0125, 0.0115, 0.0095, 0.0075, 0.005, 0.0028], { seg: 7, sub: 4, fold: (_p, v) => 0.0016 * Math.max(0, Math.sin(v * 70) - 0.8) * 5, foldAmp: 0.003 }), '#b99b56')
    a('cloth', tube([[0, -0.1, 0], [0, 0.08, 0]], 0.0145, { seg: 8, sub: 1 }), '#7a2f28')
    const T: V3 = [G[0], G[1] + ROD, G[2] + 0.1]
    m.bone('line', 'rod', T)
    m.add('cloth', tube([T, [T[0], T[1] - 1.42, T[2]]], 0.0014, { seg: 3, sub: 1 }), 'line', '#e9e6da')
    m.add('wood', ball([T[0], T[1] - 1.42, T[2]], [0.018, 0.026, 0.018], 8), 'line', '#c8372c')
    // upturned tub for a seat, creel with the morning's catch
    m.bone('ground', '', [0, 0, 0])
    m.add('wood', sweep([{ p: [0, 0.425, -0.05], a: 0.17, b: 0.17 }, { p: [0, 0.41, -0.05], a: 0.182, b: 0.182 }, { p: [0, -0.02, -0.05], a: 0.215, b: 0.215 }], { seg: 24, sub: 1, linear: true, caps: 1, fold: (p) => 0.002 * Math.sign(Math.sin(p * 12)), foldAmp: 0.004 }), 'ground', '#8d6a42')
    for (const [y, q] of [[0.33, 0.19], [0.08, 0.211]]) m.add('straw', ringG([0, y, -0.05], q, 0.008, [Math.PI / 2, 0, 0]), 'ground', '#5f4526')
    m.add('straw', sweep([{ p: [0.44, 0.23, 0.02], a: 0.085, b: 0.085 }, { p: [0.44, 0.19, 0.02], a: 0.075, b: 0.075 }, { p: [0.44, 0.09, 0.02], a: 0.125, b: 0.125 }, { p: [0.44, -0.01, 0.02], a: 0.105, b: 0.105 }], { seg: 24, sub: 5, thick: 0.006, fold: (p, v) => 0.003 * Math.sin(p * 12) * Math.sin(v * 48), foldAmp: 0.003 }), 'ground', '#b08a4a')
    for (const [x, z, t] of [[0.42, 0.0, 0.3], [0.47, 0.035, -0.4]]) {
      m.add('metal', sweep([{ p: [0, 0, 0], a: 0.004, b: 0.004 }, { p: [0, 0.05, 0], a: 0.011, b: 0.024 }, { p: [0, 0.11, 0], a: 0.009, b: 0.018 }, { p: [0, 0.155, 0], a: 0.004, b: 0.008 }, { p: [0, 0.185, 0], a: 0.002, b: 0.028 }], { seg: 10, caps: 3 }).at([x, 0.14, z], [0.2, t * 3, t]), 'ground', '#9db0b8')
    }
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.1), nib = Math.max(0, Math.sin(t * 0.23)) ** 12 * Math.sin(t * 11)
    b.chest.rotation.x += br * 0.015
    b.head.rotation.x += 0.14 + 0.03 * Math.sin(t * 0.4)
    b.head.rotation.y = 0.12 * Math.sin(t * 0.21)
    reach(p, 'R', { to: [-0.13, 1.045 + nib * 0.008, 0.33], pole: [-1, -0.9, -0.2], fingers: [0.35, -0.7, 0.5], thumb: [0.05, 0.62, 1] })
    reach(p, 'L', { to: [0.12, 0.965, 0.3], pole: [1, -0.6, -0.3], fingers: [-0.45, -0.35, 0.85], thumb: [-0.5, 0.7, 0.2] })
  },
  move: shoulderRod,
  legs: (p) => sit(p, 0.3),
  acts: {
    stand: {
      upper(p) {
        p.b.chest.rotation.x += Math.sin(p.t * 1.1) * 0.015
        p.b.head.rotation.y = 0.45 * Math.sin(p.t * 0.3) * (1 - p.r.talk)
        shoulderRod(p)
      },
      props: rodBack,
    },
    adjust: {
      low: true,
      upper(p) { // draws the rod in and runs a hand along it, checking the line
        const { b, t } = p, k = 0.5 + 0.5 * Math.sin(t * 0.9)
        b.head.rotation.x += 0.1
        b.head.rotation.y = 0.1 + 0.1 * k
        reach(p, 'R', { to: [-0.13, 1.0, 0.26], pole: [-1, -0.9, -0.2], fingers: [0.35, -0.5, 0.6], thumb: [0.05, 0.8, 0.6] })
        reach(p, 'L', { to: [-0.01 + 0.03 * k, 1.13 + 0.12 * k, 0.28 + 0.07 * k], pole: [1, -0.5, -0.2], fingers: [-0.8, 0.1, 0.5], thumb: [0.05, 0.9, 0.5] })
      },
      legs: (p) => sit(p, 0.3),
      props: (p) => rodAt(p, [0.08, 1, 0.55], [0, -0.55, 1]),
    },
    doze: {
      low: true,
      upper(p) { // chin sinks, jerks up, sinks again
        const { b, t } = p, c = (t * 0.07) % 1, nod = (smoothstep(0, 0.8, c) - smoothstep(0.86, 0.9, c)) * (1 - p.r.talk)
        b.spine.rotation.x += 0.12 * nod
        b.chest.rotation.x += Math.sin(t * 0.8) * 0.025
        b.head.rotation.x += 0.15 + 0.4 * nod
        b.head.rotation.z = 0.12 * nod
        reach(p, 'R', { to: [-0.15, 1.02, 0.24], pole: [-1, -0.9, -0.2], fingers: [0.35, -0.3, 0.8], thumb: [0, 1, 0.2] })
        reach(p, 'L', { to: [0.12, 0.965, 0.3], pole: [1, -0.6, -0.3], fingers: [-0.45, -0.35, 0.85], thumb: [-0.5, 0.7, 0.2] })
      },
      legs: (p) => sit(p, 0.3),
      props: (p) => rodAt(p, [-0.12, 1, 0.12], [0, 0, 1]),
    },
    wash: {
      low: true,
      upper(p) { // rinses a hand in the pool
        const { b, t } = p, d = smoothstep(-0.3, 0.2, Math.sin(t * 0.5)) * (1 - p.r.talk)
        b.spine.rotation.x += 0.08 + d * 0.3
        b.chest.rotation.x += d * 0.18
        b.head.rotation.x += 0.1
        shoulderRod(p)
        reach(p, 'L', { to: [0.13 + 0.05 * d * Math.sin(t * 3), mix(1.05, 0.88, d), mix(0.26, 0.42, d)], pole: [1, -0.5, -0.2], fingers: [-0.2, mix(-0.2, -0.8, d), 0.8], thumb: [-1, 0.2, 0.2] })
      },
      legs: kneel,
      props: rodBack,
    },
  },
  props: (p, w) => (w > 0 ? rodBack(p) : rodAt(p, [0.04, 0.5 + 0.015 * Math.sin(p.t * 0.6), 1], [0, -1, 0.3])),
}

// ---------- 8. Tomoe, warrior ----------
const SHAFT = 1.05, POLE_GRIP: V3 = [0.028, -0.07, 0.004]
/** naginata drill: guard, raise, cut across, recover — [blade direction, right-hand height, reach, body twist] */
const KATA: [V3, number, number, number][] = [[[0.1, 0.3, 1], 1.08, 0.3, 0.1], [[-0.35, 1, -0.35], 1.32, 0.2, -0.5], [[0.75, -0.15, 0.8], 1.1, 0.38, 0.55], [[0.95, 0.25, 0.1], 1.08, 0.26, 0.75]]
const kata = (t: number) => {
  const c = (t * 0.26) % 1 * 4, i = Math.floor(c), f = smoothstep(i === 1 ? 0.55 : 0.2, i === 1 ? 0.95 : 0.9, c - i), a = KATA[i], b = KATA[(i + 1) % 4]
  return { d: a[0].map((v, k) => mix(v, b[0][k], f)) as V3, y: mix(a[1], b[1], f), z: mix(a[2], b[2], f), twist: mix(a[3], b[3], f) }
}
export const warrior: CharacterDef = {
  id: 'warrior', phaseOffset: 0.3, scale: 1.045,
  build(m) {
    const SKIN = '#d9a785', SHADE = '#a8735a', HAIR = '#5a1a1c', BLACK = '#1d1b22', RED = '#a3202a', NAVY = '#232b47', GOLD = '#c9a24c', STEEL = '#aab2bc'
    const pr = bodyProf({ chest: 0.98, waist: 0.86, hip: 0.98, shoulder: 0.98, bust: 0.014 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, lip: '#a8483f', blushAmt: 0.15, brow: '#3a1214', iris: '#7a4a1c', jaw: 0.95, cheek: 1.04, width: 0.97, length: 1.03, chin: 1.0, noseL: 0.98, noseW: 0.8, eyeUp: 0.84, eyeLo: 0.7, eyeTilt: 0.24, lash: 1.6, browY: 0.1345, browW: 0.0078, browTilt: 0.6, browArch: 0.003, mouthW: 0.0205, smile: 0.1 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.94)
    m.add('skin', band([0, 1, 2, 3].map((i) => ({ p: h.front(0.034 + i * 0.0058, 0.096 - i * 0.0125, 0.0012), n: [0.5, 0.1, 1] as V3 })), [0.001, 0.0042, 0.0036, 0.001], 0.0022), 'head', '#b5635a') // old scar
    hairCap(m, h, { col: HAIR, hi: '#8d2d2c', line: hairline(LINE), th: 0.011, n: 36, ridge: 0.0022, flow: 0.3 })
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) m.add('hair', headLock(h, [s * (0.12 + k * 0.1), 0.2], [s * (0.55 + k * 0.42), 0.15 - k * 0.085], 0.028, 0.011, { off: 0.009, lift: 0.014, tip: 0.05 }), 'head', k ? HAIR : '#74211f')
    // high ponytail
    m.bone('hair', 'head', [0, J.chin + 0.2, -0.105])
    m.bone('hair2', 'hair', [0, J.chin - 0.03, -0.165])
    m.add('hair', ball([0, J.chin + 0.2, -0.1], [0.03, 0.028, 0.026], 10), 'head', HAIR)
    m.add('silk', ringG([0, J.chin + 0.208, -0.118], 0.021, 0.0075, [0.5, 0, 0]), 'head', GOLD)
    const r = rng(3), tailSkin = (_x: number, y: number): [string, number][] => { const c = smoothstep(J.chin + 0.03, J.chin - 0.1, y); return [['hair', 1 - c], ['hair2', c]] }
    for (let i = 0; i < 13; i++) { const x = ((i % 7) - 3) * 0.0135, d = i > 6 ? 0.018 : 0, L = 0.5 - Math.abs(x) * 1.6 + r() * 0.05; m.add('hair', lock([[x * 0.4, J.chin + 0.21, -0.12 - d], [x, J.chin + 0.2, -0.165 - d], [x * 1.5, J.chin + 0.08, -0.19 - d], [x * 1.5, J.chin - L * 0.45, -0.185 - d], [x * 0.7, J.chin - L, -0.16 - d]], [x * 5, 0.1, -1], 0.032, 0.017, 0.06, 0.7, { sub: 3 }), tailSkin, i % 3 ? HAIR : '#7c2624', { ao: [0.85, 1.12] }) }
    kimonoTop(m, pr, { col: '#e8dfd0', collars: [{ col: RED, w: 0.03 }, { col: '#e8dfd0', w: 0.036 }], x0: 0.046, end: [-0.07, 1.12] })
    // lacquered lamellar cuirass, row over row, tied with crimson lacing
    for (let i = 0; i < 7; i++) {
      const y = 1.325 - i * 0.043
      m.add('leather', sweep(pr.rings([y + 0.028, y, y - 0.024], 0.024).map((q, k) => ({ ...q, a: q.a + k * 0.003, b: q.b + k * 0.003, b2: (q.b2 ?? q.b) + k * 0.003 })), { seg: 60, sub: 1, thick: 0.005 }), torsoSkin, i % 2 ? '#26222b' : BLACK, { rim: '#5b5662', ao: [0.75, 1.3], face: (u, v) => (v < 0.45 && (u * 20) % 1 < 0.3 ? RED : undefined) })
    }
    for (const s of [-1, 1]) m.add('leather', band([pr.x(s * 0.1, 1.325, 0.031), pr.x(s * 0.1, 1.39, 0.016), { p: [s * 0.1, 1.455, -0.012], n: [s * 0.3, 1, 0] }, pr.x(s * 0.1, 1.39, 0.016, true), pr.x(s * 0.1, 1.325, 0.031, true)], 0.045, 0.01), torsoSkin, BLACK)
    m.add('metal', disc(0.028, 0.006, pr.pt(0, 1.27, 0.038).p, [Math.PI / 2, 0, 0], 20), torsoSkin, GOLD)
    sash(m, pr, 1.015, 0.07, 0.028, [RED, '#7d1820'], { mat: 'silk' })
    knot(m, pr.pt(0.5, 1.015, 0.044), 1, RED, torsoSkin, { mat: 'silk', tails: [0.2, 0.26], spread: 0.15 })
    // skirt panels
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) {
      const a = (i + 0.5) * (Math.PI / 3), y = 0.95 - k * 0.055, q = 0.012 + k * 0.012
      m.add('leather', sweep([0.03, 0, -0.03].map((d, j) => ({ p: [0, y + d, 0] as V3, a: 0.178 + q + j * 0.003, b: 0.128 + q + j * 0.003, b2: 0.138 + q + j * 0.003, n: 2.3 })), { seg: 9, sub: 1, arc: [a - 0.46, a + 0.46], thick: 0.005 }), skirtSkin(0.9), k % 2 ? '#26222b' : BLACK, { rim: '#5b5662', ao: [0.8, 1.25], face: (u, v) => (v < 0.45 && (u * 3) % 1 < 0.34 ? RED : undefined) })
    }
    seat(m, pr, NAVY)
    let lift = 0
    for (const s of [-1, 1]) {
      const X = s * J.shX, arc: [number, number] = s > 0 ? [0.1, Math.PI - 0.1] : [-Math.PI + 0.1, -0.1]
      hakama(m, s, NAVY, '#141a30', [PAT.stripe, '#303b60'], RED)
      addSleeve(m, s, { off: [[1.44, 0.005], [1.3, 0.013], [1.1, 0.022], [1.03, 0.014]], y1: 1.03, fold: crease(0.004, 5, s) }, 'cloth', RED, { lin: '#6d141b' })
      for (let i = 0; i < 4; i++) { const y = 1.39 - i * 0.045, k = i * 0.004; m.add('leather', sweep([...(i ? [] : [{ p: [X - s * 0.012, y + 0.052, 0] as V3, a: 0.014, b: 0.035 }]), { p: [X + s * 0.006, y + 0.026, 0], a: 0.06 + k, b: 0.068 + k }, { p: [X + s * 0.016, y, 0], a: 0.07 + k, b: 0.076 + k }, { p: [X + s * 0.02, y - 0.028, 0], a: 0.073 + k, b: 0.079 + k }], { seg: 21, sub: 2, arc, thick: 0.006 }), armSkin(s), i % 2 ? '#26222b' : BLACK, { rim: i === 3 ? GOLD : '#5b5662', ao: [0.75, 1.3], face: (u, v) => (v > 0.45 && v < 0.72 && (u * 7) % 1 < 0.32 ? RED : undefined) }) }
      m.add('leather', sweep(armRings(s, 0.01, 1.05, 0.9), { seg: 14, sub: 2, thick: 0.004 }), sleeveSkin(s, 0.03), BLACK, { rim: GOLD })
      for (const d of [-0.5, 0, 0.5]) { const a = s * (Math.PI / 2 + d); m.add('metal', tube([1.03, 0.98, 0.92].map((y) => [X + Math.sin(a) * mix(0.03, 0.049, smoothstep(0.9, 1.04, y)) * 1.12, y, Math.cos(a) * 0.05]), 0.004, { seg: 5, sub: 2 }), sleeveSkin(s, 0.03), STEEL) }
      addArm(m, s, SKIN, SHADE, s > 0 ? 'relaxed' : 'grip', 0.94)
      addFoot(m, s, 'tabi', '#1f2028', SHADE)
      lift = addShoe(m, s, 'waraji', { sole: '#8f7444', bed: '#b8985c', strap: RED })
      m.add('silk', legHoop(s, 0.12, 0.02, 0.004), legSkin(s), RED)
    }
    // naginata
    const a = held(m, 'pole', -1)
    a('wood', tube([[0, -SHAFT, 0], [0, 0.72, 0]], [0.0145, 0.0135], { seg: 10, sub: 1 }), '#4a1c18')
    a('metal', tube([[0, -SHAFT, 0], [0, -SHAFT + 0.07, 0]], [0.013, 0.017], { seg: 10, sub: 1 }), GOLD)
    for (const y of [0.42, 0.5, 0.58, 0.7]) a('metal', disc(0.017, 0.014, [0, y, 0]), GOLD)
    a('metal', disc(0.034, 0.008, [0, 0.725, 0], [0, 0, 0], 16), GOLD)
    a('metal', sweep([{ p: [0, 0.73, 0], a: 0.0055, b: 0.016 }, { p: [0, 0.88, 0.004], a: 0.005, b: 0.02 }, { p: [0, 1.02, 0.026], a: 0.0042, b: 0.022 }, { p: [0, 1.12, 0.066], a: 0.0014, b: 0.004 }], { seg: 10, sub: 5, caps: 3 }), '#d3dae2', [0.95, 1.1])
    m.bone('tassel', 'pole', [fist(-1)[0], fist(-1)[1] + 0.69, fist(-1)[2]])
    tail(m, [fist(-1)[0], fist(-1)[1] + 0.69, fist(-1)[2] + 0.018], 0.2, [0.012, 0.03], [0, 0, 1], 'tassel', RED, { mat: 'silk' })
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.2)
    b.chest.rotation.x = -0.035 + br * 0.012
    b.spine.rotation.y = 0.1
    b.head.rotation.set(-0.02, -0.08 + 0.34 * Math.tanh(Math.sin(t * 0.3) * 2.5), 0)
    reach(p, 'R', { world: true, to: [-0.3, 1.12 + br * 0.003, 0.19], pole: [-0.8, -1, -0.4], fingers: [0.35, -0.05, 1], thumb: [0, 1, 0] })
    // left fist on the hip
    reach(p, 'L', { to: [0.2, 1.035, 0.035], pole: [1, -0.05, -0.55], fingers: [-0.6, -0.55, 0.45], thumb: [0.1, 0.6, 1] })
  },
  move: (p) => reach(p, 'R', { to: [-0.3, 1.1, 0.19 - p.sn * 0.05], pole: [-0.8, -1, -0.4], fingers: [0.35, -0.05, 1], thumb: [0, 1, 0] }),
  acts: {
    kata: {
      upper(p) {
        const { b, t } = p, k = kata(t), go = 1 - p.r.talk, n = new THREE.Vector3(...k.d).normalize()
        b.spine.rotation.y = k.twist * 0.45 * go
        b.chest.rotation.y = k.twist * 0.35 * go
        b.head.rotation.set(0.02, -k.twist * 0.6 * go, 0)
        const R: V3 = [-0.1, k.y, k.z], L: V3 = [R[0] - n.x * 0.36 + 0.06, R[1] - n.y * 0.36, Math.max(0.1, R[2] - n.z * 0.36)]
        const across: V3 = [0.8, -0.2, 0.6]
        reach(p, 'R', { world: true, to: R, pole: [-1, -0.6, -0.2], fingers: across, thumb: k.d })
        reach(p, 'L', { world: true, to: L, pole: [1, -0.6, -0.2], fingers: [-0.8, -0.2, 0.6], thumb: k.d })
      },
      props(p) {
        orient(p, 'pole', kata(p.t).d, [0, -1, 0.5])
        p.b.pole.position.set(...POLE_GRIP)
        orient(p, 'tassel', [0.05 * Math.sin(p.t * 1.4), 1, 0.05])
      },
    },
    rest: {
      low: true,
      upper(p) { // one knee down, weight on the planted shaft
        const { b, t } = p, br = Math.sin(t)
        b.chest.rotation.x = 0.05 + br * 0.015
        b.head.rotation.set(0.1, 0.3 * Math.sin(t * 0.22) * (1 - p.r.talk), 0)
        reach(p, 'R', { world: true, to: [-0.27, 0.92, 0.26], pole: [-1, -0.8, -0.2], fingers: [0.35, -0.05, 1], thumb: [0, 1, 0] })
        reach(p, 'L', { to: [0.14, 0.98, 0.3], pole: [1, -0.4, -0.3], fingers: [-0.3, -0.3, 0.9], thumb: [-0.7, 0.5, 0.1] })
      },
      legs: kneel,
    },
  },
  props(p, w) {
    orient(p, 'pole', [0, 1, 0.02 + w * 0.06 * p.sn], [0.3, 0, 1])
    plant(p, 'pole', POLE_GRIP, SHAFT, w * 0.09)
    orient(p, 'tassel', [0.05 * Math.sin(p.t * 1.4), 1, 0.05])
  },
  swing: [{ bone: 'hair', rest: 0.05, gain: 0.7, max: 0.75, wind: 0.05 }, { bone: 'hair2', rest: 0.03, gain: 0.3, max: 0.35, wind: 0.07, phase: 1.4 }],
}

// ---------- 9. Kaede, travelling artist ----------
const CANVAS: V3 = [-0.12, 1.2, 0.6]
/** palette on the forearm */
const palm = (p: Pose) => reach(p, 'L', { to: [0.16, 1.06 + Math.sin(p.t * 1.4) * 0.004, 0.2], pole: [1, -1, -0.2], fingers: [-0.45, 0.05, 0.9], thumb: [0.85, 0.35, 0.4] })
export const artist: CharacterDef = {
  id: 'artist', phaseOffset: 3.7, scale: 0.98,
  build(m) {
    const SKIN = '#edc3a2', SHADE = '#bf8767', HAIR = '#8a4a26', OCHRE = '#d6a03c', TEAL = '#2f6f70', PURPLE = '#6a4690', CREAM = '#f0e8d6'
    const PAINT = ['#c8402f', '#2f6fb0', '#4d9a5a', '#f0e8d6', '#6a4690'].map((c) => new THREE.Color(c))
    const pr = bodyProf({ chest: 0.92, waist: 0.86, hip: 0.95, shoulder: 0.9, depth: 0.93, bust: 0.012 })
    const h = new Head(dressed({ skin: SKIN, shade: SHADE, lip: '#c4604f', blush: '#ea8f74', blushAmt: 0.5, brow: '#6a3618', iris: '#3f7a5a', jaw: 0.94, cheek: 1.05, width: 0.99, length: 0.96, chin: 0.85, noseL: 0.8, noseW: 0.85, eyeR: 0.017, eyeUp: 1.12, eyeLo: 0.95, eyeTilt: 0.06, lash: 1.4, browY: 0.141, browW: 0.006, browArch: 0.007, mouthW: 0.0225, smile: 1.05 }))
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.83)
    hairCap(m, h, { col: HAIR, hi: '#b5703c', line: hairline(LINE), th: 0.013, n: 32 })
    const r = rng(21)
    for (let row = 0; row < 2; row++) for (let i = 0; i < 19; i++) { // bouncy chin-length bob
      const a = 0.95 + (i / 18) * (Math.PI * 2 - 1.9), o = h.at(a, 0.15 - row * 0.03, 0.009), n = h.out(a, 0.1), e = -0.005 - r() * 0.018, k = 0.02 + row * 0.006
      m.add('hair', lock([o.toArray() as V3, [o.x + n[0] * k, J.chin + 0.09, o.z + n[2] * k], [o.x * 1.02 + n[0] * k * 1.3, J.chin + 0.03, o.z + n[2] * k * 1.3], [o.x * 0.9 + n[0] * k * 0.4, J.chin + e, o.z * 0.92 + n[2] * k * 0.4]], [n[0], 0, n[2]], 0.038, 0.017, 0.15, 0.85, { sub: 3 }), 'head', (i + row) % 3 ? HAIR : '#a05a30', { ao: [0.82, 1.12] })
    }
    for (const [a, b, y] of [[0.42, -0.62, 0.146], [0.36, -0.28, 0.142], [0.42, 0.08, 0.147], [0.5, 0.45, 0.15], [0.55, 0.78, 0.135]]) m.add('hair', headLock(h, [a * 0.6, 0.212], [b, y], 0.04, 0.014, { off: 0.009, lift: 0.012, tip: 0.12 }), 'head', HAIR)
    // soft cap worn askew, a spare brush behind the ear
    m.add('cloth', sweep([{ p: [0, 0.07, 0], a: 0.012, b: 0.012 }, { p: [0, 0.062, 0], a: 0.07, b: 0.072 }, { p: [0, 0.03, 0], a: 0.122, b: 0.126 }, { p: [0, 0.006, 0], a: 0.112, b: 0.118 }, { p: [0, -0.012, 0], a: 0.09, b: 0.099 }], { seg: 28, sub: 3, caps: 1, thick: 0.006, fold: (p, v) => 0.004 * Math.sin(p * 7) * Math.sin(v * 3.1) }).at([-0.012, J.chin + 0.2, -0.022], [-0.16, 0, 0.2]), 'head', PURPLE, { ao: [0.75, 1.1] })
    m.add('wood', tube([[0.088, J.chin + 0.135, 0.075], [0.094, J.chin + 0.12, -0.06]], [0.0032, 0.0042], { seg: 6, sub: 1 }), 'head', '#c99a5a')
    // paint gets everywhere
    const spots = Array.from({ length: 30 }, (_, i) => ({ y: 0.66 + r() * 0.7, u: r() * 6.28, s: 0.007 + r() * 0.013, c: PAINT[i % 5] }))
    const splash = (c: THREE.Color, x: number, y: number, z: number) => { const a = Math.atan2(x, z); for (const q of spots) { const d = Math.hypot(y - q.y, Math.atan2(Math.sin(a - q.u), Math.cos(a - q.u)) * 0.17); if (d < q.s) c.lerp(q.c, 0.9) } }
    kimonoTop(m, pr, { col: CREAM, collars: [{ col: TEAL, w: 0.03 }, { col: CREAM, w: 0.038 }], x0: 0.05, end: [-0.08, 1.06] })
    coat(m, pr, { y1: 0.74, off: 0.018, gap: (y) => mix(0.62, 0.7, (1.46 - y) / 0.7), flare: 0.045, col: OCHRE, lin: '#8a6420', band: { col: '#7a4a1c', w: 0.04 }, follow: 0.85 })
    m.add('cloth', sweep(pr.rings([1.0, 0.93], 0.034).concat([0.84, 0.74, 0.62].map((y, i) => ({ p: [0, y, 0] as V3, a: 0.215 + i * 0.008, b: 0.155 + i * 0.008, b2: 0.16, n: 2.3 }))), { seg: 40, sub: 8, arc: [-0.85, 0.85], thick: 0.004, fold: drape(0.005, 9, 15) }), skirtSkin(0.95), CREAM, { ao: [0.86, 1.03], tint: splash })
    sash(m, pr, 1.02, 0.075, 0.041, [TEAL, '#255a5c'])
    seat(m, pr, TEAL)
    let lift = 0
    for (const s of [-1, 1]) {
      hakama(m, s, TEAL, '#1a4446', [PAT.lattice, '#4a8a88'])
      addSleeve(m, s, { off: [[1.44, 0.011], [1.3, 0.024], [1.15, 0.036], [1.07, 0.026]], y1: 1.065, fold: crease(0.006, 4, s) }, 'cloth', OCHRE, { lin: '#8a6420' })
      m.add('cloth', legHoop(s, 0.14, 0.03, 0.003), legSkin(s), TEAL)
      addArm(m, s, SKIN, SHADE, s > 0 ? 'open' : 'pluck', 0.82)
      addFoot(m, s, 'tabi', CREAM, SHADE)
      lift = addShoe(m, s, 'geta', { sole: '#b98a54', strap: PURPLE })
    }
    m.add('skin', ball(h.front(-0.046, 0.075, 0.0005), [0.009, 0.0045, 0.0016], 7, [0, -0.6, 0.5]), 'head', '#2f6fb0')
    // palette on the left forearm, brush in the right hand
    m.bone('palette', 'haL', [J.shX, J.wrY - 0.05, 0])
    const pal = (g: Geo) => g.at([J.shX - 0.03, J.wrY - 0.07, 0.02], [0, 0, Math.PI / 2])
    m.add('wood', pal(disc(0.105, 0.009, [0, 0, 0], [0, 0, 0], 22)), 'palette', '#c08a50')
    ;['#c8402f', '#e0a82e', '#4d9a5a', '#2f6fb0', '#f0e8d6', '#6a4690'].forEach((c, i) => m.add('skin', pal(ball([Math.sin(i * 0.8 - 0.6) * 0.074, 0.008, Math.cos(i * 0.8 - 0.6) * 0.074], [0.018, 0.0075, 0.018], 8)), 'palette', c))
    const b = held(m, 'brush', -1)
    b('wood', tube([[0, -0.1, 0], [0, 0.03, 0], [0, 0.12, 0]], [0.003, 0.0048, 0.0052], { seg: 7, sub: 1 }), '#a83a30')
    b('hair', lock([[0, 0.115, 0], [0, 0.14, 0], [0, 0.17, 0]], [0, 0, 1], 0.014, 0.014, 0.05, 0.8), '#2f6fb0')
    // easel standing on the deck with the view half painted
    m.bone('ground', '', [0, 0, 0])
    const Y = -0.03, [cx, cy, cz] = CANVAS, e = (g: Geo) => g.at([cx, cy, cz], [0.13, 0, 0])
    for (const s of [-1, 1]) m.add('wood', tube([[cx + s * 0.06, 1.62, cz + 0.075], [cx + s * 0.3, Y, cz - 0.06]], 0.0135, { seg: 7, sub: 1 }), 'ground', '#8a6238')
    m.add('wood', tube([[cx, 1.6, cz + 0.085], [cx, Y, cz + 0.52]], 0.0135, { seg: 7, sub: 1 }), 'ground', '#7a5530')
    m.add('wood', block(0.62, 0.026, 0.05, [cx, cy - 0.235, cz - 0.045]), 'ground', '#8a6238')
    m.add('wood', e(block(0.6, 0.44, 0.02, [0, 0, 0.004], [0, 0, 0], 0.2)), 'ground', '#e9dfc8')
    const sky = new THREE.Color('#f3c98a'), high = new THREE.Color('#8fb7cf'), far = new THREE.Color('#7f93b4'), near = new THREE.Color('#3f5f58'), sun = new THREE.Color('#e0563a'), sea = new THREE.Color('#dfe6e2')
    m.add('skin', e(fromThree(new THREE.PlaneGeometry(0.55, 0.39, 54, 38)).at([0, 0, -0.0075], [0, Math.PI, 0])), 'ground', '#ffffff', {
      ao: [1, 1],
      tint: (c, x, y) => {
        const X = -(x - cx) / 0.55, V = (y - cy) / 0.38, peak = 0.3 - Math.abs(X - 0.12) * 1.5 + 0.03 * Math.sin(X * 40), hill = -0.06 + 0.1 * Math.sin(X * 7 + 2) + 0.02 * Math.sin(X * 31)
        c.copy(sky).lerp(high, smoothstep(0, 0.5, V))
        if (Math.hypot(X + 0.24, (V - 0.2) * 0.7) < 0.075) c.copy(sun)
        if (V < peak) c.copy(far).lerp(sea, smoothstep(0.17, 0.24, V))
        if (V < hill) c.copy(near)
        if (V < -0.24) c.copy(sea).lerp(high, 0.5 + 0.5 * Math.sin(V * 90 + X * 6))
        if (X > 0.36 && V < 0.1 + 0.05 * Math.sin(X * 50) || Math.max(Math.abs(X), Math.abs(V)) > 0.475) c.set('#f6efde') // unfinished corner
      },
    })
    for (const [x, c] of [[0.38, '#5a7a9a'], [0.47, '#c9b48e']] as const) m.add('metal', sweep([{ p: [x, 0.14, 0.42], a: 0.034, b: 0.034 }, { p: [x, 0.08, 0.42], a: 0.036, b: 0.036 }, { p: [x, Y, 0.42], a: 0.03, b: 0.03 }], { seg: 12, sub: 1, thick: 0.004, caps: 2 }), 'ground', c)
    for (let i = 0; i < 4; i++) m.add('wood', tube([[0.38, 0.0, 0.42], [0.36 + i * 0.02, 0.26 + (i % 2) * 0.03, 0.4 + (i % 3) * 0.02]], [0.004, 0.0055], { seg: 5, sub: 1 }), 'ground', ['#c99a5a', '#a83a30', '#5a3a22', '#d9b46a'][i])
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.4), paint = smoothstep(-0.35, 0.15, Math.sin(t * 0.37)) * (1 - p.r.talk)
    b.chest.rotation.x += br * 0.012
    b.spine.rotation.z = (1 - paint) * 0.03
    b.head.rotation.set(mix(-0.06, 0.12, paint), mix(0.3 * Math.sin(t * 0.3), 0.1 * Math.sin(t * 0.9), paint), mix(0.1, -0.03, paint))
    const dab = paint * Math.sin(t * 2.6)
    reach(p, 'R', { to: [-0.16 + 0.06 * Math.sin(t * 0.8) * paint, mix(1.09, 1.21, paint) + dab * 0.025, mix(0.27, 0.37, paint)], pole: [-0.9, -1, -0.1], fingers: [0.35, mix(0, 0.1, paint), 1], thumb: [0.45, 1, 0.25] })
    palm(p)
  },
  move: palm,
  acts: {
    observe: {
      upper(p) { // head on one side, brush by the chin, weight on the back foot
        const { b, t } = p, go = 1 - p.r.talk, k = Math.sin(t * 0.45)
        b.spine.rotation.set(-0.06, 0, 0.04 * k * go)
        b.chest.rotation.x += Math.sin(t * 1.4) * 0.012
        b.head.rotation.set(0.04, 0.12 * Math.sin(t * 0.31) * go, 0.2 * k * go)
        reach(p, 'R', { to: [-0.055, 1.36 + 0.01 * k, 0.21], pole: [-0.8, -1, 0.1], fingers: [0.35, 0.8, 0.1], thumb: [0.8, 0.2, -0.3] })
        palm(p)
      },
    },
    stand: {
      upper(p) {
        p.b.head.rotation.set(-0.06, 0.5 * Math.sin(p.t * 0.33) * (1 - p.r.talk), 0.06 * Math.sin(p.t * 0.5))
        p.b.elR.rotation.x = -0.35
        p.b.shR.rotation.z = -0.1
        palm(p)
      },
    },
  },
  props: (p) => orient(p, 'brush', [0.15, 0.35, 1], [0, 1, 0]),
}

export const FOLK = [monk, merchant, maiden, apprentice, herbalist, storyteller, fisherman, warrior, artist]
