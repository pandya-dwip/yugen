// Rig assembly and procedural animation for the roster. Bones are ordinary Object3D joints posed in code (same
// approach as the Samurai), driving skinned surfaces. Feet are grounded by forward kinematics every frame and
// hands reach props through two-bone IK, so nothing floats, sinks or detaches from what it is holding.
import * as THREE from 'three'
import { detail, J, mix, Model, smoothstep, type Baked, type V3 } from './kit'
import { getMaterials } from './materials'
import { lunge } from '../samurai'

export interface NpcMotion { speed: number; grounded: boolean; vy: number; yawRate: number; t: number; /** 0–1: how much of the air-dash pose shows */ dash?: number }
export interface NpcRig {
  id: string
  root: THREE.Group
  bones: Record<string, THREE.Bone>
  mats?: THREE.Material[]
  phaseOffset: number
  phase: number
  land: number
  air: number
  turn: number
  /** 0–1 while in conversation, and the yaw toward the listener left for the head to cover */
  talk: number
  look: number
  /** footwear height under the sole */
  lift: number
  def: CharacterDef
  /** what the inhabitant is doing (undefined = the character's own idle), eased in from the pose before it */
  act?: Act
  /** 1 → 0 while that change blends */
  fade: number
  from: Float32Array
  /** full-detail surfaces, and the one-draw stand-in (islanders only) that also casts the shadow */
  near: THREE.SkinnedMesh[]
  far?: THREE.SkinnedMesh
  /** idle pose for an inhabitant standing on its island */
  animate: (r: NpcRig, t: number) => void
}
/** Everything a character's pose function can use. */
export interface Pose {
  r: NpcRig
  b: Record<string, THREE.Bone>
  t: number
  /** gait phase, its sine, 0–1 run blend */
  ph: number
  sn: number
  run: number
  speed: number
}
export interface Swing { bone: string; rest: number; gain: number; max?: number; wind?: number; phase?: number; side?: number }
/** A thing to do on the spot; whatever is left out falls back to the character's idle. */
export interface Act {
  upper?: (p: Pose) => void
  /** seated and kneeling legs, run after the standing ones */
  legs?: (p: Pose) => void
  props?: (p: Pose, moveW: number) => void
  /** down on the ground or a seat: only the head turns to a visitor */
  low?: boolean
}
export interface CharacterDef {
  id: string
  scale?: number
  phaseOffset: number
  build: (m: Model) => number // returns footwear lift
  idle: (p: Pose) => void
  /** legs of an idle that is not standing */
  legs?: (p: Pose) => void
  /** this character's own activities, by name (shared ones are in acts.ts) */
  acts?: Record<string, Act>
  /** upper body while moving; the shared arm swing runs first */
  move?: (p: Pose) => void
  /** after hands are final: place held props */
  props?: (p: Pose, moveW: number) => void
  /** cloth, hair and cord bones that trail behind movement */
  swing?: Swing[]
  /** forward stoop carried in every state */
  stoop?: number
  stride?: number
  armSwing?: number
  /** shorter steps for long robes */
  legSwing?: number
  /** culling radius for those holding long things */
  bound?: number
}

export interface Figure { baked: Baked; lift: number; far?: THREE.BufferGeometry }
const bakes = new Map<string, Figure>()
const FAR_Q = 0.3
/** a figure modelled ahead of time by a worker */
export const keepFigure = (id: string, f: Figure) => void (bakes.has(id) || bakes.set(id, f))
function farFigure(def: CharacterDef) {
  detail.q = FAR_Q
  try {
    const m = new Model()
    def.build(m)
    return m.bakeFar()
  } finally {
    detail.q = 1
  }
}
export function bakeFigure(def: CharacterDef): Figure {
  const m = new Model(), lift = def.build(m)
  return { baked: m.bake(), lift, far: farFigure(def) }
}

/** a character's one-mesh stand-in, hung on the same joints as the full figure */
export function figureOf(r: NpcRig) {
  return (bakes.get(r.def.id)!.far ??= farFigure(r.def))
}

