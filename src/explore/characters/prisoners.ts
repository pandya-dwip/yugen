// The inmates of Dragon Hail: six people in the same torn prison hemp, barefoot and in irons, told apart by face, build
// and hair. Where they are locked up and how they pass the day is in ../prison.ts.
import { addArm, addFoot, addHead, addLeg, addNeck, hairCap, hairline, Head, headLock, legHoop, trouser, type FaceO } from './anatomy'
import { addSleeve, bodyProf, kimonoTop, knot, robe, sash } from './garments'
import { dressed, longHair, moustache, seat } from './folk'
import { ball, J, legSkin, lock, mix, ringG, rng, skirtSkin, sweep, torsoSkin, type V3 } from './kit'
import { seiza } from './acts'
import { orient, reach, type Act, type CharacterDef, type Pose } from './rig'

interface Inmate {
  id: string
  scale: number
  stoop?: number
  phaseOffset: number
  body: Parameters<typeof bodyProf>[0]
  arm: number
  face: Partial<FaceO> & Pick<FaceO, 'skin' | 'shade'>
  hair: { col: string; hi: string; cut: 'shaved' | 'shaggy' | 'long' | 'tied' }
  /** length in metres */
  beard?: number
  rag: string
  trousers: string
  idle?: (p: Pose) => void
}

/** a hem torn to tatters */
const torn = (seed: number, from: number) => (_u: number, v: number, x: number, _y: number, z: number) => {
  const a = Math.atan2(z, x)
  return v > from + (1 - from) * (0.5 + 0.3 * Math.sin(a * 7 + seed) + 0.25 * Math.sin(a * 17 + seed * 3)) ? 'cut' : undefined
}

// ---------- what they do in there ----------
const breathe = ({ b, t }: Pose, d = 0.015) => void (b.chest.rotation.x += Math.sin(t * 1.1) * d)
/** worn out, arms hanging with the weight of the irons */
function weary(p: Pose) {
  const { b, t } = p
  breathe(p)
  b.spine.rotation.x += 0.07
  b.spine.rotation.z = Math.sin(t * 0.3) * 0.015
  b.head.rotation.x += 0.16 + 0.05 * Math.sin(t * 0.23)
  b.head.rotation.y = 0.25 * Math.sin(t * 0.19)
  b.shL.rotation.set(-0.03, 0, 0.07)
  b.shR.rotation.set(-0.03, 0, -0.07)
  b.elL.rotation.x = b.elR.rotation.x = -0.14
}
/** the bars stand this far in front of someone at them, and this far to either side */
export const AT_BARS = { z: 0.35, x: 0.153 }
const grab = (p: Pose, s: number, y: number) => {
  const k = 1 / (p.r.def.scale ?? 1)
  reach(p, s > 0 ? 'L' : 'R', { world: true, to: [s * (AT_BARS.x * k + 0.028), y, AT_BARS.z * k - 0.07], pole: [s, -0.9, -0.3], fingers: [0, 0, 1], thumb: [0, 1, 0] })
}
/** hip height when sitting on the floor; the body is lowered after the arms are posed, so they reach that much higher */
const SEAT = 0.115
const ACTS: Record<string, Act> = {
  /** both fists round the bars; every so often they are tried once more */
  bars: {
    upper(p) {
      const { b, t } = p, fit = Math.max(0, Math.sin(t * 0.31)) ** 14 * (1 - p.r.talk), pull = fit * Math.sin(t * 13)
      breathe(p)
      b.spine.rotation.x += 0.08 + pull * 0.07
      b.chest.rotation.x += pull * 0.05
      b.head.rotation.x += 0.04 - fit * 0.1
      b.head.rotation.y = (0.35 * Math.sin(t * 0.4) + 0.1 * Math.sin(t * 1.1)) * (1 - fit)
      grab(p, 1, 1.27)
      grab(p, -1, 1.21)
    },
  },
  /** one hand held out between the bars */
  beg: {
    upper(p) {
      const { b, t } = p, k = 1 / (p.r.def.scale ?? 1)
      breathe(p)
      b.spine.rotation.x += 0.1
      b.chest.rotation.y = 0.16
      b.head.rotation.x += 0.03
      b.head.rotation.z = 0.1 * Math.sin(t * 0.5)
      grab(p, 1, 1.26)
      reach(p, 'R', { world: true, to: [-0.03, 1.13 + 0.015 * Math.sin(t * 1.7), 0.37 * k], pole: [-1, -0.8, -0.2], fingers: [0.05, 0.05, 1], thumb: [-1, 0.2, 0] })
    },
  },
  /** on the floor, knees drawn up, arms round them */
  slump: {
    low: true,
    upper(p) {
      const { b, t } = p
      breathe(p, 0.022)
      b.spine.rotation.x += 0.2
      b.chest.rotation.x += 0.16
      b.neck.rotation.x = 0.1
      b.head.rotation.x = mix(0.26 + 0.1 * Math.sin(t * 0.21), -0.3, p.r.talk)
      b.head.rotation.y = 0.2 * Math.sin(t * 0.16) * (1 - p.r.talk)
      for (const [K, s] of [['L', 1], ['R', -1]] as const) reach(p, K, { world: true, to: [s * 0.1, J.hipY - SEAT + 0.3 - s * 0.02, 0.43], pole: [s, -0.35, 0.1], fingers: [-s, -0.1, 0.12], thumb: [0, 1, 0.1] })
    },
    legs({ b }) {
      const L1 = J.hipY - J.kneeY, L2 = J.kneeY - J.ankY, hip = -2.3, shin = -Math.acos((SEAT - L1 * Math.cos(hip) - J.ankY) / L2)
      b.body.position.y = SEAT - J.hipY
      for (const [K, s] of [['L', 1], ['R', -1]] as const) {
        b['hip' + K].rotation.set(hip, s * 0.1, 0, 'YXZ')
        b['kn' + K].rotation.x = shin - hip
        b['an' + K].rotation.set(-shin, 0, 0)
      }
    },
  },
  /** upright on his heels, eyes shut */
  still: {
    low: true,
    upper(p) {
      const { b, t } = p
      b.spine.rotation.x -= 0.03
      b.chest.rotation.x += Math.sin(t * 0.55) * 0.025
      b.head.rotation.x += 0.12 * (1 - p.r.talk)
      for (const [K, s] of [['L', 1], ['R', -1]] as const) reach(p, K, { to: [s * 0.075, 0.98, 0.25], pole: [s, -0.6, -0.4], fingers: [-s * 0.8, -0.15, 0.55], thumb: [-s * 0.2, 0.6, 0.6] })
    },
    legs(p) {
      seiza(p)
      p.b.lid.rotation.x = 0.5 * (1 - p.r.talk)
    },
  },
}

