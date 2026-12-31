// Runs the fight: hands the player's input to their fighter, lets the opponent think and walk, and settles blows.
// The player's own movement stays with Explorer, which reads `fight.me` for how far it may go and where it is carried.
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { animateNpcMotion, buildPrisoner, setNpcDetail } from '../explore/characters'
import type { NpcMotion } from '../explore/characters/rig'
import { between, CHAR_H, pushOut, surfaceAt, world, type Solid } from '../explore/collision'
import { explore, player } from '../explore/store'
import { bil } from '../scene/world'
import { MINDS } from './data'
import { dodge, guard, head, letGo, release as rest, makeFighter, pace, press, reaches, strike, striking, tick, type Attack, type Fighter, type Outcome } from './fighter'
import { Effects } from './fx'
import { brim, hum, slip, struck, swish } from './sound'
import { decide, think, type Thought } from './mind'
import { cutFrom, cutTo, Stage } from './pose'
import { choose, fight, hud, isFighter, set } from './store'

/** the stone ring of the Vermilion Court */
const [CX, CZ] = bil(27, 3), RING = 7.4
const [HX, HZ] = bil(29.5, 3)
const HOME = Math.atan2(CX - HX, CZ - HZ)
const NEAR = 3.2, LEAVE = 17, BODY = 0.34, WALK = 2.5
const ATTACKS: Record<string, Attack> = { KeyJ: 'light', KeyF: 'heavy', KeyK: 'heavy' }
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const WORD: Partial<Record<Outcome, string>> = { parry: 'Parried', break: 'Guard broken', evade: 'Evaded' }

