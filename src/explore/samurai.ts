// The explorer: a low-poly samurai built from merged, vertex-coloured primitives (12 meshes, one material)
// on a small procedural skeleton of groups. Animation is procedural — gait phase is driven by distance
// travelled, so feet never skate, and every pose (idle, walk, run, jump, fall, land) is a blend.
import * as THREE from 'three'
import { colored, mergeGeometries, place } from '../lib/geometry'
import { injectFog } from '../env/heightFog'
import { env } from '../env/environment'

const COL = {
  kimono: '#2d3a5c', kimonoDeep: '#222c47', lining: '#7c2233', juban: '#e9e3d4',
  hakama: '#403e46', hakamaFold: '#323038', obi: '#6f1f2c', skin: '#dcb08b', hair: '#16120f',
  band: '#8e2334', tabi: '#ebe5d6', straw: '#b39a63', saya: '#151113', tsuka: '#3a1c22', tsuba: '#a88536', cord: '#8e2334',
}

type G = THREE.BufferGeometry
const cyl = (rt: number, rb: number, h: number, seg = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)
const sph = (r: number, w = 12, h = 9, t0 = 0, t1 = Math.PI) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, t0, t1)
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const part = (g: G, color: string, x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => {
  g.deleteAttribute('uv')
  return colored(place(g, x, y, z, ry, sx, sy, sz, rx, rz), color)
}
const merge = (gs: G[]) => mergeGeometries(gs)!

/** One sword (katana or wakizashi) along local +z = hilt end, then tilted and hung at the left hip. */
function sword(len: number, x: number, y: number, z: number, tilt: number, yaw: number): G {
  const g = merge([
    part(cyl(0.019, 0.021, 0.24 * len, 6), COL.tsuka, 0, 0, 0.17 * len, 0, 1, 1, 1, Math.PI / 2),
    part(cyl(0.046, 0.046, 0.012, 10), COL.tsuba, 0, 0, 0.045, 0, 1, 1, 1, Math.PI / 2),
    part(cyl(0.022, 0.018, 0.78 * len, 6), COL.saya, 0, 0, -0.36 * len, 0, 1, 1, 1, Math.PI / 2),
    part(cyl(0.024, 0.024, 0.03, 6), COL.cord, 0, 0, -0.02, 0, 1, 1, 1, Math.PI / 2),
  ])
  g.rotateX(tilt)
  g.rotateY(yaw)
  g.translate(x, y, z)
  return g
}

function buildGeometry() {
  // pelvis: obi belt, hakama skirt (pleated hint), back plate, both swords at the left hip (+x)
  const pelvis = merge([
    part(cyl(0.205, 0.215, 0.13), COL.obi, 0, 0.03, 0, 0, 1, 1, 0.78),
    part(box(0.24, 0.05, 0.03), COL.lining, 0, 0.06, 0.165),
    part(box(0.16, 0.09, 0.06), COL.obi, 0, 0.03, -0.175),
    part(cyl(0.2, 0.32, 0.52, 12, true), COL.hakama, 0, -0.24, 0, 0, 1, 1, 0.82),
    ...[-0.12, -0.04, 0.04, 0.12].map((x) => part(box(0.012, 0.5, 0.012), COL.hakamaFold, x, -0.24, 0.205 + Math.abs(x) * 0.1, 0, 1, 1, 1, -0.17)),
    part(box(0.25, 0.14, 0.03), COL.hakama, 0, -0.01, -0.18),
    sword(0.92, 0.215, -0.02, 0.05, -0.78, 0.1),
    sword(0.64, 0.175, 0.0, 0.08, -0.62, 0.16),
  ])
  // torso: kimono with rounded shoulders, crossed collar (white juban under navy), burgundy-lined edges
  const torso = merge([
    part(cyl(0.2, 0.19, 0.46, 12), COL.kimono, 0, 0.24, 0, 0, 1, 1, 0.74),
    part(sph(0.2, 12, 6, 0, Math.PI / 2), COL.kimono, 0, 0.44, 0, 0, 1.2, 0.42, 0.76),
    part(box(0.05, 0.3, 0.02), COL.juban, 0.035, 0.36, 0.14, 0, 1, 1, 1, 0, -0.5),
    part(box(0.05, 0.3, 0.02), COL.juban, -0.035, 0.36, 0.14, 0, 1, 1, 1, 0, 0.5),
    part(box(0.065, 0.42, 0.02), COL.kimonoDeep, 0.075, 0.3, 0.148, 0, 1, 1, 1, 0, -0.52),
    part(box(0.065, 0.42, 0.02), COL.kimonoDeep, -0.075, 0.3, 0.145, 0, 1, 1, 1, 0, 0.52),
    part(box(0.012, 0.42, 0.024), COL.lining, 0.105, 0.3, 0.15, 0, 1, 1, 1, 0, -0.52),
    part(cyl(0.056, 0.06, 0.13, 8), COL.skin, 0, 0.53, 0.0),
  ])
  // head: face, hair cap, topknot + short tail, hachimaki band, simple features
  const head = merge([
    part(sph(0.105, 14, 10), COL.skin, 0, 0.04, 0.012, 0, 0.92, 1.08, 1),
    part(sph(0.114, 14, 8, 0, Math.PI * 0.56), COL.hair, 0, 0.055, -0.006, 0, 0.98, 1.04, 1.04, -0.42),
    part(cyl(0.021, 0.024, 0.11, 6), COL.hair, 0, 0.17, -0.02, 0, 1, 1, 1, Math.PI / 2 - 0.25),
    part(sph(0.03, 8, 6), COL.hair, 0, 0.155, -0.075),
    part(cyl(0.02, 0.006, 0.16, 6), COL.hair, 0, 0.09, -0.135, 0, 1, 1, 1, 0.35),
    part(cyl(0.118, 0.118, 0.026, 16, true), COL.band, 0, 0.1, 0.0, 0, 0.96, 1, 1.02, -0.18),
    part(box(0.022, 0.009, 0.012), COL.hair, 0.036, 0.052, 0.109),
    part(box(0.022, 0.009, 0.012), COL.hair, -0.036, 0.052, 0.109),
    part(box(0.03, 0.007, 0.01), COL.hair, 0.037, 0.074, 0.106, 0, 1, 1, 1, 0, 0.18),
    part(box(0.03, 0.007, 0.01), COL.hair, -0.037, 0.074, 0.106, 0, 1, 1, 1, 0, -0.18),
    part(box(0.016, 0.03, 0.02), COL.skin, 0, 0.03, 0.115),
  ])
  const tails = merge([
    part(box(0.026, 0.2, 0.005), COL.band, 0.018, -0.1, 0, 0, 1, 1, 1, 0, 0.08),
    part(box(0.026, 0.16, 0.005), COL.band, -0.016, -0.08, 0, 0, 1, 1, 1, 0, -0.1),
  ])
  // arms: flared kimono sleeve with a burgundy cuff lining; forearm + hand
  const upperArm = merge([
    part(cyl(0.07, 0.105, 0.36, 10, true), COL.kimono, 0, -0.17, 0),
    part(cyl(0.103, 0.103, 0.025, 10, true), COL.lining, 0, -0.345, 0),
    part(sph(0.075, 10, 6, 0, Math.PI / 2), COL.kimono, 0, 0.0, 0),
  ])
  const forearm = merge([part(cyl(0.04, 0.034, 0.24, 8), COL.skin, 0, -0.12, 0), part(box(0.055, 0.09, 0.042), COL.skin, 0, -0.27, 0.005)])
  // legs: hakama thigh, wide lower trouser, tabi + waraji
  const thigh = merge([part(cyl(0.12, 0.15, 0.44, 10), COL.hakama, 0, -0.21, 0)])
  const shin = merge([
    part(cyl(0.15, 0.175, 0.37, 10, true), COL.hakama, 0, -0.17, 0),
    part(cyl(0.05, 0.05, 0.08, 8), COL.tabi, 0, -0.39, 0),
    part(box(0.085, 0.055, 0.2), COL.tabi, 0, -0.435, 0.045),
    part(box(0.1, 0.018, 0.23), COL.straw, 0, -0.469, 0.045),
    part(box(0.012, 0.012, 0.12), COL.cord, 0, -0.43, 0.11, 0, 1, 1, 1, 0.5),
  ])
  return { pelvis, torso, head, tails, upperArm, forearm, thigh, shin }
}

/** Standard material, plus a faint sky-tinted rim so the dark kimono still reads at night (no extra lights). */
function samuraiMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 })
  const uRim = { value: new THREE.Color() }
  m.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uRim = uRim
    s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float rimF = 1.0 - saturate(dot(normalize(vViewPosition), normal));
      totalEmissiveRadiance += uRim * (rimF * rimF * rimF);`,
    )
  }
  m.customProgramCacheKey = () => 'samurai-rim'
  return { m, uRim }
}

export type SamuraiRig = ReturnType<typeof buildSamurai>

export function buildSamurai() {
  const g = buildGeometry()
  const { m: mat, uRim } = samuraiMaterial()
  const mesh = (geo: G) => {
    const o = new THREE.Mesh(geo, mat)
    o.castShadow = o.receiveShadow = true
    return o
  }
  const grp = (parent: THREE.Object3D, x: number, y: number, z: number, child?: G) => {
    const o = new THREE.Group()
    o.position.set(x, y, z)
    if (child) o.add(mesh(child))
    parent.add(o)
    return o
  }
  const root = new THREE.Group()
  const body = grp(root, 0, 0, 0)
  const pelvis = grp(body, 0, 0.96, 0, g.pelvis)
  const torso = grp(body, 0, 0.98, 0, g.torso)
  const head = grp(torso, 0, 0.6, 0, g.head)
  const tails = grp(head, 0, 0.1, -0.12, g.tails)
  const arm = (s: number) => {
    const sh = grp(torso, s * 0.255, 0.42, 0, g.upperArm)
    const el = grp(sh, 0, -0.29, 0, g.forearm)
    return { sh, el }
  }
  const leg = (s: number) => {
    const hip = grp(body, s * 0.1, 0.92, 0, g.thigh)
    const knee = grp(hip, 0, -0.44, 0, g.shin)
    return { hip, knee }
  }
  // character's left is +x (facing +z)
  const rig = { root, body, pelvis, torso, head, tails, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1), mat, uRim, phase: 0, land: 0, air: 0, turn: 0 }
  return rig
}

export interface MotionState {
  /** horizontal speed actually achieved this frame (m/s) */
  speed: number
  grounded: boolean
  vy: number
  /** yaw change rate (rad/s) — the body banks into turns */
  yawRate: number
  t: number
}

export const WALK = 2.0
export const RUN = 4.8
const ease = (a: number, b: number, k: number) => a + (b - a) * k

/** Pose the rig for this frame. Pure procedural blend of idle / gait / airborne / landing layers. */
export function animateSamurai(r: SamuraiRig, s: MotionState, dt: number) {
  const k = (rate: number) => 1 - Math.exp(-rate * dt)
  // gait phase advances with distance: one cycle = two steps = one stride
  const runW = THREE.MathUtils.smoothstep(s.speed, WALK + 0.3, RUN - 0.4)
  const stride = ease(1.45, 2.5, runW)
  if (s.grounded) r.phase += (s.speed / stride) * Math.PI * 2 * dt
  const moveW = THREE.MathUtils.smoothstep(s.speed, 0.05, 0.9)
  r.air = ease(r.air, s.grounded ? 0 : 1, k(s.grounded ? 18 : 10))
  r.land *= Math.exp(-dt * 6)
  r.turn = ease(r.turn, THREE.MathUtils.clamp(-s.yawRate * 0.035 * Math.min(s.speed, 5), -0.22, 0.22), k(6))
  const ph = r.phase, sn = Math.sin(ph), t = s.t

  const thighA = ease(0.42, 0.85, runW) * moveW, kneeA = ease(0.75, 1.45, runW) * moveW
  const armA = ease(0.32, 0.8, runW) * moveW, elbow = ease(0.25, 1.45, runW)
  const bob = ease(0.032, 0.075, runW) * moveW, lean = ease(0.05, 0.3, runW) * moveW, twist = ease(0.08, 0.14, runW) * moveW
  const breathe = Math.sin(t * 1.7)

  // legs (left uses ph, right ph+π); knee folds during the swing
  const legPose = (l: { hip: THREE.Group; knee: THREE.Group }, p: number) => {
    const sp = Math.sin(p), cp = Math.cos(p)
    l.hip.rotation.x = -thighA * sp
    l.knee.rotation.x = 0.06 + kneeA * Math.max(0, Math.cos(p - 0.35)) * (0.55 + 0.45 * Math.max(0, cp))
  }
  legPose(r.legL, ph)
  legPose(r.legR, ph + Math.PI)

  // body: bob, lean, bank; idle weight shift
  const idleW = 1 - moveW
  r.body.position.y = -bob * (1 - Math.cos(2 * ph)) * 0.5 - r.land * 0.24 + idleW * breathe * 0.004
  r.body.position.x = idleW * Math.sin(t * 0.45) * 0.015
  r.body.rotation.z = r.turn + idleW * Math.sin(t * 0.45) * 0.012
  r.torso.rotation.x = lean + r.land * 0.4 + idleW * 0.02
  r.torso.rotation.y = twist * sn
  r.pelvis.rotation.y = -twist * 0.5 * sn
  r.torso.scale.set(1 + breathe * 0.008 * idleW, 1 + breathe * 0.012, 1 + breathe * 0.012)
  // head stays level, glances around when idle
  r.head.rotation.y = -twist * sn * 0.8 + idleW * Math.sin(t * 0.31) * 0.28
  r.head.rotation.x = -lean * 0.6 + idleW * Math.sin(t * 0.23 + 1) * 0.06
  // headband tails stream back with speed and wind
  r.tails.rotation.x = -0.15 - Math.min(1.2, s.speed * 0.22 + r.air * 0.6) + Math.sin(t * 7 + ph) * 0.08 * (0.3 + moveW)

  // right arm swings opposite the left leg; left hand rests on the katana hilt (thumb on the tsuba)
  r.armR.sh.rotation.x = -armA * sn - 0.05
  r.armR.sh.rotation.z = -0.1 - breathe * 0.01
  r.armR.el.rotation.x = -(0.15 + elbow * (0.4 + 0.6 * moveW))
  r.armL.sh.rotation.x = 0.18 - 0.05 * sn * moveW
  r.armL.sh.rotation.z = 0.14
  r.armL.el.rotation.x = -1.25 - 0.08 * runW
  r.armL.el.rotation.z = -0.25

  // airborne: rising tuck → falling reach, blended by vertical speed
  if (r.air > 0.01) {
    const fall = THREE.MathUtils.smoothstep(-s.vy, -1, 5)
    const a = r.air
    const thL = ease(-0.75, -0.35, fall), thR = ease(-0.15, 0.1, fall), knL = ease(1.2, 0.45, fall), knR = ease(0.55, 0.35, fall)
    r.legL.hip.rotation.x = ease(r.legL.hip.rotation.x, thL, a)
    r.legR.hip.rotation.x = ease(r.legR.hip.rotation.x, thR, a)
    r.legL.knee.rotation.x = ease(r.legL.knee.rotation.x, knL, a)
    r.legR.knee.rotation.x = ease(r.legR.knee.rotation.x, knR, a)
    r.armR.sh.rotation.x = ease(r.armR.sh.rotation.x, ease(-0.5, -0.9, fall), a)
    r.armR.sh.rotation.z = ease(r.armR.sh.rotation.z, ease(-0.35, -0.95, fall), a)
    r.armL.sh.rotation.z = ease(r.armL.sh.rotation.z, ease(0.2, 0.6, fall), a)
    r.torso.rotation.x = ease(r.torso.rotation.x, ease(0.12, -0.05, fall), a)
  }
  // landing absorbs the impact: hips drop, knees fold, torso folds forward
  if (r.land > 0.01) {
    for (const l of [r.legL, r.legR]) {
      l.hip.rotation.x -= r.land * 0.85
      l.knee.rotation.x += r.land * 1.45
    }
    r.armR.sh.rotation.z -= r.land * 0.3
  }
}

/** Night rim + first-person hiding (colour off, shadow kept). */
export function updateSamuraiLook(r: SamuraiRig, hidden: boolean) {
  r.uRim.value.copy(env.c.hemiSky).multiplyScalar(0.06 + env.u.uLamps.value * 0.3)
  if (r.mat.colorWrite === hidden) {
    r.mat.colorWrite = !hidden
    r.mat.depthWrite = !hidden
  }
}