function inmate(o: Inmate): CharacterDef {
  return {
    id: o.id, phaseOffset: o.phaseOffset, scale: o.scale, stoop: o.stoop,
    build(m) {
      const { skin, shade } = o.face, pr = bodyProf(o.body), seed = o.phaseOffset * 7, r = rng(Math.round(seed * 10) + 3), { col, hi, cut } = o.hair
      const h = new Head(dressed(o.face))
      addHead(m, h)
      addNeck(m, skin, shade, 0.7 + o.arm * 0.3)
      // ---- hair nobody has combed for a long time
      const line = hairline([[0, 0.186], [0.45, 0.18], [0.85, 0.158], [1.15, 0.13], [1.45, 0.112], [1.8, 0.09], [2.2, 0.05], [Math.PI, 0.032]])
      hairCap(m, h, { col, hi, line, th: cut === 'shaved' ? 0.0035 : 0.012, n: 30, ridge: cut === 'shaved' ? 0.0006 : 0.0028 })
      if (cut !== 'shaved') for (let row = 0; row < 3; row++) for (let i = 0; i < 13; i++) {
        const a = -2.8 + (i / 12) * 5.6 + (r() - 0.5) * 0.3, front = Math.max(0, Math.cos(a)), drop = cut === 'tied' ? 0.045 : 0.085
        const y0 = 0.222 - row * 0.024, y1 = Math.max(mix(0.02, 0.135, front), y0 - drop - r() * 0.035)
        m.add('hair', headLock(h, [a * 0.88, y0], [a + (r() - 0.5) * 0.35, y1], 0.03, 0.013, { off: 0.0105, lift: 0.006 + r() * 0.012, tip: 0.1 }), 'head', i % 3 ? col : hi, { ao: [0.8, 1.12] })
      }
      if (cut === 'long') longHair(m, 0.36, col, hi, Math.round(seed) + 5)
      if (cut === 'tied') { // a warrior's topknot, slipping
        m.add('hair', ball([0.012, J.chin + 0.243, -0.062], [0.024, 0.02, 0.03], 9), 'head', col)
        for (let i = 0; i < 4; i++) m.add('hair', lock([[0.012, J.chin + 0.25, -0.075], [0.015 + (i - 1.5) * 0.014, J.chin + 0.235, -0.118], [0.018 + (i - 1.5) * 0.024, J.chin + 0.165 - i * 0.008, -0.135]], [0, 0.3, -1], 0.02, 0.011, 0.1, 0.8), 'head', i % 2 ? hi : col)
      }
      if (o.beard) {
        moustache(m, h, col, 0.9)
        for (let row = 0; row < 2; row++) for (let i = 0; i < 11; i++) {
          const u = (i - 5) / 5, q = h.at(u * (0.95 - row * 0.25), 0.03 - row * 0.014 + Math.abs(u) * 0.03, 0.001), L = o.beard * (1 - Math.abs(u) * 0.45) * (0.85 + r() * 0.3)
          m.add('hair', lock([[q.x, q.y + 0.006, q.z - 0.003], [q.x * 0.95, q.y - L * 0.45, q.z + 0.008], [q.x * 0.6 + (r() - 0.5) * 0.01, q.y - L, q.z * 0.96]], [u, 0, 1], 0.02, 0.011, 0.06, 0.85), 'head', i % 3 ? col : hi)
        }
      }
      // ---- torn hemp, a rope for a belt
      const lin = '#4d463b', dirt = { lin, ao: [0.68, 1.02] as [number, number] }
      kimonoTop(m, pr, { col: o.rag, lin, ao: [0.75, 1.02], collars: [{ col: '#5b5245', w: 0.034 }], x0: 0.066, end: [-0.09, 1.02] })
      m.add('cloth', robe(pr, { y0: 1.03, y1: 0.68, flare: 0.035, off: 0.014 }), skirtSkin(), o.rag, { ...dirt, face: torn(seed, 0.62) })
      sash(m, pr, 1.015, 0.036, 0.012, ['#8d7a55', '#75643f'])
      knot(m, pr.pt(0.25, 1.012, 0.022), 0.7, '#8d7a55', torsoSkin, { tails: [0.13, 0.1] })
      seat(m, pr, o.trousers)
      for (const s of [-1, 1]) {
        m.add('cloth', trouser(s, [[0.985, -0.002], [0.9, 0.002], [0.7, 0.016], [0.45, 0.026], [0.25, 0.03]], s > 0 ? 0.27 : 0.33), legSkin(s, 0.075), o.trousers, { ...dirt, face: torn(seed + s * 2, 0.84) })
        addLeg(m, s, skin, shade, mix(1, o.arm, 0.6), 0.5)
        addFoot(m, s, 'bare', skin, shade)
        addSleeve(m, s, { off: [[1.44, 0.008], [1.3, 0.017], [1.1, 0.03]], y1: s > 0 ? 1.12 : 1.18 }, 'cloth', o.rag, { ...dirt, face: torn(seed + s, 0.72) })
        addArm(m, s, skin, shade, 'relaxed', o.arm, 1.3)
        // ---- irons: a cuff on each wrist and ankle, and what is left of the chain
        const K = s > 0 ? 'L' : 'R', X = s * J.shX, IRON = '#4a474a', cuff = (y: number, q: number): { p: V3; a: number; b: number } => ({ p: [X, y, 0.001], a: 0.022 * o.arm + q, b: 0.026 * o.arm + q })
        m.add('metal', sweep([cuff(0.93, 0.004), cuff(0.927, 0.011), cuff(0.893, 0.011), cuff(0.89, 0.004)], { seg: 16, sub: 1, linear: true }), 'el' + K, IRON)
        m.add('metal', legHoop(s, 0.128, 0.008, 0.007, 0.034), legSkin(s), IRON)
        m.bone('ch' + K, 'el' + K, [X, 0.886, 0.03])
        for (let i = 0; i < (s > 0 ? 7 : 4); i++) m.add('metal', ringG([X, 0.876 - i * 0.0225, 0.03], 0.0115, 0.0034, [0, i % 2 ? Math.PI / 2 : 0, 0], undefined, [0.8, 1.3, 1]), 'ch' + K, IRON)
      }
      return 0
    },
    idle: o.idle ?? weary,
    acts: ACTS,
    props(p) {
      // the loose chains hang straight down and swing a little
      // long hair lies along the back however far the head is bowed
      if (p.b.hair) {
        const a = p.b.spine.rotation.x + p.b.chest.rotation.x + 0.06 + p.speed * 0.1
        orient(p, 'hair', [0.02 * Math.sin(p.t * 1.3), Math.cos(a), Math.sin(a)])
      }
      for (const [K, q] of [['L', 0], ['R', 2]] as const) orient(p, 'ch' + K, [0.07 * Math.sin(p.t * 2.1 + q) * (1 + p.speed), 1, 0.05 * Math.sin(p.t * 1.7 + q) + p.speed * 0.12 * p.sn])
    },
  }
}

