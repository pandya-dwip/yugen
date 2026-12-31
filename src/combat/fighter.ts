// One fighter's state and the rules between two of them. The player and every opponent run on exactly this: input and
// thinking only ever call press(), guard() and dodge(). Plain numbers, nothing allocated while fighting.
import { RULES, STYLES, WEAPONS, type FighterId, type Move, type Style, type Tempo, type Weapon, type WeaponId } from './data.ts'

export type State = 'ready' | 'attack' | 'guard' | 'dodge' | 'hurt' | 'parried' | 'broken' | 'down' | 'charge'
export type Outcome = 'hit' | 'heavy' | 'block' | 'break' | 'parry' | 'evade' | 'down'
export type Attack = 'light' | 'heavy'
export interface Fighter {
  style: Style
  weapon: Weapon
  id: WeaponId
  hp: number
  stamina: number
  state: State
  /** seconds in this state, and how long it lasts (0 = until something ends it) */
  t: number
  dur: number
  /** the attack under way: its share of wind-up, landing and recovery in seconds */
  move: Move | null
  heavy: boolean
  wind: number
  hit: number
  rest: number
  power: number
  struck: boolean
  /** attacks begun so far (lets others notice a new one), steps into the combo, time left to go on with it */
  serial: number
  /** the attack is still held down, for how long, and how far it has been gathered (0–1; kept through the blow) */
  hold: boolean
  held: number
  charge: number
  /** the combo step and the opening this attack began with; the side the last blow came from */
  at: number
  answer: boolean
  side: number
  /** how it threw them, and how hard: 0 light, 1 heavy, up to 2 gathered */
  react: 'fold' | 'lift' | 'slam' | 'spin'
  force: number
  /** the bearing it came from: 0 ahead, ±π behind */
  from: number
  step: number
  linger: number
  /** a press waiting for its turn */
  want: Attack | null
  wantFor: number
  wantDodge: number
  dodgeX: number
  dodgeZ: number
  /** the way they want to go (−1..1, ahead and to the left), and the way this attack goes with it */
  goAhead: number
  goAside: number
  ahead: number
  aside: number
  /** time left in which a cut still goes the way the last dodge went */
  slipped: number
  holding: boolean
  guardAt: number
  guardRest: number
  /** left of the opening a parry earned; pause before stamina returns; safe from another stagger */
  counter: number
  spent: number
  grace: number
  /** both stop for a blink when a blow lands */
  freeze: number
  /** where they stand and face, kept up to date by whoever moves them; feet on the ground */
  x: number
  y: number
  z: number
  yaw: number
  grounded: boolean
  /** pushed along by a lunge, a dodge or a blow (m/s) */
  vx: number
  vz: number
}

export function makeFighter(who: FighterId, weapon: WeaponId): Fighter {
  return {
    style: STYLES[who], weapon: WEAPONS[weapon], id: weapon, hp: 100, stamina: 100, state: 'ready', t: 0, dur: 0,
    move: null, heavy: false, wind: 0, hit: 0, rest: 0, power: 1, struck: false, serial: 0, hold: false, held: 0, charge: 0, at: 0, answer: false, side: 1, react: 'spin', force: 0, from: 0, step: 0, linger: 0,
    want: null, wantFor: 0, wantDodge: 0, dodgeX: 0, dodgeZ: 0, goAhead: 0, goAside: 0, ahead: 0, aside: 0, slipped: 0, holding: false, guardAt: 9, guardRest: 9, counter: 0, spent: 0, grace: 0, freeze: 0,
    x: 0, y: 0, z: 0, yaw: 0, grounded: true, vx: 0, vz: 0,
  }
}

function enter(f: Fighter, s: State, dur = 0) {
  if (f.state === 'guard') f.guardRest = 0
  f.state = s
  f.t = 0
  f.dur = dur
}
const spend = (f: Fighter, n: number) => {
  f.stamina = Math.max(0, f.stamina - n)
  f.spent = RULES.regenWait
}
const forget = (f: Fighter) => {
  f.want = null
  f.wantDodge = 0
}

