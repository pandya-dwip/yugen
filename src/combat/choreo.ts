// How each weapon moves the whole body: what COMBAT_MOVES.md describes, as numbers. Looks only: damage, reach and timing
// are in data.ts and arsenal.ts. Three layers meet in pose.ts: the weapon's stance, rhythm and recovery (here), each
// attack's own footwork, turns and leaps (here), and the fighter's way of doing it (BODY, below).
import type { FighterId, Hold, Move, Weapon, WeaponId } from './data'

type V3 = [number, number, number]
type Part = Partial<Hold>
type Feet = NonNullable<Hold['feet']>
/** wound up, halfway, struck, and what it does to the air and the ground */
type Art = [Part, Part, Part, Partial<Move>?]
export interface Feel {
  /** the cut starts at this share of the wind-up and ends this far into the hit; > 1 hangs back, then snaps */
  start: number
  end: number
  snap: number
  /** how far into the recovery its own gesture (settle) peaks */
  peak: number
  /** the weapon turns about x (a wheel at the side), y (overhead) or z (before the chest) */
  axis: 0 | 1 | 2
  /** the tip's wandering at rest: across, up, and how fast; and the body's */
  idle: V3
  sway: number
  /** how it slips a blow: turned about, off the ground, low */
  evade: V3
}
interface Dance { feel: Feel; ready: Part; block: Part; settle: Hold; l: [Art, Art, Art, Art]; h: [Art, Art]; c: Move }
export type Base = Omit<Weapon, 'charged' | 'settle' | 'feel'>

/** feet: left and right ahead of the hips, and how far apart (negative: crossed) */
const ft = (l: number, r: number, w = 0.15): Feet => [w, l, -w, r]
const D = Math.PI / 180, O = Math.PI * 2
const h = (r: V3, d: V3, p: Part = {}): Hold => ({ r, d, ...p })
const mv = (from: Hold, via: Hold, to: Hold, arc: number, lunge: number, x: Partial<Move> = {}): Move => ({ from, via, to, arc: arc * D, lunge, ...x })
/** all the way round, to the left (+1) or right (−1), with the back shown on the way */
const round = (s: 1 | -1, a: Part, b: Part, c: Part, x: Partial<Move> = {}): Art => [{ turn: 2.3 * s, ...a }, { turn: 5.95 * s, ...b }, { turn: O * s, ...c }, x]

