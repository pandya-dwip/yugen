// What a fight looks like beyond the bodies: ribbons behind the weapons, sparks, flashes, rings and gathered energy.
// One pool for both sides, so the player's blows and the opponent's are drawn by the same code from the same LOOKS.
// Force itself is drawn by shapes.ts. All of it is made once, hidden when nothing shows; nothing is allocated while fighting and there are no lights.
import * as THREE from 'three'
import { LOOKS } from './arsenal'
import type { Move } from './data'
import type { Fighter, Outcome } from './fighter'
import { along, facing, Shapes } from './shapes'

const SPARKS = 110, FLASHES = 56, RIBBONS = 4, COLS = 72, SUB = 5
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color()
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1)
const R = Math.random

/** a soft core with a four-pointed star */
function star() {
  const k = document.createElement('canvas')
  k.width = k.height = 64
  const g = k.getContext('2d')!, im = g.createImageData(64, 64)
  for (let i = 0; i < 4096; i++) {
    const x = Math.abs((i % 64) - 31.5) / 32, y = Math.abs((i >> 6) - 31.5) / 32, r = Math.hypot(x, y)
    const l = Math.max(0, 1 - r) ** 3 * 0.75 + Math.max(0, 1 - x) ** 2 * Math.exp(-y * 26) + Math.max(0, 1 - y) ** 2 * Math.exp(-x * 26)
    im.data.set([255, 255, 255, 255 * Math.min(1, l * Math.max(0, 1 - r * r))], i * 4)
  }
  g.putImageData(im, 0, 0)
  return new THREE.CanvasTexture(k)
}
const pool = (g: THREE.BufferGeometry, mat: THREE.MeshBasicMaterialParameters, n: number) => {
  const o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, ...mat }), n)
  o.frustumCulled = false
  o.setColorAt(0, c.set('#fff')) // the colour buffer exists before the shader is compiled
  for (let i = 0; i < n; i++) o.setMatrixAt(i, m.makeScale(0, 0, 0))
  o.visible = false
  o.renderOrder = 5
  return o
}

/** the tilt of the plane a blow travels in, seen from behind it: 0 level, π/2 upright */
const lie = (move: Move | null) => (move ? Math.atan2(move.to.r[1] + move.to.d[1] - move.from.r[1] - move.from.d[1], move.to.r[0] + move.to.d[0] - move.from.r[0] - move.from.d[0]) : 0)

