// C. Ordinary Villager — a neighbour on his way back from the fields: hanten jacket over an indigo kasuri kimono,
// work trousers gathered into cloth leggings, tenugui at the neck, canvas shoulder bag and straw sandals.
import { addArm, addFoot, addHead, addNeck, addShoe, hairCap, hairline, Head, headLock, legHoop, legRings, trouser } from './anatomy'
import { addSleeve, bodyProf, coat, crossStrap, kimonoTop, knot, sash } from './garments'
import { ball, crease, J, legSkin, mix, rng, seatSkin, sweep, torsoSkin, tube, type Geo, type V3 } from './kit'
import { PAT } from './materials'
import type { CharacterDef } from './rig'

const SKIN = '#d9a57c', SHADE = '#b0744f', INDIGO = '#3f5f86', CREAM = '#e9dfc8', TAN = '#a98a62', BROWN = '#6b4a31', TROUSER = '#8a7860'

export const villager: CharacterDef = {
  id: 'resident',
  phaseOffset: 1.7,
  build(m) {
    const pr = bodyProf()
    // ---- head
    const h = new Head({
      skin: SKIN, shade: SHADE, lip: '#bd7059', blush: '#dd8468', blushAmt: 0.4, brow: '#2a1e17', iris: '#4a2f1c',
      jaw: 1.06, cheek: 1.03, noseW: 1.12, noseL: 0.92, eyeUp: 1, eyeLo: 0.95, eyeTilt: 0.02, browY: 0.1385, browArch: 0.005, browTilt: -0.12, browW: 0.0085, mouthW: 0.0225, smile: 0.7, lipFull: 1.1,
    })
    addHead(m, h)
    addNeck(m, SKIN, SHADE)
    hairCap(m, h, { col: '#2b1e17', hi: '#4a3425', line: hairline([[0, 0.182], [0.45, 0.178], [0.85, 0.158], [1.15, 0.128], [1.45, 0.112], [1.75, 0.105], [2.1, 0.06], [Math.PI, 0.034]]), th: 0.013, n: 30, ridge: 0.0026 })
    // short tousled crop: overlapping locks swept from the crown
    const r = rng(12)
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 15; i++) {
        const a = -2.75 + (i / 14) * 5.5 + (r() - 0.5) * 0.2 + row * 0.12, front = Math.max(0, Math.cos(a)), y0 = 0.222 - row * 0.017, y1 = y0 - 0.05 - r() * 0.012 - (1 - front) * 0.016 * row
        const low = mix(0.055 + 0.03 * Math.max(0, 1 - Math.abs(Math.abs(a) - 1.5)), 0.162, front)
        m.add('hair', headLock(h, [a * 0.9, y0], [a + 0.16, Math.max(low, y1)], 0.034, 0.014, { off: 0.0105, lift: 0.006, tip: 0.12 }), 'head', i % 3 ? '#2b1e17' : '#3a291e', { ao: [0.8, 1.12] })
      }
    for (const [a, b, y] of [[-0.5, -0.68, 0.157], [-0.22, -0.36, 0.152], [0.05, -0.08, 0.156], [0.3, 0.2, 0.151], [0.58, 0.56, 0.155]]) m.add('hair', headLock(h, [a * 0.8, 0.213], [b, y], 0.036, 0.013, { off: 0.0085, lift: 0.009, tip: 0.08 }), 'head', '#33241b', { ao: [0.82, 1.15] })

    // ---- kimono, hanten, neck towel
    kimonoTop(m, pr, { col: INDIGO, pat: [PAT.kasuri, '#c9d3dc'], collars: [{ col: CREAM, w: 0.032 }, { col: '#304a6b', w: 0.04 }], x0: 0.052, end: [-0.095, 1.03] })
    coat(m, pr, {
      y1: 0.83, off: 0.017, gap: (y) => mix(0.62, 0.5, (1.46 - y) / 0.6), flare: 0.03, col: TAN, lin: '#5d6f84', pat: [PAT.sashiko, '#bda27b'],
      band: { col: BROWN, w: 0.042, edge: '#8c6847' }, hem: { col: '#7d6242', h: 0.022 },
    })
    // breast ties of the hanten
    for (const s of [-1, 1]) m.add('cloth', tube([[s * 0.078, 1.2, 0.128], [s * 0.05, 1.188, 0.139], [s * 0.012, 1.192, 0.139]], 0.0042, { seg: 6 }), torsoSkin, CREAM)
    knot(m, { p: [0, 1.192, 0.128], n: [0, 0, 1] }, 0.62, CREAM, torsoSkin, { tails: [0.12, 0.14], spread: 0.2 })
    for (const s of [-1, 1]) {
      addSleeve(m, s, { off: [[1.44, 0.004], [1.3, 0.01], [1.1, 0.014], [0.96, 0.018]], y1: 0.955, fold: crease(0.0035, 6, s) }, 'cloth', INDIGO, { pat: [PAT.kasuri, '#c9d3dc'], lin: CREAM })
      addSleeve(m, s, { off: [[1.44, 0.012], [1.36, 0.016], [1.2, 0.028], [1.06, 0.042]], y1: 1.045, bag: [[1.2, 0], [1.05, 0.035]] }, 'cloth', TAN, { pat: [PAT.sashiko, '#bda27b'], lin: '#5d6f84', face: (_u, v) => (v > 0.93 ? BROWN : undefined) })
      addArm(m, s, SKIN, SHADE, 'relaxed')
    }
    // ---- sash, trousers, leggings, sandals
    sash(m, pr, 1.015, 0.1, 0.008, ['#6e4a34', '#7d563c', '#64432f'])
    knot(m, pr.pt(0.35, 1.012, 0.02), 1, '#7d563c', torsoSkin, { tails: [0.12, 0.15] })
    let lift = 0
    m.add('cloth', sweep(pr.rings([1.02, 0.96, 0.9], -0.015).concat([{ p: [0, 0.845, 0], a: 0.13, b: 0.07, b2: 0.085 }, { p: [0, 0.82, 0], a: 0.05, b: 0.03 }]), { seg: 26, sub: 1 }), seatSkin, TROUSER, { ao: [0.8, 1] })
    for (const s of [-1, 1]) {
      m.add('cloth', trouser(s, [[0.985, 0.006], [0.9, 0.01], [0.7, 0.026], [0.5, 0.034], [0.38, 0.03], [0.3, 0.012]], 0.3, { fold: (p, v) => crease(0.004, 5, s)(p, v) * mix(0.3, 1, v) + 0.004 * Math.sin(p * 6 + s) }), legSkin(s, 0.075), TROUSER, { pat: [PAT.stripe, '#75654f'], ao: [0.84, 1.02] })
      // kyahan leggings: overlapping cloth with tied cords
      m.add('cloth', sweep(legRings(s, 0.007, 0.35, 0.09), { seg: 18, sub: 3, thick: 0.004, fold: (_p, v) => 0.0018 * Math.sin(v * 40) }), legSkin(s), CREAM, { ao: [0.82, 1], lin: '#b9ab8c' })
      for (const y of [0.315, 0.135]) m.add('cloth', legHoop(s, y, y > 0.3 ? 0.016 : 0.009, 0.004), legSkin(s), BROWN)
      m.add('cloth', tube([[s * (J.hipX + 0.052), 0.316, 0.022], [s * (J.hipX + 0.062), 0.28, 0.026], [s * (J.hipX + 0.056), 0.25, 0.028]], [0.004, 0.0048, 0.003], { seg: 6 }), legSkin(s), BROWN)
      addFoot(m, s, 'tabi', CREAM, SHADE)
      lift = addShoe(m, s, 'waraji', { sole: '#a08350', bed: '#c4a66c', strap: '#8c6a3c' })
    }
    // ---- canvas shoulder bag riding on the back of the left hip
    crossStrap(m, pr, 0.029, [-0.088, 1.43], [0.16, 1.0], 0.03, 'cloth', '#7a5a3c', 0.007, '#c9b48e')
    m.bone('bag', 'pelvis', [0.17, 1.0, -0.1])
    const B: V3 = [0.175, 0.9, -0.125], rot: V3 = [0, 2.2, 0], put = (g: Geo, c: string, mat: 'cloth' | 'wood' | 'leather' = 'cloth', pat?: [number, string]) => m.add(mat, g.at([0, 0, 0], rot).at(B), 'bag', c, { ao: [0.8, 1.05], pat })
    put(sweep([{ p: [0, 0.078, 0], a: 0.088, b: 0.022, n: 3.4 }, { p: [0, 0.02, 0], a: 0.094, b: 0.032, n: 3.2 }, { p: [0, -0.06, 0], a: 0.096, b: 0.036, n: 3.2 }, { p: [0, -0.092, 0], a: 0.082, b: 0.024, n: 3 }], { seg: 22, sub: 3, caps: 3, fold: (p, v) => 0.0025 * Math.sin(p * 7 + v * 4) }), '#cdbb96')
    put(sweep([{ p: [0, 0.086, -0.018], a: 0.09, b: 0.006, n: 4 }, { p: [0, 0.092, 0.006], a: 0.092, b: 0.006, n: 4 }, { p: [0, 0.07, 0.034], a: 0.093, b: 0.005, n: 4 }, { p: [0, -0.012, 0.0415], a: 0.09, b: 0.004, n: 4 }], { seg: 12, sub: 3, caps: 3 }), INDIGO, 'cloth', [PAT.sashiko, '#dfe5ea'])
    put(tube([[0, 0.004, 0.044], [0, -0.022, 0.05], [0, -0.03, 0.047]], 0.003, { seg: 6 }), BROWN)
    put(ball([0, -0.03, 0.05], [0.017, 0.0065, 0.0065], 8), '#5a3a22', 'wood')
    return lift
  },
  idle({ b, t }) {
    const br = Math.sin(t * 1.5), sway = Math.sin(t * 0.42)
    b.chest.rotation.x += br * 0.012
    b.spine.rotation.z = -sway * 0.012
    b.head.rotation.set(0.01 + Math.sin(t * 0.37) * 0.04, Math.sin(t * 0.29) * 0.28 + Math.sin(t * 0.13) * 0.12, sway * 0.03)
    b.shL.rotation.set(0.02 + br * 0.012, 0, 0.08)
    b.elL.rotation.x = -0.24
    // now and then a hand lifts to the bag strap
    const lift = Math.max(0, Math.sin(t * 0.21 - 0.6)) ** 6
    b.shR.rotation.set(-0.03 - br * 0.012 - lift * 0.55, 0, -0.08 + lift * 0.05)
    b.elR.rotation.set(-0.28 - lift * 1.7, -lift * 0.5, 0)
  },
  swing: [{ bone: 'bag', rest: 0, gain: 0.22, max: 0.18, wind: 0.01 }],
}
