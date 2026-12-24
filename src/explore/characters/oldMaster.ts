// A. Old Master — keeper of the Grand Mansion: ivory layered robes under a long haori, wide sleeves, pressed
// hakama, geta, juzu beads, and a gnarled staff that always rests on the ground.
import { addArm, addFoot, addHead, addNeck, addShoe, cheekLock, hairCap, hairline, Head, trouser } from './anatomy'
import { addSleeve, beads, bodyProf, coat, curve, kimonoTop, knot, robe, sash, tail } from './garments'
import { ball, disc, drape, J, legSkin, lock, mix, pleats, rng, rope, seatSkin, skirtSkin, sweep, torsoSkin, tube, type V3 } from './kit'
import { PAT } from './materials'
import { orient, plant, reach, type CharacterDef } from './rig'

const SKIN = '#cf9f7a', SHADE = '#9c6a4c', WHITE = '#e6e3dc', IVORY = '#ece4d0', GOLD = '#a98a4c', WOOD = '#6a4a30'
const GRIP: V3 = [0.028, -0.07, 0.004], BELOW = 1.0

export const oldMaster: CharacterDef = {
  id: 'oldMaster',
  phaseOffset: 0.4,
  scale: 0.985,
  stoop: 0.2,
  stride: 0.86,
  legSwing: 0.84,
  build(m) {
    const pr = bodyProf({ chest: 0.95, waist: 0.97, hip: 0.96, shoulder: 0.95 })
    const h = new Head({
      skin: SKIN, shade: SHADE, lip: '#a86c58', blush: '#c98468', blushAmt: 0.25, brow: WHITE, iris: '#3b3029', age: 1,
      jaw: 0.95, cheek: 1.02, width: 0.97, length: 1.03, noseL: 1.12, noseW: 1.08, eyeUp: 0.72, eyeLo: 0.62, eyeTilt: -0.12, lash: 0.6,
      browY: 0.139, browW: 0.0125, browTilt: -0.45, browArch: 0.004, browLen: 0.046, mouthW: 0.021, smile: 0.35, lipFull: 0.75,
    })
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.92)
    // swept-back silver hair, high forehead, tied topknot, long tail down the back
    hairCap(m, h, { col: '#cfccc6', hi: '#f1efea', line: hairline([[0, 0.196], [0.5, 0.188], [0.9, 0.156], [1.25, 0.132], [1.5, 0.114], [1.8, 0.1], [2.2, 0.05], [Math.PI, 0.026]]), th: 0.0085, n: 34, ridge: 0.002, flow: 0.5 })
    const top: V3 = [0, J.chin + 0.252, -0.036]
    m.add('hair', ball(top, [0.024, 0.021, 0.026], 12), 'head', '#e2dfd8')
    m.add('silk', disc(0.0165, 0.014, [0, top[1] - 0.017, -0.034], [-0.15, 0, 0]), 'head', GOLD)
    m.add('wood', tube([[-0.05, top[1] + 0.003, -0.036], [0.05, top[1] + 0.006, -0.036]], [0.0032, 0.0024]), 'head', WOOD)
    m.bone('hair', 'head', [0, J.chin + 0.07, -0.088])
    const r = rng(4)
    for (let i = 0; i < 11; i++) {
      const x = (i - 5) * 0.0145, z = -0.092 + Math.abs(x) * 0.28, L = 0.29 - Math.abs(x) * 1.1 + r() * 0.03
      m.add('hair', lock([[x * 0.9, J.chin + 0.105, z + 0.004], [x, J.chin + 0.04, z - 0.008], [x * 1.1, J.chin - L * 0.4, z - 0.022], [x * 0.9 + (r() - 0.5) * 0.02, J.chin - L * 0.8, z - 0.018], [x * 0.7, J.chin - L, z - 0.012]], [x * 4, 0, -1], 0.03, 0.014, 0.06, 0.8, { sub: 3 }), (_x, y) => (y > J.chin + 0.06 ? [['head', 1]] : [['hair', 1]]), i % 2 ? '#d6d3cc' : '#eeece6')
    }
    // beard: three tiers of overlapping locks from sideburns, jaw and chin, plus a parted moustache
    m.bone('beard', 'head', [0, J.chin + 0.02, 0.07])
    const beardSkin = (_x: number, y: number): [string, number][] => { const t = Math.max(0, Math.min(1, (J.chin + 0.03 - y) / 0.09)); return [['head', 1 - t], ['beard', t]] }
    for (let tier = 0; tier < 3; tier++)
      for (let i = 0; i < 13; i++) {
        const u = (i - 6) / 6, a = u * (1.0 - tier * 0.12), jaw = Math.abs(u), y0 = 0.018 + 0.05 * jaw ** 1.5 + tier * 0.0085, s = h.at(a, y0, 0.002), L = mix(0.215, 0.05, jaw ** 0.8) * (1 - tier * 0.17) + r() * 0.014, dx = -s.x * 0.42 * (1 - jaw * 0.4)
        const n: V3 = [Math.sin(a), 0.15, Math.cos(a)]
        m.add('hair', lock([[s.x, s.y + 0.004, s.z - 0.003], [s.x + n[0] * 0.004, s.y - L * 0.25, s.z + n[2] * 0.012 * (1 - 0.7 * jaw)], [s.x + dx * 0.55, s.y - L * 0.62, s.z + 0.01 - jaw * 0.012], [s.x + dx, s.y - L, s.z - 0.002 - jaw * 0.02]], n, 0.026 - 0.007 * jaw, 0.013 - 0.007 * jaw, 0.05, 0.75, { sub: 3 }), beardSkin, (i + tier) % 2 ? '#dedbd4' : '#f3f1ec', { ao: [1, 0.9] })
      }
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) m.add('hair', cheekLock(h, s * (0.88 + (i % 6) * 0.115), 0.05 + (i % 6) * 0.012 - (i > 5 ? 0.02 : 0), 0.05, 0.021, 0.009, 0.005), 'head', i % 2 ? '#dedbd4' : '#f3f1ec')
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) m.add('hair', lock([h.front(s * 0.003, 0.0655 - k * 0.003, 0.003), h.front(s * 0.018, 0.061 - k * 0.003, 0.006), h.front(s * 0.031, 0.044 - k * 0.004, 0.008), [s * (0.036 - k * 0.004), J.chin - 0.004 - k * 0.012, 0.083]], [s * 0.35, 0.1, 1], 0.0125, 0.009, 0.05, 0.6), 'head', k % 2 ? '#e2dfd8' : '#f5f3ee')

    // robes
    kimonoTop(m, pr, { col: IVORY, off: 0.003, collars: [{ col: '#f6f3ea', w: 0.03 }, { col: '#c9b791', w: 0.034 }, { col: IVORY, w: 0.044 }], x0: 0.05, end: [-0.09, 1.04] })
    m.add('cloth', sweep(pr.rings([1.02, 0.96, 0.9], -0.015).concat([{ p: [0, 0.845, 0], a: 0.13, b: 0.07, b2: 0.085 }, { p: [0, 0.82, 0], a: 0.05, b: 0.03 }]), { seg: 24, sub: 1 }), seatSkin, '#b9ad97')
    m.add('cloth', robe(pr, { y1: 0.5, flare: 0.045, off: 0.013, overlap: 0.5 }), skirtSkin(), IVORY, { ao: [0.84, 1.02], lin: '#cbbd9d', face: (_u, v) => (v > 0.93 ? '#cdbb94' : undefined) })
    coat(m, pr, { y1: 0.36, off: 0.024, gap: (y) => mix(0.62, 0.95, (1.46 - y) / 1.1), flare: 0.075, col: '#ded2b6', lin: '#b9a884', pat: [PAT.waves, '#f1ead8'], follow: 0.95, band: { col: '#bda678', w: 0.046, edge: '#8f7440' }, hem: { col: '#bda678', h: 0.03 }, fold: drape(0.011, 6, 13, 0.5, 0) })
    // haori cord with tassel
    m.add('silk', tube(curve([pr.x(0.085, 1.21, 0.036).p, [0.035, 1.182, 0.156], [-0.035, 1.182, 0.156], pr.x(-0.085, 1.21, 0.036).p], 12), 0.0036, { seg: 6, sub: 1 }), torsoSkin, GOLD)
    m.add('silk', ball([0, 1.18, 0.158], 0.0085, 8), torsoSkin, GOLD)
    for (const s of [-1, 1]) m.add('silk', tube([[s * 0.004, 1.178, 0.158], [s * 0.008, 1.14, 0.158], [s * 0.01, 1.105, 0.156]], [0.003, 0.0055, 0.0075], { seg: 7 }), torsoSkin, '#b99a5c')
    sash(m, pr, 1.03, 0.115, 0.012, ['#8f7748', '#a08855', '#7f6a40'], { mat: 'silk', pat: [PAT.lattice, '#e4d8b8'] })
    knot(m, pr.pt(0.2, 1.03, 0.03), 0.95, '#a08855', torsoSkin, { mat: 'silk', tails: [0.2, 0.24], spread: 0.12 })
    // juzu: long loop round the neck, short strand on the sash
    beads(m, curve([[0, 1.476, -0.106], [0.088, 1.482, -0.03], pr.x(0.082, 1.415, 0.034).p, pr.x(0.07, 1.33, 0.032).p, pr.x(0.045, 1.24, 0.036).p, pr.x(0, 1.205, 0.038).p, pr.x(-0.045, 1.24, 0.036).p, pr.x(-0.07, 1.33, 0.032).p, pr.x(-0.082, 1.415, 0.034).p, [-0.088, 1.482, -0.03], [0, 1.476, -0.106]], 70), 0.0085, torsoSkin, ['#5b3a24', '#b18a48'])
    tail(m, [0, 1.19, pr.x(0, 1.19, 0.042).p[2]], 0.05, [0.006, 0.014], [0, 0, 1], torsoSkin, '#7a3b30', { mat: 'silk' })

    let lift = 0
    for (const s of [-1, 1]) {
      addSleeve(m, s, { off: [[1.44, 0.008], [1.3, 0.016], [1.1, 0.026], [0.88, 0.032]], y1: 0.885, bag: [[1.25, 0], [1.1, 0.04], [0.885, 0.095]] }, 'cloth', '#f6f3ea', { lin: '#ddd2b9' })
      addSleeve(m, s, { off: [[1.44, 0.016], [1.36, 0.022], [1.2, 0.036], [1.0, 0.05], [0.92, 0.054]], y1: 0.925, bag: [[1.28, 0], [1.12, 0.07], [0.925, 0.155]], fold: drape(0.009, 4, 9, s, 0.1) }, 'cloth', '#ded2b6', { pat: [PAT.waves, '#f1ead8'], lin: '#b9a884', face: (_u, v) => (v > 0.94 ? '#bda678' : undefined) })
      addArm(m, s, SKIN, SHADE, s > 0 ? 'relaxed' : 'grip', 0.88)
      m.add('cloth', trouser(s, [[0.985, 0.006], [0.9, 0.008], [0.7, 0.03], [0.4, 0.05], [0.12, 0.066]], 0.115, { fold: pleats(0.0065, 9), foldAmp: 0.008, seg: 27 }), legSkin(s, 0.09), '#c3b79f', { ao: [0.8, 1.02], lin: '#8f836c' })
      addFoot(m, s, 'tabi', '#f1ede2', SHADE)
      lift = addShoe(m, s, 'geta', { sole: '#a77c4c', strap: '#4a3a34' })
    }

    // staff: natural twisted cane, polished grip binding, root-burl head and a hanging charm
    m.bone('staff', 'haR', [-J.shX + GRIP[0], J.wrY + GRIP[1], GRIP[2]])
    const S = (x: number, y: number, z: number): V3 => [-J.shX + GRIP[0] + x, J.wrY + GRIP[1] + y, GRIP[2] + z]
    m.add('wood', tube([S(0.004, -BELOW, 0), S(-0.006, -0.72, 0.004), S(0.006, -0.38, -0.004), S(0, -0.06, 0), S(0, 0.06, 0), S(-0.008, 0.3, 0.004), S(0.01, 0.46, -0.003), S(0.004, 0.58, 0.012), S(0.03, 0.66, 0.026), S(0.062, 0.655, 0.02), S(0.066, 0.61, 0.006), S(0.04, 0.592, 0)], [0.0125, 0.014, 0.0145, 0.0135, 0.0135, 0.016, 0.019, 0.021, 0.022, 0.019, 0.014, 0.007], { seg: 9, sub: 4, fold: (p, v) => 0.0022 * Math.sin(p * 3 + v * 26) + 0.0012 * Math.sin(p * 5 - v * 60), foldAmp: 0.003 }), 'staff', WOOD, { ao: [0.75, 1.15] })
    m.add('metal', disc(0.0155, 0.034, S(0.004, -BELOW + 0.017, 0)), 'staff', '#7d6a48')
    for (const y of [0.1, 0.12, 0.14]) m.add('silk', rope([[1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]].map(([a, b]) => S(a * 0.0165, y, b * 0.0165)), 0.0052, { sub: 4 }), 'staff', '#8c3f34')
    m.bone('charm', 'staff', S(0.064, 0.6, 0.01))
    m.add('silk', tube([S(0.064, 0.605, 0.01), S(0.064, 0.55, 0.01)], 0.002, { seg: 5 }), 'charm', '#8c3f34')
    m.add('metal', ball(S(0.064, 0.54, 0.01), 0.011, 9), 'charm', '#c9a24c')
    m.add('silk', tube([S(0.064, 0.53, 0.01), S(0.064, 0.495, 0.01), S(0.064, 0.465, 0.01)], [0.003, 0.006, 0.008], { seg: 7 }), 'charm', '#8c3f34')
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.1), nod = Math.max(0, Math.sin(t * 0.27)) ** 4
    b.chest.rotation.x += br * 0.013
    b.head.rotation.x += Math.sin(t * 0.23) * 0.04 + nod * 0.08
    b.head.rotation.y = Math.sin(t * 0.19) * 0.22
    reach(p, 'R', { world: true, to: [-0.285 + Math.sin(t * 0.5) * 0.004, 1.06 + br * 0.003, 0.235], pole: [-0.5, -1, -0.5], fingers: [0.3, -0.1, 1], thumb: [0, 1, 0.05] })
    // left hand strokes the beard now and then, otherwise rests at the sash
    const g = Math.max(0, Math.sin(t * 0.17 + 1)) ** 5
    reach(p, 'L', { to: [mix(0.09, 0.035, g), mix(1.075, 1.28, g) + br * 0.003 + g * Math.sin(t * 1.6) * 0.03, mix(0.2, 0.235, g)], pole: [0.9, -1, -0.2], fingers: [-1, mix(-0.12, 0.5, g), mix(0.12, 0.05, g)], thumb: [0, 1, 0.2] })
  },
  move(p) {
    reach(p, 'R', { to: [-0.29, 1.09, 0.2 - p.sn * 0.07 * (1 - p.run * 0.4)], pole: [-0.5, -1, -0.5], fingers: [0.25, -0.1, 1], thumb: [0, 1, 0.1] })
  },
  props(p, w) {
    orient(p, 'staff', [0.02 + Math.sin(p.t * 0.55) * 0.008, 1, w * (0.16 * p.sn + 0.12 * p.run)], [0.4, 0, 1])
    plant(p, 'staff', GRIP, BELOW, w * (0.05 * Math.max(0, Math.cos(p.ph)) + 0.12 * p.run) + p.r.air * 0.25)
    orient(p, 'charm', [0, 1, 0])
  },
  swing: [{ bone: 'hair', rest: 0.24, gain: 0.8, wind: 0.04 }, { bone: 'beard', rest: -0.02, gain: 0.35, max: 0.3, wind: 0.03, phase: 2 }],
}