export function Combat() {
  const { gl } = useThree()
  const st = useMemo(() => {
    // the sparring partner: an existing figure, standing in the ring and at rest until somebody comes near
    const rig = buildPrisoner('ronin')(true), y = surfaceAt(HX, HZ, 6).h
    rig.root.position.set(HX, y, HZ)
    const stage = new Stage(rig)
    stage.arm('katana') // so its shaders are compiled with the world
    const solid: Solid = { k: 'c', x: HX, z: HZ, r: BODY, y0: y - 0.3, y1: y + 1.8, npcId: 'sparring' }
    world().solids.push(solid)
    const fx = new Effects(), group = new THREE.Group()
    group.add(rig.root, fx.group)
    return {
      rig, stage, solid, fx, group, lo: new THREE.Vector3(), hi: new THREE.Vector3(),
      /** per side: the attack already sounded, the charge already full, the state last seen */
      cue: [0, 1].map(() => ({ serial: 0, full: false, state: 'ready' })), x: HX, y, z: HZ, yaw: HOME, vx: 0, vz: 0, thought: null as Thought | null, over: 0, p: { x: 0, z: 0 },
      /** solids round the ring, the partner's own left out */
      around: world().solids.filter((o) => o !== solid && (o.k === 's' ? Math.hypot((o.ax + o.bx) / 2 - CX, (o.az + o.bz) / 2 - CZ) < 20 + Math.hypot(o.ax - o.bx, o.az - o.bz) / 2 : Math.hypot(o.x - CX, o.z - CZ) < 24)),
      motion: { speed: 0, grounded: true, vy: 0, yawRate: 0, t: 0 } as NpcMotion, bars: { hp: -1, stamina: -1, foe: -1, foeStamina: -1, charge: -1, dash: -1 },
    }
  }, [])

  // ---- input: only while a fight is on, so nothing outside one changes
  useEffect(() => {
    const canvas = gl.domElement
    const on = () => fight.phase === 'fight' && explore.mode !== 'free'
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return
      if (e.code === 'KeyE' && fight.near && fight.phase === 'none' && explore.mode !== 'free') return choose()
      if (e.code === 'Escape' && fight.phase === 'choose') return set({ phase: 'none' })
      if (!on()) return
      if (ATTACKS[e.code]) (fight.want = ATTACKS[e.code]), (fight.hold = e.code === 'KeyJ')
      else if (e.code === 'KeyL') fight.block = true
      else if (e.code === 'KeyQ') fight.dodge = true
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyL') fight.block = false
      if (e.code === 'KeyJ') fight.hold = false
    }
    const mouse = (e: MouseEvent) => {
      // the click that takes hold of the mouse is not an attack
      if (!on() || document.pointerLockElement !== canvas) return
      if (e.button === 0) (fight.want = 'light'), (fight.hold = true)
      else if (e.button === 2) fight.block = true
    }
    const release = (e: MouseEvent) => {
      if (e.button === 2) fight.block = false
      if (e.button === 0) fight.hold = false
    }
    // focus lost: what was being gathered is let down, not thrown
    const drop = () => {
      fight.block = fight.hold = false
      if (fight.me?.state === 'charge') rest(fight.me)
    }
    const menu = (e: Event) => { if (fight.phase === 'fight') e.preventDefault() }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', drop)
    window.addEventListener('mousedown', mouse)
    window.addEventListener('mouseup', release)
    document.addEventListener('pointerlockchange', drop)
    canvas.addEventListener('contextmenu', menu)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', drop)
      window.removeEventListener('mousedown', mouse)
      window.removeEventListener('mouseup', release)
      document.removeEventListener('pointerlockchange', drop)
      canvas.removeEventListener('contextmenu', menu)
    }
  }, [gl])
  useEffect(() => { fight.fx = st.fx }, [st])
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { fight, spar: st }) }, [st])
  useEffect(() => () => {
    const s = world().solids
    s.splice(s.indexOf(st.solid), 1)
  }, [st])

  const begin = () => {
    const who = explore.character
    if (!isFighter(who)) return set({ phase: 'none' })
    const mind = MINDS[fight.mind]
    fight.me = makeFighter(who, fight.weapon)
    fight.foe = Object.assign(makeFighter(mind.style, mind.weapon), { x: st.x, y: st.y, z: st.z, yaw: st.yaw })
    fight.want = null
    fight.block = fight.dodge = fight.hold = false
    for (const q of st.cue) (q.serial = 0), (q.full = false), (q.state = 'ready')
    st.thought = think(mind)
    st.vx = st.vz = 0
    st.stage.arm(mind.weapon)
  }
  const end = () => {
    fight.me = fight.foe = st.thought = null
    if (fight.phase !== 'none') set({ phase: 'none' })
  }

  const settle = (a: Fighter, b: Fighter) => {
    if (!striking(a) || a.struck || !reaches(a, b)) return
    if (between(a.x, a.y + 1.2, a.z, b.x, b.y + 1.2, b.z)) return
    const { move, heavy, charge } = a, o = strike(a, b), mine = a === fight.me, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1
    const at = o === 'hit' || o === 'heavy' || o === 'down' ? Math.max(0.2, d - 0.22) : d * 0.55
    st.fx.impact(o, a, b, a.x + (dx / d) * at, b.y + 1.2, a.z + (dz / d) * at, dx / d, dz / d, move, heavy, charge)
    struck(o, a, b, 1, heavy, charge)
    if (WORD[o] && (o !== 'evade' || !mine)) hud.word(WORD[o]!)
    if (!mine && (o === 'hit' || o === 'heavy' || o === 'break' || o === 'down')) hud.hurt()
    if (o === 'down') {
      st.over = 0
      set({ phase: 'over', won: mine })
    }
  }

  /** the opponent's feet: the same solids, edges and heights as the player's, and never out of the ring or into the other */
  const walk = (f: Fighter, me: Fighter, dt: number) => {
    const h = st.thought!, k = 1 - Math.exp(-9 * dt), v = WALK * pace(f), p = st.p
    st.vx += (h.mx * v - st.vx) * k
    st.vz += (h.mz * v - st.vz) * k
    const gx = (st.vx + f.vx) * dt, gz = (st.vz + f.vz) * dt, n = Math.max(1, Math.ceil(Math.hypot(gx, gz) / 0.1))
    for (let i = 0; i < n; i++) {
      p.x = f.x + gx / n
      p.z = f.z + gz / n
      let dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz)
      if (d < 0.8 && d > 1e-4) (p.x = me.x + (dx / d) * 0.8), (p.z = me.z + (dz / d) * 0.8)
      dx = p.x - CX, dz = p.z - CZ, d = Math.hypot(dx, dz)
      if (d > RING) (p.x = CX + (dx / d) * RING), (p.z = CZ + (dz / d) * RING)
      pushOut(p, f.y + 0.05, CHAR_H - 0.05, BODY, st.around)
      const g = surfaceAt(p.x, p.z, f.y + 0.5)
      if (g.h < f.y - 0.62) break
      f.x = p.x
      f.z = p.z
      f.y = g.h
    }
    if (f.state !== 'down' && f.freeze <= 0) f.yaw += turn(f.yaw, Math.atan2(me.x - f.x, me.z - f.z)) * (1 - Math.exp(-(f.state !== 'attack' ? 9 : f.t < f.wind * 0.8 ? 6 : 0) * dt))
  }

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05), here = Math.hypot(player.pos.x - st.x, player.pos.z - st.z), level = Math.abs(player.pos.y - st.y) < 2
    const near = level && here < NEAR && explore.mode !== 'free'
    if (near !== fight.near) set({ near })
    if (fight.phase === 'choose' && !near) set({ phase: 'none' })
    if (fight.phase === 'fight' && !fight.me) begin()
    // walked off, fell, travelled away: the fight is over without a winner
    if (fight.me && (Math.abs(player.pos.y - st.y) > 4 || Math.hypot(player.pos.x - CX, player.pos.z - CZ) > LEAVE)) end()
    if (fight.phase === 'over' && (st.over += dt) > 4.2) end()

    const { me, foe } = fight
    const ox = st.x, oz = st.z
    let d = 0
    // looking around from the free camera holds the fight where it is
    if (me && foe && st.thought && explore.mode !== 'free') {
      me.x = player.pos.x
      me.y = player.pos.y
      me.z = player.pos.z
      me.yaw = player.yaw
      head(me, fight.wx, fight.wz)
      head(foe, st.thought.mx, st.thought.mz)
      if (fight.want) press(me, fight.want, fight.hold)
      if (!fight.hold) letGo(me)
      if (fight.dodge) dodge(me, fight.wx, fight.wz)
      fight.want = null
      fight.dodge = false
      guard(me, fight.block && fight.phase === 'fight')
      decide(st.thought, foe, me, dt)
      tick(me, dt)
      tick(foe, dt)
      if (fight.phase === 'fight') settle(me, foe)
      if (fight.phase === 'fight') settle(foe, me)
      walk(foe, me, dt)
      st.x = st.solid.k === 'c' ? (st.solid.x = foe.x) : foe.x
      st.z = st.solid.k === 'c' ? (st.solid.z = foe.z) : foe.z
      st.y = foe.y
      st.yaw = foe.yaw
    } else if (near) st.yaw += turn(st.yaw, Math.atan2(player.pos.x - st.x, player.pos.z - st.z)) * (1 - Math.exp(-4 * dt))
    else if (!me && (d = Math.hypot(HX - st.x, HZ - st.z)) > 0.05) {
      // back to the middle of the ring, on foot (it is open and level)
      const go = Math.min(1, (1.5 * dt) / d)
      st.x += (HX - st.x) * go
      st.z += (HZ - st.z) * go
      st.yaw += turn(st.yaw, d < 0.3 ? HOME : Math.atan2(HX - st.x, HZ - st.z)) * (1 - Math.exp(-6 * dt))
      if (st.solid.k === 'c') (st.solid.x = st.x), (st.solid.z = st.z)
    }
    if (me && foe) paint(me, foe)

    // ---- the partner is only animated for somebody close enough to see it
    const r = st.rig, d2 = camera.position.distanceToSquared(r.root.position)
    if (!(r.root.visible = d2 < 75 * 75)) return
    setNpcDetail(r, !!me || d2 < 14 * 14)
    if (d2 > 34 * 34 && !me) return
    r.root.position.set(st.x, st.y, st.z)
    r.root.rotation.y = st.yaw
    const vx = (st.x - ox) / Math.max(dt, 1e-4), vz = (st.z - oz) / Math.max(dt, 1e-4), s = Math.sin(st.yaw), c = Math.cos(st.yaw)
    st.motion.speed = Math.min(3, Math.hypot(vx, vz))
    st.motion.t = clock.elapsedTime
    animateNpcMotion(r, st.motion, dt)
    st.stage.apply(foe, vx * c - vz * s, vx * s + vz * c, false, clock.elapsedTime, dt)
  }, 0.4)

  /** once both bodies are posed: ribbons, gathered energy and sounds, by the same rule for either side */
  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05), held = explore.mode === 'free'
    for (let i = 0; i < 2; i++) {
      const f = i ? fight.foe : fight.me, stage = i ? st.stage : fight.stage, q = st.cue[i], { lo, hi, fx } = st
      hum(i, held ? null : f)
      if (!f || !stage || held) {
        if (f) for (const k of [0, 1]) fx.swing(i * 2 + k, f, lo, hi, 0)
        continue
      }
      const cutting = f.state === 'attack' && f.t > cutFrom(f) && f.t < cutTo(f) + f.hit * 0.25
      for (const k of [1, 0]) {
        const own = stage.span(k, f, lo, hi)
        if (f.freeze <= 0 || !cutting) fx.swing(i * 2 + k, f, lo, hi, own && cutting ? (f.heavy ? 0.88 + 0.45 * f.charge : 0.6) : 0)
        // energy sits in what will strike: the chain's weight, both blades, or the one weapon
        if (f.state === 'charge' && own) fx.gather(f, lo, hi, clock.elapsedTime, dt)
        if (own && f.state === 'charge' && f.charge >= 1 && !q.full) {
          q.full = true
          fx.full(f, hi.x, hi.y, hi.z)
          brim(f, 1)
        }
        // an edge dragged over stone, until it leaves the ground
        if (own && f.move?.drag && hi.y - f.y < 0.75 && (f.state === 'charge' ? f.charge > 0.3 : f.state === 'attack' && f.t < f.wind)) fx.scrape(hi.x, f.y + 0.04, hi.z, f.yaw)
        if (own && cutting && q.serial !== f.serial) {
          q.serial = f.serial
          swish(f, 1)
          if (f.charge > 0.2) fx.letGo(f, hi.x, hi.y, hi.z)
          if (f.heavy && f.move?.wave) fx.wave(f, f.move.wave)
          if (f.move?.dust) fx.dust(f.x, f.y, f.z, 0.7 + 0.6 * f.charge)
        }
      }
      if (f.state === 'attack' && (f.move?.slam || f.move?.crack) && f.t > f.wind + f.hit && f.t - dt <= f.wind + f.hit) {
        fx.crack(f, !!f.move.crack)
        fx.kick = Math.max(fx.kick, f.heavy ? 0.4 : 0.15)
      }
      if (f.state !== 'charge') q.full = false
      if (f.state === 'dodge' && q.state !== 'dodge') slip(1)
      q.state = f.state
      if (f.state === 'parried' || f.state === 'broken') fx.reel(f, clock.elapsedTime)
    }
    fight.kick = Math.max(fight.kick, Math.min(1, st.fx.kick))
    st.fx.kick = 0
    st.fx.update(dt, camera)
  }, 0.6)
  useEffect(() => () => (hum(0, null), hum(1, null)), [])

  const bar = (k: keyof typeof st.bars, v: number) => {
    const el = hud.bars[k]
    if (!el || Math.abs(v - st.bars[k]) <= 0.2) return
    const was = st.bars[k], box = el.parentElement!
    st.bars[k] = v
    // the same share for the fill and for the paler one behind that catches up with it
    box.style.setProperty('--v', String(v / 100))
    box.toggleAttribute('data-low', k !== 'charge' && k !== 'dash' && v < 28)
    // a glint as it comes back to full
    if (v >= 99.9 && was > 0 && was < 99) box.animate([{ filter: 'brightness(2.1)' }, { filter: 'none' }], { duration: 480, easing: 'ease-out' })
    if ((k === 'hp' || k === 'foe') && was - v > 1 && was > 0) box.animate([{ translate: '0 0' }, { translate: `${Math.min(7, 2 + (was - v) * 0.3)}px 0` }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 200 })
  }
  const paint = (me: Fighter, foe: Fighter) => {
    bar('hp', me.hp)
    bar('stamina', me.stamina)
    bar('foe', foe.hp)
    bar('foeStamina', foe.stamina)
    bar('charge', me.state === 'charge' ? me.charge * 100 : 0)
    bar('dash', fight.dash * 100)
    hud.bars.charge?.parentElement!.toggleAttribute('data-full', me.state === 'charge' && me.charge >= 1)
  }
  return <primitive object={st.group} />
}
