// Everything about a fight that is a matter of numbers: weapons, the three fighters' styles, how opponents think.
// No three.js here, so the rules can be run on their own (check.ts).
//
// A new weapon is an entry in WEAPONS (its numbers, guards and moves) and a mesh in arms.ts; every fighter can use it.
// A new opponent is an entry in MINDS. Seconds, metres, and points out of 100 throughout.
import type { CharacterId } from '../explore/store'
import { NEW_WEAPONS } from './arsenal.ts'
import { BODY, dress, type Base, type Body, type Feel } from './choreo.ts'

type V3 = [number, number, number]
/** A held position in character space (+z ahead, +x the fighter's left, y up, feet at 0), for a figure of common height. */
export interface Hold {
  /** right-hand grip and the way the weapon points from it */
  r: V3
  d: V3
  /** left hand, and the weapon in it if paired (used by grips 'pair' and 'free'; otherwise that hand is on the shaft) */
  l?: V3
  ld?: V3
  /** shoulders turned (+ = to the left), bent forward, hips lowered, front foot reaching out */
  twist?: number
  lean?: number
  crouch?: number
  step?: number
  /** the whole body turned away from the opponent (radians, + left; 2π is once round), off the ground, hips aside (+ left) and ahead */
  turn?: number
  hop?: number
  sx?: number
  sz?: number
  /** where the feet stand: left x, z, right x, z; and a foot lifted (+ the left, − the right) */
  feet?: [number, number, number, number]
  up?: number
  /** how far below the right hand the left one holds the shaft here, if not where it usually does (it slides there) */
  grip?: number
  /** where on the shaft the right hand holds, + toward the tip: a thrust lets it run out through the hand */
  slide?: number
  /** the weapon turned about its wielder's axis (feel.axis), radians */
  spin?: number
}
export interface Move {
  /** wound up → halfway → struck */
  from: Hold
  via: Hold
  to: Hold
  /** × the weapon's damage, reach and wind-up */
  power?: number
  reach?: number
  wind?: number
  /** full width of the blow, radians */
  arc: number
  /** metres carried forward */
  lunge: number
  /** the chain's weight flies out and passes through these bearings (degrees, + left); a hit drags the other in (m/s) */
  fling?: [number, number]
  pull?: number
  /** struck with the butt end; into the ground; with the air as well (how it is drawn) */
  butt?: boolean
  slam?: boolean
  gust?: boolean
  /** scrapes the ground on its way; cracks it; stirs it up; the pressure it sends out; turns while gathered (rad/s) */
  drag?: boolean
  crack?: boolean
  dust?: boolean
  wave?: 'flat' | 'up' | 'ground' | 'thrust'
  whirl?: number
}
/** seconds to wind up, in which it can land, and to recover, before anyone's speed is applied */
export interface Tempo { wind: number; hit: number; rest: number; damage: number }
export interface Weapon {
  name: string
  jp: string
  note: string
  /** attack speed, damage, reach (from the fighter's centre) and recovery */
  speed: number
  damage: number
  reach: number
  recovery: number
  light: Tempo
  heavy: Tempo
  /** share of a blow a block stops, stamina a blocked heavy costs (×), seconds added to the parry */
  guard: number
  brace: number
  parry: number
  /** how many light attacks chain before the last, stronger one lands, and how long the next may wait */
  chain: number
  window: number
  /** × what a blocked heavy costs the other's stamina */
  crush?: number
  /** one in each hand, one hand only, or how far behind the right hand the left one grips */
  grip: 'pair' | 'free' | number
  ready: Hold
  block: Hold
  lights: Move[]
  /** on its own, and as the end of a combo */
  heavies: [Move, Move]
  /** the gathered blow; the gesture every recovery passes through; rhythm and bearing (all three from choreo.ts) */
  charged: Move
  settle: Hold
  feel: Feel
}