const DANCES: Record<WeaponId, Dance> = {
  katana: {
    feel: { start: 0.6, end: 0.5, snap: 1, peak: 0.42, axis: 0, idle: [0.015, 0.03, 1.5], sway: 0.008, evade: [0, 0, 0] },
    ready: { feet: ft(-0.24, 0.2, 0.11) }, block: { feet: ft(-0.32, 0.22, 0.16), crouch: 0.08, sz: -0.05 },
    settle: h([-0.4, 1.02, 0.26], [-0.62, -0.5, 0.6], { twist: -0.35, feet: ft(-0.28, 0.24, 0.13), sz: 0.03 }),
    l: [
      [{ feet: ft(-0.36, 0.14), sz: -0.1 }, { feet: ft(0.2, 0) }, { feet: ft(0.42, -0.26), sz: 0.1 }],
      [{ feet: ft(0.3, 0.08, -0.03), sx: 0.08 }, { feet: ft(0.1, 0.2, 0.14) }, { feet: ft(-0.12, 0.34, 0.24), sx: -0.1 }],
      [{ feet: ft(0.02, 0.06, 0.07), crouch: -0.02 }, { feet: ft(-0.2, 0.4, 0.1) }, { feet: ft(-0.4, 0.5, 0.1), sz: 0.1, crouch: 0.1 }],
      [{ feet: ft(-0.34, 0.08, 0.05), turn: -0.55, sz: -0.12 }, { feet: ft(-0.4, 0.42, 0.06), turn: -0.3 }, { feet: ft(-0.52, 0.58, 0.06), turn: -0.2, sz: 0.2 }],
    ],
    h: [
      [{ feet: ft(-0.2, 0.18, 0.1), up: -0.34, sz: -0.12 }, { feet: ft(-0.3, 0.42, 0.13) }, { feet: ft(-0.46, 0.5, 0.15), sz: 0.12, crouch: 0.2 }, { slam: true }],
      [{ turn: -0.75, feet: ft(-0.3, 0.2, 0.2) }, { feet: ft(0.1, 0, 0.26) }, { turn: 0.5, feet: ft(0.44, -0.3, 0.22), sz: 0.1 }, { wave: 'flat' }],
    ],
    c: mv(h([0.2, 0.96, 0.06], [0.35, -0.3, -0.9], { twist: 0.85, lean: 0.3, crouch: 0.22, feet: ft(-0.42, 0.3, 0.14), sz: -0.08 }), h([-0.02, 1.16, 0.5], [0.3, 0, 0.95], { twist: 0.1, lean: 0.3, crouch: 0.16, feet: ft(-0.5, 0.55, 0.1), sz: 0.12 }),
      h([-0.42, 1.24, 0.3], [-0.95, 0.12, 0.25], { twist: -0.7, lean: 0.24, crouch: 0.18, feet: ft(-0.62, 0.6, 0.12), sz: 0.16 }), 150, 1.35, { wave: 'flat' }),
  },
  wakizashi: {
    feel: { start: 0.62, end: 0.45, snap: 1.05, peak: 0.4, axis: 0, idle: [0.04, 0.03, 2.6], sway: 0.016, evade: [O, 0.02, 0.1] },
    ready: { feet: ft(-0.2, 0.2, 0.06), turn: 0.45 }, block: { feet: ft(-0.22, 0.08, 0.08), turn: 0.7, sx: 0.12, lean: -0.1 },
    settle: h([-0.24, 1.2, 0.36], [0.1, 0.55, 0.82], { spin: O, feet: ft(0.16, -0.14, 0.1), turn: -0.2 }),
    l: [
      [{ feet: ft(0.2, -0.16, 0.1), crouch: 0.16, sx: 0.1, turn: 0.35 }, { feet: ft(0, 0.16, 0.1) }, { feet: ft(-0.18, 0.3, 0.08), turn: -0.35, crouch: -0.02 }],
      [{ feet: ft(-0.16, 0.2, 0.08), crouch: -0.02, sx: -0.1 }, { feet: ft(0.1, 0, 0.12), hop: 0.04 }, { feet: ft(0.28, -0.2, 0.12), sx: 0.12, crouch: 0.12 }],
      [{ turn: 1.35, feet: ft(0.14, 0.02, 0.02) }, { turn: 0.3, feet: ft(0.06, 0.12, 0.1) }, { turn: -0.7, feet: ft(0.18, -0.26, 0.12), sx: -0.14 }],
      [{ feet: ft(-0.3, 0.02, 0.09), crouch: 0.2, lean: 0.3, sz: -0.1 }, { feet: ft(-0.4, 0.4, 0.08), crouch: 0.2, lean: 0.34 }, { feet: ft(-0.5, 0.56, 0.08), crouch: 0.2, lean: 0.4, sz: 0.12 }],
    ],
    h: [
      round(1, { crouch: 0.3, feet: ft(0.26, -0.26, 0.1), lean: 0.2 }, { crouch: 0.3, feet: ft(0.1, 0.02, 0.06), r: [-0.1, 0.98, 0.5] }, { crouch: 0.22, feet: ft(0.3, -0.28, 0.14) }, { reach: 1 }),
      [{ feet: ft(-0.44, 0.24, 0.1), lean: 0.42, crouch: 0.24 }, { feet: ft(-0.5, 0.36, 0.08), hop: 0.22, lean: 0.38, crouch: 0.02 }, { feet: ft(-0.46, 0.5, 0.08), hop: 0.05, lean: 0.36, sz: 0.1 }],
    ],
    c: mv(h([0.24, 1.3, 0.12], [0.6, 0.55, -0.6], { twist: 0.9, lean: 0.24, crouch: 0.24, feet: ft(0.3, -0.24, 0.05), turn: 0.4, up: -0.06 }), h([-0.04, 1.2, 0.5], [0.3, 0.05, 0.95], { turn: -5.9, hop: 0.34, feet: ft(0.1, 0, 0.06), crouch: 0 }),
      h([-0.36, 1.5, 0.28], [-0.8, 0.55, 0.2], { turn: -O, twist: -0.7, crouch: 0.2, feet: ft(-0.12, 0.2, -0.04), sz: 0.05 }), 170, 1.2, { power: 1.05, wave: 'flat' }),
  },
  tanto: {
    feel: { start: 0.7, end: 0.35, snap: 1.25, peak: 0.35, axis: 0, idle: [0.05, 0.05, 3.4], sway: 0.028, evade: [0.9, 0.04, 0.2] },
    ready: { feet: ft(0.2, -0.24, 0.16), crouch: 0.16, lean: 0.16 }, block: { feet: ft(0.12, -0.16, 0.13), crouch: 0.2, lean: 0.12 },
    settle: h([-0.3, 0.98, -0.02], [0.3, -0.6, -0.5], { l: [0.16, 1.2, 0.5], feet: ft(0.06, -0.38, 0.14), sz: -0.2, crouch: 0.2, hop: 0.05, lean: 0.24 }),
    l: [
      [{ feet: ft(0.12, -0.22, 0.13), sx: -0.08, crouch: 0.14 }, { feet: ft(0.3, -0.14, 0.13) }, { feet: ft(0.32, -0.02, 0.13), sx: 0.12, turn: 0.4, crouch: 0.14 }],
      [{ feet: ft(0.3, 0, 0.16), sx: 0.16, crouch: 0.18 }, { feet: ft(0.26, 0, 0.18) }, { feet: ft(0.22, 0.04, 0.2), sx: -0.18, turn: -0.4, crouch: 0.16 }],
      [{ feet: ft(0.06, 0.04, 0.1), crouch: -0.03, hop: 0.03 }, { feet: ft(0.12, 0.06, 0.12) }, { feet: ft(0.2, 0.08, 0.2), crouch: 0.23, lean: 0.36 }],
      [{ feet: ft(0.1, -0.1, 0.24), crouch: 0.27, sx: -0.16, lean: 0.36 }, { feet: ft(0.34, -0.1, 0.2), crouch: 0.2 }, { feet: ft(0.4, -0.2, 0.22), sx: 0.2, crouch: 0.02, lean: 0.02, turn: -0.35 }],
    ],
    h: [
      [{ feet: ft(0.06, -0.12, 0.1), crouch: 0.12, up: 0.2 }, { hop: 0.36, feet: ft(0.16, -0.24, 0.12), crouch: 0 }, { hop: 0, feet: ft(0.36, -0.3, 0.14), crouch: 0.32, lean: 0.5 }],
      round(1, { crouch: 0.22, feet: ft(0.16, -0.12, 0.08), sx: 0.1 }, { crouch: 0.18, feet: ft(0, 0.12, 0.1), sx: 0.2 }, { crouch: 0.14, feet: ft(0.2, -0.22, 0.14), sx: 0.1 }),
    ],
    c: mv(h([-0.3, 0.9, -0.14], [0.1, -0.5, -0.85], { l: [0.12, 1.12, 0.52], crouch: 0.42, lean: 0.36, feet: ft(0.3, -0.34, 0.14) }), h([-0.08, 1.72, 0.36], [0, -0.5, 0.85], { turn: 5.7, hop: 0.62, crouch: 0.02, lean: 0.1, feet: ft(0.12, -0.2, 0.1) }),
      h([0, 0.94, 0.44], [0, -0.96, 0.25], { turn: O, hop: 0, crouch: 0.4, lean: 0.46, feet: ft(0.36, -0.34, 0.14) }), 80, 1.4, { slam: true }),
  },
  naginata: {
    feel: { start: 0.5, end: 0.6, snap: 0.92, peak: 0.5, axis: 1, idle: [0.05, 0.02, 0.9], sway: 0.012, evade: [-0.6, 0, 0.06] },
    ready: { feet: ft(0.3, -0.3, 0.2), crouch: 0.05 }, block: { feet: ft(0.12, -0.4, 0.2), sz: -0.1, up: 0.05 },
    settle: h([-0.12, 1.3, 0.38], [-0.2, 0.25, 0.95], { spin: O, feet: ft(0.16, -0.2, 0.17), turn: 0.25 }),
    l: [
      [{ feet: ft(0.2, -0.16, 0.28), sx: -0.2, crouch: 0.1 }, { feet: ft(0.2, -0.16, 0.28) }, { feet: ft(0.2, -0.16, 0.3), sx: 0.22, crouch: 0.12, turn: 0.35 }],
[{ turn: -0.5, feet: ft(0.18, -0.34, 0.12), sz: -0.14, crouch: 0.12 }, { turn: -0.3, feet: ft(0.4, -0.3, 0.12) }, { turn: -0.15, feet: ft(0.54, -0.4, 0.13), sz: 0.16, crouch: 0.14 }],
      [{ feet: ft(-0.1, 0.14, 0.1), up: -0.36, turn: 0.85, sx: 0.14 }, { feet: ft(0, 0.3, 0.2), turn: 0.3 }, { feet: ft(-0.1, 0.36, 0.3), turn: -0.75, crouch: 0.2, sx: -0.18 }],
      [{ feet: ft(0.16, -0.06, 0.36), sx: -0.24, crouch: 0.26, turn: 0.5 }, { feet: ft(0.1, 0, 0.36), crouch: 0.28 }, { feet: ft(0, 0.12, 0.34), sx: 0.18, crouch: 0.24, turn: -0.4 }, { drag: true }],
    ],
    h: [
      round(1, { feet: ft(0.3, -0.3, 0.12), crouch: 0.1 }, { feet: ft(0.04, 0.2, 0.2) }, { feet: ft(0.36, -0.28, 0.26), crouch: 0.14 }, { wave: 'flat' }),
      [{ feet: ft(0.3, -0.3, 0.22), crouch: 0.28, lean: 0.4, sz: -0.1 }, { feet: ft(0.16, 0, 0.16), hop: 0.08 }, { feet: ft(0.04, 0.1, 0.13), hop: 0.24, crouch: -0.04, lean: -0.16 }, { drag: true, wave: 'up' }],
    ],
    c: mv(h([-0.02, 1.8, 0.16], [-0.3, 0.08, 0.95], { feet: ft(0.06, 0, 0.09), up: 0.4, lean: -0.06, crouch: 0 }), h([-0.1, 1.24, 0.48], [-0.35, 0, 0.94], { turn: 5.9, feet: ft(0.36, -0.1, 0.24), crouch: 0.12 }),
      h([0.2, 1.06, 0.42], [0.98, -0.1, 0.05], { turn: O, twist: 0.95, crouch: 0.2, lean: 0.12, feet: ft(0.4, -0.34, 0.3), sx: 0.12 }), 300, 0.4, { whirl: 13, wave: 'flat', dust: true }),
  },
  staff: {
    feel: { start: 0.55, end: 0.5, snap: 0.95, peak: 0.55, axis: 2, idle: [0.09, 0.05, 1.7], sway: 0.01, evade: [0, 0.05, 0.02] },
    ready: { feet: ft(0.14, -0.12, 0.23) }, block: { r: [-0.26, 1.5, 0.36], d: [-1, 0.02, 0.1], feet: ft(0.04, -0.06, 0.28), crouch: 0.12 },
    settle: h([-0.06, 1.2, 0.46], [-0.4, 0.6, 0.6], { spin: -O, feet: ft(0.1, -0.1, 0.2) }),
    l: [
      [{ feet: ft(0.02, -0.12, 0.2), sx: -0.08 }, { feet: ft(0.18, -0.1, 0.2) }, { feet: ft(0.28, -0.12, 0.2), sx: 0.1, turn: 0.2 }],
      [{ feet: ft(0.26, -0.1, 0.2), sx: 0.1, turn: 0.45 }, { feet: ft(0.12, 0.12, 0.2) }, { feet: ft(-0.1, 0.32, 0.2), sx: -0.06, turn: -0.6 }],
      [{ feet: ft(0.02, -0.3, 0.2), turn: -0.75, sz: -0.16, crouch: 0.14 }, { feet: ft(0.4, -0.26, 0.2), turn: 0, crouch: 0.14 }, { feet: ft(0.5, -0.4, 0.22), turn: 0.4, sz: 0.18, crouch: 0.17 }],
      [{ feet: ft(0.32, -0.14, 0.3), sx: -0.2, crouch: 0.29 }, { feet: ft(0.3, -0.1, 0.3), crouch: 0.3 }, { feet: ft(0.22, -0.12, 0.3), sx: 0.12, crouch: 0.26, turn: 0.55 }],
    ],
    h: [
      [{ feet: ft(0.02, 0, 0.13), up: 0.36, spin: -O, sx: -0.12 }, { feet: ft(0.3, -0.02, 0.22), spin: -O, hop: 0.1 }, { feet: ft(0.32, -0.1, 0.32), spin: -O, crouch: 0.24, sx: 0.2, turn: 0.35 }, { slam: true }],
      round(1, { feet: ft(0.1, -0.1, 0.15), crouch: 0.02 }, { feet: ft(0.16, -0.04, 0.28), crouch: 0.2 }, { feet: ft(0.3, -0.2, 0.38), crouch: 0.3, sx: 0.16, lean: 0.2 }),
    ],
    c: mv(h([-0.04, 1.24, 0.48], [-0.2, 0.98, 0.1], { feet: ft(0.16, -0.16, 0.26), crouch: 0.16 }), h([-0.02, 1.62, 0.4], [0, 0.95, 0.3], { hop: 0.55, feet: ft(0.16, -0.18, 0.12), lean: -0.1, crouch: 0 }),
      h([0, 0.86, 0.5], [0, -0.42, 0.9], { hop: 0, feet: ft(0.4, -0.34, 0.2), crouch: 0.3, lean: 0.42 }), 70, 0.95, { whirl: 15, slam: true, crack: true }),
  },
  kusarigama: {
    feel: { start: 0.55, end: 0.5, snap: 1, peak: 0.5, axis: 0, idle: [0.03, 0.02, 2.1], sway: 0.02, evade: [-O, 0, 0.12] },
    ready: { feet: ft(0.24, -0.22, 0.2), turn: -0.3 }, block: { feet: ft(-0.18, 0.18, 0.2), turn: 0.25, crouch: 0.1 },
    settle: h([-0.28, 1.06, 0.22], [0.05, 0.9, 0.35], { l: [0.42, 1.5, -0.08], twist: 0.7, lean: -0.1, feet: ft(-0.02, -0.26, 0.2), sz: -0.1 }),
    l: [
      [{ feet: ft(-0.2, 0.16, 0.14), turn: 0.5, lean: -0.1 }, { feet: ft(0.24, 0.04, 0.14) }, { feet: ft(0.5, -0.2, 0.14), turn: -0.25, sz: 0.12, lean: 0.24 }],
      [{ feet: ft(0.3, -0.16, 0.14), crouch: 0.02 }, { feet: ft(0.1, 0.3, 0.12) }, { feet: ft(-0.24, 0.5, 0.14), crouch: 0.2, lean: 0.36, sx: 0.06 }],
      [{ feet: ft(0.1, 0.24, -0.04), crouch: 0.2 }, { feet: ft(0, 0.2, 0.14), crouch: 0.16 }, { feet: ft(-0.22, 0.18, 0.28), sx: -0.2, turn: -0.5, lean: -0.05 }],
      [{ feet: ft(0.1, -0.02, 0.24), sx: 0.18, lean: 0.12 }, { feet: ft(0.1, -0.06, 0.26), lean: -0.12 }, { feet: ft(0.06, -0.1, 0.28), sx: -0.24, lean: -0.2, turn: 0.3 }],
    ],
    h: [
      [{ feet: ft(-0.14, 0.02, 0.16), up: 0.32, lean: -0.26, sz: -0.14, turn: 0.4 }, { feet: ft(0.4, -0.06, 0.16) }, { feet: ft(0.48, -0.26, 0.18), lean: 0.32, sz: 0.12, turn: -0.3 }],
      round(1, { feet: ft(0.14, -0.14, 0.12), crouch: 0.2, lean: 0.24 }, { feet: ft(0, 0.12, 0.16), crouch: 0.24 }, { feet: ft(0.26, -0.2, 0.26), crouch: 0.2, lean: -0.1 }),
    ],
    c: mv(h([-0.4, 1.3, -0.1], [-0.4, 0.75, -0.4], { l: [0.14, 1.78, 0.18], twist: -0.3, crouch: 0.22, feet: ft(0.34, -0.28, 0.26), lean: 0.05 }), h([-0.22, 1.14, 0.42], [-0.5, 0.6, 0.6], { l: [0.16, 1.5, 0.44], turn: 5.6, crouch: 0.12, feet: ft(0.04, 0.12, 0.12) }),
      h([0.1, 1.08, 0.42], [0.7, 0.3, 0.5], { l: [0.44, 1.36, 0.2], turn: O, twist: 0.85, crouch: 0.3, lean: 0.2, feet: ft(0.42, -0.3, 0.26) }), 280, 0.35, { reach: 2.35, fling: [-150, 40], pull: 5, wave: 'flat' }),
  },
  twinBlades: {
    feel: { start: 0.64, end: 0.45, snap: 1.1, peak: 0.38, axis: 0, idle: [0.05, 0.05, 3], sway: 0.022, evade: [O, 0.12, 0.05] },
    ready: { feet: ft(0.2, -0.2, 0.14), crouch: 0.1 }, block: { feet: ft(-0.24, 0.2, 0.18), lean: 0.12, crouch: 0.12 },
    settle: h([0.12, 1.18, 0.38], [0.75, 0.6, 0.2], { l: [-0.12, 1.24, 0.42], ld: [-0.75, 0.6, 0.2], crouch: 0.12, feet: ft(-0.1, -0.16, 0.12), lean: 0.14 }),
    l: [
      [{ feet: ft(0, -0.2, 0.13), hop: 0.05, sx: -0.12, lean: 0.12 }, { feet: ft(0.3, -0.24, 0.1), hop: 0.13 }, { feet: ft(0.4, -0.34, 0.08), sx: 0.04, turn: 0.55, lean: 0.24, crouch: 0.13 }],
      [{ feet: ft(0.28, -0.2, 0.1), hop: 0.03, sx: 0.1 }, { feet: ft(0, 0.2, 0.1), hop: 0.09 }, { feet: ft(-0.3, 0.34, 0.1), sx: -0.06, turn: -0.35 }],
      [{ feet: ft(0.2, -0.2, 0.12), crouch: 0.2, l: [0.36, 1.3, 0] }, { feet: ft(0, 0.3, 0.1), l: [0.42, 1.34, -0.16] }, { feet: ft(-0.5, 0.54, 0.1), l: [0.4, 1.4, -0.3], ld: [0.4, 0.5, -0.8], crouch: 0.2, lean: 0.36, sz: 0.1 }],
      [{ feet: ft(0.06, 0.04, 0.05), crouch: 0.14, lean: 0.22 }, { feet: ft(0.08, 0.04, 0.18) }, { feet: ft(0.06, 0.02, 0.36), crouch: 0.1, lean: -0.18 }],
    ],
    h: [
      [{ feet: ft(0.06, -0.06, 0.11), crouch: 0.1, up: 0.22 }, { hop: 0.4, feet: ft(0.1, -0.16, 0.12) }, { hop: 0, feet: ft(0.24, -0.2, 0.26), crouch: 0.3, lean: 0.46, r: [-0.24, 0.74, 0.4], l: [0.24, 0.74, 0.4] }],
      round(1, { feet: ft(0.12, -0.12, 0.08) }, { feet: ft(0, 0.06, 0.08), hop: 0.26, lean: 0.24 }, { feet: ft(0.2, -0.26, 0.14), crouch: 0.2, lean: 0.3 }),
    ],
    c: mv(h([-0.5, 1.42, -0.06], [-0.85, 0.35, -0.35], { l: [0.5, 1.42, -0.06], ld: [0.85, 0.35, -0.35], lean: 0.42, crouch: 0.2, feet: ft(0.12, -0.12, 0.1) }), h([-0.2, 1.36, 0.42], [-0.4, 0.1, 0.9], { l: [0.2, 1.06, 0.42], ld: [0.5, -0.1, 0.86], turn: 5.6, hop: 0.36, lean: 0.16, crouch: 0, feet: ft(0.06, -0.06, 0.08) }),
      h([0.16, 1.2, 0.38], [0.9, 0.1, 0.3], { l: [0.44, 0.96, 0.08], ld: [0.85, -0.1, -0.5], turn: O, twist: 0.7, crouch: 0.27, lean: 0.3, feet: ft(0.34, -0.3, 0.2) }), 220, 1.15, { wave: 'flat' }),
  },
  yari: {
    feel: { start: 0.68, end: 0.35, snap: 1.35, peak: 0.45, axis: 0, idle: [0.012, 0.02, 1.2], sway: 0.006, evade: [-0.5, 0, 0.1] },
    ready: { feet: ft(0.36, -0.36, 0.07), turn: -0.55, crouch: 0.1 }, block: { feet: ft(0.2, -0.44, 0.08), turn: -0.6, sz: -0.12 },
    settle: h([-0.28, 1.1, 0.02], [0.03, 0.12, 1], { twist: -0.7, turn: -0.4, feet: ft(0.16, -0.5, 0.08), sz: -0.18, crouch: 0.1 }),
    l: [
      [{ turn: -0.6, feet: ft(0.3, -0.38, 0.06), sz: -0.1 }, { turn: -0.55, feet: ft(0.42, -0.38, 0.06) }, { turn: -0.5, feet: ft(0.48, -0.38, 0.06), sz: 0.1 }],
      [{ turn: -0.55, feet: ft(0.46, -0.38, 0.06), crouch: 0.18 }, { turn: -0.55, feet: ft(0.48, -0.38, 0.06), crouch: 0.23 }, { turn: -0.55, feet: ft(0.5, -0.38, 0.06), crouch: 0.23, sz: 0.12, lean: 0.36 }],
      [{ turn: -0.7, feet: ft(0.24, -0.3, 0.06), crouch: 0, sz: -0.12 }, { turn: -0.1, feet: ft(0.1, 0.24, 0.07) }, { turn: 0.45, feet: ft(-0.46, 0.56, 0.07), sz: 0.2, crouch: 0.02 }],
      [{ turn: -0.7, feet: ft(0.06, -0.22, 0.18), sx: -0.1 }, { feet: ft(0.06, -0.16, 0.24) }, { turn: 0.25, feet: ft(-0.02, -0.06, 0.32), sx: 0.24 }],
    ],
    h: [
      [{ turn: -0.95, feet: ft(0.3, -0.46, 0.08), sz: -0.24, crouch: 0.2 }, { turn: -0.6, feet: ft(0.5, -0.5, 0.06) }, { turn: -0.45, feet: ft(0.66, -0.6, 0.06), sz: 0.26, crouch: 0.16, lean: 0.48 }, { wave: 'thrust' }],
      [{ feet: ft(0.12, -0.16, 0.08), up: 0.4, turn: -0.85, sz: -0.14, lean: -0.2 }, { feet: ft(0.3, -0.3, 0.08), turn: -0.75 }, { feet: ft(0.42, -0.42, 0.08), turn: -0.65, crouch: 0.27, lean: 0.3, sz: -0.14 }, { slam: true }],
    ],
    c: mv(h([-0.34, 1.06, -0.18], [0.06, 0.06, 1], { turn: -1.05, twist: -0.85, crouch: 0.3, lean: 0.02, feet: ft(0.42, -0.42, 0.1), sz: -0.26 }), h([-0.1, 1.24, 0.42], [0.01, 0.03, 1], { turn: -0.5, hop: 0.24, crouch: 0, lean: 0.3, feet: ft(0.5, -0.5, 0.06) }),
      h([0, 1.32, 0.6], [0, 0.02, 1], { turn: -0.4, hop: 0.02, twist: 0.5, crouch: 0.2, lean: 0.52, feet: ft(0.68, -0.62, 0.08), sz: 0.28 }), 30, 1.7, { reach: 1.1, wave: 'thrust' }),
  },
  kanabo: {
    feel: { start: 0.42, end: 0.6, snap: 1.2, peak: 0.48, axis: 0, idle: [0.02, 0.012, 0.8], sway: 0.02, evade: [0, 0, 0.14] },
    ready: { r: [-0.25, 1.26, 0.14], d: [-0.2, 0.75, -0.62], feet: ft(0.1, -0.12, 0.33), crouch: 0.1 }, block: { feet: ft(0.04, -0.16, 0.32), crouch: 0.16, lean: 0.12 },
    settle: h([-0.12, 0.88, 0.38], [-0.1, -0.78, 0.6], { lean: 0.34, crouch: 0.16, feet: ft(0.12, -0.06, 0.32) }),
    l: [
      [{ feet: ft(0.02, -0.18, 0.3), sx: -0.2, up: 0.16, turn: -0.4 }, { feet: ft(0.24, -0.16, 0.3), sx: 0.12, twist: 0.35 }, { feet: ft(0.28, -0.16, 0.34), sx: 0.26, turn: 0.55, crouch: 0.16 }],
      [{ feet: ft(0.18, -0.1, 0.32), sx: 0.24, up: -0.18, turn: 0.45 }, { feet: ft(0.06, 0.2, 0.32), sx: -0.1, twist: -0.3 }, { feet: ft(-0.06, 0.26, 0.36), sx: -0.26, turn: -0.5, crouch: 0.12 }],
      [{ feet: ft(0.04, 0.02, 0.28), crouch: -0.02, lean: -0.2 }, { feet: ft(0.04, 0.02, 0.32) }, { feet: ft(0.04, 0.02, 0.36), crouch: 0.28, lean: 0.4 }, { slam: true }],
      [{ feet: ft(0.2, -0.24, 0.3), crouch: 0.28, lean: 0.36, sz: -0.12 }, { feet: ft(0.16, -0.16, 0.3), crouch: 0.16 }, { feet: ft(0.12, -0.04, 0.26), crouch: -0.04, lean: -0.24, sz: 0.06 }, { drag: true }],
    ],
    h: [
      [{ feet: ft(0.06, -0.14, 0.24), up: 0.44, lean: -0.28, sz: -0.1 }, { feet: ft(0.36, -0.16, 0.28) }, { feet: ft(0.4, -0.2, 0.32), crouch: 0.3, lean: 0.56 }, { crack: true }],
      round(1, { feet: ft(0.12, -0.12, 0.28), up: 0.2, crouch: 0.1 }, { feet: ft(0.1, 0.1, 0.3), crouch: 0.14 }, { feet: ft(0.24, -0.16, 0.38), crouch: 0.2, sx: 0.16 }, { dust: true }),
    ],
    c: mv(h([-0.06, 1.84, 0.08], [0, 0.96, -0.25], { lean: -0.2, crouch: 0.14, feet: ft(0.04, 0, 0.42) }), h([0, 1.62, 0.4], [0, 0.88, 0.5], { hop: 0.24, lean: 0.05, crouch: 0.04, feet: ft(0.06, 0, 0.34) }),
      h([0, 0.7, 0.44], [0, -0.6, 0.8], { hop: 0, lean: 0.62, crouch: 0.36, feet: ft(0.14, -0.04, 0.44) }), 90, 0.6, { slam: true, crack: true, dust: true }),
  },
  jitte: {
    feel: { start: 0.7, end: 0.3, snap: 1.3, peak: 0.4, axis: 0, idle: [0.01, 0.015, 1.1], sway: 0.004, evade: [0.7, 0, 0] },
    ready: { feet: ft(-0.12, 0.12, 0.05), turn: 0.6, crouch: -0.02, l: [0.2, 1.02, 0.1] }, block: { feet: ft(-0.2, 0.16, 0.08), turn: 0.35 },
    settle: h([-0.08, 1.24, 0.24], [0.3, 0.9, -0.2], { feet: ft(-0.08, 0.1, 0.06), turn: 0.5, l: [0.06, 1.2, 0.3], crouch: -0.02 }),
    l: [
      [{ feet: ft(-0.14, 0.04, 0.04), turn: 0.5, up: -0.1, lean: 0 }, { feet: ft(-0.2, 0.26, 0.04), turn: 0.5, lean: 0 }, { feet: ft(-0.24, 0.36, 0.04), turn: 0.55, lean: 0.03 }],
      [{ feet: ft(-0.1, 0.12, 0.08), crouch: -0.03, lean: 0 }, { feet: ft(-0.1, 0.12, 0.08) }, { feet: ft(-0.1, 0.12, 0.1), crouch: 0.13, lean: 0.08, l: [0.16, 1.24, 0.36] }],
      [{ feet: ft(-0.04, 0.16, 0.07), turn: 0.7 }, { feet: ft(0.04, 0.1, 0.1), turn: 0.1, l: [0.14, 1.3, 0.44] }, { feet: ft(0.22, -0.1, 0.12), turn: -0.75, sx: 0.16, l: [0.24, 1.3, 0.5] }],
      [{ feet: ft(-0.06, 0.14, 0.13), crouch: 0.22, lean: 0.14 }, { feet: ft(-0.1, 0.2, 0.1), crouch: 0.1 }, { feet: ft(-0.08, 0.2, 0.07), crouch: -0.03, lean: -0.06, l: [0.02, 1.4, 0.44] }],
    ],
    h: [
      [{ feet: ft(0.02, -0.04, 0.09), up: -0.3, turn: -0.7, lean: -0.05, l: [0.12, 1.36, 0.46] }, { feet: ft(0.06, 0.24, 0.08) }, { feet: ft(0.1, 0.3, 0.14), turn: 0.75, crouch: 0.22, lean: 0.24, sx: 0.12, l: [0.26, 1.02, 0.06] }],
      round(-1, { feet: ft(0.1, 0.12, 0.04), l: [0.1, 1.24, 0.4] }, { feet: ft(0.06, 0.02, 0.06), sx: 0.16 }, { feet: ft(-0.16, 0.14, 0.12), crouch: 0.16, sx: 0.12 }),
    ],
    c: mv(h([-0.3, 1.66, -0.02], [-0.2, 0.6, -0.75], { l: [0.06, 1.38, 0.56], twist: -0.55, lean: -0.08, crouch: -0.03, feet: ft(0.02, 0.1, 0.05), up: -0.46 }), h([-0.08, 1.5, 0.48], [0, 0.5, 0.86], { l: [0.2, 1.3, 0.3], feet: ft(-0.14, 0.44, 0.1), crouch: 0.06 }),
      h([0.02, 1.08, 0.5], [0.05, -0.2, 0.98], { l: [0.24, 1, -0.04], twist: 0.45, crouch: 0.22, lean: 0.12, feet: ft(-0.34, 0.5, 0.14), sz: 0.08 }), 70, 1.05, { slam: true, wave: 'up' }),
  },
  nodachi: {
    feel: { start: 0.48, end: 0.65, snap: 1.05, peak: 0.52, axis: 0, idle: [0.02, 0.025, 1], sway: 0.012, evade: [-0.8, 0, 0.08] },
    ready: { feet: ft(0.26, -0.28, 0.17), turn: -0.45 }, block: { r: [-0.24, 1.38, 0.34], d: [0.85, 0.3, 0.3], feet: ft(0.2, -0.36, 0.2), turn: -0.2, crouch: 0.12 },
    settle: h([0.02, 0.92, 0.42], [0.2, -0.55, 0.8], { lean: 0.22, twist: 0.2, feet: ft(0.3, -0.12, 0.17), sz: 0.05 }),
    l: [
      [{ feet: ft(-0.3, 0.2, 0.14), turn: -0.65, sz: -0.12 }, { feet: ft(0.3, 0.06, 0.15) }, { feet: ft(0.54, -0.36, 0.18), turn: 0.6, sz: 0.14, crouch: 0.14 }],
      [{ feet: ft(0.34, -0.26, 0.17), turn: 0.6, crouch: 0.22, lean: 0.32 }, { feet: ft(0.06, 0.24, 0.16) }, { feet: ft(-0.36, 0.5, 0.17), turn: -0.45, crouch: 0, lean: -0.12, sz: 0.08 }, { drag: true }],
      [{ feet: ft(0.08, 0.02, 0.34), sx: -0.24, turn: -0.5, crouch: 0.16 }, { feet: ft(0.08, 0.02, 0.34), crouch: 0.18 }, { feet: ft(0.08, -0.02, 0.36), sx: 0.26, turn: 0.45, crouch: 0.17 }],
      [{ feet: ft(0.16, -0.18, 0.1), up: 0.08, crouch: -0.03 }, { feet: ft(0.4, -0.3, 0.13) }, { feet: ft(0.58, -0.48, 0.15), crouch: 0.22, sz: 0.06 }],
    ],
    h: [
      [{ feet: ft(-0.34, 0.16, 0.16), turn: -1.3, sz: -0.12, crouch: 0.08 }, { feet: ft(0.32, 0.1, 0.18), hop: 0.08, turn: -0.1 }, { feet: ft(0.62, -0.42, 0.22), turn: 0.95, crouch: 0.28, lean: 0.5, sz: 0.12 }, { slam: true, wave: 'flat' }],
      round(-1, { feet: ft(-0.12, 0.14, 0.16), crouch: 0.16 }, { feet: ft(0.14, 0.02, 0.2) }, { feet: ft(-0.24, 0.36, 0.26), crouch: 0.14, sx: -0.12 }, { dust: true }),
    ],
    c: mv(h([-0.36, 1.18, -0.08], [-0.45, 0.06, -0.9], { twist: -0.9, turn: -1.5, crouch: 0.26, lean: 0.12, feet: ft(-0.4, 0.34, 0.2) }), h([-0.1, 1.22, 0.47], [-0.3, 0.05, 0.95], { turn: -0.1, hop: 0.2, crouch: 0.04, feet: ft(0.3, -0.1, 0.18) }),
      h([0.34, 1.22, 0.3], [0.98, 0.1, 0], { twist: 0.95, turn: 0.9, crouch: 0.24, lean: 0.2, feet: ft(0.64, -0.52, 0.22), sz: 0.1 }), 210, 1.15, { wave: 'flat', dust: true }),
  },
  tachi: {
    feel: { start: 0.52, end: 0.6, snap: 0.85, peak: 0.5, axis: 0, idle: [0.04, 0.04, 1.1], sway: 0.018, evade: [0.8, 0.03, 0.04] },
    ready: { feet: ft(0.26, -0.2, 0.1), turn: -0.25, sx: 0.05 }, block: { r: [-0.2, 1.56, 0.36], d: [0.45, -0.85, 0.25], feet: ft(0.06, -0.24, 0.12), sx: 0.1, turn: -0.3 },
    settle: h([-0.02, 1.4, 0.4], [-0.55, 0.3, 0.75], { twist: -0.1, feet: ft(0.2, -0.24, 0.12), sx: 0.08, lean: -0.05 }),
    l: [
      [{ feet: ft(0.12, -0.34, 0.12), sz: -0.14, sx: -0.08, crouch: 0.18, lean: 0.24 }, { feet: ft(0.3, -0.2, 0.12) }, { feet: ft(0.36, -0.2, 0.1), sz: 0.12, sx: 0.1, crouch: -0.03, lean: -0.14 }],
      [{ feet: ft(0.2, -0.04, 0.09), crouch: -0.03, sx: 0.12, turn: 0.35 }, { feet: ft(0.12, 0.26, 0.03) }, { feet: ft(-0.12, 0.42, -0.04), sx: -0.12, turn: -0.45, crouch: 0.17 }],
      [{ feet: ft(0.02, 0.2, -0.06), crouch: 0.2, turn: -0.65 }, { feet: ft(0.16, 0.06, 0.12), crouch: 0.12 }, { feet: ft(0.32, -0.16, 0.2), turn: 0.65, crouch: 0, lean: -0.1, sx: 0.14 }],
      [{ feet: ft(0.06, 0.02, 0.06), crouch: -0.03, lean: -0.12, hop: 0.02 }, { feet: ft(0.2, -0.08, 0.09) }, { feet: ft(0.34, -0.22, 0.12), crouch: 0.12, lean: 0.14, sx: -0.06 }],
    ],
    h: [
      [{ feet: ft(0.2, -0.3, 0.14), crouch: 0.28, lean: 0.46, turn: -0.6 }, { feet: ft(0.24, -0.12, 0.1), hop: 0.14 }, { feet: ft(0.12, -0.24, 0.08), hop: 0.34, crouch: -0.04, lean: -0.24, turn: 0.4 }, { wave: 'up' }],
      round(-1, { feet: ft(0.06, 0.02, 0.07), crouch: -0.03 }, { feet: ft(0.1, 0.06, 0.1), crouch: 0.1 }, { feet: ft(-0.34, 0.3, -0.06), crouch: 0.29, lean: 0.24 }),
    ],
    c: mv(h([-0.34, 0.8, -0.14], [-0.3, -0.45, -0.85], { twist: -0.95, turn: -0.7, lean: 0.4, crouch: 0.3, feet: ft(0.44, -0.4, 0.13) }), h([-0.04, 1.14, 0.5], [0, 0, 1], { hop: 0.26, turn: 0, lean: 0.02, crouch: 0, feet: ft(0.2, -0.24, 0.1) }),
      h([0.08, 1.76, 0.16], [0.15, 0.75, -0.65], { hop: 0.44, turn: 0.55, twist: 0.5, lean: -0.3, crouch: -0.04, feet: ft(0.06, -0.36, 0.09) }), 140, 1.1, { drag: true, wave: 'up' }),
  },
  tessen: {
    feel: { start: 0.6, end: 0.55, snap: 0.9, peak: 0.45, axis: 2, idle: [0.12, 0.03, 1.4], sway: 0.02, evade: [-O, 0.03, 0] },
    ready: { feet: ft(-0.05, 0.12, 0.03), turn: 0.45, crouch: -0.03, l: [0.36, 1.02, -0.08] }, block: { r: [-0.02, 1.44, 0.4], feet: ft(-0.14, 0.04, 0.04), turn: 0.8, lean: -0.12 },
    settle: h([0.04, 1.5, 0.36], [0.55, 0.8, 0.15], { feet: ft(-0.04, 0.1, 0.05), turn: 0.3, l: [0.4, 1.06, -0.12], crouch: -0.03 }),
    l: [
      [{ feet: ft(0.02, 0.12, -0.04), sx: 0.08, l: [0.3, 1.1, -0.1] }, { feet: ft(-0.02, 0.16, 0.05) }, { feet: ft(-0.06, 0.24, 0.09), sx: -0.13, turn: -0.3, l: [0.46, 1.3, -0.02] }],
      [{ feet: ft(0.06, 0.16, 0.08), sx: -0.13, l: [0.42, 1.24, 0] }, { feet: ft(0.16, 0.04, 0.05) }, { feet: ft(0.24, -0.06, -0.03), sx: 0.13, turn: 0.5, l: [0.34, 1.02, -0.2] }],
      [{ feet: ft(0.16, -0.02, 0.03), up: 0.26, turn: 0.8, crouch: -0.04, l: [0.4, 1.46, 0] }, { feet: ft(0.1, 0.04, 0.06), turn: 0.6 }, { feet: ft(0.02, 0.14, 0.05), turn: 0.45, crouch: 0.06, lean: 0.34, l: [0.28, 1, -0.2] }],
      [{ feet: ft(0.06, 0.02, 0.09), crouch: 0.24, lean: 0.2, l: [0.36, 1.3, -0.16] }, { feet: ft(0.02, 0.06, 0.06), up: 0.16 }, { feet: ft(0.14, 0, 0.05), up: 0.42, crouch: -0.04, lean: -0.14, l: [0.44, 1.4, -0.12] }],
    ],
    h: [
      round(-1, { feet: ft(0.06, 0.06, -0.02), l: [-0.02, 1.2, 0.34] }, { feet: ft(0.04, 0, 0.04), l: [0.44, 1.36, 0.1], hop: 0.05 }, { feet: ft(-0.2, 0.2, 0.1), l: [0.5, 1.4, -0.06], crouch: 0.04 }, { wave: 'flat' }),
      [{ feet: ft(0.1, 0, 0.04), up: 0.42, crouch: -0.04, l: [0.46, 1.44, 0.02] }, { feet: ft(0.3, -0.06, 0.06) }, { feet: ft(0.36, -0.16, 0.08), lean: 0.6, crouch: 0.16, l: [0.4, 1.36, -0.24] }, { wave: 'ground' }],
    ],
    c: mv(h([0.04, 1.52, 0.34], [0.3, 0.95, 0.05], { l: [0.46, 1.2, -0.24], twist: 0.6, crouch: -0.04, feet: ft(0.1, 0, 0.03), up: 0.44, turn: 0.5 }), h([-0.02, 1.34, 0.5], [0.3, 0.3, 0.9], { l: [0.44, 1.44, 0.06], turn: -5.7, hop: 0.38, feet: ft(0.06, -0.08, 0.07) }),
      h([-0.4, 1.3, 0.26], [-0.9, 0.35, 0.15], { l: [0.44, 1.2, -0.2], turn: -O, twist: -0.8, crouch: 0.26, lean: 0.34, feet: ft(-0.3, 0.36, 0.08) }), 170, 0.7, { reach: 1.5, gust: true, wave: 'flat', dust: true }),
  },
  odachi: {
    feel: { start: 0.4, end: 0.75, snap: 1.3, peak: 0.55, axis: 0, idle: [0.015, 0.012, 0.6], sway: 0.016, evade: [0, 0, 0.1] },
    ready: { feet: ft(0.36, -0.34, 0.2), turn: -0.75, crouch: 0.12 }, block: { r: [-0.26, 1.42, 0.3], d: [0.8, 0.5, 0.2], feet: ft(0.26, -0.42, 0.2), turn: -0.35, crouch: 0.17, lean: 0.14 },
    settle: h([0, 1.04, 0.44], [0.05, -0.9, 0.42], { lean: 0.42, crouch: 0.1, feet: ft(0.2, -0.2, 0.2), sz: 0.12 }),
    l: [
      [{ turn: -1.05, feet: ft(0.3, -0.36, 0.24), sx: -0.08 }, { turn: 0.15, twist: 0.4, feet: ft(0.3, 0.1, 0.28), sx: 0.2 }, { turn: 0.85, feet: ft(0.1, 0.42, 0.24), sx: 0.18, crouch: 0.17, lean: -0.08 }],
      [{ feet: ft(0.2, -0.2, 0.16), turn: 0.55, sz: -0.16, lean: -0.2 }, { feet: ft(0.04, 0.34, 0.18) }, { feet: ft(-0.32, 0.54, 0.22), turn: -0.55, crouch: 0.26, lean: 0.44, sz: 0.12 }],
      [{ feet: ft(0.08, 0, 0.17), crouch: -0.04, lean: -0.24 }, { feet: ft(0.12, -0.04, 0.24) }, { feet: ft(0.58, -0.36, 0.24), crouch: 0.36, lean: 0.3, sz: 0.16 }, { slam: true }],
      [{ turn: 1.15, feet: ft(-0.24, 0.24, 0.24), sx: 0.12 }, { turn: -0.1, twist: -0.4, feet: ft(-0.06, 0.24, 0.3), sx: -0.2 }, { turn: -0.8, feet: ft(-0.34, 0.24, 0.34), sx: -0.26, crouch: 0.16, lean: -0.1 }],
    ],
    h: [
      [{ feet: ft(0.1, -0.24, 0.16), up: 0.46, lean: -0.32, sz: -0.16 }, { feet: ft(0.44, -0.26, 0.2) }, { feet: ft(0.5, -0.36, 0.2), crouch: 0.42, lean: 0.52 }, { crack: true, wave: 'up' }],
      round(1, { feet: ft(0.24, -0.24, 0.28), crouch: 0.2, up: 0.12 }, { feet: ft(0.06, 0.24, 0.3), crouch: 0.18 }, { feet: ft(0.36, -0.26, 0.36), crouch: 0.24, sx: 0.2, lean: -0.1 }, { drag: true, wave: 'flat', dust: true }),
    ],
    c: mv(h([-0.04, 1.9, 0.14], [0, 1, 0.02], { lean: -0.14, crouch: -0.03, feet: ft(0.02, -0.06, 0.12) }), h([0, 1.62, 0.42], [0, 0.8, 0.6], { feet: ft(0.5, -0.2, 0.17), hop: 0.05, lean: 0.06 }),
      h([0, 0.66, 0.46], [0, -0.35, 0.94], { lean: 0.6, crouch: 0.44, feet: ft(0.62, -0.38, 0.18), sz: 0.12 }), 90, 1.2, { slam: true, crack: true, wave: 'up', dust: true }),
  },
}

