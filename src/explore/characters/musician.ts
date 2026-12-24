// G. Wandering Musician — slender, unhurried artist: indigo haori with wave-dyed sleeves over navy hakama, cream
// under-kimono, silver sash, long half-tied hair, and a full shamisen played with a plectrum.
import * as THREE from 'three'
import { addArm, addFoot, addHead, addNeck, addShoe, hairCap, hairline, Head, headLock, trouser } from './anatomy'
import { addSleeve, bodyProf, coat, curve, kimonoTop, knot, sash } from './garments'
import { ball, band, block, disc, drape, J, legSkin, lock, mix, pleats, ringG, rng, rope, seatSkin, sweep, torsoSkin, tube, type Geo, type MatKey, type SP, type V3 } from './kit'
import { PAT } from './materials'
import { reach, type CharacterDef } from './rig'

const SKIN = '#e6bd9f', SHADE = '#b88569', HAIR = '#171a26', INDIGO = '#2c3763', NAVY = '#1b2239', CREAM = '#efe8d8', SILVER = '#b9c0cc', ROSEWOOD = '#4a2219', IVORY = '#ece2cc'

// instrument frame: neck direction N, drum face F, drum centre O (bind-pose space, carried by the chest)
const N = new THREE.Vector3(0.8, 0.52, 0.12).normalize(), F = new THREE.Vector3(0.12, 0.18, 1).addScaledVector(N, -new THREE.Vector3(0.12, 0.18, 1).dot(N)).normalize(), R = new THREE.Vector3().crossVectors(N, F)
const O = new THREE.Vector3(-0.115, 1.055, 0.205), FRAME = new THREE.Matrix4().makeBasis(R, N, F).setPosition(O)
/** r = across, n = along the neck, f = out of the drum face */
const on = (r: number, n: number, f: number): V3 => new THREE.Vector3(r, n, f).applyMatrix4(FRAME).toArray() as V3