const D = Math.PI / 180
const katana: Base = {
  name: 'Katana', jp: '刀', note: 'Even in everything. Long cuts, a firm guard.',
  speed: 1, damage: 1, reach: 2.05, recovery: 1,
  light: { wind: 0.2, hit: 0.1, rest: 0.34, damage: 5.5 },
  heavy: { wind: 0.46, hit: 0.13, rest: 0.55, damage: 13 },
  guard: 0.85, brace: 1, parry: 0.02, chain: 3, window: 0.45, grip: 0.13,
  ready: { r: [-0.04, 1.02, 0.38], d: [0.04, 0.45, 0.9], twist: -0.12 },
  block: { r: [-0.17, 1.2, 0.4], d: [0.72, 0.66, 0.16], twist: -0.1, crouch: 0.05 },
  lights: [
    { // down from the right shoulder
      from: { r: [-0.2, 1.48, 0.12], d: [-0.35, 0.75, -0.5], twist: -0.5 },
      via: { r: [-0.05, 1.36, 0.42], d: [-0.12, 0.5, 0.86], twist: 0 },
      to: { r: [0.1, 0.98, 0.42], d: [0.55, -0.35, 0.76], twist: 0.45, lean: 0.12, step: 0.12 }, arc: 110 * D, lunge: 0.35,
    },
    { // back across, left to right
      from: { r: [0.18, 1.26, 0.3], d: [0.82, 0.3, -0.45], twist: 0.55 },
      via: { r: [0.02, 1.22, 0.47], d: [0.3, 0.1, 0.95], twist: 0.05 },
      to: { r: [-0.28, 1.1, 0.36], d: [-0.85, -0.1, 0.5], twist: -0.4, lean: 0.08, step: 0.08 }, arc: 140 * D, lunge: 0.3,
    },
    { // straight down
      from: { r: [-0.03, 1.6, 0.14], d: [0, 0.6, -0.8], lean: -0.06 },
      via: { r: [-0.01, 1.5, 0.42], d: [0, 0.8, 0.6] },
      to: { r: [0, 1, 0.47], d: [0, -0.1, 1], lean: 0.18, step: 0.18, crouch: 0.06 }, arc: 60 * D, lunge: 0.45, power: 1.1,
    },
    { // thrust
      from: { r: [-0.2, 1.14, 0.18], d: [0.08, 0.05, 1], twist: -0.5 },
      via: { r: [-0.1, 1.22, 0.38], d: [0.04, 0.05, 1], twist: -0.1 },
      to: { r: [0, 1.27, 0.55], d: [0, 0.03, 1], twist: 0.25, lean: 0.14, step: 0.2 }, arc: 36 * D, lunge: 0.6, reach: 1.12, power: 0.95,
    },
  ],
  heavies: [
    { // from far overhead, through the guard
      from: { r: [-0.07, 1.68, 0.06], d: [-0.1, 0.15, -1], lean: -0.14 },
      via: { r: [0, 1.54, 0.4], d: [0, 0.86, 0.5] },
      to: { r: [0, 0.84, 0.48], d: [0, -0.45, 0.88], lean: 0.36, step: 0.26, crouch: 0.13 }, arc: 70 * D, lunge: 0.75,
    },
    { // the whole body behind one level cut
      from: { r: [-0.34, 1.24, 0.06], d: [-0.7, 0.15, -0.7], twist: -0.95, crouch: 0.08 },
      via: { r: [-0.12, 1.18, 0.46], d: [-0.3, 0.05, 0.95], twist: 0 },
      to: { r: [0.26, 1.06, 0.38], d: [0.95, -0.1, 0.3], twist: 0.8, lean: 0.12, step: 0.22, crouch: 0.1 }, arc: 170 * D, lunge: 0.65, power: 1.2, wind: 0.85,
    },
  ],
}

