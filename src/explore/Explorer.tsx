// Explore Mode: character controller + camera mode manager (first / third person / free).
// Everything runs in the render loop on refs; React only hears about mode and pointer-lock changes.
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { CameraControls } from '@react-three/drei'
import * as THREE from 'three'
import { animateSamurai, buildSamurai, RUN, updateSamuraiLook, WALK, type SamuraiRig } from './samurai'
import { NPC_PLACEMENTS } from './Inhabitants'
import {
  animateNpcMotion,
  buildCaretaker,
  buildMountainKeeper,
  buildMusician,
  buildOldMaster,
  buildPlayfulWanderer,
  buildResident,
  buildRogueNinja,
  isolateNpcMaterials,
  setNpcHidden,
  updateNpcRim,
  type NpcRig,
} from './npcs'
import { LEVELS, TRAVEL, WORLD_BOUNDS } from '../scene/world'
import { CHAR_H, cameraRay, nearEdge, pushOut, SPAWN, surfaceAt, world, type Ground, type Solid } from './collision'
import { DashFx } from './dash'
import { gaitOf, Motion } from './motion'
import { footfall } from '../combat/sound'
import { walker } from '../lib/wind'
import { open, pace, release } from '../combat/fighter'
import { Stage } from '../combat/pose'
import { fight } from '../combat/store'
import { cycleCharacter, cycleMode, explore, player, setLocked, type CamMode, type CharacterId } from './store'
/** the visitor asked for less movement */
const CALM = matchMedia('(prefers-reduced-motion: reduce)')

const NPC_BUILDERS: Record<Exclude<CharacterId, 'samurai'>, () => NpcRig> = {
  oldMaster: buildOldMaster,
  rogueNinja: buildRogueNinja,
  resident: buildResident,
  playfulWanderer: buildPlayfulWanderer,
  mountainKeeper: buildMountainKeeper,
  caretaker: buildCaretaker,
  musician: buildMusician,
}

const WOOD = new Set(['planks', 'bridge', 'house'])
const GRAVITY = 19
const JUMP_V = 6.4
// Z: the air dash — metres, seconds, how far the feet leave the ground, and the wait before the next one
const DASH = 6
const DASH_TIME = 0.22
const DASH_LIFT = 0.42
const DASH_REST = 0.7
/** share of the way covered after a share u of the time: there almost at once, then easing out */
const dashWay = (u: number) => 1 - (1 - u) ** 2.4
const STEP_UP = 0.5
const STEP_DOWN = 0.62
const SENS = 0.001
const FOV: Record<CamMode, number> = { free: 42, third: 50, first: 66 }
/** straight up; and in third person the camera itself never sinks lower behind the character than this, it only tilts on */
const ZENITH = Math.PI / 2 - 0.001, ORBIT_LOW = -0.45
const PITCH: Record<'third' | 'first', [number, number]> = { third: [-ZENITH, 1.25], first: [-ZENITH, 1.35] }
const FREE_SPEED = 14
const FREE_BOOST = 32
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE'])

