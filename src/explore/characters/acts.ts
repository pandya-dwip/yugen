// Activities any character can do. A character's own `acts` (same names win) cover what needs their belongings.
import { J, mix, smoothstep } from './kit'
import { reach, type Act, type CharacterDef, type Pose } from './rig'

const L1 = J.hipY - J.kneeY, KNEE = 0.07 // knee thickness under a kneeling thigh
/** Sitting on the heels, shins folded under. */
export function seiza({ b }: Pose) {
  const hip = -1.2
  b.body.position.y = L1 * Math.cos(hip) + KNEE - J.hipY
  for (const [K, s] of [['L', 1], ['R', -1]] as const) {
    b['hip' + K].rotation.set(hip, s * 0.14, 0)
    b['kn' + K].rotation.x = 2.72
    b['an' + K].rotation.set(1.1, 0, 0)
  }
}
/** Right knee on the ground, left foot forward. */
export function kneel({ b, r }: Pose) {
  const down = -0.25, y = L1 * Math.cos(down) + KNEE, up = -Math.acos((y - (J.kneeY - J.ankY) - J.ankY - r.lift) / L1)
  b.body.position.y = y - J.hipY
  b.hipL.rotation.set(up, 0.2, 0)
  b.knL.rotation.x = -up
  b.anL.rotation.set(0, 0, 0)
  b.hipR.rotation.set(down, 0, 0)
  b.knR.rotation.x = 1.55 - down
  b.anR.rotation.set(-0.35, 0, 0)
}
/** Hands that carry something keep it; free ones settle on the lap. */
function lap(p: Pose) {
  const { r, b } = p
  if (b.bachi) return r.def.idle(p) // the musician plays on
  b.spine.rotation.x += 0.02
  b.head.rotation.x += 0.08 + 0.04 * Math.sin(p.t * 0.4)
  b.head.rotation.y = 0.3 * Math.sin(p.t * 0.23) * (1 - r.talk)
  b.chest.rotation.x += Math.sin(p.t * 0.9) * 0.018
  for (const [K, s] of [['L', 1], ['R', -1]] as const) {
    if (K === 'R' && b.staff) reach(p, 'R', { world: true, to: [-0.27, 0.72, 0.24], pole: [-1, -0.8, -0.3], fingers: [0.3, -0.1, 1], thumb: [0, 1, 0.05] })
    else if (K === 'L' && b.basket) reach(p, 'L', { to: [0.2, 1.1, 0.24], pole: [0.9, -1, -0.5], fingers: [-0.15, 0.15, 1], thumb: [-1, 0, -0.1] })
    else reach(p, K, { to: [s * 0.13, 0.99, 0.24], pole: [s, -0.5, -0.5], fingers: [-s * 0.35, -0.3, 0.9], thumb: [-s, 0.3, 0] })
  }
}

const ACTS: Record<string, Act> = {
  /** the idle, with eyes on the surroundings */
  look: {
    upper(p) {
      p.r.def.idle(p)
      p.b.head.rotation.y = mix(0.75 * Math.tanh(Math.sin(p.t * 0.38) * 2) + 0.12 * Math.sin(p.t * 0.9), 0, p.r.talk)
    },
  },
  rest: { low: true, upper: lap, legs: seiza },
  watch: { low: true, legs: kneel },
  /** a hand to the brow, searching the distance */
  scout: {
    upper(p) {
      const k = smoothstep(-0.2, 0.2, Math.sin(p.t * 0.4)) * (1 - p.r.talk)
      p.r.def.idle(p)
      p.b.head.rotation.y = 0.5 * Math.sin(p.t * 0.27)
      if (k > 0) reach(p, 'L', { to: [mix(0.26, 0.1, k), mix(0.95, 1.6, k), mix(0.06, 0.16, k)], pole: [1, -0.4, 0.1], fingers: [mix(0, -0.95, k), mix(-1, 0.25, k), 0.15], thumb: [mix(-0.2, 0, k), 0.1, mix(1, -0.6, k)] })
    },
  },
  /** weeding and planting on one knee; the right hand works */
  tend: {
    low: true,
    upper(p) {
      const { b, t } = p, d = smoothstep(-0.3, 0.2, Math.sin(t * 0.6)) * (1 - p.r.talk)
      lap(p)
      b.spine.rotation.x += 0.1 + d * 0.28
      b.chest.rotation.x += d * 0.16
      b.head.rotation.x += d * 0.1
      reach(p, 'R', { to: [-0.12 + 0.05 * Math.sin(t * 0.9), mix(1.05, 0.88, d) + 0.02 * d * Math.sin(t * 3.4), mix(0.28, 0.42, d)], pole: [-0.9, -0.5, -0.2], fingers: [0.2, mix(-0.2, -0.9, d), 0.6], thumb: [0.8, 0.3, 0.2] })
    },
    legs: kneel,
  },
  /** quick strikes with a coiled reset between them */
  drill: {
    upper(p) {
      const { b, t } = p, go = 1 - p.r.talk, c = (t * 0.5) % 1, hit = (a: number) => (smoothstep(a, a + 0.05, c) - smoothstep(a + 0.11, a + 0.25, c)) * go
      const l = hit(0.1), r = hit(0.32) + hit(0.62)
      b.spine.rotation.set(0.06, (r - l) * 0.3, 0)
      b.chest.rotation.set(0.05, (r - l) * 0.25, 0)
      b.head.rotation.set(0.02, (l - r) * 0.45, 0)
      for (const [K, s, h] of [['L', 1, l], ['R', -1, r]] as const) reach(p, K, { to: [s * mix(0.13, 0.05, h), mix(1.2, 1.33, h), mix(0.2, 0.52, h)], pole: [s, -1, -0.2], fingers: [0, mix(0.4, 0, h), 1], thumb: [-s, 0.3, 0] })
    },
  },
}

export const actOf = (d: CharacterDef, name: string): Act | undefined => d.acts?.[name] ?? ACTS[name]