const RL: V3 = [-0.17, 1.12, 0.36], RLd: V3 = [0.15, 0.6, 0.78], LL: V3 = [0.15, 1.2, 0.42], LLd: V3 = [-0.2, 0.72, 0.66]
const twinBlades: Base = {
  name: 'Dual Ninjato', jp: '双忍刀', note: 'Quick and close. Thin guard, long combos.',
  speed: 1.2, damage: 0.68, reach: 1.6, recovery: 0.8,
  light: { wind: 0.17, hit: 0.09, rest: 0.26, damage: 5.5 },
  heavy: { wind: 0.38, hit: 0.15, rest: 0.46, damage: 13.5 },
  guard: 0.65, brace: 1.35, parry: 0.05, chain: 4, window: 0.38, grip: 'pair',
  ready: { r: RL, d: RLd, l: LL, ld: LLd, twist: -0.1, crouch: 0.05 },
  block: { r: [-0.09, 1.3, 0.4], d: [0.6, 0.78, 0.16], l: [0.09, 1.3, 0.44], ld: [-0.6, 0.78, 0.16], crouch: 0.07 },
  lights: [
    { // right hand, falling
      from: { r: [-0.33, 1.42, 0.14], d: [-0.5, 0.8, -0.2], l: LL, ld: LLd, twist: -0.4 },
      via: { r: [-0.14, 1.32, 0.46], d: [0, 0.4, 0.92], l: LL, ld: LLd },
      to: { r: [0.1, 1.08, 0.44], d: [0.8, -0.15, 0.58], l: [0.24, 1.22, 0.24], ld: [0.1, 0.9, 0.4], twist: 0.4, lean: 0.12, step: 0.12 }, arc: 110 * D, lunge: 0.4,
    },
    { // left hand, falling
      from: { r: RL, d: RLd, l: [0.35, 1.4, 0.14], ld: [0.5, 0.8, -0.2], twist: 0.4 },
      via: { r: RL, d: RLd, l: [0.14, 1.3, 0.46], ld: [0, 0.4, 0.92] },
      to: { r: [-0.24, 1.16, 0.24], d: [-0.1, 0.9, 0.4], l: [-0.1, 1.08, 0.44], ld: [-0.8, -0.15, 0.58], twist: -0.4, lean: 0.12, step: 0.12 }, arc: 110 * D, lunge: 0.4,
    },
    { // low stab
      from: { r: [-0.25, 1.02, 0.1], d: [0.1, 0.1, 1], l: LL, ld: LLd, twist: -0.5, crouch: 0.08 },
      via: { r: [-0.14, 1.08, 0.36], d: [0.05, 0.1, 1], l: LL, ld: LLd, twist: 0 },
      to: { r: [0, 1.16, 0.55], d: [0, 0.08, 1], l: [0.25, 1.2, 0.18], ld: [0.1, 0.9, 0.4], twist: 0.35, lean: 0.2, step: 0.22, crouch: 0.1 }, arc: 40 * D, lunge: 0.6, reach: 1.12,
    },
    { // both, crossing outward
      from: { r: [0.1, 1.24, 0.34], d: [0.85, 0.35, -0.1], l: [-0.1, 1.3, 0.38], ld: [-0.85, 0.35, -0.1], crouch: 0.06 },
      via: { r: [-0.04, 1.24, 0.47], d: [0.2, 0.2, 0.95], l: [0.04, 1.28, 0.47], ld: [-0.2, 0.2, 0.95] },
      to: { r: [-0.36, 1.18, 0.28], d: [-0.85, 0.1, 0.45], l: [0.36, 1.18, 0.28], ld: [0.85, 0.1, 0.45], lean: 0.1, step: 0.12 }, arc: 160 * D, lunge: 0.4, power: 1.2,
    },
  ],
  heavies: [
    { // both down at once
      from: { r: [-0.17, 1.66, 0.12], d: [-0.15, 0.7, -0.7], l: [0.17, 1.66, 0.12], ld: [0.15, 0.7, -0.7], lean: -0.1 },
      via: { r: [-0.13, 1.54, 0.42], d: [0, 0.75, 0.65], l: [0.13, 1.54, 0.42], ld: [0, 0.75, 0.65] },
      to: { r: [-0.09, 0.96, 0.46], d: [0.15, -0.4, 0.9], l: [0.09, 0.96, 0.46], ld: [-0.15, -0.4, 0.9], lean: 0.38, step: 0.26, crouch: 0.14 }, arc: 80 * D, lunge: 0.9,
    },
    { // one behind the other, all the way round to the left
      from: { r: [-0.36, 1.22, 0.08], d: [-0.75, 0.2, -0.6], l: [-0.1, 1.16, 0.38], ld: [-0.95, 0.1, 0.1], twist: -0.9, crouch: 0.1 },
      via: { r: [-0.16, 1.18, 0.45], d: [-0.3, 0.05, 0.95], l: [0.12, 1.16, 0.46], ld: [0.2, 0.05, 0.97], twist: 0 },
      to: { r: [0.18, 1.08, 0.42], d: [0.9, -0.1, 0.4], l: [0.4, 1.12, 0.12], ld: [0.8, 0, -0.55], twist: 0.8, lean: 0.12, step: 0.2, crouch: 0.12 }, arc: 180 * D, lunge: 0.7, power: 1.15, wind: 0.85,
    },
  ],
}

