// The rules, tried out: node src/combat/check.ts
import { MINDS, STYLES, WEAPONS, WEAPON_IDS, FIGHTERS, type FighterId, type WeaponId } from './data.ts'
import { dodge, guard, makeFighter, press, reaches, strike, striking, tick, type Fighter, type Outcome } from './fighter.ts'
import { decide, think } from './mind.ts'

const ok = (c: unknown, what: string) => { if (!c) throw new Error('✗ ' + what) }
const DT = 1 / 60
const pair = (a: FighterId = 'samurai', b: FighterId = 'samurai', w: WeaponId = 'katana', v = w) => {
  const p = makeFighter(a, w), q = makeFighter(b, v)
  q.z = 1.3
  q.yaw = Math.PI
  return [p, q] as const
}
/** run both on; returns what landed */
const run = (a: Fighter, b: Fighter, s: number, each?: (t: number) => void) => {
  const out: Outcome[] = []
  for (let t = 0; t < s; t += DT) {
    each?.(t)
    tick(a, DT)
    tick(b, DT)
    for (const [x, y] of [[a, b], [b, a]]) if (striking(x) && !x.struck && reaches(x, y)) out.push(strike(x, y))
  }
  return out
}

{ // light, heavy, stamina and its return
  const [a, b] = pair()
  press(a, 'light')
  ok(run(a, b, 1).join() === 'hit' && b.hp < 100 && a.stamina === 100, 'a light attack lands once and costs nothing')
  const left = b.hp
  press(a, 'heavy')
  ok(run(a, b, 1.2).join() === 'heavy' && left - b.hp > 100 - left && a.stamina < 100, 'a heavy one hurts more and costs stamina')
  run(a, b, 3)
  ok(a.stamina === 100 && a.state === 'ready', 'stamina returns')
}
{ // combos: every press of a steady rhythm comes out, one at a time, and one press is one attack
  const [a, b] = pair()
  b.z = 9
  const seen = new Set<unknown>()
  run(a, b, 3, () => { if (!a.want && a.serial < 3) press(a, 'light'); if (a.move) seen.add(a.move) })
  ok(a.serial === 3 && seen.size === 3 && a.state === 'ready', 'three presses, three different cuts, then rest')
}
{ // block, parry, broken guard, no blocking backwards
  let [a, b] = pair()
  guard(b, true)
  run(a, b, 0.6)
  press(a, 'heavy')
  ok(run(a, b, 1).join() === 'block' && b.hp > 90 && b.stamina < 100, 'a held guard blocks')
  ;[a, b] = pair()
  press(a, 'light')
  ok(run(a, b, 1, () => { if (a.t > a.wind - 0.08 && a.state === 'attack') guard(b, true) })[0] === 'parry' && b.hp === 100, 'a guard raised in time parries')
  ok(b.counter > 0, 'and earns an opening')
  ;[a, b] = pair()
  guard(b, true)
  run(a, b, 0.5)
  b.stamina = 5
  press(a, 'heavy')
  ok(run(a, b, 1)[0] === 'break', 'a tired guard breaks')
  ;[a, b] = pair()
  b.yaw = 0
  guard(b, true)
  run(a, b, 0.5)
  press(a, 'light')
  ok(run(a, b, 1)[0] === 'hit', 'nobody blocks behind them')
}
{ // dodge
  const [a, b] = pair()
  press(a, 'light')
  const got = run(a, b, 1, () => { if (a.state === 'attack' && Math.abs(a.t - (a.wind - 0.06)) < DT / 2) dodge(b, 1, 0) })
  ok(got.join() === 'evade' && b.hp === 100 && b.stamina < 100, 'a dodge evades: ' + got)
}
{ // reach, facing, height
  const [a, b] = pair()
  a.move = WEAPONS.katana.lights[0]
  b.z = 2.4
  ok(!reaches(a, b), 'out of reach')
  b.z = -1
  ok(!reaches(a, b), 'behind')
  b.z = 1
  ok(reaches(a, b), 'in front')
  b.y = 2
  ok(!reaches(a, b), 'on another level')
}
// identity: the same weapon in three pairs of hands, and three weapons in one
const sig = (who: FighterId, w: WeaponId) => { const [a, b] = pair(who, 'samurai', w); press(a, 'light'); tick(a, DT); tick(b, DT); return [a.wind, a.rest, a.power].map((v) => v.toFixed(3)).join() }
for (const w of WEAPON_IDS) ok(new Set(FIGHTERS.map((f) => sig(f, w))).size === 3, w + ' differs by fighter')
for (const f of FIGHTERS) ok(new Set(WEAPON_IDS.map((w) => sig(f, w))).size === 3, f + ' differs by weapon')
for (const s of Object.values(STYLES)) for (const w of Object.values(WEAPONS)) ok(s.order.every((i) => i < w.lights.length), 'every combo step exists')

// minds against each other: every fight ends, nobody is stuck, every kind of thing happens
const told: Record<string, number> = {}
let seed = 1
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const wins: Record<string, number> = {}
for (const [i, m] of Object.entries(MINDS)) for (const [j, n] of Object.entries(MINDS)) for (let k = 0; k < 20; k++) {
  const a = makeFighter(m.style, m.weapon), b = makeFighter(n.style, n.weapon), ha = think(m), hb = think(n)
  b.z = 5
  let t = 0, still = 0
  for (; t < 240 && a.hp > 0 && b.hp > 0; t += DT) {
    for (const [f, o, h] of [[a, b, ha], [b, a, hb]] as const) {
      decide(h, f, o, DT, rand)
      tick(f, DT)
      const v = 2.6 * (f.state === 'ready' ? 1 : f.state === 'guard' ? 0.5 : 0)
      f.x += (h.mx * v + f.vx) * DT
      f.z += (h.mz * v + f.vz) * DT
      f.yaw = Math.atan2(o.x - f.x, o.z - f.z)
    }
    for (const [x, y] of [[a, b], [b, a]]) if (striking(x) && !x.struck && reaches(x, y)) { const r = strike(x, y); told[r] = (told[r] ?? 0) + 1; still = 0 }
    ok((still += DT) < 40, `${i} and ${j} still trade blows`)
    ok(a.t < 12 || a.state === 'ready' || a.state === 'guard', 'nobody stuck in ' + a.state)
  }
  ok(t < 240, `${i} v ${j} ends`)
  told.seconds = (told.seconds ?? 0) + t / 180
  if (i !== j) wins[a.hp > 0 ? i : j] = (wins[a.hp > 0 ? i : j] ?? 0) + 1
}
for (const o of ['hit', 'heavy', 'block', 'parry', 'evade', 'down']) ok(told[o] > 0, o + ' happens')
console.log('combat rules hold', told, wins)