export function makeRig(def: CharacterDef, islander = false): NpcRig {
  // geometry is modelled once and shared by the island inhabitant and the playable instance
  let hit = bakes.get(def.id)
  if (!hit) {
    const m = new Model(), lift = def.build(m)
    bakes.set(def.id, (hit = { baked: m.bake(), lift }))
  }
  const { baked, lift } = hit, mats = getMaterials().all
  const bones: Record<string, THREE.Bone> = {}, list: THREE.Bone[] = [], inv: THREE.Matrix4[] = [], bind: Record<string, V3> = {}
  const root = new THREE.Group(), near: THREE.SkinnedMesh[] = []
  for (const d of baked.bones) {
    const b = new THREE.Bone(), pp = bind[d.parent] ?? [0, 0, 0]
    b.name = d.name
    b.position.set(d.p[0] - pp[0], d.p[1] - pp[1], d.p[2] - pp[2])
    bind[d.name] = d.p
    bones[d.name] = b
    list.push(b)
    inv.push(new THREE.Matrix4().makeTranslation(-d.p[0], -d.p[1], -d.p[2]))
    ;(d.parent ? bones[d.parent] : root).add(b)
  }
  const skeleton = new THREE.Skeleton(list, inv)
  const surface = (g: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.SkinnedMesh(g, mat)
    mesh.castShadow = mesh.receiveShadow = true
    // generous fixed bounds: covers staffs, raised arms and jumps without per-frame skinning on the CPU
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), def.bound ?? 1.6)
    mesh.bind(skeleton, new THREE.Matrix4())
    root.add(mesh)
    return mesh
  }
  for (const [k, g] of baked.meshes) near.push(surface(g, mats[k]))
  let far: THREE.SkinnedMesh | undefined
  if (islander) {
    hit.far ??= farFigure(def)
    far = surface(hit.far, mats.cloth)
    const g = hit.far
    // close up the stand-in only draws into the shadow map
    far.onBeforeShadow = () => g.setDrawRange(0, Infinity)
    far.onAfterShadow = () => g.setDrawRange(0, near[0].visible ? 0 : Infinity)
    for (const o of near) o.castShadow = false
  }
  root.scale.setScalar(def.scale ?? 1)
  const rig: NpcRig = {
    id: def.id, root, bones, phaseOffset: def.phaseOffset, phase: 0, land: 0, air: 0, turn: 0, talk: 0, look: 0, lift, def, near, far, fade: 0, from: new Float32Array(list.length * 7),
    animate: (r, t) => pose(r, { speed: 0, grounded: true, vy: 0, yawRate: 0, t }, 0, t),
  }
  rig.animate(rig, def.phaseOffset)
  return rig
}

/** Start another activity, easing over from however the body is held now. */
export function setNpcAct(r: NpcRig, act: Act | undefined) {
  if (act === r.act) return
  r.act = act
  r.fade = 1
  let i = 0
  for (const n in r.bones) (r.bones[n].quaternion.toArray(r.from, i), r.bones[n].position.toArray(r.from, i + 4), (i += 7))
}
export function setNpcDetail(r: NpcRig, close: boolean) {
  if (!r.far || r.near[0].visible === close) return
  for (const o of r.near) o.visible = close
  r.far.geometry.setDrawRange(0, close ? 0 : Infinity)
}

/** Own material instances for the playable rig, so first-person hiding never affects the island inhabitants. */
export function isolateNpcMaterials(r: NpcRig) {
  const map = new Map<THREE.Material, THREE.Material>()
  r.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const src = o.material as THREE.Material
    let c = map.get(src)
    if (!c) {
      c = src.clone()
      c.onBeforeCompile = src.onBeforeCompile
      c.customProgramCacheKey = src.customProgramCacheKey
      map.set(src, c)
    }
    o.material = c
  })
  r.mats = [...map.values()]
  return r
}
export function setNpcHidden(r: NpcRig, hidden: boolean) {
  if (r.mats?.[0]?.colorWrite === hidden) for (const m of r.mats) m.colorWrite = m.depthWrite = !hidden
}