export const musician: CharacterDef = {
  id: 'musician',
  phaseOffset: 5.2,
  scale: 1.02,
  stride: 0.92,
  legSwing: 0.92,
  build(m) {
    const pr = bodyProf({ chest: 0.92, waist: 0.88, hip: 0.92, shoulder: 0.92, depth: 0.93 })
    const h = new Head({
      skin: SKIN, shade: SHADE, lip: '#bb7167', blush: '#dd9583', blushAmt: 0.22, brow: '#1c1e2a', iris: '#33405e', jaw: 0.9, cheek: 1, width: 0.965, length: 1.02, chin: 0.92,
      noseL: 1.02, noseW: 0.82, eyeUp: 0.86, eyeLo: 0.74, eyeTilt: 0.19, lash: 1.35, browY: 0.1385, browW: 0.0056, browTilt: 0.12, browArch: 0.0048, browLen: 0.043, mouthW: 0.0195, smile: 0.5, lipFull: 1,
    })
    addHead(m, h)
    addNeck(m, SKIN, SHADE, 0.88)
    // centre-parted long hair, upper half tied, the rest falling past the shoulder blades
    hairCap(m, h, { col: HAIR, hi: '#34405f', line: hairline([[0, 0.19], [0.4, 0.18], [0.8, 0.156], [1.15, 0.132], [1.45, 0.112], [1.8, 0.095], [2.2, 0.05], [Math.PI, 0.03]]), th: 0.0115, n: 36, ridge: 0.0018, flow: 0.4 })
    for (const s of [-1, 1]) {
      m.add('hair', headLock(h, [s * 0.05, 0.219], [s * 0.86, 0.128], 0.034, 0.012, { off: 0.009, lift: 0.011, tip: 0.5, root: 0.5, steps: 6 }), 'head', HAIR)
      const a = h.at(s * 0.98, 0.135, 0.011), z = h.at(s * 1.08, 0.06, 0.012)
      for (let k = 0; k < 2; k++) m.add('hair', lock([[a.x, a.y + 0.02, a.z - k * 0.012], [z.x + s * 0.002, z.y, z.z - k * 0.013], [s * (0.07 + k * 0.004), J.chin - 0.035, 0.036 - k * 0.012], [s * (0.074 + k * 0.006), J.chin - 0.105 - k * 0.03, 0.045 - k * 0.01]], [s, 0, 0.45], 0.02, 0.009, 0.06, 0.7, { sub: 3 }), (_x, y) => { const t = Math.max(0, Math.min(1, (J.chin + 0.03 - y) / 0.08)); return [['head', 1 - t * 0.65], ['chest', t * 0.65]] }, k ? '#222638' : HAIR)
    }
    m.bone('hair', 'head', [0, J.chin + 0.09, -0.09])
    m.bone('hair2', 'hair', [0, J.chin - 0.13, -0.115])
    const hs = (_x: number, y: number): [string, number][] => { const a = Math.max(0, Math.min(1, (J.chin + 0.11 - y) / 0.06)), c = Math.max(0, Math.min(1, (J.chin - 0.07 - y) / 0.12)); return [['head', 1 - a], ['hair', a * (1 - c)], ['hair2', a * c]] }
    const r = rng(9)
    for (let i = 0; i < 15; i++) {
      const x = (i - 7) * 0.0125, z = -0.092 + Math.abs(x) * 0.36, L = 0.42 - Math.abs(x) * 0.9 + r() * 0.03, w = Math.abs(i - 7) % 2
      m.add('hair', lock([[x * 0.85, J.chin + 0.12, z + 0.002], [x, J.chin + 0.03, z - 0.012 - w * 0.004], [x * 1.12, J.chin - L * 0.35, z - 0.03 - w * 0.005], [x * 1.0, J.chin - L * 0.7, z - 0.03], [x * 0.72, J.chin - L, z - 0.022]], [x * 5, 0, -1], 0.027, 0.013, 0.08, 0.85, { sub: 3 }), hs, i % 3 === 1 ? '#262c42' : HAIR, { ao: [0.86, 1.1] })
    }
    m.add('hair', ball([0, J.chin + 0.19, -0.107], [0.022, 0.02, 0.017], 10), 'head', '#222638')
    m.add('metal', band([-1, -0.5, 0, 0.5, 1].map((t): SP => ({ p: [t * 0.024, J.chin + 0.19 - 0.003 * t * t, -0.126 + 0.012 * t * t], n: [t * 0.6, 0, -1] })), 0.017, 0.004), 'head', SILVER)
    m.add('metal', tube([[-0.055, J.chin + 0.196, -0.112], [0.055, J.chin + 0.186, -0.112]], [0.0026, 0.0018], { seg: 6 }), 'head', '#d5dae2')

    kimonoTop(m, pr, { col: INDIGO, off: 0.002, collars: [{ col: '#f8f4ea', w: 0.03 }, { col: CREAM, w: 0.034, inset: 0.014 }, { col: NAVY, w: 0.042, edge: SILVER }], x0: 0.05, end: [-0.085, 1.04] })
    coat(m, pr, { y1: 0.52, off: 0.024, gap: (y) => mix(0.6, 0.98, (1.46 - y) / 0.94), flare: 0.062, mat: 'silk', col: INDIGO, lin: '#4a5880', pat: [PAT.waves, '#435180'], follow: 0.95, band: { col: NAVY, w: 0.04, edge: SILVER }, hem: { col: NAVY, h: 0.035 }, fold: drape(0.011, 6, 13, 0.9, 0) })
    // silver family crests on the back and a braided haori cord
    { const c = pr.pt(Math.PI, 1.34, 0.026); m.add('cloth', disc(0.021, 0.003, c.p, [Math.PI / 2 + 0.06, 0, 0], 18), torsoSkin, CREAM); m.add('cloth', disc(0.0085, 0.004, [c.p[0], c.p[1], c.p[2] - 0.001], [Math.PI / 2, 0, 0], 8), torsoSkin, INDIGO) }
    sash(m, pr, 1.03, 0.11, 0.008, [SILVER, '#a4acba', SILVER], { mat: 'silk', pat: [PAT.lattice, '#e6eaf0'] })
    m.add('silk', rope(Array.from({ length: 17 }, (_, i) => pr.pt((i / 16) * Math.PI * 2, 1.032, 0.02).p), 0.0046, { sub: 3, loop: true }), torsoSkin, NAVY)
    knot(m, pr.pt(0.3, 1.03, 0.026), 0.9, NAVY, torsoSkin, { mat: 'silk', tails: [0.2, 0.26], spread: 0.1 })

    // wide pleated hakama to the ankle
    m.add('cloth', sweep(pr.rings([1.02, 0.96, 0.9], -0.015).concat([{ p: [0, 0.845, 0], a: 0.13, b: 0.07, b2: 0.085 }, { p: [0, 0.82, 0], a: 0.05, b: 0.03 }]), { seg: 24, sub: 1 }), seatSkin, NAVY)
    let lift = 0
    for (const s of [-1, 1]) {
      m.add('cloth', trouser(s, [[0.985, -0.006], [0.9, -0.004], [0.7, 0.032], [0.4, 0.06], [0.1, 0.083]], 0.075, { fold: pleats(0.0085, 9, 0.35), foldAmp: 0.01, seg: 27 }), legSkin(s, 0.1), NAVY, { pat: [PAT.stripe, '#2a3659'], lin: '#141b30', ao: [0.82, 1.06], face: (_u, v) => (v > 0.97 ? '#3a4a7c' : undefined) })
      addFoot(m, s, 'tabi', '#f6f2e8', SHADE)
      lift = addShoe(m, s, 'zori', { sole: '#1d1a20', bed: '#d3b578', strap: NAVY })
      // cream under-sleeve falling out of the long indigo sleeve
      addSleeve(m, s, { off: [[1.44, 0.004], [1.3, 0.012], [1.1, 0.024], [0.9, 0.03]], y1: 0.905, bag: [[1.25, 0], [1.1, 0.045], [0.905, 0.12]] }, 'cloth', CREAM, { lin: '#d9ccb0' })
      addSleeve(m, s, { off: [[1.44, 0.012], [1.36, 0.016], [1.2, 0.03], [1.0, 0.044], [0.94, 0.048]], y1: 0.945, bag: [[1.28, 0], [1.12, 0.075], [0.945, 0.175]], fold: drape(0.009, 4, 9, s, 0.1) }, 'silk', INDIGO, { pat: [PAT.waves, '#435180'], lin: '#4a5880', face: (_u, v) => (v > 0.945 ? SILVER : v > 0.88 ? NAVY : undefined) })
      addArm(m, s, SKIN, SHADE, s > 0 ? 'pluck' : 'grip', 0.88)
    }
    // travel pouch on the left hip
    { const c = pr.pt(1.35, 0.965, 0.052).p, q = (g: Geo) => g.at(c, [0, 1.35, 0.04]); m.add('leather', q(sweep([{ p: [0, 0.04, 0], a: 0.03, b: 0.014 }, { p: [0, 0.01, 0], a: 0.042, b: 0.024, n: 2.6 }, { p: [0, -0.04, 0], a: 0.045, b: 0.026, n: 2.6 }, { p: [0, -0.06, 0], a: 0.03, b: 0.014 }], { seg: 16, sub: 3, caps: 3 })), 'pelvis', '#5a4a52'); m.add('silk', q(ringG([0, 0.03, 0], 0.028, 0.004, [Math.PI / 2, 0, 0], Math.PI * 2, [1.15, 0.65, 1])), 'pelvis', SILVER); m.add('wood', q(ball([0, 0.012, 0.028], 0.0085, 8)), 'pelvis', IVORY) }

    // ---- shamisen: skinned dō in a rosewood frame, three-part neck, scroll head, pegs, bridge, strings, tailpiece
    const a = (mat: MatKey, g: Geo, c: string, ao: [number, number] = [0.85, 1.08]) => m.add(mat, g.matrix(FRAME), 'chest', c, { ao })
    const flat: V3 = [Math.PI / 2, 0, 0]
    const drum = (hw: number, hh: number, z0: number, z1: number, n: number) => sweep([{ p: [0, z0, 0], a: hw - 0.004, b: hh - 0.004, n }, { p: [0, z0 - 0.005, 0], a: hw, b: hh, n }, { p: [0, (z0 + z1) / 2, 0], a: hw + 0.004, b: hh + 0.004, n }, { p: [0, z1 + 0.005, 0], a: hw, b: hh, n }, { p: [0, z1, 0], a: hw - 0.004, b: hh - 0.004, n }], { seg: 32, sub: 2, caps: 3 }).at([0, 0, 0], flat)
    a('wood', drum(0.092, 0.098, 0.042, -0.042, 5), ROSEWOOD)
    a('leather', drum(0.0835, 0.0895, 0.0455, 0.03, 5), IVORY, [0.98, 1.02])
    a('leather', drum(0.0835, 0.0895, -0.03, -0.0455, 5), IVORY, [0.9, 1])
    for (const x of [-0.085, 0.085]) for (const n of [-0.075, -0.045, -0.015, 0.015, 0.045, 0.075]) a('metal', ball([x, n, 0.043], 0.0022, 5), SILVER)
    a('silk', block(0.105, 0.03, 0.09, [0.0, 0.0955, 0], [0, 0, 0], 0.1), NAVY) // forearm cover (dōkake)
    // neck with joints, fingerboard flat on top
    const neck = (n0: number, n1: number, w0: number, w1: number) => sweep([{ p: [0, n1, 0.032], a: w1, b: 0.008, b2: 0.0155, n: 2.8 }, { p: [0, n0, 0.032], a: w0, b: 0.008, b2: 0.0165, n: 2.8 }], { seg: 12, sub: 2, caps: 3 })
    a('wood', neck(0.09, 0.3, 0.0145, 0.0138), '#3a1a14')
    a('wood', neck(0.302, 0.47, 0.0137, 0.0131), '#40201a')
    a('wood', neck(0.472, 0.625, 0.013, 0.0125), '#3a1a14')
    for (const n of [0.301, 0.471, 0.622]) a('metal', disc(0.0165, 0.004, [0, n, 0.029]), SILVER)
    // tenjin: swept-back peg box with three long pegs
    a('wood', sweep([{ p: [0, 0.79, -0.028], a: 0.021, b: 0.006, n: 3 }, { p: [0, 0.772, -0.012], a: 0.0195, b: 0.0085, n: 3 }, { p: [0, 0.73, 0.014], a: 0.0145, b: 0.012, n: 3 }, { p: [0, 0.68, 0.027], a: 0.0135, b: 0.014, n: 3 }, { p: [0, 0.622, 0.031], a: 0.0128, b: 0.0125, n: 3 }], { seg: 12, sub: 3, caps: 3 }), ROSEWOOD)
    for (const [n, s, f] of [[0.655, 1, 0.024], [0.69, -1, 0.02], [0.722, 1, 0.012]] as const) {
      a('wood', tube([[-s * 0.024, n, f], [s * 0.016, n, f], [s * 0.028, n, f], [s * 0.06, n, f], [s * 0.066, n, f]], [0.0036, 0.0045, 0.0062, 0.0088, 0.005], { seg: 8, sub: 3, fold: (p, v) => (v > 0.45 ? 0.0009 * Math.sin(p * 6) : 0) }), IVORY)
      a('metal', disc(0.0068, 0.004, [s * 0.0165, n, f], [0, 0, Math.PI / 2]), SILVER)
    }
    // bridge, strings, silk tailpiece
    a('wood', block(0.044, 0.006, 0.0135, [0, -0.045, 0.051]), IVORY)
    for (const [i, th] of [[-1, 0.0013], [0, 0.0011], [1, 0.0009]] as const) a('metal', tube([[i * 0.0075, -0.094, 0.047], [i * 0.0125, -0.045, 0.0585], [i * 0.0068, 0.618, 0.0425], [i * 0.004, 0.655 + (i + 1) * 0.033, 0.03]], th, { seg: 5, sub: 1, linear: true }), '#efe6c8', [1.1, 1.2])
    a('silk', block(0.03, 0.035, 0.006, [0, -0.0935, 0.046], [0, 0, 0], 0.25), '#8a3b46')
    a('silk', tube([[0, -0.1, 0.04], [0.012, -0.125, 0.036], [0.004, -0.15, 0.034]], [0.0032, 0.0042, 0.0055], { seg: 6, sub: 3 }), '#8a3b46')
    // carrying cord around the neck, tucked beneath the haori collar
    m.add('silk', rope(curve([on(-0.03, -0.095, -0.03), pr.x(-0.075, 1.2, 0.03).p, pr.x(-0.078, 1.34, 0.026).p, [-0.08, 1.452, 0.012], [-0.05, 1.468, -0.066], [0, 1.468, -0.082], [0.05, 1.468, -0.066], [0.08, 1.452, 0.012], pr.x(0.078, 1.34, 0.028).p, on(0.016, 0.3, 0.016)], 30), 0.0046, { sub: 3 }), torsoSkin, SILVER)
    // bachi plectrum in the right hand
    m.bone('bachi', 'haR', [-J.shX + 0.03, J.wrY - 0.08, 0.02])
    m.add('wood', sweep([{ p: [0, 0.075, 0], a: 0.0075, b: 0.0075, n: 3 }, { p: [0, 0.0, 0], a: 0.0085, b: 0.007, n: 3 }, { p: [0, -0.05, 0], a: 0.013, b: 0.005, n: 3.5 }, { p: [0, -0.092, 0], a: 0.036, b: 0.0016, n: 4 }], { seg: 12, sub: 3, caps: 3 }).at([-J.shX + 0.03, J.wrY - 0.08, 0.02], [-1.15, 0, 0]), 'bachi', IVORY, { ao: [0.95, 1.08] })
    return lift
  },
  idle(p) {
    const { b, t } = p, sway = Math.sin(t * 0.9), br = Math.sin(t * 1.3)
    b.spine.rotation.set(0.01, 0.05 * Math.sin(t * 0.45), sway * 0.022)
    b.chest.rotation.set(br * 0.01, 0, sway * 0.018)
    b.head.rotation.set(0.1 + Math.sin(t * 0.45) * 0.07, 0.12 + Math.sin(t * 0.31) * 0.2, -0.05 + sway * 0.03)
    // phrases: he plays for a while, then lets the last note ring
    const play = THREE.MathUtils.smoothstep(Math.sin(t * 0.32 + 0.9), -0.45, 0.05)
    hold(p, play * Math.sin(t * 6.4) * (0.6 + 0.4 * Math.sin(t * 1.7)), 0.47 + play * 0.055 * Math.sin(t * 0.85) + play * 0.02 * Math.sin(t * 3.2))
  },
  move(p) {
    hold(p, 0, 0.46)
  },
  swing: [{ bone: 'hair', rest: 0.17, gain: 0.7, max: 0.75, wind: 0.035 }, { bone: 'hair2', rest: 0.02, gain: 0.3, max: 0.35, wind: 0.05, phase: 1.4 }],
}
/** Both hands on the instrument: right plucks at the drum, left slides along the neck. */
function hold(p: Parameters<CharacterDef['idle']>[0], strum: number, fret: number) {
  const L = on(-0.045, fret, 0.0), Rr = on(-0.075, 0.035 - strum * 0.016, 0.115 - Math.abs(strum) * 0.004)
  const dir = (r: number, n: number, f: number) => new THREE.Vector3().addScaledVector(R, r).addScaledVector(N, n).addScaledVector(F, f).toArray() as V3
  reach(p, 'L', { to: L, pole: [0.7, -1, -0.15], fingers: dir(0.75, 0.15, 0.62), thumb: dir(0, 1, 0) })
  reach(p, 'R', { to: Rr, pole: [-1, -0.75, -0.3], fingers: dir(0.75, -0.45 - strum * 0.12, -0.35), thumb: dir(-0.3, 0.35, 0.4) })
}