// ---------- intentions ----------
/** `hold`: kept down; a light attack held long enough is gathered into a charged heavy one until letGo() */
export function press(f: Fighter, a: Attack, hold = false) {
  f.want = a
  f.hold = hold && a === 'light'
  f.held = 0
  f.wantFor = RULES.buffer
}
/** the way they are going (world x, z; any length), so that an attack can go along with it */
export function head(f: Fighter, x: number, z: number) {
  const l = Math.max(1, Math.hypot(x, z)), s = Math.sin(f.yaw), c = Math.cos(f.yaw)
  f.goAhead = (x * s + z * c) / l
  f.goAside = (x * c - z * s) / l
}
export function letGo(f: Fighter) {
  f.hold = false
}
/** `x, z`: the way to go; (0, 0) steps back */
export function dodge(f: Fighter, x: number, z: number) {
  const l = Math.hypot(x, z)
  f.dodgeX = l ? x / l : -Math.sin(f.yaw)
  f.dodgeZ = l ? z / l : -Math.cos(f.yaw)
  f.wantDodge = RULES.buffer
}
export function guard(f: Fighter, on: boolean) {
  f.holding = on
}

/** the blow has landed or missed, and the next thing may begin */
const loose = (f: Fighter) => f.state === 'attack' && f.t > f.wind + f.hit + f.rest * 0.4
/** free to begin something */
export const open = (f: Fighter) => f.state === 'ready' || f.state === 'guard' || loose(f)
export const striking = (f: Fighter) => f.state === 'attack' && f.t >= f.wind && f.t <= f.wind + f.hit
/** how fast this fighter may walk just now (×) */
export const pace = (f: Fighter) => (f.state === 'ready' ? f.style.pace : f.state === 'guard' ? 0.5 * f.style.pace : f.state === 'charge' ? 0.4 * f.style.pace : loose(f) ? 0.5 : f.state === 'attack' ? (f.heavy ? 0.12 : 0.25) : 0)
export const reachOf = (f: Fighter, m: Move | null = f.move) => f.weapon.reach * (m?.reach ?? 1)

/** which light attack opens best while closing in, falling back, or going left or right: read off the weapon's own moves */
const openers = new Map<Weapon, [number, number, number, number]>()
function opener(w: Weapon) {
  let o = openers.get(w)
  if (!o) {
    const free = w.lights.map((_, i) => i), across = (m: Move) => (m.arc > 1.2 ? m.to.d[0] - m.from.d[0] : 0)
    const best = (score: (m: Move) => number) => free.splice(free.reduce((a, m, i) => (score(w.lights[m]) > score(w.lights[free[a]]) ? i : a), 0), 1)[0]
    const on = best((m) => m.lunge), left = best(across), right = best((m) => -across(m))
    openers.set(w, (o = [on, free[0], left, right]))
  }
  return o
}

function attack(f: Fighter, a: Attack, charge = 0) {
  if (f.slipped > 0 && Math.hypot(f.goAhead, f.goAside) < 0.5) head(f, f.dodgeX, f.dodgeZ)
  const w = f.weapon, s = f.style, n = f.linger > 0 || f.state === 'attack' || f.state === 'charge' ? f.step : 0
  const heavy = a === 'heavy' && f.stamina >= RULES.heavyCost, long = Math.max(1, w.chain + s.chain), last = !heavy && n === long - 1
  const tempo: Tempo = heavy ? w.heavy : w.light
  // too tired for a heavy blow: a light one comes out rather than nothing
  const gathered = f.state === 'charge' && heavy
  const m = gathered ? w.charged : heavy ? w.heavies[n > 0 ? 1 : 0] : w.lights[n === 0 && Math.hypot(f.goAhead, f.goAside) > 0.5 ? opener(w)[Math.abs(f.goAhead) >= Math.abs(f.goAside) ? (f.goAhead > 0 ? 0 : 1) : f.goAside > 0 ? 2 : 3] : s.order[n % s.order.length] % w.lights.length]
  const quick = w.speed * s.speed * (f.counter > 0 ? RULES.counterSpeed : 1)
  enter(f, 'attack')
  f.ahead = f.goAhead
  f.aside = f.goAside
  f.at = n
  f.answer = f.counter > 0
  f.charge = heavy ? charge : 0
  f.move = m
  f.heavy = heavy
  f.wind = (tempo.wind * (m.wind ?? 1)) / quick
  // most of a gathered blow's wind-up is done: what is left is long enough to see and no longer
  if (gathered) f.wind = Math.min(0.42, Math.max(0.24, f.wind * 0.55))
  f.hit = tempo.hit / Math.sqrt(quick)
  f.rest = tempo.rest * w.recovery * s.recovery * (last ? 1.3 : 1)
  f.dur = f.wind + f.hit + f.rest
  f.power = tempo.damage * w.damage * s.damage * (m.power ?? 1) * (last ? 1.25 : 1) * (f.counter > 0 ? s.counter : 1) * (1 + RULES.chargePower * f.charge)
  f.counter = 0
  f.struck = false
  f.serial++
  f.step = heavy || last ? 0 : n + 1
  f.linger = 0
  if (heavy) spend(f, RULES.heavyCost)
}