/** ways round something that refuses a step; a dash bends less */
const SLIDE = [0.6, -0.6, 1.2, -1.2], DASH_SLIDE = [0.4, -0.4]
const euler = new THREE.Euler(0, 0, 0, 'YXZ')
const lookQuat = (yaw: number, pitch: number, out: THREE.Quaternion) => out.setFromEuler(euler.set(-pitch, yaw + Math.PI, 0))
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export function Explorer({ controls }: { controls: RefObject<CameraControls | null> }) {
  const { camera, gl } = useThree()
  const hostRef = useRef<THREE.Group>(null)
  const rigs = useMemo(() => {
    const samurai = buildSamurai()
    return {
      samurai,
      npcs: new Map<Exclude<CharacterId, 'samurai'>, NpcRig>(),
      activeId: 'samurai' as CharacterId,
      active: samurai as SamuraiRig | NpcRig,
    }
  }, [])
  const getRig = (id: CharacterId): SamuraiRig | NpcRig => {
    if (id === 'samurai') return rigs.samurai
    let nr = rigs.npcs.get(id)
    if (!nr) {
      nr = isolateNpcMaterials(NPC_BUILDERS[id]())
      rigs.npcs.set(id, nr)
    }
    return nr
  }
  const st = useMemo(() => {
    const g = surfaceAt(SPAWN.x, SPAWN.z, 50)
    return {
      x: SPAWN.x, z: SPAWN.z, y: g.h, renderY: g.h, vx: 0, vz: 0, vy: 0, grounded: true, ground: g as Ground,
      yaw: SPAWN.yaw, camYaw: SPAWN.yaw, pitch: 0.3, zoom: 4.6, zoomS: 4.6, camDist: 4.6, pivot: new THREE.Vector3(SPAWN.x, g.h + 1.5, SPAWN.z),
      mode: 'free' as CamMode, trans: 1, transDur: 0.9, from: { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 42 },
      keys: new Set<string>(), lookX: 0, lookY: 0, dragging: false, jumpAt: -9, airT: 0, airJump: false,
      /** the air dash: when Z was pressed, share of its time gone (-1 = none), its heading, the wait left, one per jump, the solids along its way */
      dashAt: -9, dash: -1, dashX: 0, dashZ: 1, dashRest: 0, dashAir: true, dashNear: [] as Solid[], dashHalf: false, dashFrom: { x: 0, z: 0 },
      /** how much of its pose, its lift off the ground and its widened view show */
      dashPose: 0, hover: 0, kick: 0, up: new THREE.Vector3(),
      safe: { x: SPAWN.x, z: SPAWN.z, y: g.h }, safeAt: 0, veilAt: -1, veilTo: null as null | { x: number; z: number; y: number },
      prevYaw: SPAWN.yaw, speed: 0,
      /** in a fight: how the character is shown fighting, and when the player last looked round by hand */
      stage: null as Stage | null, lookAt: -9,
      /** weight and footwork; time left bent at the knees before a jump; the camera's share of a landing; how far a run widens the view */
      motion: new Motion(), wind: -1, dip: 0, rush: 0,
      // last pose the explore rig rendered — CameraControls rewrites the camera every frame even when disabled
      camPos: new THREE.Vector3(), camQuat: new THREE.Quaternion(),
      freeVel: new THREE.Vector3(), freePos: new THREE.Vector3(), freeTgt: new THREE.Vector3(), freeFwd: new THREE.Vector3(), freeRight: new THREE.Vector3(), freeWant: new THREE.Vector3(),
      tmpV: new THREE.Vector3(), tmpQ: new THREE.Quaternion(), p: { x: 0, z: 0 },
    }
  }, [])

  // ---------- input ----------
  useEffect(() => {
    const canvas = gl.domElement
    const typing = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return
      if (e.code === 'KeyV' && !e.repeat) return cycleMode()
      if (e.code === 'KeyC' && !e.repeat) return fight.me ? undefined : cycleCharacter()
      if (GAME_KEYS.has(e.code)) e.preventDefault()
      if (explore.mode !== 'free') {
        if (e.code === 'Space' && !e.repeat) st.jumpAt = performance.now() / 1000
        if (e.code === 'KeyZ' && !e.repeat && !e.ctrlKey && !e.metaKey) st.dashAt = performance.now() / 1000
        // ponytail: R does nothing during a fight; the special abilities to come will have it there
        if (e.code === 'KeyR' && !e.repeat && !fight.me) explore.req.respawn = true
      }
      st.keys.add(e.code)
    }
    const up = (e: KeyboardEvent) => st.keys.delete(e.code)
    const clear = () => st.keys.clear()
    const pdown = (e: PointerEvent) => {
      if (explore.mode === 'free' || e.button !== 0) return
      st.dragging = true
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {})
    }
    const pup = () => (st.dragging = false)
    const move = (e: MouseEvent) => {
      if (explore.mode === 'free') return
      if (document.pointerLockElement === canvas || st.dragging) {
        st.lookX += THREE.MathUtils.clamp(e.movementX, -120, 120)
        st.lookY += THREE.MathUtils.clamp(e.movementY, -120, 120)
      }
    }
    const lock = () => setLocked(document.pointerLockElement === canvas)
    const wheel = (e: WheelEvent) => {
      if (explore.mode !== 'third') return
      e.preventDefault()
      st.zoom = THREE.MathUtils.clamp(st.zoom + e.deltaY * 0.004, 1.6, 9)
    }
    // a trackpad pinch arrives as ctrl + wheel, which CameraControls would turn into a lens zoom that outlives the mode:
    // pass it on as a plain wheel, so pinching moves the camera like scrolling does
    const pinch = (e: WheelEvent) => {
      if (!e.ctrlKey || e.target !== canvas) return
      e.preventDefault()
      e.stopImmediatePropagation()
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: THREE.MathUtils.clamp(e.deltaY * 6, -120, 120), clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true }))
    }
    window.addEventListener('wheel', pinch, { passive: false, capture: true })
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    canvas.addEventListener('pointerdown', pdown)
    window.addEventListener('pointerup', pup)
    document.addEventListener('mousemove', move)
    document.addEventListener('pointerlockchange', lock)
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      canvas.removeEventListener('pointerdown', pdown)
      window.removeEventListener('pointerup', pup)
      document.removeEventListener('mousemove', move)
      document.removeEventListener('pointerlockchange', lock)
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('wheel', pinch, { capture: true })
    }
  }, [gl, st])

  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { explorer: st, explore, player })
  }, [st])

  // ---------- mode changes ----------
  const switchMode = (to: CamMode) => {
    const from = st.mode
    st.mode = to
    const cam = camera as THREE.PerspectiveCamera
    const cc = controls.current
    // where the viewer actually is right now
    const curPos = from === 'free' ? cam.position.clone() : st.camPos.clone()
    const curQuat = from === 'free' ? cam.quaternion.clone() : st.camQuat.clone()
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(curQuat)
    if (to === 'free') {
      if (document.pointerLockElement) document.exitPointerLock()
      st.keys.clear()
      st.freeVel.set(0, 0, 0)
      cam.near = 0.3
      cam.updateProjectionMatrix()
      if (!cc) return
      // hand the current view to the orbit controls, then ease back into their limits (no jump)
      const target = from === 'third' ? st.pivot.clone() : curPos.clone().addScaledVector(fwd, 3)
      cc.enabled = true
      cc.setLookAt(curPos.x, curPos.y, curPos.z, target.x, target.y, target.z, false)
      cam.position.copy(curPos)
      cam.quaternion.copy(curQuat)
      cc.dollyTo(Math.max(9, curPos.distanceTo(target)), true)
      cc.rotatePolarTo(cc.polarAngle, true)
      return
    }
    if (from === 'free') {
      if (cc) cc.enabled = false
      // keep looking the way the free camera looked; the rig swings in behind the explorer
      st.camYaw = Math.atan2(fwd.x, fwd.z)
      st.pitch = THREE.MathUtils.clamp(Math.asin(-fwd.y), 0.05, 0.6)
      st.pivot.set(st.x, st.renderY + 1.5, st.z)
      st.camDist = st.zoomS = st.zoom
    }
    if (to === 'first') st.pitch = THREE.MathUtils.clamp(st.pitch, 0, 0.35)
    st.kick = 0
    st.trans = 0
    // long glides (from the far orbit view) get a little more time
    st.transDur = THREE.MathUtils.clamp(0.7 + curPos.distanceTo(st.pivot) / 35, 0.9, 1.8)
    st.from.pos.copy(curPos)
    st.from.quat.copy(curQuat)
    st.from.fov = cam.fov
    cam.near = 0.1
    cam.updateProjectionMatrix()
  }

  // ---------- air dash ----------
  const fx = useMemo(() => new DashFx(), [])
  /** which way the ground faces, for the marks left on it */
  const groundUp = (x: number, z: number, y: number) => {
    const at = (dx: number, dz: number) => { const h = surfaceAt(x + dx, z + dz, y + 0.5).h; return Math.abs(h - y) < 0.5 ? h : y }
    return st.up.set(at(-0.4, 0) - at(0.4, 0), 0.8, at(0, -0.4) - at(0, 0.4)).normalize()
  }
  const startDash = (wx: number, wz: number, wl: number) => {
    // the way the keys point, or straight ahead when standing
    st.dashX = wl > 0 ? wx / wl : Math.sin(st.yaw)
    st.dashZ = wl > 0 ? wz / wl : Math.cos(st.yaw)
    st.dash = 0
    st.dashAt = -9
    st.dashHalf = false
    st.dashAir = st.grounded
    st.dashFrom.x = st.x
    st.dashFrom.z = st.z
    const reach = DASH + 1.5
    st.dashNear = world().solids.filter((o) => (o.k === 's' ? Math.min(o.ax, o.bx) - st.x < reach && st.x - Math.max(o.ax, o.bx) < reach && Math.min(o.az, o.bz) - st.z < reach && st.z - Math.max(o.az, o.bz) < reach
      : Math.hypot(o.x - st.x, o.z - st.z) < reach + (o.k === 'b' ? Math.hypot(o.hw, o.hd) : o.r)))
    if (st.mode === 'third') {
      if (st.camDist > 1.8) fx.ghost(rigs.active, 0) // left standing as it was
      st.yaw = st.prevYaw = Math.atan2(st.dashX, st.dashZ)
    }
    fx.start(st.x, st.renderY, st.z)
    if (st.grounded) fx.ring(0, st.x, st.y, st.z, groundUp(st.x, st.z, st.y))
  }
  const endDash = (vx: number, vz: number) => {
    st.dash = -1
    st.dashRest = DASH_REST
    st.vx = vx
    st.vz = vz
    fx.stop(Math.hypot(st.x - st.dashFrom.x, st.z - st.dashFrom.z) < 0.9)
    if (!st.grounded) return
    rigs.active.land = Math.max(rigs.active.land, 0.3)
    fx.ring(1, st.x, st.y, st.z, groundUp(st.x, st.z, st.y))
  }

  const respawnTo = (x: number, z: number, y: number, now: number) => {
    if (st.veilAt >= 0) return
    st.veilAt = now
    st.veilTo = { x, z, y }
    document.body.classList.add('veil-on')
  }

  // ---------- per frame ----------
  // CameraControls (-1) has just put the parked free camera back; undo that before anything reads the camera
  // for shadows, detail levels or rain
  useFrame(() => {
    if (st.mode === 'free') return
    camera.position.copy(st.camPos)
    camera.quaternion.copy(st.camQuat)
    camera.updateMatrixWorld()
  }, -0.5)

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05), t = clock.elapsedTime
    const k = (rate: number) => 1 - Math.exp(-rate * dt)
    const cam = camera as THREE.PerspectiveCamera
    if (explore.mode !== st.mode) switchMode(explore.mode)
    const exploring = st.mode !== 'free'

    // fall recovery / respawn: veil fades in (CSS), teleport under cover, veil lifts
    const homeOf = (id: CharacterId) => {
      if (id === 'samurai') return { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw, y: surfaceAt(SPAWN.x, SPAWN.z, 50).h }
      const p = NPC_PLACEMENTS.find((n) => n.id === id)!
      const y = p.y !== undefined ? p.y : surfaceAt(p.x, p.z, p.yMax ?? 10).h
      return { x: p.x, z: p.z, yaw: p.yaw, y: Number.isFinite(y) ? y : 0 }
    }
    if (st.dash >= 0 && (explore.req.goHome || explore.req.travel >= 0 || explore.req.respawn)) endDash(0, 0)
    if (explore.req.goHome) {
      explore.req.goHome = false
      const h = homeOf(explore.character)
      Object.assign(st, { x: h.x, z: h.z, y: h.y, renderY: h.y, vx: 0, vz: 0, vy: 0, grounded: true, ground: surfaceAt(h.x, h.z, h.y + 0.6), yaw: h.yaw, prevYaw: h.yaw, camYaw: h.yaw, airT: 0 })
      st.safe.x = h.x
      st.safe.z = h.z
      st.safe.y = h.y
      st.pivot.set(h.x, h.y + 1.5, h.z)
      st.camDist = Math.min(st.camDist, 4.6)
      st.trans = 1
    }
    if (explore.req.travel >= 0) {
      const s = TRAVEL[explore.req.travel], y = surfaceAt(s.x, s.z, 50).h
      explore.req.travel = -1
      Object.assign(st, { x: s.x, z: s.z, y, renderY: y, vx: 0, vz: 0, vy: 0, grounded: true, ground: surfaceAt(s.x, s.z, y + 0.6), yaw: s.yaw, prevYaw: s.yaw, camYaw: s.yaw, airT: 0 })
      st.safe.x = s.x
      st.safe.z = s.z
      st.safe.y = y
      st.pivot.set(s.x, y + 1.5, s.z)
      st.camDist = Math.min(st.camDist, 4.6)
      st.trans = 1
    }
    if (explore.req.respawn) {
      explore.req.respawn = false
      const h = homeOf(explore.character)
      respawnTo(h.x, h.z, h.y, t)
    }
    if (st.veilAt >= 0 && st.veilTo && t - st.veilAt > 0.5) {
      const g = surfaceAt(st.veilTo.x, st.veilTo.z, st.veilTo.y + 0.6)
      Object.assign(st, { x: st.veilTo.x, z: st.veilTo.z, y: g.h, renderY: g.h, vx: 0, vz: 0, vy: 0, grounded: true, ground: g, airT: 0, veilTo: null })
      st.pivot.set(st.x, g.h + 1.5, st.z)
      st.camDist = Math.min(st.camDist, 2)
      st.trans = 1
    }
    if (st.veilAt >= 0 && t - st.veilAt > 0.75) {
      st.veilAt = -1
      document.body.classList.remove('veil-on')
    }

    // ---- look & zoom
    const me = fight.me, foe = fight.foe
    if (exploring) {
      st.camYaw -= st.lookX * SENS
      if (st.lookX || st.lookY) st.lookAt = t
      // while the mouse rests, the third-person camera keeps the opponent in the picture, a little to one side
      if (me && foe && st.mode === 'third' && t - st.lookAt > 0.6 && Math.hypot(foe.x - st.x, foe.z - st.z) > 0.9) {
        const off = angDiff(st.camYaw, Math.atan2(foe.x - st.x, foe.z - st.z))
        st.camYaw += (off - (off < 0 ? -0.3 : 0.3)) * k(2.6)
      }
      const [p0, p1] = PITCH[st.mode as 'third' | 'first']
      st.pitch = THREE.MathUtils.clamp(st.pitch + st.lookY * SENS, p0, p1)
      if (explore.req.zoom) st.zoom = THREE.MathUtils.clamp(st.zoom + explore.req.zoom, 1.6, 9)
      if (explore.req.resetCam) {
        st.camYaw = st.yaw
        st.pitch = 0.3
        st.zoom = 4.6
      }
    }
    st.lookX = st.lookY = 0
    explore.req.zoom = 0
    explore.req.resetCam = false

    // ---- desired velocity (camera-relative), smooth acceleration; little control in the air
    const K = st.keys, input = exploring && st.veilAt < 0
    const fwd = input ? +(K.has('KeyW') || K.has('ArrowUp')) - +(K.has('KeyS') || K.has('ArrowDown')) : 0
    const side = input ? +(K.has('KeyD') || K.has('ArrowRight')) - +(K.has('KeyA') || K.has('ArrowLeft')) : 0
    const running = K.has('ShiftLeft') || K.has('ShiftRight')
    const sy = Math.sin(st.camYaw), cy = Math.cos(st.camYaw)
    let wx = sy * fwd - cy * side, wz = cy * fwd + sy * side
    const wl = Math.hypot(wx, wz)
    st.dashRest -= dt
    const able = !me || me.state === 'ready' || me.state === 'guard'
    fight.wx = wx
    fight.wz = wz
    if (st.dash >= 0 && !input) endDash(0, 0) // carried off to somewhere else, or into the free camera
    if (st.dash < 0 && input && able && st.dashRest <= 0 && (st.grounded || st.dashAir) && performance.now() / 1000 - st.dashAt < 0.12) {
      if (me) release(me)
      startDash(wx, wz, wl)
    }
    const dashing = st.dash >= 0, sprint = running && (!me || me.state === 'ready'), target = wl > 0 ? ((sprint ? RUN : WALK) * (me && !sprint ? pace(me) : 1)) / wl : 0
    wx *= target
    wz *= target
    const acc = st.grounded ? gaitOf(explore.character).grip * (wl > 0 ? 1 : 1.15) : 2.6
    st.vx += (wx - st.vx) * k(acc)
    st.vz += (wz - st.vz) * k(acc)

    // ---- horizontal move in small sub-steps: solids push, ledges and deep water refuse (when grounded)
    const ox = st.x, oz = st.z
    let goX = (st.vx + (me?.vx ?? 0)) * dt, goZ = (st.vz + (me?.vz ?? 0)) * dt, dashEnd = false
    if (dashing) {
      // the dash covers its share of the way whatever the frame rate, in the same small steps
      const u = Math.min(1, st.dash + dt / DASH_TIME), way = DASH * (dashWay(u) - dashWay(st.dash))
      goX = st.dashX * way
      goZ = st.dashZ * way
      st.vx = goX / dt
      st.vz = goZ / dt
      st.dash = u
      dashEnd = u >= 1
    }
    const dist = Math.hypot(goX, goZ)
    const steps = Math.max(1, Math.ceil(dist / 0.1))
    for (let i = 0; i < steps; i++) {
      const mx = goX / steps, mz = goZ / steps
      if (Math.abs(mx) + Math.abs(mz) < 1e-7) break
      if (!tryMove(mx, mz)) {
        // slide: try deflected directions, shortened by the cosine of the deflection
        let ok = false
        for (const a of dashing ? DASH_SLIDE : SLIDE) {
          const c = Math.cos(a), s = Math.sin(a)
          if (tryMove((mx * c - mz * s) * c, (mx * s + mz * c) * c)) {
            ok = true
            break
          }
        }
        if (!ok) {
          st.vx *= 0.5
          st.vz *= 0.5
          dashEnd = true // an edge or deep water: it stops there
          break
        }
      }
    }
    if (!st.grounded && dist < 1e-6) tryMove(0, 0) // coming straight down on a rail or a post: off to its side
    const gone = Math.hypot(st.x - ox, st.z - oz)
    st.speed = gone / Math.max(dt, 1e-4)
    if (dashing) {
      if (gone < dist * 0.25) dashEnd = true // against a wall
      // it flows on into the walk or run, or settles
      // (in mid-air or stopped short it keeps no drift that could carry it over an edge)
      if (dashEnd) {
        const glide = st.grounded && st.dash >= 1 ? 1.6 : 0
        wl > 0 ? endDash(wx, wz) : endDash(st.dashX * glide, st.dashZ * glide)
      }
    }
    const aloft = st.dash >= 0

    // ---- vertical: jump (buffered), gravity, landing
    const nowS = performance.now() / 1000
    if (!aloft && (st.grounded || st.airJump) && input && able && nowS - st.jumpAt < 0.15) {
      st.jumpAt = -9
      if (st.grounded) {
        st.wind = 0.065 // the knees bend first
        st.motion.gather()
      } else {
        st.airJump = false
        st.vy = JUMP_V
        st.motion.spring(true, explore.character)
      }
    }
    if (st.wind >= 0 && (st.wind -= dt) < 0 && !aloft && input && st.grounded) {
      st.airJump = true // one more is allowed before landing
      st.grounded = false
      st.vy = JUMP_V
      st.motion.spring(false, explore.character)
    }
    if (st.grounded) {
      const g = surfaceAt(st.x, st.z, st.y + STEP_UP)
      if (g.h < st.y - STEP_DOWN) st.grounded = false
      else (st.y = g.h), (st.ground = g)
      st.airT = 0
      if (st.grounded) st.airJump = st.dashAir = true
    }
    if (!st.grounded) {
      const prevY = st.y
      st.vy = aloft ? 0 : st.vy - GRAVITY * dt // a dash in mid-air flies level
      st.y += st.vy * dt
      st.airT += dt
      const g = surfaceAt(st.x, st.z, prevY + 0.05)
      if (st.vy <= 0 && st.y <= g.h) {
        rigs.active.land = Math.max(rigs.active.land, THREE.MathUtils.clamp(-st.vy / 13, 0.2, 1))
        st.motion.landed(-st.vy)
        touch(st.x, g.h, st.z, g.kind, Math.min(1.6, -st.vy / 6))
        st.y = g.h
        st.vy = 0
        st.grounded = true
        st.ground = g
      }
      // fell off the island: catch the explorer before the clouds do (Dragon Hail lies 27 m lower than the rest)
      if ((st.y < Math.min(-26, st.safe.y - 22) && g.h === -Infinity) || st.airT > 3.2) respawnTo(st.safe.x, st.safe.z, st.safe.y, t)
    }
    st.renderY = st.grounded ? st.renderY + (st.y - st.renderY) * k(22) : st.y
    st.hover = aloft && st.grounded ? DASH_LIFT * Math.sin(Math.PI * st.dash ** 0.7) : st.hover * Math.exp(-dt * 26)
    st.dashPose += ((aloft ? 1 : 0) - st.dashPose) * k(aloft ? 55 : 13)
    st.kick += ((aloft ? 1 : 0) - st.kick) * k(aloft ? 22 : 7)
    // remember a safe spot to return to
    if (st.grounded && !aloft && !st.ground.deep && t - st.safeAt > 0.3 && !(LEVELS.some((l) => l.name === st.ground.kind) && nearEdge(st.x, st.z, 0.9))) {
      st.safe.x = st.x
      st.safe.y = st.y
      st.safe.z = st.z
      st.safeAt = t
    }

    // ---- facing: movement direction in third person, view direction in first
    // in a fight the character squares up to the opponent instead, and an attack keeps the line it was aimed along
    const squared = !!me && !!foe && !sprint && !aloft && Math.hypot(foe.x - st.x, foe.z - st.z) < 7, set = me?.state === 'down' || (me?.state === 'attack' && me.t > me.wind * 0.8 && !open(me))
    const want = st.mode === 'first' ? st.camYaw : set ? st.yaw : squared ? Math.atan2(foe.x - st.x, foe.z - st.z) : st.speed > 0.25 ? Math.atan2(st.vx, st.vz) : st.yaw
    st.yaw += angDiff(st.yaw, want) * k(st.mode === 'first' || squared ? 16 : gaitOf(explore.character).turn)
    const yawRate = aloft ? 0 : angDiff(st.prevYaw, st.yaw) / Math.max(dt, 1e-4)
    st.prevYaw = st.yaw

    // ---- sync active playable character rig seamlessly (preserves position, facing & gait phase)
    if (rigs.activeId !== explore.character && hostRef.current) {
      const prev = rigs.active
      const next = getRig(explore.character)
      next.phase = prev.phase
      next.land = prev.land
      next.air = prev.air
      next.turn = prev.turn
      hostRef.current.remove(prev.root)
      hostRef.current.add(next.root)
      rigs.activeId = explore.character
      rigs.active = next
    }
    const activeRig = rigs.active
    fx.ready(activeRig)
    const isSamurai = rigs.activeId === 'samurai'

    // ---- character
    activeRig.root.position.set(st.x, st.renderY + st.hover, st.z)
    activeRig.root.rotation.y = st.yaw
    // no gait during a dash: the stride waits where it was
    const motion = { speed: aloft ? RUN * st.dashPose : Math.min(st.speed, RUN), grounded: st.grounded && !aloft, vy: aloft ? 0 : st.vy, yawRate, t, dash: st.dashPose }
    st.motion.before(activeRig)
    if (isSamurai) animateSamurai(activeRig as SamuraiRig, motion, dt)
    else animateNpcMotion(activeRig as NpcRig, motion, dt)
    st.motion.apply(activeRig, rigs.activeId, { x: st.x, y: st.renderY + st.hover, z: st.z, yaw: st.yaw, vx: (st.x - ox) / Math.max(dt, 1e-4), vz: (st.z - oz) / Math.max(dt, 1e-4), vy: aloft ? 0 : st.vy, grounded: st.grounded && !aloft, dash: st.dashPose, t, yawRate, ahead: angDiff(st.yaw, want) }, dt)
    const w = walker.value
    w.x = st.x
    w.y = st.y
    w.z = st.z
    w.w = st.mode === 'free' ? 0 : st.grounded ? 1 : 0.4
    if (me) {
      me.grounded = st.grounded && !aloft
      if (st.stage?.rig !== activeRig || !st.stage.busy) {
        st.stage = new Stage(activeRig)
        st.stage.arm(fight.weapon)
      }
    }
    if (st.stage) {
      const gx = (st.x - ox) / Math.max(dt, 1e-4), gz = (st.z - oz) / Math.max(dt, 1e-4), s = Math.sin(st.yaw), c = Math.cos(st.yaw)
      st.stage.apply(me, gx * c - gz * s, gx * s + gz * c, !st.grounded || aloft || (sprint && st.speed > 3.2), t, dt)
      if (!st.stage.busy) st.stage = null
    }
    fight.stage = st.stage
    fight.dash = 1 - Math.max(0, st.dashRest) / DASH_REST
    if (aloft && !st.dashHalf && dashWay(st.dash) > 0.45) {
      st.dashHalf = true
      if (st.mode === 'third' && st.camDist > 1.8) fx.ghost(activeRig, 1)
    }
    fx.update(dt, st.x, st.renderY + st.hover, st.z, st.dashX, st.dashZ, aloft, st.mode === 'first')
    Object.assign(player, { yaw: st.yaw, grounded: st.grounded, speed: Math.min(st.speed, RUN * 1.5), surface: st.ground.kind })
    player.pos.set(st.x, st.y, st.z)

    // ---- camera
    let hidden = false
    st.dip = st.motion.dip
    st.rush += (THREE.MathUtils.smoothstep(st.speed, 3.5, RUN) * (aloft ? 0 : 1) - st.rush) * k(3)
    if (exploring) {
      const desired = st.tmpV, q = st.tmpQ
      lookQuat(st.camYaw, st.pitch, q)
      if (st.mode === 'third') {
        st.pivot.x += (st.x - st.pivot.x) * k(14)
        st.pivot.z += (st.z - st.pivot.z) * k(14)
        st.pivot.y += (st.renderY + 1.5 - st.dip * 0.45 - st.pivot.y) * k(st.grounded ? 10 : 6)
        st.zoomS += (st.zoom - st.zoomS) * k(8)
        // a dash leaves the camera behind for a moment, but never past it or out of the picture
        const lx = st.pivot.x - st.x, lz = st.pivot.z - st.z, lag = Math.hypot(lx, lz), most = Math.max(0.5, st.zoomS * 0.5)
        if (lag > most) (st.pivot.x = st.x + (lx / lag) * most), (st.pivot.z = st.z + (lz / lag) * most)
        // pull in when something blocks the view, ease back out when it clears
        const op = Math.max(st.pitch, ORBIT_LOW), ox = Math.sin(st.camYaw) * Math.cos(op), oy = -Math.sin(op), oz = Math.cos(st.camYaw) * Math.cos(op)
        const free = cameraRay(st.pivot.x, st.pivot.y, st.pivot.z, -ox, -oy, -oz, st.zoomS)
        st.camDist += (free - st.camDist) * k(free < st.camDist ? 30 : 3.5)
        desired.set(st.pivot.x - ox * st.camDist, st.pivot.y - oy * st.camDist, st.pivot.z - oz * st.camDist)
        hidden = st.camDist < 0.65
      } else {
        // eye height with a light step bob and the landing dip
        const bob = Math.sin(rigs.active.phase * 2) * 0.022 * THREE.MathUtils.smoothstep(st.speed, 0.2, 2)
        desired.set(st.x + Math.sin(st.yaw) * 0.1, st.renderY + st.hover * 0.5 + 1.6 + bob - rigs.active.land * 0.2, st.z + Math.cos(st.yaw) * 0.1)
        hidden = true
      }
      if (st.trans < 1) {
        st.trans = Math.min(1, st.trans + dt / st.transDur)
        const e = THREE.MathUtils.smootherstep(st.trans, 0, 1)
        cam.position.lerpVectors(st.from.pos, desired, e)
        cam.quaternion.slerpQuaternions(st.from.quat, q, e)
        cam.fov = st.from.fov + (FOV[st.mode] - st.from.fov) * e
        cam.updateProjectionMatrix()
      } else {
        cam.position.copy(desired)
        cam.quaternion.copy(q)
        const fov = FOV[st.mode] + st.kick * (st.mode === 'first' ? 9 : 6) + st.rush * 2.5
        if (Math.abs(cam.fov - fov) > 0.01) {
          cam.fov = fov
          cam.updateProjectionMatrix()
        }
      }
      st.camPos.copy(cam.position)
      st.camQuat.copy(cam.quaternion)
      // a heavy blow is felt for an instant; undone before the next frame like every other camera offset
      if (fight.kick > 0.02) {
        if (!CALM.matches) {
          cam.position.y += Math.sin(t * 71) * 0.028 * fight.kick
          cam.rotateZ(Math.sin(t * 53) * 0.006 * fight.kick)
        }
        fight.kick *= Math.exp(-11 * dt)
      } else fight.kick = 0
    } else {
      if (Math.abs(cam.fov - FOV.free) > 0.01) {
        cam.fov += (FOV.free - cam.fov) * k(4)
        cam.updateProjectionMatrix()
      }
      // bird-flight free camera: WASD / Arrows fly in view dir, E/Space up, Q down, Shift boost
      const cc = controls.current
      if (cc) {
        cc.getPosition(st.freePos)
        cc.getTarget(st.freeTgt)
        const dist = st.freePos.distanceTo(st.freeTgt)
        const closeScale = THREE.MathUtils.clamp(dist / 14, 0.42, 1)
        const fIn = +(K.has('KeyW') || K.has('ArrowUp')) - +(K.has('KeyS') || K.has('ArrowDown'))
        const sIn = +(K.has('KeyD') || K.has('ArrowRight')) - +(K.has('KeyA') || K.has('ArrowLeft'))
        const uIn = +(K.has('KeyE') || K.has('Space')) - +K.has('KeyQ')
        const want = st.freeWant.set(0, 0, 0)
        if (fIn || sIn || uIn) {
          st.freeFwd.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize()
          st.freeRight.set(1, 0, 0).applyQuaternion(cam.quaternion).setY(0)
          if (st.freeRight.lengthSq() > 1e-6) st.freeRight.normalize()
          want.addScaledVector(st.freeFwd, fIn).addScaledVector(st.freeRight, sIn)
          want.y += uIn
          if (want.lengthSq() > 1e-6) want.normalize().multiplyScalar((running ? FREE_BOOST : FREE_SPEED) * closeScale)
        }
        st.freeVel.lerp(want, k(want.lengthSq() > 0 ? 9 : 7))
        if (st.freeVel.lengthSq() > 1e-4) {
          const dx = THREE.MathUtils.clamp(st.freeTgt.x + st.freeVel.x * dt, WORLD_BOUNDS.min[0], WORLD_BOUNDS.max[0]) - st.freeTgt.x
          const dy = THREE.MathUtils.clamp(st.freeTgt.y + st.freeVel.y * dt, WORLD_BOUNDS.min[1], WORLD_BOUNDS.max[1]) - st.freeTgt.y
          const dz = THREE.MathUtils.clamp(st.freeTgt.z + st.freeVel.z * dt, WORLD_BOUNDS.min[2], WORLD_BOUNDS.max[2]) - st.freeTgt.z
          cc.setLookAt(
            st.freePos.x + dx, st.freePos.y + dy, st.freePos.z + dz,
            st.freeTgt.x + dx, st.freeTgt.y + dy, st.freeTgt.z + dz,
            false,
          )
        }
      }
    }
    if (isSamurai) updateSamuraiLook(activeRig as SamuraiRig, hidden)
    else {
      updateNpcRim()
      setNpcHidden(activeRig as NpcRig, hidden)
    }
  }, 0.5)

  /** a foot, or both, meeting the ground: its sound, and dust where there is any and somebody near enough to see */
  function touch(x: number, y: number, z: number, kind: string, force: number) {
    if (st.mode === 'free') return
    footfall(kind, force)
    if (force > 0.45 && !st.ground.deep && !WOOD.has(kind)) fight.fx?.puff(x, y, z, force)
  }
  st.motion.onStep = (x, y, z, speed) => {
    if (speed > 0.8) touch(x, y, z, st.ground.kind, speed > 4 ? 0.55 : 0.25)
  }

  /** One collision-checked horizontal step. */
  function tryMove(mx: number, mz: number) {
    const p = st.p
    p.x = st.x + mx
    p.z = st.z + mz
    pushOut(p, st.y + 0.05, CHAR_H - 0.05, undefined, st.dash >= 0 ? st.dashNear : undefined)
    if (st.grounded) {
      const g = surfaceAt(p.x, p.z, st.y + STEP_UP)
      if (g.h === -Infinity || g.h < st.y - STEP_DOWN || (g.deep && !st.ground.deep)) return false
      st.y = g.h
      st.ground = g
    } else if (st.dash >= 0) {
      // in mid-air: not into rising ground, nor out over the clouds, a cliff or deep water; touching down is fine
      const g = surfaceAt(p.x, p.z, st.y + CHAR_H)
      if (g.h > st.y + STEP_UP || ((g.h < st.y - 4 || g.deep) && surfaceAt(st.x, st.z, st.y + STEP_UP).h >= st.y - 4)) return false
      if (g.h >= st.y) {
        st.y = g.h
        st.ground = g
        st.grounded = true
      }
    }
    st.x = p.x
    st.z = p.z
    return true
  }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    host.add(rigs.active.root, fx.group)
    return () => {
      host.remove(rigs.active.root, fx.group)
    }
  }, [rigs, fx])

  return <group ref={hostRef} />
}