export const PRISONERS: CharacterDef[] = [
  inmate({ // the bandit chief: a barrel of a man with a black beard
    id: 'bandit', scale: 1.06, phaseOffset: 0.8, arm: 1.16, body: { chest: 1.12, waist: 1.16, hip: 1.06, depth: 1.08, belly: 0.03, shoulder: 1.08 },
    face: { skin: '#b98560', shade: '#7f5338', brow: '#15110f', jaw: 1.16, cheek: 1.06, width: 1.05, noseW: 1.3, eyeUp: 0.8, browW: 0.0135, browTilt: 0.3, browY: 0.135, smile: -0.4, age: 0.35 },
    hair: { col: '#17130f', hi: '#2b231c', cut: 'shaggy' }, beard: 0.1, rag: '#7d7260', trousers: '#5a5248',
  }),
  inmate({ // the pickpocket
    id: 'pickpocket', scale: 0.93, phaseOffset: 2.3, arm: 0.86, body: { chest: 0.9, waist: 0.86, hip: 0.98, shoulder: 0.88, depth: 0.93, bust: 0.018 },
    face: { skin: '#dcaa86', shade: '#ab7355', brow: '#241812', iris: '#5b3b20', jaw: 0.9, cheek: 1.0, width: 0.97, chin: 0.94, noseW: 0.88, eyeUp: 1.05, eyeLo: 1, lash: 1.4, eyeTilt: 0.12, browW: 0.006, smile: 0.75, lipFull: 1.15 },
    hair: { col: '#2a1c15', hi: '#46301f', cut: 'long' }, rag: '#8a7c70', trousers: '#5f5650',
  }),
  inmate({ // the oldest inmate
    id: 'oldInmate', scale: 0.94, stoop: 0.26, phaseOffset: 4.4, arm: 0.8, body: { chest: 0.86, waist: 0.84, hip: 0.92, shoulder: 0.87, depth: 0.9 },
    face: { skin: '#cfa384', shade: '#94684c', brow: '#dedad2', iris: '#66717a', age: 1.2, jaw: 0.87, cheek: 1.08, length: 1.04, noseL: 1.25, eyeUp: 0.75, eyeLo: 0.6, eyeTilt: -0.14, browW: 0.013, smile: 0.35, lipFull: 0.6 },
    hair: { col: '#d9d5cc', hi: '#b9b4aa', cut: 'long' }, beard: 0.22, rag: '#8f8877', trousers: '#6a6357',
  }),
  inmate({ // the young smuggler
    id: 'smuggler', scale: 0.98, phaseOffset: 5.7, arm: 0.95, body: { chest: 0.96, waist: 0.92, hip: 0.96 },
    face: { skin: '#cf9a70', shade: '#986545', brow: '#1d1512', iris: '#42301f', jaw: 0.98, noseW: 0.98, eyeUp: 0.98, browTilt: -0.15, smile: 0.3 },
    hair: { col: '#1f1712', hi: '#3a2b20', cut: 'shaggy' }, rag: '#6f6e66', trousers: '#4d4a48',
  }),
  inmate({ // the monk who would not take back a sermon
    id: 'heretic', scale: 1.0, phaseOffset: 1.5, arm: 0.94, body: { chest: 0.97, waist: 0.95, hip: 0.97 },
    face: { skin: '#c4926b', shade: '#8a5d40', brow: '#3b332d', age: 0.6, jaw: 1.0, cheek: 1.08, length: 1.03, noseL: 1.12, eyeUp: 0.7, eyeLo: 0.7, browW: 0.009, smile: 0.25 },
    hair: { col: '#4b423b', hi: '#554b43', cut: 'shaved' }, rag: '#94805a', trousers: '#5c5140',
  }),
  inmate({ // the retainer who refused an order
    id: 'ronin', scale: 1.02, phaseOffset: 3.6, arm: 1.05, body: { chest: 1.03, waist: 0.97, hip: 0.98, shoulder: 1.04 },
    face: { skin: '#c79871', shade: '#8f6244', brow: '#181310', age: 0.4, jaw: 1.06, cheek: 1.03, noseL: 1.1, eyeUp: 0.78, browW: 0.0105, browTilt: 0.2, smile: -0.25 },
    hair: { col: '#1a1512', hi: '#38302a', cut: 'tied' }, beard: 0.035, rag: '#666a72', trousers: '#45474d',
  }),
]