/** Where the hands hold a long weapon: how far the left is below the right, and where on the shaft the right is (+ toward
 *  the tip), at the wind-up, halfway and when it strikes. Swung, a shaft runs out to its full length; thrust, it slides
 *  through the front hand; a heavy one is lifted near its middle and let down to the end, like an axe. */
type Hands = [number, number, number, number, number, number]
const HANDS: Partial<Record<WeaponId, { ready: [number, number]; block: [number, number]; moves: Hands[] }>> = {
  katana: { ready: [0.13, 0], block: [0.13, 0], moves: [[0.13, 0, 0.14, 0, 0.15, 0], [0.13, 0, 0.13, 0, 0.13, 0], [0.12, 0, 0.14, 0, 0.16, 0], [0.16, 0, 0.13, 0, 0.1, 0], [0.11, 0, 0.15, 0, 0.17, 0], [0.16, 0, 0.14, 0, 0.13, 0], [0.16, 0, 0.13, 0, 0.12, 0]] },
  naginata: { ready: [0.52, 0.02], block: [0.6, 0.1], moves: [[0.46, 0.12, 0.42, 0, 0.36, -0.16], [0.6, 0.28, 0.5, 0, 0.32, -0.26], [0.5, 0.18, 0.44, 0.05, 0.38, -0.08], [0.4, 0, 0.42, -0.08, 0.34, -0.2], [0.5, 0.2, 0.4, 0, 0.3, -0.26], [0.56, 0.2, 0.5, 0.1, 0.42, 0], [0.34, 0, 0.36, -0.1, 0.28, -0.3]] },
  yari: { ready: [0.55, 0.08], block: [0.6, 0.12], moves: [[0.6, 0.3, 0.5, 0.05, 0.3, -0.28], [0.52, 0.16, 0.46, 0, 0.34, -0.18], [0.62, 0.34, 0.5, 0.05, 0.26, -0.36], [0.5, 0.1, 0.46, 0, 0.42, -0.06], [0.66, 0.42, 0.5, 0.05, 0.2, -0.48], [0.5, 0.2, 0.44, 0.05, 0.4, -0.05], [0.66, 0.45, 0.5, 0, 0.18, -0.52]] },
  staff: { ready: [0.46, 0.14], block: [0.62, 0.3], moves: [[0.5, 0.2, 0.5, 0.12, 0.44, 0], [0.5, 0.05, 0.56, 0.25, 0.5, 0.36], [0.6, 0.34, 0.5, 0.1, 0.32, -0.26], [0.46, 0.1, 0.4, -0.06, 0.32, -0.24], [0.5, 0.2, 0.46, 0.1, 0.4, -0.06], [0.44, 0.1, 0.4, -0.06, 0.3, -0.3], [0.5, 0.25, 0.46, 0.15, 0.36, -0.12]] },
  kanabo: { ready: [0.3, 0.18], block: [0.42, 0.3], moves: [[0.34, 0.24, 0.26, 0.12, 0.15, 0], [0.3, 0.2, 0.24, 0.1, 0.15, 0], [0.36, 0.26, 0.24, 0.1, 0.14, 0], [0.26, 0.12, 0.24, 0.1, 0.28, 0.16], [0.4, 0.3, 0.26, 0.12, 0.13, 0], [0.3, 0.18, 0.2, 0.06, 0.13, 0], [0.42, 0.32, 0.26, 0.12, 0.13, 0]] },
  nodachi: { ready: [0.26, 0], block: [0.3, 0], moves: [[0.28, 0, 0.25, 0, 0.2, 0], [0.2, 0, 0.24, 0, 0.28, 0], [0.28, 0, 0.24, 0, 0.18, 0], [0.24, 0, 0.26, 0, 0.3, 0], [0.3, 0, 0.26, 0, 0.18, 0], [0.18, 0, 0.24, 0, 0.3, 0], [0.32, 0, 0.26, 0, 0.17, 0]] },
  odachi: { ready: [0.36, 0], block: [0.4, 0], moves: [[0.4, 0, 0.32, 0, 0.24, 0], [0.32, 0, 0.36, 0, 0.4, 0], [0.38, 0, 0.36, 0, 0.32, 0], [0.24, 0, 0.32, 0, 0.4, 0], [0.42, 0, 0.36, 0, 0.3, 0], [0.4, 0, 0.32, 0, 0.22, 0], [0.42, 0, 0.36, 0, 0.3, 0]] },
}

