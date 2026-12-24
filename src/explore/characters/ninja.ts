// B. Rogue Ninja — lean shinobi: hood and face cover, crimson scarf, fitted layers bound with wraps, one-sided
// shoulder guard, twin short blades crossed at the small of the back and tools strapped to the thigh.
import { addArm, addFoot, addHead, addNeck, addShoe, armRings, Head, legHoop, legRings, trouser } from './anatomy'
import { addSleeve, bodyProf, crossStrap, kimonoTop, knot, robe, sash } from './garments'
import { armSkin, ball, band, block, crease, disc, drape, J, legSkin, mix, ringG, rope, seatSkin, skirtSkin, sleeveSkin, smoothstep, sweep, torsoSkin, tube, type Geo, type MatKey, type Model, type SP, type V3 } from './kit'
import { PAT } from './materials'
import type { CharacterDef } from './rig'

const SKIN = '#cf9b76', SHADE = '#8f5e44', COAL = '#2c2e36', BLACK = '#1b1c22', GREY = '#474a54', CRIMSON = '#86202a', BLOOD = '#5c141d', HIDE = '#4a3426', STEEL = '#8b929c'

/** Sheathed short blade along +Y (hilt up), centred on the guard. */
function shortBlade(m: Model, skin: string, place: (g: Geo) => Geo) {
  const a = (mat: MatKey, g: Geo, c: string) => m.add(mat, place(g), skin, c, { ao: [0.85, 1.1] })
  a('leather', tube([[0, -0.012, 0], [0, -0.16, 0.003], [0, -0.33, 0.012], [0, -0.35, 0.014]], [0.0165, 0.016, 0.0135, 0.009], { seg: 10 }).at([0, 0, 0], [0, 0, 0], [0.72, 1, 1.15]), '#17181d')
  a('metal', disc(0.0135, 0.02, [0, -0.335, 0.012]), STEEL)
  a('metal', disc(0.029, 0.007, [0, 0, 0], [0, 0, 0], 4), '#5a5f69')
  a('metal', disc(0.0165, 0.012, [0, -0.012, 0]), STEEL)
  a('cloth', rope([[0, 0.006, 0], [0, 0.07, 0], [0, 0.135, 0]], 0.0135, { twist: 1.4, sub: 8 }), BLOOD)
  a('metal', disc(0.0145, 0.014, [0, 0.141, 0]), STEEL)
  a('cloth', rope([[0.014, -0.05, 0.004], [0, -0.052, 0.019], [-0.014, -0.05, 0.004], [0, -0.052, -0.015], [0.014, -0.05, 0.004]], 0.004, { sub: 3 }), CRIMSON)
}