// ---------- Hand placement ----------
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion()
const LA = J.shY - J.elY, LB = J.elY - J.wrY
/** Bone → character-space matrix (independent of where the character stands). */
export function boneMatrix(b: THREE.Object3D, out: THREE.Matrix4) {
  b.updateMatrix()
  out.copy(b.matrix)
  for (let p = b.parent; p && (p as THREE.Bone).isBone; p = p.parent) {
    p.updateMatrix()
    out.premultiply(p.matrix)
  }
  return out
}
export interface Reach {
  /** wrist position; bind-pose coordinates carried by the chest, or character space when world = true */
  to: V3
  world?: boolean
  /** direction the elbow points */
  pole?: V3
  /** hand frame: where the fingers and the thumb point */
  fingers?: V3
  thumb?: V3
}
const chestM = new THREE.Matrix4(), chestInv = new THREE.Matrix4(), fd = new THREE.Vector3(), td = new THREE.Vector3()
export function reach(p: Pose, side: 'L' | 'R', o: Reach) {
  const s = side === 'L' ? 1 : -1, sh = p.b['sh' + side], el = p.b['el' + side], ha = p.b['ha' + side]
  D.set(...o.to)
  fd.set(...(o.fingers ?? [0, 0, 1]))
  td.set(...(o.thumb ?? [0, 1, 0]))
  if (o.world) {
    chestInv.copy(boneMatrix(p.b.chest, chestM)).invert()
    D.applyMatrix4(chestInv)
    fd.transformDirection(chestInv)
    td.transformDirection(chestInv)
  } else D.y -= J.chestY
  D.sub(sh.position)
  const len = Math.min(D.length(), (LA + LB) * 0.999)
  D.normalize()
  const along = (LA * LA - LB * LB + len * len) / (2 * len), h = Math.sqrt(Math.max(0, LA * LA - along * along))
  E.set(...(o.pole ?? [s * 0.45, -1, -0.35]))
  E.addScaledVector(D, -E.dot(D)).normalize().multiplyScalar(h).addScaledVector(D, along)
  // upper arm: bone -Y runs to the elbow, +Z faces the inside of the bend
  Y.copy(E).multiplyScalar(-1 / LA)
  D.multiplyScalar(len).sub(E).multiplyScalar(1 / LB) // forearm direction
  Z.copy(D).addScaledVector(Y, -D.dot(Y))
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).addScaledVector(Y, -Y.z)
  Z.normalize()
  X.crossVectors(Y, Z)
  sh.quaternion.setFromRotationMatrix(M4.makeBasis(X, Y, Z))
  const bend = Math.acos(THREE.MathUtils.clamp(-D.dot(Y), -1, 1))
  el.quaternion.setFromAxisAngle(X.set(1, 0, 0), -bend)
  if (!o.fingers && !o.thumb) return void ha.quaternion.identity()
  // hand: aim fingers/thumb, moving the roll into the forearm where a real arm pronates
  Y.copy(fd).multiplyScalar(-1)
  Z.copy(td).addScaledVector(Y, -td.dot(Y)).normalize()
  X.crossVectors(Y, Z)
  Q.setFromRotationMatrix(M4.makeBasis(X, Y, Z)).premultiply(Q2.copy(sh.quaternion).multiply(el.quaternion).invert())
  const roll = 2 * Math.atan2(Q.y, Q.w), tw = Math.atan2(Math.sin(roll), Math.cos(roll)) * 0.65
  Q2.setFromAxisAngle(E.set(0, 1, 0), tw)
  el.quaternion.multiply(Q2)
  ha.quaternion.copy(Q2.invert().multiply(Q))
}
/** Hold a prop bone (child of the hand) so its +Y runs along `up` and its +Z toward `front` in character space. */
export function orient(p: Pose, bone: string, up: V3, front: V3 = [0, 0, 1]) {
  const b = p.b[bone]
  boneMatrix(b.parent!, M4).decompose(E, Q, D)
  Y.set(...up).normalize()
  Z.set(...front)
  Z.addScaledVector(Y, -Z.dot(Y)).normalize()
  X.crossVectors(Y, Z)
  b.quaternion.setFromRotationMatrix(chestM.makeBasis(X, Y, Z)).premultiply(Q.invert())
}
/** Slide a staff through the grip so its foot rests at height `tip` (staff geometry runs down its bone's -Y). */
export function plant(p: Pose, bone: string, grip: V3, below: number, tip: number) {
  const b = p.b[bone]
  b.position.set(...grip)
  const m = boneMatrix(b, new THREE.Matrix4()), y = m.elements[13], uy = m.elements[5]
  const slide = (tip + below * uy - y) / Math.max(0.3, uy)
  b.position.add(E.set(0, slide, 0).applyQuaternion(b.quaternion))
}

// ---------- Locomotion ----------
const UPPER = ['spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR']
const snap = UPPER.map(() => new THREE.Quaternion())

export function animateNpcMotion(r: NpcRig, s: NpcMotion, dt: number) {
  const k = (rate: number) => 1 - Math.exp(-rate * dt), run = smoothstep(2.3, 4.4, s.speed)
  const stride = mix(1.4, 2.4, run) * (r.def.scale ?? 1) * (r.def.stride ?? 1) * lunge(s.speed)
  r.fade = Math.max(0, r.fade - dt / 0.9)
  if (s.grounded) r.phase += (s.speed / stride) * Math.PI * 2 * dt
  r.air = mix(r.air, s.grounded ? 0 : 1, k(s.grounded ? 18 : 10))
  r.land *= Math.exp(-dt * 6)
  r.turn = mix(r.turn, THREE.MathUtils.clamp(-s.yawRate * 0.032 * Math.min(s.speed, 5), -0.18, 0.18), k(6))
  pose(r, s, run, s.t + r.phaseOffset)
}