/** the weapons with their dances laid over the plain cuts */
export function dress<K extends WeaponId>(w: Record<K, Base>): Record<K, Weapon> {
  const on = (m: Move, [a, b, c, x]: Art): Move => ({ ...m, ...x, reach: m.reach, from: { ...m.from, ...a }, via: { ...m.via, ...b }, to: { ...m.to, ...c } })
  const out = {} as Record<K, Weapon>
  for (const id in w) {
    const b = w[id], d = DANCES[id]
    out[id] = {
      ...b, feel: d.feel, settle: d.settle, charged: { reach: b.heavies[0].reach, ...d.c }, ready: { ...b.ready, ...d.ready }, block: { ...b.block, ...d.block },
      lights: b.lights.map((m, i) => on(m, d.l[i])), heavies: [on(b.heavies[0], d.h[0]), on(b.heavies[1], d.h[1])],
    }
    const g = HANDS[id], o = out[id]
    if (!g) continue
    ;[o.ready.grip, o.ready.slide] = g.ready
    ;[o.block.grip, o.block.slide] = g.block
    ;[o.settle.grip, o.settle.slide] = g.ready
    ;[...o.lights, ...o.heavies, o.charged].forEach((m, i) => [m.from, m.via, m.to].forEach((k, n) => ([k.grip, k.slide] = [g.moves[i][n * 2], g.moves[i][n * 2 + 1]])))
  }
  return out
}