export const ninja: CharacterDef = {
  id: 'rogueNinja',
  phaseOffset: 2.3,
  scale: 0.99,
  stoop: 0.06,
  stride: 1.05,
  armSwing: 0.9,
  build(m) {
    const pr = bodyProf({ chest: 0.99, waist: 0.9, hip: 0.93, depth: 0.95 })
    const h = new Head({
      skin: SKIN, shade: SHADE, lip: '#a86450', brow: '#15110f', iris: '#7a4a22', jaw: 0.96, cheek: 1.02, width: 0.98,
      eyeUp: 0.92, eyeLo: 0.72, eyeTilt: 0.3, lash: 1.5, browY: 0.1325, browTilt: 0.75, browArch: 0.002, browW: 0.009, browLen: 0.044,
    })
    addHead(m, h, { ears: false, mouth: false })
    addNeck(m, SKIN, SHADE, 1, false)
    // hood: panelled cap that leaves only the eyes, then drops over the nape
    const open = (phi: number) => { const a = Math.abs(phi); return a < 0.98 ? mix(0.147, 0.134, (a / 0.98) ** 2) : mix(0.134, -0.02, smoothstep(0.98, 1.22, a)) }
    m.add('cloth', h.shell(48, (p, v) => 0.2318 - (0.2318 - open(p)) * v * v, 13, (p, v) => 0.012 + 0.0022 * Math.sin(p * 9 + v * 5) * v + 0.004 * smoothstep(0.85, 1, v), 0.3, (p, v) => 1 + 0.18 * Math.sin(p * 9 + v * 5) * v), 'head', COAL, { ao: [0.82, 1.1] })
    // face wrap: two crossing layers from the bridge of the nose down
    const mask = (top: number, off: number, n: number) => h.shell(48, (p, v) => mix(top + 0.012 * smoothstep(0.2, 1.1, Math.abs(p)), -0.018, v), 11, (p, v) => (Math.abs(p) > 1.35 ? 0.004 : off + 0.0016 * Math.sin(v * n + p * 2.4) - 0.0035 * (v === 0 ? 1 : 0)), 0.55, (p, v) => 1 + 0.2 * Math.sin(v * n + p * 2.4))
    m.add('cloth', mask(0.095, 0.0055, 15), 'head', BLACK, { ao: [0.85, 1.12] })
    m.add('cloth', mask(0.062, 0.0095, 19), 'head', '#25262d', { ao: [0.85, 1.1] })
    // browplate on a knotted band
    const bandPts: SP[] = []
    for (let i = 0; i <= 16; i++) { const a = -Math.PI + (i / 16) * Math.PI * 2, p = h.at(a, 0.158 - 0.02 * (1 - Math.cos(a)) * 0.5, 0.0175); bandPts.push({ p: p.toArray() as V3, n: h.out(a, 0.15) }) }
    m.add('cloth', band(bandPts, 0.024, 0.005, { sub: 2, caps: 0, loop: true }), 'head', CRIMSON)
    m.add('metal', band(bandPts.slice(6, 11).map(({ p, n }) => ({ p: [p[0] + n[0] * 0.004, p[1], p[2] + n[2] * 0.004] as V3, n })), [0.02, 0.029, 0.031, 0.029, 0.02], 0.005), 'head', STEEL)
    for (const i of [7, 9]) { const { p, n } = bandPts[i]; m.add('metal', ball([p[0] + n[0] * 0.008, p[1], p[2] + n[2] * 0.008], 0.0032, 7), 'head', '#c9cfd6') }
    knot(m, { p: h.at(Math.PI, 0.138, 0.017).toArray() as V3, n: [0, 0, -1] }, 0.75, CRIMSON, 'head', { tails: [0.13, 0.17], spread: 0.25 })

    // layered jacket: mail-patterned undershirt, crossed tunic, short split skirt
    kimonoTop(m, pr, { col: COAL, off: 0.002, collars: [{ col: GREY, w: 0.03, pat: [PAT.lattice, '#8a909c'] }, { col: BLACK, w: 0.04, edge: '#5b1820' }], x0: 0.048, end: [-0.1, 1.04] })
    m.add('cloth', sweep(pr.rings([1.45, 1.42, 1.36, 1.28, 1.22], -0.006), { seg: 28, sub: 2 }), torsoSkin, '#3b3e47', { pat: [PAT.lattice, '#9aa0ab'] })
    m.add('cloth', robe(pr, { y1: 0.76, flare: 0.03, off: 0.011, overlap: 0.3, fold: drape(0.006, 6, 11, 0.7, 0.1), seg: 44 }), skirtSkin(0.9), COAL, { lin: BLOOD, face: (_u, v) => (v > 0.9 ? BLACK : undefined) })
    // the wrap is longer on one side
    m.add('cloth', sweep(pr.rings([1.01, 0.93], 0.017).concat([0.84, 0.74, 0.65].map((y, i) => ({ p: [0, y, 0] as V3, a: 0.192 + i * 0.008, b: 0.142 + i * 0.008, b2: 0.15 + i * 0.008, n: 2.3 }))), { seg: 16, sub: 3, arc: [0.55, 2.0], thick: 0.005, fold: drape(0.005, 9, 15) }), skirtSkin(0.95), BLOOD, { lin: BLACK, ao: [0.8, 1.05], face: (u, v) => (v > 0.93 || u < 0.07 || u > 0.93 ? CRIMSON : undefined) })
    sash(m, pr, 1.02, 0.12, 0.019, [CRIMSON, '#731a23', CRIMSON, BLOOD])
    m.add('leather', pr.hoop(1.035, 0.026, 0.034, 0.005), torsoSkin, HIDE)
    m.add('metal', ringG(pr.pt(0, 1.035, 0.036).p, 0.015, 0.0032, [0, 0, 0], Math.PI * 2, [1.2, 0.9, 1]), torsoSkin, STEEL)
    // pouches on the right hip
    for (const [a, w, hh] of [[-0.75, 0.05, 0.062], [-1.35, 0.058, 0.074]]) {
      const { p } = pr.pt(a, 0.985, 0.045), rot: V3 = [0.05, a, 0]
      m.add('leather', block(w, hh, 0.034, [0, 0, 0], [0, 0, 0], 0.3).at(p, rot), 'pelvis', HIDE)
      m.add('leather', block(w * 1.06, hh * 0.46, 0.04, [0, hh * 0.32, 0.002], [0, 0, 0], 0.25).at(p, rot), 'pelvis', '#5d4331')
      m.add('metal', ball([0, hh * 0.1, 0.022], 0.005, 7).at(p, rot), 'pelvis', STEEL)
    }
    crossStrap(m, pr, 0.014, [0.092, 1.43], [-0.13, 1.06], 0.028, 'leather', HIDE, 0.007, '#6d5240')
    { const s = pr.x(0.03, 1.325, 0.021); m.add('metal', ringG(s.p, 0.013, 0.003, [0, 0, 0.6]), torsoSkin, STEEL) }
    // twin blades
    for (const s of [-1, 1]) shortBlade(m, 'pelvis', (g) => g.at([s * 0.095, 1.075, -0.165 - (s > 0 ? 0.03 : 0)], [0.1, 0, s * -1.08]))

    // one-sided shoulder guard: three laced lames over the left deltoid
    const X = J.shX
    for (let i = 0; i < 3; i++) {
      const y = 1.385 - i * 0.042
      m.add('leather', sweep([...(i ? [] : [{ p: [X - 0.014, y + 0.05, 0] as V3, a: 0.012, b: 0.03 }]), { p: [X + 0.004, y + 0.03, 0], a: (i ? 0.056 : 0.043) + i * 0.004, b: (i ? 0.062 : 0.054) + i * 0.003 }, { p: [X + 0.012, y, 0], a: 0.066 + i * 0.003, b: 0.07 + i * 0.003 }, { p: [X + 0.017, y - 0.032, 0], a: 0.071 + i * 0.002, b: 0.073 + i * 0.002 }], { seg: 14, sub: 2, arc: [0.12, Math.PI - 0.12], thick: 0.006 }), armSkin(1), '#26272e', { rim: '#6b6f7a', ao: [0.75, 1.25] })
      for (let k = 0; k < 5; k++) { const a = 0.5 + k * 0.53; m.add('cloth', block(0.007, 0.024, 0.004, [0, 0, 0]).at([X + 0.017 + Math.sin(a) * (0.074 + i * 0.002), y - 0.022, Math.cos(a) * (0.076 + i * 0.002)], [0, a, 0]), armSkin(1), CRIMSON) }
    }

    // scarf: wound twice, tails streaming behind
    for (const [y, r, c, tl] of [[1.452, 0.083, BLOOD, 0.12], [1.476, 0.076, CRIMSON, -0.14], [1.5, 0.07, '#93262f', 0.1]] as const) {
      const pts: V3[] = []
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push([Math.sin(a) * r, y + Math.sin(a) * tl * r - Math.max(0, Math.cos(a)) * 0.016, -0.008 + Math.cos(a) * r * 0.98]) }
      m.add('cloth', tube(pts, 0.0185, { seg: 9, sub: 2, caps: 0, loop: true, ref: [0, 1, 0], fold: (p, v) => 0.0034 * Math.sin(p * 3 + v * Math.PI * 6), foldAmp: 0.004 }), (_x, yy) => [['chest', yy < 1.47 ? 0.8 : 0.35], ['neck', yy < 1.47 ? 0.2 : 0.65]], c, { ao: [0.75, 1.1] })
    }
    m.bone('scarf1', 'chest', [0.045, 1.46, -0.105])
    m.bone('scarf2', 'scarf1', [0.045, 1.24, -0.115])
    m.bone('scarf3', 'scarf2', [0.045, 1.02, -0.115])
    const ss = (_x: number, y: number): [string, number][] => { const a = smoothstep(1.3, 1.18, y), c = smoothstep(1.08, 0.96, y); return [['scarf1', 1 - a], ['scarf2', a * (1 - c)], ['scarf3', a * c]] }
    for (const [x, L, w, c] of [[0.062, 0.68, 0.09, CRIMSON], [0.018, 0.54, 0.075, BLOOD]] as const) m.add('cloth', band(Array.from({ length: 9 }, (_, i) => ({ p: [x + (i / 8) * 0.02, 1.468 - (i / 8) * L, -0.1 - 0.02 * Math.sin((i / 8) * 7.5)] as V3, n: [0.12, 0, -1] as V3 })), [0.03, 0.05, 0.07, 0.08, 0.085, 0.09, 0.092, 0.094, 0.088].map((k) => (k / 0.09) * w), 0.006, { seg: 10, sub: 2 }), ss, c, { ao: [0.85, 1.05], face: (_u, v) => (v > 0.94 ? '#c9a27a' : undefined) })

    m.add('cloth', sweep(pr.rings([1.02, 0.96, 0.9], -0.015).concat([{ p: [0, 0.845, 0], a: 0.13, b: 0.07, b2: 0.085 }, { p: [0, 0.82, 0], a: 0.05, b: 0.03 }]), { seg: 24, sub: 1 }), seatSkin, COAL)
    let lift = 0
    for (const s of [-1, 1]) {
      addSleeve(m, s, { off: [[1.44, 0.004], [1.3, 0.009], [1.1, 0.012], [1.02, 0.01]], y1: 1.0, fold: crease(0.0028, 6, s), foldAmp: 0.004 }, 'cloth', COAL)
      // forearm guards: spiral cloth wrap, plate and cords
      m.add('cloth', sweep(armRings(s, 0.0085, 1.07, J.wrY).slice(0), { seg: 14, sub: 6, fold: (p, v) => 0.0022 * (((v * 9 + p / 6.28) % 1 + 1) % 1), foldAmp: 0.0022 }), sleeveSkin(s, 0.03), s > 0 ? BLACK : '#3a2025', { ao: [0.85, 1.1] })
      m.add('leather', sweep(armRings(s, 0.0135, 1.045, 0.93), { seg: 8, sub: 2, arc: s > 0 ? [0.5, 2.65] : [-2.65, -0.5], thick: 0.005 }), sleeveSkin(s, 0.03), '#2a2b31', { rim: '#6b6f7a' })
      for (const y of [1.03, 0.945]) { const R = armRings(s, 0.0175, y + 0.04, y - 0.05)[0]; m.add('leather', sweep([0.006, 0.003, -0.003, -0.006].map((d, i) => ({ ...R, p: [R.p[0], y + d, R.p[2]] as V3, a: R.a + (i % 3 ? 0.002 : -0.002), b: R.b + (i % 3 ? 0.002 : -0.002), b2: R.b2! + (i % 3 ? 0.002 : -0.002) })), { seg: 12, sub: 1, linear: true }), sleeveSkin(s, 0.03), HIDE) }
      addArm(m, s, SKIN, SHADE, 'relaxed', 0.98, 1.1)
      // fitted trousers bloused over wrapped calves
      m.add('cloth', trouser(s, [[0.985, -0.006], [0.9, -0.006], [0.78, 0.004], [0.6, 0.012], [0.46, 0.016], [0.4, 0.008]], 0.4, { fold: (p, v) => crease(0.0036, 7, s)(p, v) * mix(0.3, 1, v), foldAmp: 0.005 }), legSkin(s), COAL, { ao: [0.85, 1.05] })
      m.add('cloth', sweep(legRings(s, 0.007, 0.45, 0.085), { seg: 16, sub: 4, fold: (p, v) => 0.0026 * (((v * 11 + (s * p) / 6.28) % 1 + 1) % 1), foldAmp: 0.0026 }), legSkin(s), '#3c3e47', { ao: [0.82, 1.08] })
      for (const y of [0.395, 0.25, 0.135]) m.add('cloth', legHoop(s, y, y > 0.35 ? 0.012 : 0.0085, 0.004, 0.012), legSkin(s), CRIMSON)
      m.add('leather', sweep(legRings(s, 0.0125, 0.39, 0.16), { seg: 8, sub: 2, arc: [-0.75, 0.75], thick: 0.005 }), legSkin(s), '#2a2b31', { rim: '#6b6f7a' })
      addFoot(m, s, 'tabi', '#23242a', SHADE)
      lift = addShoe(m, s, 'jikatabi', { sole: '#15151a', strap: BLACK })
    }
    // throwing knives strapped to the right thigh
    for (const y of [0.735, 0.66]) m.add('leather', legHoop(-1, y, 0.013, 0.004, 0.02), legSkin(-1), HIDE)
    for (let i = 0; i < 3; i++) {
      const a = 1.05 + i * 0.36, q = (g: Geo) => g.at([-J.hipX - Math.sin(a) * 0.103, 0.7, Math.cos(a) * 0.103], [0, -a, 0])
      m.add('leather', q(block(0.021, 0.085, 0.012, [0, -0.01, 0])), legSkin(-1), '#33251b')
      m.add('metal', q(tube([[0, 0.03, 0.002], [0, 0.066, 0.002]], 0.0042, { seg: 6 })), legSkin(-1), '#6d737e')
      m.add('metal', q(ringG([0, 0.074, 0.002], 0.0085, 0.0024)), legSkin(-1), STEEL)
    }
    return lift
  },
  idle({ b, t }) {
    // coiled readiness: weight rolls between the feet, head snaps to new directions
    const br = Math.sin(t * 1.9), sway = Math.sin(t * 0.6), look = Math.sin(t * 0.35) + 0.4 * Math.sin(t * 0.91)
    b.spine.rotation.y = 0.14 + sway * 0.03
    b.spine.rotation.z = -sway * 0.02
    b.chest.rotation.x += 0.03 + br * 0.012
    b.head.rotation.x += 0.05
    b.head.rotation.y = -0.1 + 0.42 * Math.tanh(look * 2.6)
    b.shL.rotation.set(0.16 + br * 0.014, 0, 0.24)
    b.elL.rotation.set(-0.72, -0.3, 0)
    b.shR.rotation.set(0.1 - br * 0.014, 0, -0.26)
    b.elR.rotation.set(-0.62 + sway * 0.04, 0.3, 0)
  },
  swing: [{ bone: 'scarf1', rest: 0.12, gain: 1.35, max: 1.15, wind: 0.06, side: 0.06 }, { bone: 'scarf2', rest: 0.05, gain: 0.45, max: 0.4, wind: 0.09, phase: 1.3 }, { bone: 'scarf3', rest: -0.05, gain: -0.2, max: 0.1, wind: 0.13, phase: 2.6 }],
}