/** Hanging sleeves follow gravity, not the forearm. */
export function hangSleeves(b: Record<string, THREE.Bone>, speed: number, sway: number) {
  for (const K of ['L', 'R']) {
    const e = boneMatrix(b['el' + K], M4).elements, down = THREE.MathUtils.clamp(e[5], -0.4, 1), fwd = e[6]
    b['sl' + K].rotation.set(-0.95 * Math.max(0, down) * (1 - 0.35 * Math.abs(fwd)) + Math.min(0.35, speed * 0.05) + sway, 0, 0)
  }
}

function pose(r: NpcRig, s: NpcMotion, run: number, t: number) {
  const b = r.bones, def = r.def, ph = r.phase, sn = Math.sin(ph), stoop = def.stoop ?? 0
  const w = smoothstep(0.05, 0.9, s.speed), idle = 1 - w
  const p: Pose = { r, b, t, ph, sn, run, speed: s.speed }
  for (const n of UPPER) b[n].quaternion.identity()
  b.body.position.set(0, 0, 0)
  b.body.quaternion.identity()
  b.pelvis.quaternion.identity()

  // ---- upper body: idle personality and gait are complete poses, blended joint by joint
  if (w < 1) {
    b.spine.rotation.x = stoop * 0.55
    b.chest.rotation.x = stoop * 0.45
    b.neck.rotation.x = -stoop * 0.35
    b.head.rotation.x = -stoop * 0.4
    ;(r.act?.upper ?? def.idle)(p)
    if (r.talk > 0) {
      b.head.rotation.y = mix(b.head.rotation.y, r.look, r.talk)
      b.head.rotation.x += r.talk * (0.035 * Math.sin(t * 3.1) + 0.025 * Math.sin(t * 5.3))
    }
  }
  if (w > 0) {
    if (w < 1) UPPER.forEach((n, i) => (snap[i].copy(b[n].quaternion), b[n].quaternion.identity()))
    const lean = mix(0.035, 0.2, run), twist = mix(0.07, 0.15, run), arm = mix(0.36, 0.78, run) * (def.armSwing ?? 1)
    b.spine.rotation.set(lean * 0.6 + stoop * 0.5, twist * 0.6 * sn, 0)
    b.chest.rotation.set(lean * 0.4 + stoop * 0.4, twist * 0.7 * sn, 0)
    b.neck.rotation.set(-lean * 0.35 - stoop * 0.35, -twist * 0.5 * sn, 0)
    b.head.rotation.set(-lean * 0.45 - stoop * 0.35, -twist * 0.75 * sn, 0)
    for (const [K, q] of [['L', 1], ['R', -1]] as const) {
      const f = q * sn // >0: this arm is behind (same-side leg forward)
      b['sh' + K].rotation.set(arm * f - 0.05 - 0.12 * run, 0, q * mix(0.11, 0.16, run))
      b['el' + K].rotation.set(-mix(0.24, 1.35, run) - Math.max(0, -f) * mix(0.22, 0.3, run), 0, 0)
      b['ha' + K].rotation.set(-0.06, 0, 0)
    }
    def.move?.(p)
    if (w < 1) UPPER.forEach((n, i) => b[n].quaternion.slerp(snap[i], idle))
  }
  // blink
  const bt = (t * 0.31 + 0.13 * Math.sin(t * 0.17)) % 1
  b.lid.rotation.x = bt < 0.035 ? Math.sin((bt / 0.035) * Math.PI) * 0.95 : 0

  // ---- legs
  const thigh = mix(0.4, 0.74, run) * w * (def.legSwing ?? 1), knee = mix(0.85, 1.5, run) * w
  const fall = smoothstep(-1, 5, -s.vy), a = r.air, d = s.dash ?? 0, reachy = 0.55 + 0.45 * (def.legSwing ?? 1)
  let low = Infinity
  for (const [K, q] of [['L', 0], ['R', Math.PI]] as const) {
    const sp = Math.sin(ph + q), cp = Math.cos(ph + q), left = K === 'L'
    let hip = -thigh * sp - 0.06 * w * run
    let kn = 0.05 * idle + (0.09 + 0.12 * run) * w + knee * Math.max(0, Math.cos(ph + q - 0.35)) * (0.55 + 0.45 * Math.max(0, cp))
    hip -= 0.025 * idle
    // toe-off as the leg trails, heel-first as it reaches
    let foot = w * (mix(0.42, 0.75, run) * Math.max(0, -sp) * smoothstep(-0.75, 0.35, cp) - 0.22 * Math.pow(Math.max(0, sp), 3))
    hip = mix(hip, left ? mix(-0.75, -0.35, fall) : mix(-0.12, 0.08, fall), a)
    kn = mix(kn, left ? mix(1.15, 0.5, fall) : mix(0.6, 0.35, fall), a)
    foot = mix(foot, mix(0.55, 0.25, fall), a)
    // air dash: one knee drawn up, the other leg streaming behind
    hip = mix(hip, (left ? -0.95 : 0.5) * reachy, d)
    kn = mix(kn, left ? 1.5 * reachy : 0.4, d)
    foot = mix(foot, 0.8, d)
    hip -= r.land * 0.62
    kn += r.land * 1.2
    const stance = 0.035 * idle * (left ? 1 : -1)
    b['hip' + K].rotation.set(hip, 0, stance)
    b['kn' + K].rotation.x = kn
    b['an' + K].rotation.set(foot - hip - kn, 0, -stance)
    // lowest point of this shoe with the hips at rest height
    const L1 = J.hipY - J.kneeY, L2 = J.kneeY - J.ankY
    const ank = J.hipY - L1 * Math.cos(hip) * Math.cos(stance) - L2 * Math.cos(hip + kn), h = J.ankY + r.lift, c = Math.cos(foot), n = Math.sin(foot)
    low = Math.min(low, ank - h * c - 0.155 * n, ank - h * c + 0.06 * n)
  }
  // hips ride on whichever foot is planted; running adds a short flight between strides
  const ground = -low + run * w * 0.055 * sn * sn
  b.body.position.y = mix(ground, r.lift, a)
  b.body.position.x = idle * Math.sin(t * 0.42) * 0.006
  b.body.rotation.z = r.turn * w
  b.pelvis.rotation.set(0, -mix(0.05, 0.1, run) * w * sn, w * 0.03 * Math.cos(ph))
  b.spine.rotation.x += r.land * 0.28
  if (a > 0.01) {
    b.shL.rotation.z += a * mix(0.22, 0.5, fall) * (def.move ? 0.35 : 1)
    b.shR.rotation.z -= a * mix(0.22, 0.5, fall) * (def.move ? 0.35 : 1)
  }

  if (d > 0.01) {
    // thrown forward from the ankles, eyes ahead, free arms swept back; hands that carry something keep it
    b.body.rotation.x = 0.34 * d
    b.body.position.z = -0.24 * d
    b.spine.rotation.x += 0.2 * d
    b.chest.rotation.x += 0.12 * d
    b.neck.rotation.x -= 0.2 * d
    b.head.rotation.x -= 0.26 * d
    if (!def.move) for (const [K, q] of [['L', 1], ['R', -1]] as const) {
      b['sh' + K].rotation.set(mix(b['sh' + K].rotation.x, 1.0, d), 0, mix(b['sh' + K].rotation.z, q * 0.3, d))
      b['el' + K].rotation.set(mix(b['el' + K].rotation.x, -0.22, d), 0, 0)
    }
  }

  if (w < 0.5) (r.act ? r.act.legs : def.legs)?.(p)

  // ---- hanging sleeves drop with gravity whatever the forearm does
  hangSleeves(b, s.speed, Math.sin(t * 1.7 + ph) * 0.03)
  ;(r.act?.props ?? def.props)?.(p, w)
  for (const c of def.swing ?? []) {
    const wind = (Math.sin(t * 1.9 + (c.phase ?? 0)) * 0.6 + Math.sin(t * 4.3 + (c.phase ?? 0) * 2) * 0.4) * (c.wind ?? 0.03) * (1 + s.speed * 0.35)
    b[c.bone].rotation.x = c.rest + Math.min(c.max ?? 0.9, (s.speed * 0.16 + a * 0.4) * c.gain) + wind + w * Math.sin(ph * 2 + (c.phase ?? 0)) * 0.05 * c.gain
    b[c.bone].rotation.z = (c.side ?? 0) + THREE.MathUtils.clamp(s.yawRate * 0.05, -0.2, 0.2) * c.gain + wind * 0.5
  }
  if (r.fade > 0) {
    const k = smoothstep(0, 1, r.fade)
    let i = 0
    for (const n in b) (b[n].quaternion.slerp(Q.fromArray(r.from, i), k), b[n].position.lerp(E.fromArray(r.from, i + 4), k), (i += 7))
  }
}
