// D. Playful Wanderer — a young traveller in a lopsided teal coat: one long sleeve and one short, coral scarf,
// mustard sash hung with charms, patched trousers bound at the shin, bedroll pack and a bamboo flute.
import { addArm, addFoot, addHead, addNeck, addShoe, armRings, hairCap, hairline, Head, headLock, legHoop, legRings, trouser } from './anatomy'
import { addSleeve, bodyProf, kimonoTop, knot, robe, sash, tail } from './garments'
import { ball, band, block, crease, disc, drape, J, legSkin, lock, mix, ringG, rng, rope, seatSkin, skirtSkin, sleeveSkin, smoothstep, sweep, torsoSkin, tube, type Geo, type SP, type V3 } from './kit'
import { PAT } from './materials'
import { reach, type CharacterDef } from './rig'

const SKIN = '#e2b08a', SHADE = '#b87a58', TEAL = '#1f7f80', TURQ = '#4fb3ab', MUST = '#d19a2e', CREAM = '#eee3c8', CORAL = '#e0705a', HAIR = '#5a3320', WOOD = '#8a5f38'

export const wanderer: CharacterDef = {
  id: 'playfulWanderer',
  phaseOffset: 3.1,
  scale: 0.965,
  stride: 1.02,
  armSwing: 1.12,
  build(m) {
    const pr = bodyProf({ chest: 0.94, waist: 0.92, hip: 0.95, shoulder: 0.95, depth: 0.95 })
    const h = new Head({
      skin: SKIN, shade: SHADE, lip: '#c97663', blush: '#e8806a', blushAmt: 0.5, brow: '#4a2817', iris: '#2f7f78', jaw: 0.93, cheek: 1.03, chin: 0.85, length: 0.975,
      noseL: 0.82, noseW: 0.9, eyeUp: 1.22, eyeLo: 1.08, eyeTilt: 0.12, eyeR: 0.0166, lash: 1.25, browY: 0.143, browArch: 0.0065, browTilt: 0.12, browW: 0.0066, mouthW: 0.0235, smile: 1.35, lipFull: 0.95,
      tint: (c, x, y, z) => { if (z > 0.05 && y > 0.07 && y < 0.1) { const f = Math.sin(x * 640) * Math.sin(y * 560 + x * 200); if (f > 0.72 && Math.abs(x) > 0.012 && Math.abs(x) < 0.055) c.multiplyScalar(0.86) } },
    })
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.92)
    // wind-blown mop, high ponytail and a wrapped headband
    hairCap(m, h, { col: HAIR, hi: '#8a5532', line: hairline([[0, 0.186], [0.5, 0.18], [0.95, 0.15], [1.25, 0.125], [1.5, 0.108], [1.8, 0.096], [2.2, 0.05], [Math.PI, 0.036]]), th: 0.012, n: 28, ridge: 0.0028 })
    const r = rng(77)
    for (const [a0, a1, y1, w] of [[0.1, -0.52, 0.128, 0.04], [0.0, -0.22, 0.138, 0.036], [0.25, 0.1, 0.148, 0.032], [0.35, 0.44, 0.136, 0.038], [0.55, 0.78, 0.116, 0.034], [-0.45, -0.82, 0.112, 0.034], [-0.8, -1.12, 0.062, 0.028], [0.8, 1.1, 0.055, 0.028]] as const)
      m.add('hair', headLock(h, [a0, 0.216], [a1, y1], w, 0.015, { off: 0.0095, lift: 0.015, tip: 0.05, drop: [Math.sin(a1) * 0.012, -0.012, 0.006] }), 'head', r() > 0.5 ? '#6b3e26' : HAIR, { ao: [0.85, 1.2] })
    for (let i = 0; i < 16; i++) { const a = 0.85 + (i / 15) * (Math.PI * 2 - 1.7), y0 = 0.205; m.add('hair', headLock(h, [a, y0], [a + (r() - 0.5) * 0.25, 0.115 + r() * 0.03], 0.036, 0.014, { off: 0.0095, lift: 0.006, tip: 0.1, drop: [Math.sin(a) * 0.014, -0.014, Math.cos(a) * 0.014] }), 'head', i % 2 ? HAIR : '#6b3e26', { ao: [0.8, 1.12] }) }
    m.bone('pony', 'head', [0, J.chin + 0.205, -0.095])
    m.add('cloth', ringG([0, J.chin + 0.207, -0.098], 0.017, 0.0075, [1.0, 0, 0]), 'head', CORAL)
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2, x = Math.cos(a) * 0.028, q = Math.sin(a) * 0.026, L = 0.2 + r() * 0.07
      m.add('hair', lock([[x * 0.4, J.chin + 0.205, -0.092], [x * 1.1, J.chin + 0.235 + q * 0.6, -0.128], [x * 1.7, J.chin + 0.195 + q, -0.172], [x * 2, J.chin + 0.1 - L * 0.1, -0.178 - q * 0.6], [x * 2.3 + (r() - 0.5) * 0.04, J.chin + 0.2 - L * 1.05, -0.165 - q * 0.8]], [x * 20, 0.5, -1], 0.032, 0.018, 0.04, 0.5, { sub: 3 }), 'pony', i % 2 ? '#6b3e26' : '#7d4a2d', { ao: [0.85, 1.15] })
    }
    const hb: SP[] = []
    for (let i = 0; i <= 18; i++) { const a = -Math.PI + (i / 18) * Math.PI * 2, y = 0.163 - 0.022 * (1 - Math.cos(a)) * 0.5; hb.push({ p: h.at(a, y, Math.abs(a) < 0.95 ? 0.007 : 0.0245).toArray() as V3, n: h.out(a, 0.15) }) }
    m.add('cloth', band(hb, 0.019, 0.005, { sub: 2, caps: 0, loop: true }), 'head', MUST, { pat: [PAT.lattice, CREAM] })

    // cream undershirt, teal coat wrapped off-centre, turquoise facing
    kimonoTop(m, pr, { col: CREAM, off: 0.002, collars: [{ col: CORAL, w: 0.03 }, { col: CREAM, w: 0.034 }], x0: 0.05, end: [-0.08, 1.02] })
    const wrap = (x: number, y: number) => x < mix(-0.075, 0.045, smoothstep(1.02, 1.42, y)) + 0.005
    m.add('cloth', sweep(pr.rings([1.455, 1.44, 1.42, 1.39, 1.33, 1.25, 1.17, 1.09, 1.0], 0.017), { seg: 44, sub: 2, fold: (p, v) => 0.004 * Math.sin(p * 6 + v * 10) * v, foldAmp: 0.005, thick: 0.005 }), torsoSkin, TEAL, { pat: [PAT.waves, '#3d9a98'], lin: MUST, face: (_u, _v, x, y, z) => (z > 0.02 && wrap(x, y) && x > -0.118 ? 'cut' : undefined) })
    const lap: SP[] = [{ p: [0, 1.478, -0.09], n: [0, 0.3, -1] }, { p: [0.055, 1.478, -0.062], n: [0.7, 0.4, -0.6] }, { p: [0.079, 1.468, -0.012], n: [1, 0.5, 0] }, { p: [0.076, 1.445, 0.034], n: [0.7, 0.5, 0.6] }]
    for (let i = 0; i <= 6; i++) lap.push(pr.x(mix(0.05, -0.075, i / 6), mix(1.415, 1.02, i / 6), 0.022))
    m.add('cloth', band(lap, 0.05, 0.009, { sub: 3 }), torsoSkin, TURQ, { face: (u) => (Math.abs(u - 0.25) < 0.05 || Math.abs(u - 0.75) < 0.05 ? MUST : undefined) })
    const lapR: SP[] = [{ p: [0, 1.478, -0.09], n: [0, 0.3, -1] }, { p: [-0.055, 1.478, -0.062], n: [-0.7, 0.4, -0.6] }, { p: [-0.08, 1.466, -0.012], n: [-1, 0.5, 0] }, { p: [-0.088, 1.44, 0.034], n: [-0.7, 0.5, 0.6] }]
    for (let i = 0; i <= 5; i++) lapR.push(pr.x(mix(-0.1, -0.122, i / 5), mix(1.41, 1.03, i / 5), 0.02))
    m.add('cloth', band(lapR, 0.032, 0.009, { sub: 3 }), torsoSkin, MUST)
    // coat skirt: short on the right, a long tail on the left
    m.add('cloth', robe(pr, { y1: 0.77, flare: 0.052, off: 0.021, overlap: 0.35, fold: drape(0.01, 6, 11, 0.6, 0.1), seg: 46 }).warp((p) => { const t = smoothstep(0.96, 0.77, p.y); p.y -= t * (0.13 * smoothstep(-0.08, 0.2, p.x) - 0.02) }), skirtSkin(0.92), TEAL, { pat: [PAT.waves, '#3d9a98'], lin: MUST, face: (_u, v) => (v > 0.93 ? MUST : undefined) })
    // sleeves: long left with coral cuff, rolled right over a wrapped forearm
    addSleeve(m, 1, { off: [[1.44, 0.013], [1.3, 0.019], [1.1, 0.034], [0.95, 0.045]], y1: 0.915, bag: [[1.22, 0], [1.05, 0.05], [0.915, 0.095]], fold: drape(0.007, 4, 9, 1, 0.2) }, 'cloth', TEAL, { pat: [PAT.waves, '#3d9a98'], lin: MUST, face: (_u, v) => (v > 0.88 ? CORAL : v > 0.84 ? CREAM : undefined) })
    addSleeve(m, -1, { off: [[1.44, 0.013], [1.3, 0.02], [1.2, 0.027]], y1: 1.19, fold: crease(0.003, 3, 2) }, 'cloth', MUST, { pat: [PAT.lattice, '#e9c778'], lin: CREAM })
    m.add('cloth', sweep([[1.225, 0.02], [1.215, 0.034], [1.19, 0.036], [1.178, 0.024]].map(([y, f]) => ({ ...armRings(-1, f, 1.25, 1.2)[0], p: [-J.shX, y, 0] as V3 })), { seg: 18, sub: 2, fold: (p, v) => 0.002 * Math.sin(p * 5 + v * 6) }), sleeveSkin(-1), CORAL)
    m.add('cloth', sweep(armRings(-1, 0.006, 1.07, J.wrY), { seg: 14, sub: 6, fold: (p, v) => 0.0024 * (((v * 8 - p / 6.28) % 1 + 1) % 1), foldAmp: 0.0024 }), sleeveSkin(-1, 0.03), CREAM, { ao: [0.86, 1.05] })
    for (const s of [-1, 1]) addArm(m, s, SKIN, SHADE, s > 0 ? 'relaxed' : 'open', 0.92, s > 0 ? 1.1 : 1.24)
    // two mismatched bangles
    for (const [y, c] of [[0.885, MUST], [0.9, CORAL]] as const) m.add('wood', ringG([-J.shX, y, 0], 0.0325, 0.0042, [Math.PI / 2 + 0.12, 0.1, 0]), 'elR', c)

    sash(m, pr, 1.01, 0.115, 0.022, [MUST, '#c08a26', MUST], { pat: [PAT.stripe, '#efd08a'] })
    m.add('cloth', rope(Array.from({ length: 17 }, (_, i) => pr.pt((i / 16) * Math.PI * 2, 1.012, 0.039).p), 0.0062, { sub: 3, loop: true }), torsoSkin, CORAL)
    knot(m, pr.pt(-0.5, 1.012, 0.042), 1.15, CORAL, torsoSkin, { tails: [0.16, 0.21], spread: 0.18 })
    // charms: gourd, bell and omamori hanging on the right
    m.bone('charms', 'pelvis', [-0.14, 0.99, 0.11])
    const C = pr.pt(-0.95, 0.985, 0.04).p, D = pr.pt(-1.3, 0.985, 0.04).p
    m.add('silk', tube([C, [C[0], C[1] - 0.045, C[2] + 0.008]], 0.0022, { seg: 5 }), 'charms', CORAL)
    m.add('wood', sweep([[-0.042, 0.004], [-0.05, 0.0095], [-0.066, 0.0165], [-0.08, 0.0115], [-0.098, 0.023], [-0.118, 0.0225], [-0.13, 0.008]].map(([y, a]) => ({ p: [C[0], C[1] + y, C[2] + 0.01] as V3, a, b: a })), { seg: 12, sub: 3, caps: 3 }), 'charms', '#b57c3c')
    m.add('silk', tube([D, [D[0] - 0.004, D[1] - 0.04, D[2] + 0.004]], 0.002, { seg: 5 }), 'charms', CREAM)
    m.add('silk', block(0.03, 0.046, 0.009, [D[0] - 0.005, D[1] - 0.065, D[2] + 0.004], [0, -1.2, 0]), 'charms', CORAL, { pat: [PAT.blossom, CREAM] })
    m.add('metal', ball([(C[0] + D[0]) / 2, C[1] - 0.05, (C[2] + D[2]) / 2 + 0.008], 0.0115, 10), 'charms', '#d8b04a')

    // patched trousers gathered at the calf
    m.add('cloth', sweep(pr.rings([1.02, 0.96, 0.9], -0.015).concat([{ p: [0, 0.845, 0], a: 0.13, b: 0.07, b2: 0.085 }, { p: [0, 0.82, 0], a: 0.05, b: 0.03 }]), { seg: 24, sub: 1 }), seatSkin, CREAM)
    let lift = 0
    for (const s of [-1, 1]) {
      m.add('cloth', trouser(s, [[0.985, -0.014], [0.88, -0.01], [0.7, 0.03], [0.5, 0.046], [0.38, 0.044], [0.3, 0.012]], 0.3, { fold: (p, v) => crease(0.0045, 4, s)(p, v) * mix(0.2, 1, v) + 0.006 * Math.sin(p * 6 + s) * v, foldAmp: 0.009 }), legSkin(s, 0.08), '#e3d5b4', { lin: '#b9a67d', ao: [0.82, 1.03], face: (u, v, _x, y) => (s > 0 && y > 0.44 && y < 0.57 && Math.abs(u - 0.5) < 0.17 ? CORAL : s < 0 && v > 0.1 && y > 0.62 && y < 0.74 && Math.abs(u - 0.4) < 0.1 ? TURQ : undefined) })
      m.add('cloth', sweep(legRings(s, 0.007, 0.325, 0.09), { seg: 16, sub: 5, fold: (p, v) => 0.0026 * (((v * 7 + (s * p) / 6.28) % 1 + 1) % 1), foldAmp: 0.0026 }), legSkin(s), s > 0 ? TURQ : '#2a8a8a', { ao: [0.84, 1.06] })
      m.add('cloth', legHoop(s, 0.305, 0.015, 0.005, 0.016), legSkin(s), CORAL)
      m.add('cloth', legHoop(s, 0.13, 0.009, 0.004, 0.01), legSkin(s), MUST)
      addFoot(m, s, 'tabi', CREAM, SHADE)
      lift = addShoe(m, s, 'waraji', { sole: '#a98a50', bed: '#cfb06c', strap: CORAL, cord: '#b0884a' })
    }

    // scarf wound loosely, one tail in front and one behind
    for (const [y, rr, c, tl] of [[1.458, 0.086, CORAL, 0.1], [1.482, 0.079, '#ea8a70', -0.16]] as const) {
      const pts: V3[] = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [Math.sin(a) * rr, y + Math.sin(a) * tl * rr - Math.max(0, Math.cos(a)) * 0.02, -0.006 + Math.cos(a) * rr] })
      m.add('cloth', tube(pts, 0.0195, { seg: 9, sub: 2, caps: 0, loop: true, ref: [0, 1, 0], fold: (p, v) => 0.0036 * Math.sin(p * 3 + v * Math.PI * 6), foldAmp: 0.004 }), 'chest', c, { ao: [0.8, 1.08], pat: [PAT.stripe, '#f4c3a8'] })
    }
    m.bone('scarfB', 'chest', [0.06, 1.46, -0.1])
    m.bone('scarfF', 'chest', [0.05, 1.45, 0.09])
    tail(m, [0.075, 1.46, -0.098], 0.4, [0.05, 0.085], [0.2, 0, -1], 'scarfB', CORAL, { pat: [PAT.stripe, '#f4c3a8'], end: CREAM, fringe: CREAM, wave: 0.025 })
    tail(m, [0.058, 1.445, 0.112], 0.27, [0.045, 0.075], [0.1, 0, 1], 'scarfF', '#ea8a70', { pat: [PAT.stripe, '#f9d8c4'], end: CREAM, fringe: CREAM, wave: 0.012, lean: 0.015 })

    // backpack: woven frame box, flap, side pocket, rolled blanket, straps over both shoulders
    const B: V3 = [0, 1.215, -0.2], put = (g: Geo, c: string, mat: 'cloth' | 'leather' | 'wood' | 'straw' | 'metal' = 'cloth', pat?: [number, string]) => m.add(mat, g.at(B), 'chest', c, { ao: [0.8, 1.06], pat })
    put(sweep([{ p: [0, 0.115, 0], a: 0.088, b: 0.05, b2: 0.05, n: 3.4 }, { p: [0, 0.06, 0], a: 0.104, b: 0.058, b2: 0.064, n: 3.6 }, { p: [0, -0.06, 0], a: 0.11, b: 0.058, b2: 0.07, n: 3.6 }, { p: [0, -0.115, 0], a: 0.096, b: 0.05, b2: 0.056, n: 3.4 }], { seg: 24, sub: 3, caps: 3, fold: (p, v) => 0.002 * Math.sin(p * 9 + v * 8) }), '#b5864a')
    put(sweep([{ p: [0, 0.118, 0.045], a: 0.094, b: 0.005, n: 4 }, { p: [0, 0.128, 0], a: 0.1, b: 0.005, n: 4 }, { p: [0, 0.105, -0.062], a: 0.108, b: 0.005, n: 4 }, { p: [0, 0.01, -0.078], a: 0.104, b: 0.0045, n: 4 }], { seg: 10, sub: 3, caps: 3, ref: [0, 0.6, -1] }), TEAL, 'cloth', [PAT.lattice, TURQ])
    for (const x of [-0.05, 0.05]) { put(band([{ p: [x, 0.09, -0.078], n: [0, 0, -1] }, { p: [x, 0.0, -0.086], n: [0, 0, -1] }, { p: [x, -0.05, -0.08], n: [0, 0, -1] }], 0.016, 0.005), '#5b3b24', 'leather'); put(block(0.021, 0.018, 0.006, [x, -0.012, -0.09]), '#c9a24c', 'metal') }
    put(tube([[-0.135, 0.158, -0.012], [-0.13, 0.158, -0.012], [0.13, 0.158, -0.012], [0.135, 0.158, -0.012]], [0.03, 0.037, 0.037, 0.03], { seg: 14, sub: 3 }), MUST, 'cloth', [PAT.stripe, CORAL])
    for (const x of [-0.075, 0.075]) put(ringG([x, 0.158, -0.012], 0.0385, 0.0045, [0, Math.PI / 2, 0]), '#5b3b24', 'leather')
    for (const s of [-1, 1]) {
      const st: SP[] = [[0.092, 1.13, true, 0.02], [0.094, 1.3, true, 0.02], [0.09, 1.4, true, 0.018]].map(([x, y, bk, o]) => pr.x(s * (x as number), y as number, o as number, bk as boolean))
      st.push({ p: [s * 0.092, 1.466, -0.01], n: [s * 0.4, 1, 0] }, pr.x(s * 0.098, 1.39, 0.032), pr.x(s * 0.112, 1.27, 0.028), pr.pt(s * 1.35, 1.17, 0.022), pr.x(s * 0.1, 1.13, 0.024, true))
      m.add('leather', band(st, 0.024, 0.007, { sub: 3 }), torsoSkin, '#6b472c')
    }
    // shakuhachi flute tucked through the left of the sash
    const F = (t: number): V3 => [0.13 + t * 0.075, 1.0 + t * 0.27, 0.11 - t * 0.05]
    m.add('wood', tube([F(-0.62), F(-0.3), F(0), F(0.4), F(0.62)], [0.0165, 0.0125, 0.0122, 0.0118, 0.0125], { seg: 10, sub: 3 }), 'pelvis', '#c39a58', { ao: [0.8, 1.08] })
    for (const t of [-0.42, -0.12, 0.2, 0.5]) m.add('wood', disc(0.0142, 0.005, F(t), [-0.18, 0, -0.27]), 'pelvis', WOOD)
    for (const t of [0.1, 0.24, 0.38]) { const p = F(t); m.add('leather', ball([p[0] + 0.003, p[1], p[2] + 0.0112], 0.0038, 6), 'pelvis', '#20140c') }
    return lift
  },
  idle(p) {
    const { b, t } = p, br = Math.sin(t * 1.8), beat = Math.sin(t * 2.4), sway = Math.sin(t * 1.2)
    // hums to itself: a hip sway, a head tilt, and every so often a wave
    const wave = smoothstep(0.55, 0.85, Math.sin(t * 0.33 + 0.4))
    b.spine.rotation.set(-0.02 + br * 0.008, 0.06 * Math.sin(t * 0.5), sway * 0.035)
    b.chest.rotation.set(0, 0, -sway * 0.05)
    b.head.rotation.set(-0.03 + Math.abs(beat) * 0.025, Math.sin(t * 0.47) * 0.3, 0.07 * sway + wave * 0.08)
    reach(p, 'L', { to: [0.215, 1.04, 0.05], pole: [1, -0.3, -0.7], fingers: [-0.45, -0.75, 0.45], thumb: [-0.75, 0.3, -0.5] })
    const rest: V3 = [-0.225, 0.9, 0.02], up: V3 = [-0.36 + Math.sin(t * 7) * 0.035 * wave, 1.52, 0.17]
    reach(p, 'R', { to: rest.map((v, i) => mix(v, up[i], wave)) as V3, pole: [-0.7, -1, mix(-0.8, 0.05, wave)], fingers: [mix(-0.05, Math.sin(t * 7) * 0.3, wave), mix(-1, 1, wave), 0.1 + 0.001], thumb: [mix(0, 0.9, wave), 0.05, mix(1, 0.15, wave)] })
  },
  swing: [{ bone: 'pony', rest: 0, gain: 0.55, max: 0.5, wind: 0.05 }, { bone: 'scarfB', rest: 0.3, gain: 1, max: 0.95, wind: 0.07, phase: 1 }, { bone: 'scarfF', rest: -0.12, gain: 0.15, max: 0.12, wind: 0.02, phase: 2 }, { bone: 'charms', rest: -0.05, gain: 0.3, max: 0.3, wind: 0.05, phase: 0.6 }],
}