const staff: Base = {
  name: 'Bo Staff', jp: '棒', note: 'The longest reach and the surest guard. Unhurried.',
  speed: 0.92, damage: 0.94, reach: 2.4, recovery: 1.08,
  light: { wind: 0.23, hit: 0.12, rest: 0.34, damage: 5.5 },
  heavy: { wind: 0.5, hit: 0.16, rest: 0.56, damage: 12.5 },
  guard: 0.94, brace: 0.7, parry: 0, chain: 3, window: 0.5, grip: 0.32,
  ready: { r: [-0.05, 1.1, 0.43], d: [-0.32, 0.4, 0.86], twist: -0.15 },
  block: { r: [-0.17, 1.28, 0.42], d: [-0.93, 0.3, 0.12], crouch: 0.05 },
  lights: [
    { // the tip, right to left
      from: { r: [-0.24, 1.4, 0.2], d: [-0.5, 0.75, -0.4], twist: -0.45 },
      via: { r: [-0.08, 1.34, 0.45], d: [-0.2, 0.5, 0.84] },
      to: { r: [0.04, 1.08, 0.48], d: [0.45, -0.22, 0.86], twist: 0.4, lean: 0.12, step: 0.12 }, arc: 110 * D, lunge: 0.3,
    },
    { // the butt end, swung up
      from: { r: [0.02, 1.02, 0.46], d: [0.3, -0.3, 0.9], twist: 0.35 },
      via: { r: [-0.12, 1.2, 0.36], d: [-0.75, 0.65, 0.1], twist: -0.1 },
      to: { r: [-0.12, 1.3, 0.24], d: [-0.3, 0.12, -0.95], twist: -0.5, lean: 0.1, step: 0.16 }, arc: 90 * D, lunge: 0.45, reach: 0.82, wind: 0.8, butt: true,
    },
    { // thrust down the middle
      from: { r: [-0.08, 1.12, 0.36], d: [-0.12, 0.08, 1], twist: -0.35 },
      via: { r: [-0.04, 1.2, 0.46], d: [-0.05, 0.06, 1] },
      to: { r: [0, 1.28, 0.58], d: [0, 0.03, 1], twist: 0.25, lean: 0.16, step: 0.22 }, arc: 34 * D, lunge: 0.55, reach: 1.12, power: 1.1,
    },
    { // at the legs
      from: { r: [-0.28, 1.02, 0.32], d: [-0.8, 0.05, -0.5], twist: -0.5, crouch: 0.08 },
      via: { r: [-0.14, 0.94, 0.46], d: [-0.5, -0.45, 0.72], crouch: 0.12 },
      to: { r: [0.1, 0.9, 0.46], d: [0.62, -0.5, 0.6], twist: 0.45, lean: 0.2, step: 0.14, crouch: 0.15 }, arc: 140 * D, lunge: 0.3,
    },
  ],
  heavies: [
    { // brought down from overhead
      from: { r: [-0.1, 1.6, 0.2], d: [-0.1, 0.35, -0.93], lean: -0.12 },
      via: { r: [-0.02, 1.54, 0.42], d: [0, 0.95, 0.3] },
      to: { r: [0, 0.98, 0.5], d: [0, -0.35, 0.94], lean: 0.36, step: 0.26, crouch: 0.14 }, arc: 64 * D, lunge: 0.6,
    },
    { // full sweep
      from: { r: [-0.34, 1.28, 0.16], d: [-0.65, 0.2, -0.73], twist: -0.9, crouch: 0.06 },
      via: { r: [-0.14, 1.2, 0.46], d: [-0.4, 0.1, 0.91] },
      to: { r: [0.18, 1.1, 0.44], d: [0.93, -0.05, 0.36], twist: 0.8, lean: 0.1, step: 0.18, crouch: 0.08 }, arc: 190 * D, lunge: 0.45, power: 1.15, wind: 0.85,
    },
  ],
}

const PLAIN = { katana, twinBlades, staff, ...NEW_WEAPONS }
export const WEAPONS: Record<keyof typeof PLAIN, Weapon> = dress(PLAIN)
export type WeaponId = keyof typeof PLAIN
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[]

