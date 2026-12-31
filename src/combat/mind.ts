// How an opponent decides. It sees only what a player could see of its foe, and acts through the same three intentions,
// so any two fighters can be given one. `mx, mz` is where it wants to walk.
import type { Mind } from './data.ts'
import { dodge, guard, letGo, open, press, reachOf, type Fighter } from './fighter.ts'

export interface Thought {
  mind: Mind
  mx: number
  mz: number
  /** until the next attack; blows left in this combo; the foe's attack already answered; until that answer */
  rest: number
  combo: number
  seen: number
  react: number
  answer: 'none' | 'block' | 'dodge'
  /** seconds the guard stays up; which way it circles and for how long */
  hold: number
  side: number
  sideFor: number
  /** a blow owed for a good defence */
  owes: boolean
  /** how much longer it gathers a blow */
  gather: number
}
export const think = (mind: Mind): Thought => ({ mind, mx: 0, mz: 0, rest: 1, combo: 0, seen: 0, react: 0, answer: 'none', hold: 0, side: 1, sideFor: 0, owes: false, gather: 0 })
const between = ([a, b]: [number, number], r: number) => a + (b - a) * r

export function decide(h: Thought, f: Fighter, foe: Fighter, dt: number, rand: () => number = Math.random) {
  const m = h.mind, dx = foe.x - f.x, dz = foe.z - f.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d
  h.mx = h.mz = 0
  h.rest -= dt
  h.hold -= dt
  if (f.hold && (h.gather -= dt) <= 0) letGo(f)
  if (f.state === 'down' || foe.state === 'down') return guard(f, false)

  // ---- a new attack that could reach here: decide once, act after the time it takes to notice
  if (foe.state === 'attack' && foe.serial !== h.seen) {
    h.seen = foe.serial
    h.answer = 'none'
    if (d < reachOf(foe) + 0.9) {
      const r = rand()
      h.answer = r < m.dodge ? 'dodge' : r < m.dodge + m.block ? 'block' : 'none'
      h.react = m.react * (foe.charge ? 0.45 : 1) * (0.8 + 0.4 * rand())
    }
  }
  if (h.answer !== 'none' && (h.react -= dt) <= 0) {
    if (open(f)) {
      if (h.answer === 'dodge' && f.stamina >= f.style.dodgeCost) {
        const s = rand() < 0.5 ? -1 : 1 // aside and a little back
        dodge(f, nz * s - nx * 0.5, -nx * s - nz * 0.5)
      } else {
        h.hold = 0.45 + 0.4 * rand()
        if (rand() > m.parry) f.guardRest = 0 // raised without the timing: it blocks, no more
      }
      h.combo = 0
      h.owes = rand() < m.counter
    }
    h.answer = 'none'
  }
  const wary = foe.state === 'attack' && foe.t < foe.wind + foe.hit
  guard(f, h.hold > 0 || (f.state === 'guard' && wary && !f.counter))

  // ---- attack: an opening first, then in its own time
  const near = f.weapon.reach * 0.92
  const opening = f.counter > 0.1 || foe.state === 'broken' || foe.state === 'parried' || (h.owes && !wary && f.state !== 'dodge')
  if (d < near && opening && open(f) && !f.want) {
    h.owes = false
    h.hold = 0
    guard(f, false)
    press(f, f.stamina > 45 && rand() < 0.5 ? 'heavy' : 'light')
    h.combo = Math.max(1, m.combo - 1)
    h.rest = between(m.rest, rand())
  } else if (h.combo > 0 && f.state === 'attack' && f.struck && open(f) && !f.want) {
    h.combo--
    if (d < near + 0.2) press(f, h.combo === 0 && f.stamina > 40 && rand() < m.heavy ? 'heavy' : 'light')
    else h.combo = 0
  } else if (h.rest <= 0 && d < near && f.state === 'ready' && !wary) {
    const hard = f.stamina > 50 && rand() < m.heavy
    if (hard && rand() < m.charge) {
      press(f, 'light', true)
      h.gather = 0.5 + 0.9 * rand()
    } else press(f, hard ? 'heavy' : 'light')
    h.combo = Math.floor(rand() * m.combo)
    h.rest = between(m.rest, rand()) + 0.5
  }

  // ---- feet: come in to strike, otherwise keep the weapon's own distance and circle
  if ((h.sideFor -= dt) <= 0) {
    h.side = rand() < 0.3 ? 0 : rand() < 0.5 ? -1 : 1
    h.sideFor = 0.8 + 1.6 * rand()
  }
  const tired = f.stamina < 25, keep = tired ? foe.weapon.reach + 0.9 : h.rest < 0.35 || h.owes || f.state === 'charge' ? near - 0.25 : f.weapon.reach + 0.35
  const go = d > keep + 0.12 ? Math.min(1, (d - keep) * 1.6) : d < keep - 0.3 ? -0.45 : 0, round = d < keep + 1.2 ? h.side * 0.45 : 0
  h.mx = nx * go + nz * round
  h.mz = nz * go - nx * round
}
