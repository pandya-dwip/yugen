// E. Mountain Keeper — weathered guide of the river village: straw rain-cape over a forest-green travel robe,
// deep-brown vest, rope girdle, bound legs, a pack on the hip and an iron-shod walking staff.
import { addArm, addFoot, addHead, addNeck, addShoe, armRings, cheekLock, hairCap, hairline, Head, headLock, legHoop, legRings, trouser } from './anatomy'
import { addSleeve, beads, bodyProf, coat, crossStrap, curve, kimonoTop, sash } from './garments'
import { ball, block, crease, disc, J, legSkin, lock, mix, ringG, rng, rope, seatSkin, sleeveSkin, smoothstep, sweep, torsoSkin, tube, type Geo, type V3 } from './kit'
import { PAT } from './materials'
import { orient, plant, reach, type CharacterDef } from './rig'

const SKIN = '#b97f58', SHADE = '#7f4f35', HAIR = '#2a2522', GREY = '#77736e', FOREST = '#3a5238', MOSS = '#5d7048', EARTH = '#5a4130', BEIGE = '#c9b48c', STONE = '#7d7c76', WOOD = '#7a5434'
const GRIP: V3 = [0.028, -0.07, 0.004], BELOW = 1.1

export const keeper: CharacterDef = {
  id: 'mountainKeeper',
  phaseOffset: 0.9,
  scale: 1.02,
  stoop: 0.04,
  build(m) {
    const pr = bodyProf({ chest: 1.06, waist: 1.02, hip: 1, depth: 1.05, shoulder: 1.06 })
    const h = new Head({
      skin: SKIN, shade: SHADE, lip: '#9a5e4a', blush: '#b9603f', blushAmt: 0.35, brow: '#2f2925', iris: '#3f3a22', age: 0.45, jaw: 1.16, cheek: 1.04, chin: 1.25, width: 1.01,
      noseL: 1.12, noseW: 1.2, eyeUp: 0.8, eyeLo: 0.74, eyeTilt: 0.0, lash: 0.8, browY: 0.1335, browW: 0.0115, browTilt: 0.18, browArch: 0.0025, browLen: 0.045, mouthW: 0.0235, smile: 0.1, lipFull: 0.8,
      tint: (c, x, y, z) => { const j = smoothstep(0.075, 0.05, y - Math.abs(x) * 0.35) * smoothstep(-0.035, 0.01, z); c.multiplyScalar(1 - 0.24 * j); if (z > 0.04 && Math.abs(x + 0.043) < 0.0035 && y > 0.07 && y < 0.098) c.lerp(c.clone().set('#d9a283'), 0.6) },
    })
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 1.12)
    // tied-back hair greying at the temples
    hairCap(m, h, { col: HAIR, hi: '#4b443f', line: hairline([[0, 0.188], [0.45, 0.182], [0.85, 0.155], [1.15, 0.13], [1.42, 0.104], [1.75, 0.098], [2.2, 0.046], [Math.PI, 0.03]]), th: 0.011, n: 30, ridge: 0.0028, flow: 0.8, grey: '#a5a19b' })
    const r = rng(31)
    for (const [a, b, y] of [[-0.12, -0.42, 0.15], [0.12, 0.36, 0.156]]) m.add('hair', headLock(h, [a, 0.208], [b, y], 0.022, 0.01, { off: 0.008, lift: 0.014, tip: 0.05 }), 'head', HAIR)
    m.bone('hair', 'head', [0, J.chin + 0.125, -0.1])
    m.add('cloth', ringG([0, J.chin + 0.132, -0.112], 0.0165, 0.0075, [0.55, 0, 0]), 'head', FOREST)
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28, x = Math.cos(a) * 0.022, z = Math.sin(a) * 0.016, L = 0.15 + r() * 0.05; m.add('hair', lock([[x * 0.5, J.chin + 0.135, -0.106 + z * 0.4], [x, J.chin + 0.11, -0.135 + z], [x * 1.3, J.chin + 0.03, -0.142 + z], [x * 1.2 + (r() - 0.5) * 0.02, J.chin + 0.12 - L, -0.13 + z]], [x * 20, 0, z * 20 - 0.4], 0.026, 0.015, 0.06, 0.6, { sub: 3 }), 'hair', i % 3 ? HAIR : '#6a6561') }
    // short boxed beard and moustache
    for (let i = 0; i < 27; i++) for (let k = 0; k < 3; k++) {
      const u = (i - 13) / 13, jaw = Math.abs(u), y = 0.012 + 0.075 * jaw ** 1.9 + k * 0.0115 * (1 - 0.3 * jaw)
      if (k === 2 && jaw < 0.3) continue
      m.add('hair', cheekLock(h, u * 1.42 + (r() - 0.5) * 0.05, y, 0.033 + r() * 0.009 + (jaw < 0.25 ? 0.012 : 0), 0.0165, 0.007, 0.0045 * (1.2 - jaw * 0.6)), 'head', (i * 7 + k * 3) % 6 === 0 ? GREY : jaw > 0.72 ? '#4c4642' : '#332d29')
    }
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) m.add('hair', lock([h.front(s * 0.002, 0.0655 - k * 0.003, 0.002), h.front(s * 0.016, 0.063 - k * 0.004, 0.004), h.front(s * 0.029, 0.047 - k * 0.004, 0.004)], [s * 0.3, 0, 1], 0.0105, 0.007, 0.08, 0.65), 'head', k ? '#4a4440' : '#332d29')

    // beige undershirt, green travel robe, earth-brown sleeveless vest
    kimonoTop(m, pr, { col: FOREST, pat: [PAT.check, '#486344'], collars: [{ col: BEIGE, w: 0.032 }, { col: '#2c3f2b', w: 0.042 }], x0: 0.055, end: [-0.085, 1.03] })
    coat(m, pr, { y1: 0.69, off: 0.018, gap: (y) => mix(0.5, 0.72, (1.46 - y) / 0.77), flare: 0.05, col: EARTH, lin: MOSS, pat: [PAT.sashiko, '#725640'], follow: 0.92, band: { col: '#3b2a1f', w: 0.044, edge: '#8a6b4a' }, hem: { col: MOSS, h: 0.032 } })
    m.add('cloth', sweep(pr.rings([1.02, 0.96, 0.9], -0.015).concat([{ p: [0, 0.845, 0], a: 0.13, b: 0.07, b2: 0.085 }, { p: [0, 0.82, 0], a: 0.05, b: 0.03 }]), { seg: 24, sub: 1 }), seatSkin, STONE)
    sash(m, pr, 1.01, 0.115, 0.03, [MOSS, FOREST, MOSS])
    // rope girdle, twice round, with hanging ends
    for (const [y, tl] of [[1.028, 0.05], [0.996, -0.06]]) m.add('straw', rope(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * Math.PI * 2, p = pr.pt(a, y, 0.047).p; return [p[0], p[1] + p[0] * tl, p[2]] as V3 }), 0.0085, { sub: 3, loop: true }), torsoSkin, '#c2a468')
    const K0 = pr.pt(0.28, 1.01, 0.056).p
    m.add('straw', ball(K0, [0.021, 0.019, 0.015], 10), torsoSkin, '#b8995c')
    m.bone('rope', 'pelvis', K0)
    for (const [dx, L] of [[-0.012, 0.2], [0.016, 0.25]]) {
      const e: V3 = [K0[0] + dx * 1.8, K0[1] - L, K0[2] + 0.012]
      m.add('straw', rope([K0, [K0[0] + dx, K0[1] - L * 0.5, K0[2] + 0.016], e], 0.0078, { sub: 9 }), 'rope', '#c2a468')
      m.add('straw', ringG(e, 0.009, 0.004, [Math.PI / 2, 0, 0]), 'rope', '#8f7440')
      for (let i = 0; i < 6; i++) { const a = i * 1.05; m.add('straw', lock([e, [e[0] + Math.cos(a) * 0.009, e[1] - 0.03, e[2] + Math.sin(a) * 0.009], [e[0] + Math.cos(a) * 0.014, e[1] - 0.055, e[2] + Math.sin(a) * 0.014]], [Math.cos(a), 0, Math.sin(a)], 0.009, 0.004, 0.2, 0.9, { sub: 1 }), 'rope', '#d2b77c') }
    }
    const mino = (x: number, y: number): [string, number][] => { const q = 0.5 * smoothstep(0.14, 0.24, Math.abs(x)) * smoothstep(1.46, 1.36, y); return [['chest', 1 - q], [x > 0 ? 'shL' : 'shR', q]] }
    // mino: two tiers of overlapping rice-straw over the shoulders
    m.add('straw', sweep([[1.465, 0.082, 0.062, 0.07], [1.45, 0.125, 0.088, 0.092], [1.42, 0.188, 0.112, 0.112], [1.375, 0.232, 0.135, 0.132], [1.31, 0.252, 0.15, 0.15]].map(([y, a, f, k]) => ({ p: [0, y, -0.01] as V3, a, b: f, b2: k })), { seg: 30, sub: 2, arc: [0.55, Math.PI * 2 - 0.55], thick: 0.005 }), mino, '#8a7044', { ao: [0.7, 1] })
    for (let tier = 0; tier < 2; tier++) {
      const N = 46, y0 = tier ? 1.455 : 1.425
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), a = mix(0.62, Math.PI * 2 - 0.62, u) + (r() - 0.5) * 0.05, sx = Math.sin(a), cz = Math.cos(a), side = Math.abs(sx)
        const top: V3 = tier ? [sx * 0.082, y0 + 0.022, -0.012 + cz * 0.07] : [sx * 0.13, y0 + 0.022 - side * 0.01, -0.012 + cz * 0.086]
        const R1 = tier ? 0.17 : 0.232, R2 = tier ? 0.24 : 0.272, zz = tier ? 0.118 : 0.142, drop = (tier ? 0.13 : 0.215) + r() * 0.03 + (cz < 0 ? 0.05 : 0)
        const mid: V3 = [sx * R1, y0 - side * 0.014 - (1 - side) * 0.03, -0.01 + cz * zz], lo: V3 = [sx * R2, y0 - drop * 0.6, -0.01 + cz * (zz + 0.028)], end: V3 = [sx * (R2 + 0.012), y0 - drop, -0.01 + cz * (zz + 0.034)]
        m.add('straw', lock([top, mid, lo, end], [sx, 0.35, cz], tier ? 0.03 : 0.037, 0.007, 0.25, 0.6, { sub: 2, seg: 4 }), mino, ['#a88d55', '#bda266', '#94794a'][(i * 5 + tier) % 3], { ao: [0.78, 1.06] })
      }
    }
    m.add('straw', rope(curve([[0.07, 1.452, 0.045], [0.093, 1.458, -0.02], [0.05, 1.468, -0.09], [-0.05, 1.468, -0.09], [-0.093, 1.458, -0.02], [-0.07, 1.452, 0.045]], 18), 0.0085, { sub: 3 }), torsoSkin, '#8f7440')
    for (const s of [-1, 1]) m.add('straw', rope([[s * 0.07, 1.452, 0.045], [s * 0.05, 1.4, 0.106], [s * 0.012, 1.352, 0.137]], 0.0062, { sub: 6 }), torsoSkin, '#8f7440')
    m.add('straw', ball([0, 1.348, 0.139], [0.015, 0.012, 0.01], 9), torsoSkin, '#8f7440')
    for (const s of [-1, 1]) m.add('straw', rope([[0, 1.348, 0.141], [s * 0.012, 1.3, 0.146], [s * 0.018, 1.25, 0.147]], 0.0052, { sub: 6 }), torsoSkin, '#8f7440')
    // prayer beads worn across the chest
    beads(m, curve([pr.x(-0.06, 1.4, 0.03).p, pr.x(-0.058, 1.3, 0.034).p, pr.x(-0.03, 1.21, 0.036).p, pr.x(0.008, 1.175, 0.037).p, pr.x(0.045, 1.21, 0.036).p, pr.x(0.066, 1.3, 0.034).p, pr.x(0.064, 1.4, 0.03).p], 50), 0.0098, torsoSkin, ['#4a2c1b', '#6f8a63'])

    let lift = 0
    for (const s of [-1, 1]) {
      addSleeve(m, s, { off: [[1.44, 0.006], [1.3, 0.016], [1.1, 0.026], [0.98, 0.03]], y1: 0.985, bag: [[1.15, 0], [0.985, 0.03]], fold: crease(0.004, 5, s), foldAmp: 0.006 }, 'cloth', FOREST, { pat: [PAT.check, '#486344'], lin: BEIGE, face: (_u, v) => (v > 0.94 ? '#2c3f2b' : undefined) })
      m.add('cloth', sweep(armRings(s, 0.0065, 1.03, J.wrY), { seg: 14, sub: 6, fold: (p, v) => 0.0026 * (((v * 6 + (s * p) / 6.28) % 1 + 1) % 1), foldAmp: 0.0026 }), sleeveSkin(s, 0.03), BEIGE, { ao: [0.8, 1.04] })
      addArm(m, s, SKIN, SHADE, s > 0 ? 'relaxed' : 'grip', 1.08)
      m.add('cloth', trouser(s, [[0.985, 0.006], [0.9, 0.01], [0.7, 0.032], [0.52, 0.042], [0.4, 0.036], [0.34, 0.016]], 0.335, { fold: (p, v) => crease(0.0045, 5, s)(p, v) * mix(0.3, 1, v) + 0.005 * Math.sin(p * 7 + s) * v, foldAmp: 0.009 }), legSkin(s, 0.08), STONE, { pat: [PAT.stripe, '#6c6b65'], ao: [0.82, 1.02] })
      m.add('cloth', sweep(legRings(s, 0.007, 0.35, 0.085), { seg: 18, sub: 5, fold: (p, v) => 0.0034 * (((v * 8 + (s * p) / 6.28) % 1 + 1) % 1), foldAmp: 0.0034 }), legSkin(s), BEIGE, { ao: [0.76, 1.03], tint: (c, _x, y) => { c.multiplyScalar(mix(0.72, 1, smoothstep(0.06, 0.2, y))) } })
      for (const y of [0.342, 0.23, 0.13]) m.add('straw', legHoop(s, y, y > 0.3 ? 0.018 : 0.012, 0.0038, 0.009), legSkin(s), '#7a5f38')
      addFoot(m, s, 'tabi', '#5f5a50', SHADE)
      lift = addShoe(m, s, 'waraji', { sole: '#8c6f3e', bed: '#b39657', strap: '#7a5f38' })
    }
    // travel bag at the back of the right hip, with rolled cloth and a gourd
    crossStrap(m, pr, 0.031, [0.09, 1.42], [-0.17, 1.02], 0.03, 'leather', '#4a3323', 0.007, '#7a583c')
    m.bone('bag', 'pelvis', [-0.15, 1.0, -0.13])
    const put = (g: Geo, c: string, mat: 'leather' | 'cloth' | 'wood' | 'metal' | 'straw' = 'leather') => m.add(mat, g.at([0, 0, 0], [0, -2.35, 0]).at([-0.155, 0.93, -0.165]), 'bag', c, { ao: [0.78, 1.06] })
    put(sweep([{ p: [0, 0.066, 0], a: 0.07, b: 0.024, n: 3 }, { p: [0, 0.02, 0], a: 0.08, b: 0.036, n: 3 }, { p: [0, -0.05, 0], a: 0.082, b: 0.04, n: 3 }, { p: [0, -0.08, 0], a: 0.066, b: 0.026, n: 3 }], { seg: 20, sub: 3, caps: 3 }), '#5b3d28')
    put(sweep([{ p: [0, 0.07, -0.02], a: 0.074, b: 0.005, n: 4 }, { p: [0, 0.08, 0.008], a: 0.077, b: 0.005, n: 4 }, { p: [0, 0.05, 0.038], a: 0.08, b: 0.005, n: 4 }, { p: [0, -0.022, 0.046], a: 0.06, b: 0.004, n: 3 }], { seg: 10, sub: 3, caps: 3 }), '#6e4c33')
    put(disc(0.0095, 0.007, [0, -0.008, 0.052], [Math.PI / 2, 0, 0]), '#9a8a5c', 'metal')
    put(tube([[-0.092, 0.1, 0.004], [-0.088, 0.1, 0.004], [0.088, 0.1, 0.004], [0.092, 0.1, 0.004]], [0.022, 0.027, 0.027, 0.022], { seg: 12, sub: 2 }), MOSS, 'cloth')
    for (const x of [-0.05, 0.05]) put(ringG([x, 0.1, 0.004], 0.028, 0.0035, [0, Math.PI / 2, 0]), '#3b2a1f')

    // staff: straight, iron-shod, hand-worn, bound with cord, capped with rings
    m.bone('staff', 'haR', [-J.shX + GRIP[0], J.wrY + GRIP[1], GRIP[2]])
    const S = (x: number, y: number, z: number): V3 => [-J.shX + GRIP[0] + x, J.wrY + GRIP[1] + y, GRIP[2] + z]
    m.add('wood', tube([S(0.003, -BELOW, 0), S(-0.004, -0.6, 0.003), S(0.004, -0.2, -0.002), S(0, 0, 0), S(-0.003, 0.35, 0.003), S(0.003, 0.72, 0)], [0.015, 0.0155, 0.015, 0.0138, 0.0155, 0.017], { seg: 10, sub: 6, fold: (p, v) => 0.0012 * Math.sin(p * 4 + v * 40), foldAmp: 0.002 }), 'staff', WOOD, { ao: [0.78, 1.12] })
    m.add('metal', disc(0.0185, 0.06, S(0.003, -BELOW + 0.03, 0), [0, 0, 0], 12, 0.0145), 'staff', '#565a5e')
    m.add('metal', disc(0.0195, 0.035, S(0.003, 0.715, 0)), 'staff', '#6d6a5c')
    m.add('metal', ringG(S(0.003, 0.775, 0), 0.04, 0.0052, [0, 0, 0], Math.PI * 2, [0.86, 1.12, 1]), 'staff', '#8a7a4c')
    m.add('metal', ball(S(0.003, 0.832, 0), [0.0085, 0.016, 0.0085], 8), 'staff', '#8a7a4c')
    for (const s of [-1, 1]) m.add('metal', ringG(S(0.003 + s * 0.036, 0.745, 0), 0.019, 0.003, [0, 0.8 * s, 0]), 'staff', '#a89558')
    for (let i = 0; i < 6; i++) m.add('straw', ringG(S(0, 0.085 + i * 0.011, 0), 0.0165, 0.0055, [Math.PI / 2, 0, 0]), 'staff', i % 3 ? '#b8995c' : '#6a2f28')
    m.add('cloth', block(0.03, 0.09, 0.004, S(0.004, 0.62, 0.02), [0, 0, 0.05]), 'staff', FOREST)
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.25), shift = Math.sin(t * 0.33)
    b.chest.rotation.x += br * 0.014
    b.spine.rotation.z = shift * 0.014
    b.head.rotation.x += -0.03 + Math.sin(t * 0.21) * 0.05
    b.head.rotation.y = Math.sin(t * 0.17) * 0.42 // slowly reads the horizon
    reach(p, 'R', { world: true, to: [-0.325, 1.16 + br * 0.003, 0.22 + shift * 0.008], pole: [-0.7, -1, -0.4], fingers: [0.3, -0.08, 1], thumb: [0, 1, 0.05] })
    b.shL.rotation.set(0.04 + br * 0.012, 0, 0.16)
    b.elL.rotation.x = -0.32
  },
  move(p) {
    reach(p, 'R', { to: [-0.31, 1.15, 0.2 - p.sn * 0.09 * (1 - p.run * 0.4)], pole: [-0.6, -1, -0.5], fingers: [0.25, -0.1, 1], thumb: [0, 1, 0.1] })
  },
  props(p, w) {
    orient(p, 'staff', [-0.03 + Math.sin(p.t * 0.4) * 0.008, 1, w * (0.18 * p.sn + 0.14 * p.run)], [0.3, 0, 1])
    plant(p, 'staff', GRIP, BELOW, w * (0.05 * Math.max(0, Math.cos(p.ph)) + 0.12 * p.run) + p.r.air * 0.25)
  },
  swing: [{ bone: 'hair', rest: 0.02, gain: 0.7, wind: 0.04 }, { bone: 'rope', rest: -0.02, gain: 0.35, max: 0.3, wind: 0.04, phase: 1 }, { bone: 'bag', rest: 0, gain: 0.15, max: 0.12, wind: 0.008 }],
}