/** How a fighter fights, whatever is in their hands. */
export interface Style {
  note: string
  /** × the weapon's own */
  speed: number
  recovery: number
  damage: number
  guard: number
  /** which of the weapon's light attacks a combo runs through, and how many more or fewer the chain holds */
  order: number[]
  chain: number
  /** parry: seconds after raising the guard; counter: × damage of the blow that answers one */
  parry: number
  counter: number
  /** dodge: metres and stamina; stamina regained per second; walking speed (×) */
  dodge: number
  dodgeCost: number
  regen: number
  pace: number
  /** the way they carry themselves, added to the weapon's guard */
  stance: { up: number; ahead: number; point: number; lean: number; crouch: number; twist: number; lead: 1 | -1; width: number }
  body: Body
}
export const FIGHTERS = ['samurai', 'rogueNinja', 'oldMaster'] as const satisfies readonly CharacterId[]
export type FighterId = (typeof FIGHTERS)[number]
export const STYLES: Record<FighterId, Style> = {
  samurai: {
    note: 'Balanced and strong. Deliberate three-step combos.',
    speed: 1, recovery: 1, damage: 1.15, guard: 1, order: [0, 1, 2], chain: 0, parry: 0.18, counter: 1.5, dodge: 2.3, dodgeCost: 24, regen: 24, pace: 1,
    stance: { up: 0, ahead: 0, point: 0, lean: 0.04, crouch: 0.05, twist: 0, lead: -1, width: 1 }, body: BODY.samurai,
  },
  rogueNinja: {
    note: 'Fast hands, fast feet. Little weight behind each blow.',
    speed: 1.28, recovery: 0.74, damage: 0.76, guard: 0.85, order: [0, 1, 3, 2, 1], chain: 1, parry: 0.15, counter: 1.6, dodge: 3.1, dodgeCost: 17, regen: 30, pace: 1.25,
    stance: { up: -0.08, ahead: -0.06, point: -0.1, lean: 0.2, crouch: 0.14, twist: -0.25, lead: 1, width: 1.25 }, body: BODY.rogueNinja,
  },
  oldMaster: {
    note: 'Patient. The safest guard, and a counter that ends arguments.',
    speed: 0.88, recovery: 1.05, damage: 1.2, guard: 1.12, order: [2, 0], chain: -1, parry: 0.26, counter: 2.1, dodge: 1.8, dodgeCost: 22, regen: 21, pace: 0.88,
    stance: { up: -0.04, ahead: 0.02, point: -0.55, lean: -0.05, crouch: 0, twist: 0.1, lead: -1, width: 0.8 }, body: BODY.oldMaster,
  },
}

/** The rules shared by everyone. */
export const RULES = {
  heavyCost: 20, blockCost: 22, regenWait: 0.8,
  /** a press this early still counts */
  buffer: 0.4,
  /** an attack still held after this long is gathered instead: seconds to full, share of damage and guard cost it adds */
  hold: 0.2, charge: 0.8, chargePower: 0.6, chargeCost: 0.4,
  dodge: { time: 0.36, safe: [0, 0.27], rest: 0.14 },
  /** a guard has to have been down this long for raising it to parry */
  parryRest: 0.35,
  counterTime: 1.2, counterSpeed: 1.35,
  parried: 0.95, broken: 1.15, flinch: 0.3, stagger: 0.52,
  /** no blow can stagger again this soon after the last, so nobody is held in one */
  grace: 0.35,
}

/** How an opponent thinks. Chances are 0–1. */
export interface Mind {
  name: string
  note: string
  style: FighterId
  weapon: WeaponId
  /** seconds to notice an attack, and to wait between its own */
  react: number
  rest: [number, number]
  /** of answering an attack by blocking or dodging it, and of answering a good defence with a blow */
  block: number
  dodge: number
  counter: number
  /** of a block being timed well enough to parry */
  parry: number
  /** of a heavy attack, of gathering for one, and how long its combos run */
  heavy: number
  charge: number
  combo: number
}
export const MINDS = {
  steady: { name: 'Steady', note: 'Keeps the distance and waits for a mistake.', style: 'samurai', weapon: 'katana', react: 0.24, rest: [0.9, 1.8], block: 0.5, dodge: 0.12, counter: 0.5, parry: 0.15, heavy: 0.25, charge: 0.3, combo: 2 },
  fierce: { name: 'Fierce', note: 'Presses forward and seldom blocks.', style: 'rogueNinja', weapon: 'twinBlades', react: 0.28, rest: [0.4, 1.0], block: 0.28, dodge: 0.32, counter: 0.4, parry: 0.1, heavy: 0.3, charge: 0.2, combo: 4 },
  guarded: { name: 'Guarded', note: 'Blocks well and answers harder.', style: 'oldMaster', weapon: 'staff', react: 0.18, rest: [1.2, 2.2], block: 0.72, dodge: 0.08, counter: 0.7, parry: 0.28, heavy: 0.35, charge: 0.45, combo: 2 },
} satisfies Record<string, Mind>
export type MindId = keyof typeof MINDS
export const MIND_IDS = Object.keys(MINDS) as MindId[]