export class Effects {
  group = new THREE.Group()
  /** camera shake asked for since it was last read */
  kick = 0
  private sparks = pool(new THREE.BoxGeometry(0.014, 1, 0.014), { blending: THREE.AdditiveBlending }, SPARKS)
  private flashes = pool(new THREE.PlaneGeometry(1, 1), { blending: THREE.AdditiveBlending, map: star(), depthTest: false }, FLASHES)
  private shapes = new Shapes()
  // sparks: position, velocity, [life, seconds, size, gravity, drag]
  private sp = new Float32Array(SPARKS * 3)
  private sv = new Float32Array(SPARKS * 3)
  private sl = new Float32Array(SPARKS * 5)
  private sn = 0
  // flashes: x y z life seconds size stretch roll · colour
  private f = new Float32Array(FLASHES * 8)
  private fc = new Float32Array(FLASHES * 3)
  private fn = 0
  // ribbons: base, tip, age, strength per column; column 0 is the newest
  private ribbon: THREE.Mesh
  private col = new Float32Array(RIBBONS * COLS * 8)
  private n = new Int32Array(RIBBONS)
  private on = new Uint8Array(RIBBONS)
  private life = new Float32Array(RIBBONS).fill(0.15)
  private tint = Array.from({ length: RIBBONS }, () => new THREE.Color())

  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = []
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBONS * COLS * 6), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RIBBONS * COLS * 8), 4).setUsage(THREE.DynamicDrawUsage))
    for (let k = 0; k < RIBBONS; k++) for (let i = 0; i < COLS - 1; i++) {
      const o = (k * COLS + i) * 2
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
    }
    g.setIndex(idx)
    this.ribbon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }))
    this.ribbon.frustumCulled = false
    this.ribbon.visible = false
    this.ribbon.renderOrder = 4
    this.group.add(this.ribbon, this.sparks, this.flashes, ...this.shapes.all.map((k) => k.mesh))
  }

  // ---------- pieces ----------
  private spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, col: string, size = 1, sec = 0.3, g = 9, drag = 2) {
    const i = (this.sn = (this.sn + 1) % SPARKS)
    this.sp[i * 3] = x; this.sp[i * 3 + 1] = y; this.sp[i * 3 + 2] = z
    this.sv[i * 3] = vx; this.sv[i * 3 + 1] = vy; this.sv[i * 3 + 2] = vz
    const l = i * 5
    this.sl[l] = 1; this.sl[l + 1] = sec; this.sl[l + 2] = size; this.sl[l + 3] = g; this.sl[l + 4] = drag
    this.sparks.setColorAt(i, c.set(col))
    this.sparks.instanceColor!.needsUpdate = true
    this.sparks.visible = true
  }
  flash(x: number, y: number, z: number, size: number, col: string, sec = 0.14, stretch = 1, roll = 0) {
    const i = (this.fn = (this.fn + 1) % FLASHES), o = i * 8
    this.f[o] = x; this.f[o + 1] = y; this.f[o + 2] = z; this.f[o + 3] = 1; this.f[o + 4] = sec; this.f[o + 5] = size; this.f[o + 6] = stretch; this.f[o + 7] = roll
    c.set(col).toArray(this.fc, i * 3)
    this.flashes.visible = true
  }
  private spray(n: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, wide: number, col: string, size = 1, sec = 0.3) {
    for (let i = 0; i < n; i++) {
      const k = speed * (0.45 + 0.75 * R())
      this.spark(x, y, z, (dx + (R() - 0.5) * wide) * k, (dy + (R() - 0.35) * wide) * k, (dz + (R() - 0.5) * wide) * k, col, size * (0.7 + 0.6 * R()), sec * (0.7 + 0.5 * R()))
    }
  }

  // ---------- events ----------
  /** what came of f's blow, at (x, y, z) heading along (dx, dz); g took it */
  impact(o: Outcome, f: Fighter, g: Fighter, x: number, y: number, z: number, dx: number, dz: number, move: Fighter['move'], heavy: boolean, charge: number) {
    if (o === 'evade') return
    const L = LOOKS[f.id], G = LOOKS[g.id], h = L.heft, big = heavy ? 1 + 0.6 * charge : 0
    // the way the cut was travelling across the target
    const side = Math.sign((move?.to.twist ?? 0) || 1), sx = dz * side, sz = -dx * side, fall = Math.max(-1, Math.min(1, (move?.to.d[1] ?? 0) - (move?.from.d[1] ?? 0)))
    const roll = lie(move), n = (k: number) => Math.round(k * Math.sqrt(h))
    if (o === 'parry') {
      this.flash(x, y, z, 1.7, '#ffffff', 0.2)
      this.flash(x, y, z, 1.15, G.glow, 0.34, 1, 0.78)
      // the blow is thrown off its line: two fans torn apart where the weapons slid
      const w = R() * 0.6
      this.shapes.spike.add(x, y, z, facing(0.6 + w), '#ffffff', 0.95, 0.22, 0.35, 1.25, 0.5)
      this.shapes.spike.add(x, y, z, facing(3.7 + w), G.glow, 0.9, 0.28, 0.3, 1.05, 0.5)
      this.spray(24, x, y, z, -dx * 0.6, 0.3, -dz * 0.6, 4.4, 2.2, '#dff0ff', 1.15, 0.42)
      this.kick = Math.max(this.kick, 0.5)
      return
    }
    if (o === 'block') {
      const metal = L.sound !== 'wood' && G.sound !== 'wood'
      this.flash(x, y, z, heavy ? 0.95 + 0.4 * charge : 0.5, metal ? '#ffd9a0' : '#ffe7c4', heavy ? 0.16 : 0.1, 1, R())
      this.spray(n(heavy ? 17 + 7 * charge : 8), x, y, z, -dx * 0.5 + sx * 0.6, 0.25, -dz * 0.5 + sz * 0.6, heavy ? 3.9 : 2.8, 1.5, metal ? '#ffb45a' : '#ffe0b0', heavy ? 1.1 : 0.75)
      if (heavy) {
        // it breaks on the guard and washes back round it, and the feet behind are driven over the ground
        this.shapes.spike.add(x, y, z, facing(R() * 6), '#ffe3bd', 0.8, 0.18, 0.25, 0.75 + 0.3 * charge)
        this.shapes.crescent.add(x, y, z, along(Math.atan2(-dx, -dz), roll), '#fff0dc', 0.5, 0.22, 0.25, 0.85 + 0.4 * charge)
        this.shapes.blow(g.x, g.y, g.z, 3 + Math.round(3 * charge), 1.6, 0.5, Math.atan2(dx, dz), 0.7)
      }
      this.kick = Math.max(this.kick, 0.3 * big * h)
      return
    }
    if (o === 'break') {
      this.flash(x, y, z, 1.9, '#ffb27a', 0.24)
      for (let i = 0; i < 3; i++) this.shapes.spike.add(x, y, z, facing(i * 2.1 + R() * 0.5), i ? '#ff7a45' : '#fff1e0', 0.9, 0.24 + i * 0.05, 0.4, 1.5 - i * 0.2)
      this.shapes.chips(x, g.y + 1, z, 9, 3, Math.atan2(dx, dz), 1, '#ffb27a')
      this.shapes.blow(g.x, g.y, g.z, 6, 2, 0.6)
      for (let i = 0; i < 9; i++) { const w = (i / 9) * 6.283; this.spark(x, y, z, Math.cos(w) * sx * 5, Math.sin(w) * 5, Math.cos(w) * sz * 5, '#ff8a4a', 1.9, 0.4, 3, 3) } // the guard flies apart
      this.spray(16, x, y, z, dx, 0.3, dz, 4, 1.8, '#ffc08a', 1.2, 0.45)
      this.kick = Math.max(this.kick, 0.9)
      return
    }
    // ---- a blow that landed: small and sharp when light, plainly larger when heavy, more again when gathered
    this.flash(x, y, z, (big ? 0.75 + 0.35 * big : 0.42) * (0.75 + 0.25 * h), big ? L.glow : L.col, big ? 0.17 : 0.09, 1, R())
    this.spray(n(big ? 9 + 5 * big : 5), x, y, z, dx * 0.5 + sx * 0.7, fall * 0.5 + 0.15, dz * 0.5 + sz * 0.7, big ? 3.6 : 2.4, 1.1, big ? L.glow : '#fff0d6', big ? 1.1 : 0.7)
    if (L.hit === 'cut' || L.hit === 'smash') this.flash(x, y, z, big ? 1.5 + 0.5 * charge : 0.85, L.col, big ? 0.2 : 0.11, 0.16, Math.atan2(fall, side))
    if (L.hit === 'split') for (const t of [0.7, -0.7]) if (big || t * side > 0) this.flash(x, y, z, big ? 1.35 : 0.8, L.col, big ? 0.19 : 0.1, 0.13, t)
    if (L.hit === 'sweep' && big) for (let i = 0; i < 10; i++) this.spark(x, y + (R() - 0.5) * 0.4, z, sx * (3 + 3 * R()), 0.4 * R(), sz * (3 + 3 * R()), L.glow, 1.7, 0.34, 1, 3)
    if (L.hit === 'hook') for (let i = 0; i < (big ? 8 : 4); i++) { const w = (i / (big ? 8 : 4)) * 6.283 + 0.4; this.spark(x, y, z, Math.cos(w) * sx * 3.4, Math.sin(w) * 3.4, Math.cos(w) * sz * 3.4, L.glow, 1.3, 0.2, 0, 4) }
    if (L.hit === 'snap') { // the links rattle, and go back the way they came
      if (big) for (let i = 0; i < 3; i++) this.shapes.crescent.add(x - dx * 0.35 * i, y, z - dz * 0.35 * i, along(Math.atan2(-dx, -dz), i * 0.9 - 0.5), i ? L.glow : L.col, 0.75, 0.24 + 0.06 * i, 0.5 + 0.3 * charge, 0.2, 0.6, -dx * 5, 0, -dz * 5) // wound back in
      this.spray(big ? 12 : 5, x, y, z, -dx, 0.1, -dz, 4.2, 0.5, L.glow, 1.2, 0.35)
    }
    if (L.hit === 'gust' && big) {
      for (let i = 0; i < 12; i++) this.spark(x - dx * 0.6, y + (R() - 0.5) * 0.9, z - dz * 0.6, dx * (4 + 4 * R()) + sx * (R() - 0.5) * 3, R() * 0.8, dz * (4 + 4 * R()) + sz * (R() - 0.5) * 3, L.col, 1.9, 0.4, 0, 2)
    }
    if (big) this.force(L, x, y, z, g.y, Math.atan2(dx, dz), roll, h, charge, move)
    this.kick = Math.max(this.kick, big ? 0.38 * big * h : 0.12 * h)
  }
  scrape(x: number, y: number, z: number, yaw: number) {
    for (let i = 0; i < 2; i++) this.spark(x, y, z, -Math.sin(yaw) * 2 + (R() - 0.5) * 2, 0.8 + 1.6 * R(), -Math.cos(yaw) * 2 + (R() - 0.5) * 2, R() < 0.5 ? '#ffb45a' : '#ffe2a0', 0.8, 0.28)
  }
  /** what a heavy blow drives through whoever it meets: never the same for two kinds of weapon, larger as it was gathered */
  private force(L: (typeof LOOKS)[keyof typeof LOOKS], x: number, y: number, z: number, ground: number, yaw: number, roll: number, h: number, k: number, move: Move | null) {
    const S = this.shapes, sx = Math.sin(yaw), sz = Math.cos(yaw), size = (0.8 + 0.7 * k) * (0.7 + 0.3 * h)
    const cut = (r: number, col: string, z0: number, sec = 0.26, go = 3) => S.crescent.add(x - sx * 0.3, y, z - sz * 0.3, along(yaw, r), col, 0.85, sec, z0 * 0.5, z0, 1, sx * go, 0, sz * go)
    if (k > 0.35) this.flash(x, y, z, 1 + k, '#ffffff', 0.12)
    if (L.hit === 'cut') { // passes clean through, the light a moment behind the steel
      cut(roll, '#ffffff', size, 0.2, 5)
      if (k > 0.35) cut(roll, L.glow, size * 1.5, 0.36, 3)
    } else if (L.hit === 'split') {
      cut(0.75, L.col, size)
      cut(-0.75, L.glow, size, 0.32)
      if (k > 0.35) S.spike.add(x, y, z, facing(R() * 6), L.glow, 0.8, 0.26, 0.3, 1.2)
    } else if (L.hit === 'sweep') { // drawn round and dragged off sideways, or bored straight through by a point
      if (move && move.arc < 0.75) for (let i = 0; i < 3; i++) S.crescent.add(x + sx * 0.1, y, z + sz * 0.1, along(yaw, i * 1.05), i ? L.glow : L.col, 0.85, 0.28, 0.35, 0.95 * size, 0.24, sx * 5, 0, sz * 5) // the air parts from the point like water from a bow
      else (cut(roll, L.col, size * 1.3, 0.3, 1.5), S.blow(x, ground, z, 4, 2.4, 0.6, yaw + Math.sign(Math.cos(roll) || 1) * 1.2, 0.6))
    } else if (L.hit === 'smash') { // weight: ragged light, chips and a front of dust going on past them
      if (L.sound === 'iron') { // a club bursts upward and outward
        S.spike.add(x, y, z, facing(Math.PI / 2 + (R() - 0.5)), L.glow, 0.9, 0.24, 0.4, 1.15 * size)
        if (k > 0.35) S.spike.add(x, y, z, facing(-Math.PI / 2 + (R() - 0.5)), '#fff4e2', 0.8, 0.3, 0.4, 1.2 * size)
      } else { // a great blade tears one way, along the cut
        cut(roll, '#fff4e2', size * 1.1, 0.22, 4)
        S.spike.add(x, y, z, facing(-roll), L.glow, 0.95, 0.28, 0.4, 1.4 * size, 0.38)
      }
      S.chips(x, ground, z, Math.round(5 + 7 * k), 2.6 + 1.4 * k, yaw, 1)
      S.blow(x, ground, z, Math.round(5 + 5 * k), 2.6 + 2 * k, 0.8, yaw, 0.8)
    } else if (L.hit === 'hook') { // a seal struck and turned
      S.spike.add(x, y, z, facing(0), L.glow, 0.9, 0.24, 0.25, 0.8 * size, 0.35)
      S.spike.add(x, y, z, facing(Math.PI), L.glow, 0.9, 0.24, 0.25, 0.8 * size, 0.35)
      cut(roll, L.col, size * 0.9, 0.24, 1)
    } else if (L.hit === 'gust') for (let i = 0; i < 3; i++) cut((i - 1) * 0.5, i === 1 ? L.col : L.glow, size * (1 + 0.25 * i), 0.3 + 0.07 * i, 5 - i)
    else if (k > 0.35) cut(roll, L.glow, size * 1.2, 0.34, -2.5)
  }
  /** dust from a foot or a landing */
  puff(x: number, y: number, z: number, force: number) {
    this.shapes.blow(x, y, z, force > 0.9 ? 7 : 1, 0.5 + force, 0.28 + 0.3 * force)
  }
  dust(x: number, y: number, z: number, h: number) { this.shapes.blow(x, y, z, Math.round(4 + 4 * h), 2 + h, 0.55 + 0.25 * h) }
  /** air pushed out by f's blow, in the plane the blade really travelled */
  wave(f: Fighter, kind: NonNullable<Move['wave']>) {
    const S = this.shapes, L = LOOKS[f.id], k = f.charge, sx = Math.sin(f.yaw), sz = Math.cos(f.yaw), size = (0.8 + 0.75 * k) * (0.75 + 0.25 * L.heft), go = 5 + 5 * k
    const y = f.y + (kind === 'ground' ? 0.1 : kind === 'up' ? 0.35 + size * 0.6 : 1.12), roll = kind === 'up' ? Math.PI / 2 : kind === 'ground' ? 0 : lie(f.move)
    if (kind === 'thrust') for (let i = 0; i < 3; i++) S.crescent.add(f.x + sx * 0.7, y + 0.1, f.z + sz * 0.7, along(f.yaw, i * 1.05 + 0.5), i ? L.glow : L.col, 0.7, 0.36, 0.5, 1.5 * size, 0.2, sx * go * 1.4, 0, sz * go * 1.4)
    else {
      S.crescent.add(f.x + sx * 0.4, y, f.z + sz * 0.4, along(f.yaw, roll), L.col, 0.75, 0.3 + 0.16 * k, size * 0.55, size * 1.5, 1, sx * go, 0, sz * go)
      if (k > 0.35) S.crescent.add(f.x, y, f.z, along(f.yaw, roll), L.glow, 0.6, 0.42 + 0.14 * k, size * 0.4, size * 1.75, 1, sx * go * 0.75, 0, sz * go * 0.75)
    }
    // whatever it passes over goes with it
    S.blow(f.x + sx * 0.9, f.y, f.z + sz * 0.9, Math.round(3 + 6 * k), go * 0.9, 0.6 + 0.3 * k, f.yaw, kind === 'up' || kind === 'thrust' ? 0.12 : 0.8)
    if (Math.abs(f.move?.to.turn ?? 0) > 5) this.whirl(f, L.col, 1.1 + 0.6 * k)
  }
  /** a body turned right round drags the air up after it */
  private whirl(f: Fighter, col: string, size: number) {
    const S = this.shapes
    S.spiral.add(f.x, f.y + 0.25, f.z, along(f.yaw), col, 0.6, 0.42, size * 0.6, size * 1.25, 1, 0, 0.8, 0, 0, 0)
    S.blow(f.x, f.y, f.z, 6, 2.6, 0.6)
  }
  /** a weapon driven into the ground ahead of f: split along the blow for a blade, all round for a club */
  crack(f: Fighter, broken: boolean) {
    const S = this.shapes, L = LOOKS[f.id], k = f.charge, x = f.x + Math.sin(f.yaw) * 1.3, z = f.z + Math.cos(f.yaw) * 1.3, all = L.sound === 'iron' || L.sound === 'wood', n = f.heavy ? 1 : 0.4
    if (broken) {
      S.split(x, f.y, z, f.yaw, all ? 7 : 3, (all ? 1.3 : 2.4) * (0.8 + 0.6 * k) * Math.sqrt(L.heft), all ? Math.PI : 0.3)
      S.spike.add(x, f.y + 0.3, z, facing(Math.PI / 2), L.glow, 0.7, 0.26, 0.5, 1.1 + 0.8 * k)
      if (!all && k > 0.35) S.blow(x, f.y, z, 8, 8, 0.9, f.yaw, 0.1)
    }
    S.chips(x, f.y, z, Math.round((broken ? 9 + 9 * k : 4) * n * L.heft), 2.4 + 1.8 * k, f.yaw, all ? Math.PI : 0.9)
    S.blow(x, f.y, z, Math.round((5 + 6 * k) * n), (2 + 2 * k) * L.heft, 0.7 + 0.3 * k, f.yaw, all ? Math.PI : 1.3)
  }
  /** the gathered energy let go as the swing begins */
  letGo(f: Fighter, x: number, y: number, z: number) {
    const L = LOOKS[f.id], k = f.charge
    this.flash(x, y, z, 0.7 + 0.9 * k, L.glow, 0.2)
    this.shapes.blow(f.x, f.y, f.z, Math.round(4 + 5 * k), 2.2 + 1.5 * k, 0.6, f.yaw + Math.PI, 1.1) // kicked back from the feet
    this.spray(Math.round(6 + 12 * k), x, y, z, Math.sin(f.yaw), 0.2, Math.cos(f.yaw), 4.5, 1.2, L.glow, 1.4, 0.35)
  }
  /** full: one clear pulse */
  full(f: Fighter, x: number, y: number, z: number) {
    const L = LOOKS[f.id]
    this.flash(x, y, z, 1.5, '#ffffff', 0.24)
    this.shapes.spike.add(x, y, z, facing(R() * 6), L.glow, 0.9, 0.3, 0.9, 0.2, 0.6)
    this.shapes.spiral.add(f.x, f.y + 0.1, f.z, along(f.yaw), L.glow, 0.6, 0.5, 1, 0.45, 1, 0, 1.6)
  }
  private due = 0
  /** while f gathers: the glow along its weapon from `lo` to `hi`, motes drawn in, air turning at the feet */
  gather(f: Fighter, lo: THREE.Vector3, hi: THREE.Vector3, time: number, dt: number) {
    const L = LOOKS[f.id], k = f.charge, full = k >= 1, beat = full ? 0.86 + 0.14 * Math.sin(time * 16) : 1
    for (let i = 0; i < 5; i++) {
      p.lerpVectors(lo, hi, i / 4)
      this.flash(p.x, p.y, p.z, (0.12 + 0.24 * k) * beat * (full ? 1.25 : 1), L.glow, 0.05)
    }
    this.due += dt * (10 + 34 * k)
    while (this.due > 1) {
      this.due--
      p.lerpVectors(lo, hi, R())
      const w = R() * 6.283, u = R() * 2 - 1, r = 0.3 + 0.35 * k, e = Math.sqrt(1 - u * u), x = Math.cos(w) * e * r, y = u * r, z = Math.sin(w) * e * r, t = 0.3
      if (R() < 0.75) this.spark(p.x + x, p.y + y, p.z + z, -x / t, -y / t, -z / t, L.glow, 0.45 + 0.4 * k, t, 0, 0)
      else this.spark(f.x + Math.cos(w) * 0.75, f.y + 0.05, f.z + Math.sin(w) * 0.75, -Math.sin(w) * 1.6 * k, 0.5 + 1.8 * k, Math.cos(w) * 1.6 * k, L.col, 0.6, 0.45, 0, 1)
    }
  }
  /** an opening: sparks turning round the head of someone parried or broken */
  reel(f: Fighter, time: number) {
    if (R() > 0.4) return
    const w = time * 9 + (R() < 0.5 ? Math.PI : 0)
    this.spark(f.x + Math.cos(w) * 0.26, f.y + 1.86, f.z + Math.sin(w) * 0.26, -Math.sin(w) * 1.3, 0, Math.cos(w) * 1.3, f.state === 'broken' ? '#ff9a5a' : '#ffe58a', 0.8, 0.26, 0, 1)
  }

  // ---------- ribbons ----------
  /** ribbon k follows the weapon from `lo` to `hi` while `power` > 0 (light ~0.5, heavy ~0.85, gathered 1+) */
  swing(k: number, f: Fighter, lo: THREE.Vector3, hi: THREE.Vector3, power: number) {
    const o = k * COLS * 8
    if (power <= 0) return void (this.on[k] = 0)
    const L = LOOKS[f.id]
    this.life[k] = L.life * (power > 1 ? 1.5 : power > 0.6 ? 1.25 : 1)
    this.tint[k].set(power > 0.6 ? L.glow : L.col).lerp(c.set(L.col), power > 0.6 ? 0.35 : 0)
    const add = (x: THREE.Vector3, y: THREE.Vector3, w: number) => {
      this.col.copyWithin(o + 8, o, o + (COLS - 1) * 8)
      x.toArray(this.col, o)
      y.toArray(this.col, o + 3)
      this.col[o + 6] = 0
      this.col[o + 7] = w
      this.n[k] = Math.min(COLS, this.n[k] + 1)
    }
    if (!this.on[k]) { // a gap, so this swing does not join the last
      if (this.n[k]) (a.fromArray(this.col, o), b.fromArray(this.col, o + 3), add(a, b, 0))
      add(lo, hi, 0)
      this.on[k] = 1
      this.ribbon.visible = true
      return
    }
    // a fast cut covers half a circle in three frames: turn the blade through what lies between
    const x0 = p.fromArray(this.col, o), y0 = v.fromArray(this.col, o + 3).sub(x0), l0 = y0.length(), l1 = s.copy(hi).sub(lo).length()
    const d0 = y0.normalize(), turn = q.setFromUnitVectors(d0, s.normalize())
    for (let i = 1; i <= SUB; i++) {
      const u = i / SUB
      a.lerpVectors(x0, lo, u)
      b.copy(d0).applyQuaternion(q2.identity().slerp(turn, u)).multiplyScalar(l0 + (l1 - l0) * u).add(a)
      add(a, b, power)
    }
  }
  private ribbons(dt: number) {
    if (!this.ribbon.visible) return
    const P = this.ribbon.geometry.attributes.position as THREE.BufferAttribute, C = this.ribbon.geometry.attributes.color as THREE.BufferAttribute, pa = P.array as Float32Array, ca = C.array as Float32Array
    let any = false
    for (let k = 0; k < RIBBONS; k++) {
      const t = this.tint[k]
      for (let i = 0; i < COLS; i++) {
        const o = (k * COLS + i) * 8, j = (k * COLS + i) * 6, gone = i >= this.n[k] || (this.col[o + 6] += dt / this.life[k]) >= 1
        const w = this.col[o + 7], al = gone ? 0 : Math.min(0.92, w * 0.85) * (1 - this.col[o + 6]) ** 1.4
        any ||= !gone
        // past its time a column folds up, so it costs no pixels
        for (let e = 0; e < 3; e++) (pa[j + e] = this.col[o + (gone ? 0 : e)]), (pa[j + 3 + e] = gone ? pa[j + e] : this.col[o + 3 + e] + (this.col[o + 3 + e] - this.col[o + e]) * Math.max(0, w - 0.6) * 0.28)
        ca[o] = ca[o + 4] = t.r; ca[o + 1] = ca[o + 5] = t.g; ca[o + 2] = ca[o + 6] = t.b
        ca[o + 3] = al * 0.06
        ca[o + 7] = al
        if (gone && i < this.n[k]) this.n[k] = i
      }
    }
    P.needsUpdate = C.needsUpdate = true
    this.ribbon.visible = any
  }

  update(dt: number, camera: THREE.Camera) {
    this.ribbons(dt)
    this.shapes.update(dt, camera)
    if (this.sparks.visible) {
      let any = false
      for (let i = 0; i < SPARKS; i++) {
        const l = i * 5
        if (this.sl[l] <= 0) continue
        const k = Math.max(0, (this.sl[l] -= dt / this.sl[l + 1])), drag = Math.exp(-this.sl[l + 4] * dt)
        v.fromArray(this.sv, i * 3).multiplyScalar(drag)
        v.y -= this.sl[l + 3] * dt
        v.toArray(this.sv, i * 3)
        p.fromArray(this.sp, i * 3).addScaledVector(v, dt).toArray(this.sp, i * 3)
        any ||= k > 0
        const z = this.sl[l + 2], fast = Math.min(0.3, 0.035 + v.length() * 0.035)
        this.sparks.setMatrixAt(i, k ? m.compose(p, q.setFromUnitVectors(UP, v.normalize()), s.set((0.4 + 0.6 * k) * z, fast * z * k, (0.4 + 0.6 * k) * z)) : m.makeScale(0, 0, 0))
      }
      this.sparks.instanceMatrix.needsUpdate = true
      this.sparks.visible = any
    }
    if (this.flashes.visible) {
      let any = false
      for (let i = 0; i < FLASHES; i++) {
        const o = i * 8, k = this.f[o + 3]
        if (k <= 0) { this.flashes.setMatrixAt(i, m.makeScale(0, 0, 0)); continue }
        any = true
        const z = this.f[o + 5] * (1.15 - 0.35 * k)
        q.copy(camera.quaternion).multiply(q2.setFromAxisAngle(FWD, this.f[o + 7]))
        this.flashes.setMatrixAt(i, m.compose(p.fromArray(this.f, o), q, s.set(z, z * this.f[o + 6], 1)))
        this.flashes.setColorAt(i, c.fromArray(this.fc, i * 3).multiplyScalar(k))
        this.f[o + 3] -= dt / this.f[o + 4]
      }
      this.flashes.instanceMatrix.needsUpdate = this.flashes.instanceColor!.needsUpdate = true
      this.flashes.visible = any
    }
  }
}