/** the attack just begun is kept back and gathered instead */
function gather(f: Fighter) {
  f.step = f.at
  f.move = f.weapon.charged
  f.charge = 0
  if (f.answer) f.counter = RULES.counterTime
  enter(f, 'charge')
}

/** Move a fighter on by dt. */
export function tick(f: Fighter, dt: number) {
  if (f.freeze > 0) {
    f.freeze -= dt
    f.vx = f.vz = 0
    return
  }
  f.t += dt
  f.held += dt
  // held: the cut waits at the top of its wind-up until it is clear whether this is a tap or a charge
  if (f.state === 'attack' && f.hold && !f.want && !f.heavy && f.t - dt < f.wind && f.stamina >= RULES.heavyCost) {
    if (f.held >= RULES.hold) gather(f)
    else f.t = Math.min(f.t, f.wind * 0.9)
  }
  if (f.state === 'charge') {
    f.charge = Math.min(1, (f.t * f.weapon.speed * f.style.speed) / RULES.charge)
    if (!f.hold) attack(f, 'heavy', f.charge)
  }
  f.guardAt += dt
  f.guardRest += dt
  f.counter -= dt
  f.slipped = f.state === 'dodge' ? 0.35 : f.slipped - dt
  f.grace -= dt
  if (f.state !== 'attack' && f.state !== 'charge' && (f.linger -= dt) <= 0) f.step = 0
  if (f.state === 'down') {
    f.vx = f.vz = 0
    return
  }
  f.spent -= dt
  if (f.spent <= 0 && f.state !== 'attack' && f.state !== 'charge') f.stamina = Math.min(100, f.stamina + f.style.regen * (f.state === 'guard' ? 0.5 : 1) * dt)

  if (f.dur > 0 && f.t >= f.dur) {
    if (f.state === 'attack') f.linger = f.weapon.window
    f.move = null
    enter(f, 'ready')
  }
  // what was asked for, in order of urgency
  const kept = f.state === 'charge'
  if ((open(f) || kept) && f.grounded) {
    if (f.wantDodge > 0 && f.stamina >= f.style.dodgeCost) {
      forget(f)
      f.move = null
      spend(f, f.style.dodgeCost)
      enter(f, 'dodge', RULES.dodge.time + RULES.dodge.rest)
    } else if (f.want && !kept) {
      const a = f.want
      forget(f)
      attack(f, a)
    } else if (f.holding && f.state !== 'guard') {
      f.move = null
      enter(f, 'guard')
      f.guardAt = f.guardRest > RULES.parryRest ? 0 : 9
    }
  }
  if (f.state === 'guard' && !f.holding) enter(f, 'ready')
  f.wantDodge -= dt
  if (f.want && (f.wantFor -= dt) <= 0) f.want = null

  // carried along
  if (f.state === 'dodge') {
    const v = f.t < RULES.dodge.time ? (f.style.dodge / RULES.dodge.time) * 2 * (1 - f.t / RULES.dodge.time) : 0
    f.vx = f.dodgeX * v
    f.vz = f.dodgeZ * v
  } else if (f.state === 'attack') {
    const m = f.move!, from = f.wind * 0.6, span = f.wind * 0.4 + f.hit, on = f.t > from && f.t < from + span ? 1 / span : 0
    // closing in it carries further, falling back it is cut on the retreat, aside it goes round
    const v = on * (f.ahead >= 0 ? m.lunge * (1 + 0.3 * f.ahead) * (1 - 0.5 * Math.abs(f.aside)) : m.lunge * (1 + f.ahead) + 0.4 * f.ahead), u = on * 0.4 * f.aside
    f.vx = Math.sin(f.yaw) * v + Math.cos(f.yaw) * u
    f.vz = Math.cos(f.yaw) * v - Math.sin(f.yaw) * u
  } else {
    const k = Math.exp(-9 * dt)
    f.vx *= k
    f.vz *= k
  }
}