/** The fighter's own way with any weapon: × turn of the shoulders, bend, depth, leaps, raised feet and width; then what they add. */
export interface Body {
  twist: number; lean: number; crouch: number; hop: number; up: number; wide: number
  /** × how quickly the body follows its own pose; sinks this much more; leaves the ground on every cut; leans off the line; bounces at rest; seconds-like delay in the cut */
  quick: number; sink: number; leap: number; slip: number; bounce: number; snap: number
  /** where an idle left hand goes, if not where the weapon says */
  idle?: V3
}
export const BODY: Record<FighterId, Body> = {
  samurai: { twist: 1, lean: 0.9, crouch: 1, hop: 0.65, up: 1.15, wide: 1.18, quick: 0.92, sink: 0.05, leap: 0, slip: 0, bounce: 0, snap: 1.1 },
  rogueNinja: { twist: 1.25, lean: 1.3, crouch: 1.15, hop: 1.35, up: 0.8, wide: 1.05, quick: 1.25, sink: 0.05, leap: 0.09, slip: 0.12, bounce: 0.022, snap: 1.15 },
  oldMaster: { twist: 0.75, lean: 0.45, crouch: 0.55, hop: 0.5, up: 0.7, wide: 0.72, quick: 0.85, sink: -0.02, leap: 0, slip: -0.03, bounce: 0, snap: 0.85, idle: [0.12, 1.04, -0.2] },
}