const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
/** does b stand where a's blow passes? */
export function reaches(a: Fighter, b: Fighter) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz)
  // up close the body itself is as wide as the swing
  return d <= reachOf(a) && Math.abs(b.y - a.y) < 1.1 && Math.abs(turn(a.yaw, Math.atan2(dx, dz))) <= a.move!.arc / 2 + Math.atan2(0.3, Math.max(d, 0.3))
}

/** a's blow meets b: call while a is striking, has not struck yet and reaches b past nothing solid. */
export function strike(a: Fighter, b: Fighter): Outcome {
  a.struck = true
  const [s0, s1] = RULES.dodge.safe
  if (b.state === 'dodge' && b.t >= s0 && b.t <= s1) return 'evade'
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d
  const facing = Math.abs(turn(b.yaw, Math.atan2(-dx, -dz))) < 1.05
  if (b.state === 'guard' && facing) {
    if (b.guardAt <= b.style.parry + b.weapon.parry) {
      forget(a)
      a.move = null
      a.step = 0
      enter(a, 'parried', RULES.parried)
      a.vx = -nx * 2
      a.vz = -nz * 2
      b.counter = RULES.counterTime
      b.stamina = Math.min(100, b.stamina + 12)
      a.freeze = b.freeze = 0.09
      return 'parry'
    }
    const stop = Math.min(0.97, b.weapon.guard * b.style.guard)
    const cost = a.heavy ? (RULES.blockCost * b.weapon.brace * (a.weapon.crush ?? 1) * (1 + RULES.chargeCost * a.charge)) / b.style.guard : 0
    if (b.stamina >= cost) {
      if (cost) spend(b, cost)
      b.hp -= a.power * (1 - stop)
      const push = a.heavy ? 3 : 1.4
      b.vx = nx * push
      b.vz = nz * push
      a.freeze = b.freeze = 0.045
      return b.hp <= 0 ? fall(b) : 'block'
    }
    b.stamina = 0
    b.hp -= a.power * 0.5
    b.vx = nx * 3.4
    b.vz = nz * 3.4
    if (b.hp <= 0) return fall(b)
    forget(b)
    enter(b, 'broken', RULES.broken)
    a.freeze = b.freeze = 0.08
    return 'break'
  }
  const { from, to, arc } = a.move!, rise = to.r[1] + to.d[1] - from.r[1] - from.d[1]
  b.side = to.twist! < 0 ? -1 : 1
  b.react = arc < 0.75 ? 'fold' : rise > 1 ? 'lift' : rise < -1 ? 'slam' : 'spin'
  b.force = a.heavy ? 1 + a.charge : 0
  b.from = turn(b.yaw, Math.atan2(-dx, -dz))
  // reeling, or with the guard broken, it hurts more
  b.hp -= a.power * (b.state === 'broken' || b.state === 'parried' ? 1.25 : 1)
  if (b.hp <= 0) return fall(b)
  a.freeze = b.freeze = a.heavy ? 0.08 + 0.03 * a.charge : 0.05
  // a heavy blow already on its way is not stopped by a light one
  const firm = b.state === 'attack' && b.heavy && b.t > b.wind * 0.5 && !a.heavy
  if (!firm && b.grace <= 0) {
    forget(b)
    b.move = null
    b.step = 0
    enter(b, 'hurt', a.heavy ? RULES.stagger : RULES.flinch)
    b.grace = b.dur + RULES.grace
    // a chain drags them in instead
    const v = a.move!.pull ? -a.move!.pull : a.heavy ? 4 + 1.5 * a.charge : 1.8
    b.vx = nx * v
    b.vz = nz * v
  }
  return a.heavy ? 'heavy' : 'hit'
}
function fall(b: Fighter): Outcome {
  b.hp = 0
  b.move = null
  forget(b)
  enter(b, 'down')
  return 'down'
}
/** something else took over (the air dash): drop the guard or the end of an attack without a word */
export function release(f: Fighter) {
  forget(f)
  f.move = null
  if (f.state !== 'down') enter(f, 'ready')
}
