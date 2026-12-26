// Four-legged animals: a body lofted from a few measured rings, one shared skeleton layout and planted feet.
// A species is a shape (deer.ts, …) plus poses; everything here is common to all of them.
import * as THREE from 'three'

export type V3 = [number, number, number]
type RGB = THREE.Color

// ---------- skeleton ----------
/** bones 0-6 are the trunk, then three per leg in the order left fore, right fore, left hind, right hind */
export const BODY = 0, CHEST = 1, NECK = 2, NAPE = 3, HEAD = 4, EARL = 5, EARR = 6, TAIL = 7, LEG = 8, /** the outer half of a long tail, for species that have one */ TIP = 20
export const leg = (l: number, part: 0 | 1 | 2) => LEG + l * 3 + part
export interface Frame {
  chest: V3; neck: V3; nape: V3; head: V3; ear: V3; tail: V3; tip?: V3
  /** hip/shoulder, knee/elbow, hock/wrist and toe of the left leg; the right one mirrors it */
  fore: [V3, V3, V3, V3]
  hind: [V3, V3, V3, V3]
}
const flip = ([x, y, z]: V3, s: number): V3 => [x * s, y, z]
const legJoints = (f: Frame, l: number) => (l < 2 ? f.fore : f.hind).map((p) => flip(p, l % 2 ? -1 : 1))

// ---------- skin ----------
/** a ring of the loft: centre, half width, height above and below the centre, colours (back, flank, belly), bones */
export interface Ring { p: V3; r: [number, number, number]; c: [RGB, RGB, RGB]; b: [number, number, number]; /** how much of the coat's pattern shows */ m?: number }
const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)

export class Skin {
  private pos: number[] = []; private col: number[] = []; private mark: number[] = []; private si: number[] = []; private sw: number[] = []; private idx: number[] = []
  private vert(p: THREE.Vector3, c: RGB, m: number, a: number, b: number, w: number) {
    this.pos.push(p.x, p.y, p.z); this.col.push(c.r, c.g, c.b); this.mark.push(m)
    this.si.push(a, b, 0, 0); this.sw.push(1 - w, w, 0, 0)
    return this.pos.length / 3 - 1
  }
  /** a smooth tube through the rings, `sub` steps between two of them */
  loft(rings: Ring[], seg: number, sub: number) {
    const n = (rings.length - 1) * sub, at = (i: number) => rings[Math.max(0, Math.min(rings.length - 1, i))]
    const P = Array.from({ length: n + 1 }, (_, k) => {
      const i = Math.min(rings.length - 2, Math.floor(k / sub)), t = k / sub - i, q = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      const mix = (f: (r: Ring) => number) => cr(f(q[0]), f(q[1]), f(q[2]), f(q[3]), t)
      return { i, t, p: new THREE.Vector3(mix((r) => r.p[0]), mix((r) => r.p[1]), mix((r) => r.p[2])), r: [0, 1, 2].map((j) => Math.max(0.0015, mix((r) => r.r[j]))) }
    })
    const T = new THREE.Vector3(), X = new THREE.Vector3(), U = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color(), d = new THREE.Color()
    let last = -1
    for (let k = 0; k <= n; k++) {
      const { i, t, p, r } = P[k], A = rings[i], B = rings[i + 1]
      T.subVectors(P[Math.min(n, k + 1)].p, P[Math.max(0, k - 1)].p).normalize()
      X.set(1, 0, 0).addScaledVector(T, -T.x).normalize()
      U.crossVectors(T, X) // the animal's upper side: up on the trunk, back on a neck or leg
      if (!this.pos.length || k === 0) last = -1
      // weights glide from one ring's bones to the next
      const wa = A.b[0] === B.b[0] && A.b[1] === B.b[1] ? A.b[2] + (B.b[2] - A.b[2]) * t : t < 0.5 ? A.b[2] : B.b[2], bones = A.b[0] === B.b[0] && A.b[1] === B.b[1] ? A.b : t < 0.5 ? A.b : B.b
      const base = this.pos.length / 3
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2, s = Math.sin(a), h = Math.cos(a)
        v.copy(p).addScaledVector(X, s * r[0]).addScaledVector(U, h * (h > 0 ? r[1] : r[2]))
        const tone = (R: Ring, o: RGB) => (h > 0 ? o.copy(R.c[1]).lerp(R.c[0], Math.min(1, h * 1.5)) : o.copy(R.c[1]).lerp(R.c[2], Math.min(1, Math.max(0, -h * 2.2 - 0.6))))
        this.vert(v, tone(A, c).lerp(tone(B, d), t), (A.m ?? 0) * (1 - t) + (B.m ?? 0) * t, bones[0], bones[1], wa)
      }
      if (last >= 0) for (let j = 0; j < seg; j++) {
        const a = last + j, b = last + ((j + 1) % seg), e = base + j, f = base + ((j + 1) % seg)
        this.idx.push(a, e, b, b, e, f)
      }
      last = base
      if (k === 0 || k === n) {
        const mid = this.vert(p, c, (k ? B : A).m ?? 0, bones[0], bones[1], wa)
        for (let j = 0; j < seg; j++) this.idx.push(...(k ? [base + ((j + 1) % seg), base + j, mid] : [base + j, base + ((j + 1) % seg), mid]))
      }
    }
  }
  ball(p: V3, r: V3, c: RGB, bone: number, seg = 8) {
    const g = new THREE.SphereGeometry(1, seg, Math.max(4, seg - 2)), a = g.attributes.position, v = new THREE.Vector3(), o = this.pos.length / 3
    for (let i = 0; i < a.count; i++) this.vert(v.fromBufferAttribute(a, i).multiply(new THREE.Vector3(...r)).add(new THREE.Vector3(...p)), c, 0, bone, bone, 0)
    for (const i of g.index!.array) this.idx.push(o + i)
  }
  /** a thin sheet: rows of points, all rows equally long; drawn from both sides */
  sheet(rows: { p: V3; c: RGB; b: [number, number, number]; m?: number }[][]) {
    const base = this.pos.length / 3, v = new THREE.Vector3(), w = rows[0].length
    for (const row of rows) for (const q of row) this.vert(v.set(...q.p), q.c, q.m ?? 0, ...q.b)
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) {
      const a = base + i * w + j
      this.idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('mark', new THREE.Float32BufferAttribute(this.mark, 1))
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    return g
  }
}

// ---------- pose ----------
/** a pose is a plain list of numbers, so any two can be blended: trunk values, then forward/lift/tilt for each foot */
export const Y = 0, Z = 1, PITCH = 2, CHY = 3, CHP = 4, NKP = 5, NKY = 6, NPP = 7, HDP = 8, HDY = 9, TLP = 10, TLY = 11, EAR = 12, FOOT = 13, TPP = 25, TPY = 26, N = 27
export type Pose = Float32Array

interface Limb { hip: [number, number]; up: number; low: number; foot: [number, number]; toe: [number, number]; aU: number; aL: number; side: number }
const ang = (y: number, z: number) => Math.atan2(z, y) // turning a bone by +x adds to this
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Beast {
  root = new THREE.Group()
  bones: THREE.Bone[] = []
  mesh: THREE.SkinnedMesh
  private limbs: Limb[]
  private bodyY: number
  constructor(f: Frame, geo: THREE.BufferGeometry, mat: THREE.Material, reach: number) {
    const at: V3[] = [[0, f.tail[1], 0], f.chest, f.neck, f.nape, f.head, f.ear, flip(f.ear, -1), f.tail], parent = [-1, BODY, CHEST, NECK, NAPE, HEAD, HEAD, BODY]
    this.bodyY = f.tail[1]
    for (let l = 0; l < 4; l++) legJoints(f, l).slice(0, 3).forEach((p, i) => (at.push(p), parent.push(i ? leg(l, (i - 1) as 0 | 1) : BODY)))
    if (f.tip) at.push(f.tip), parent.push(TAIL)
    at.forEach((p, i) => {
      const b = new THREE.Bone(), q = parent[i] < 0 ? [0, 0, 0] : at[parent[i]]
      b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2])
      this.bones.push(b)
      if (parent[i] >= 0) this.bones[parent[i]].add(b)
    })
    this.limbs = [0, 1, 2, 3].map((l) => {
      const [h, k, a, t] = legJoints(f, l), aU = ang(k[1] - h[1], k[2] - h[2])
      return {
        hip: [h[1] - this.bodyY, h[2]], up: Math.hypot(k[1] - h[1], k[2] - h[2]), low: Math.hypot(a[1] - k[1], a[2] - k[2]), foot: [t[1] - a[1], t[2] - a[2]], toe: [t[1], t[2]],
        aU, aL: ang(a[1] - k[1], a[2] - k[2]), side: Math.sign(wrap(aU - ang(a[1] - h[1], a[2] - h[2]))),
      }
    })
    this.mesh = new THREE.SkinnedMesh(geo, mat)
    this.mesh.add(this.bones[0])
    this.mesh.updateMatrixWorld(true)
    this.mesh.bind(new THREE.Skeleton(this.bones), this.mesh.matrixWorld)
    // a fixed ball: working it out from the bones every frame would cost more than the pose
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.bodyY * 0.8, 0), reach)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.root.add(this.mesh)
  }
  apply(p: Pose) {
    const b = this.bones, pitch = p[PITCH], c = Math.cos(-pitch), s = Math.sin(-pitch)
    b[BODY].position.set(0, this.bodyY + p[Y], p[Z])
    b[BODY].rotation.x = pitch
    b[CHEST].rotation.set(p[CHP], p[CHY], 0)
    b[NECK].rotation.set(p[NKP], p[NKY], 0)
    b[NAPE].rotation.set(p[NPP], p[NKY] * 0.6, 0)
    b[HEAD].rotation.set(p[HDP], p[HDY], 0)
    b[EARL].rotation.set(p[EAR], 0, p[EAR] * 0.5)
    b[EARR].rotation.set(p[EAR], 0, -p[EAR] * 0.5)
    b[TAIL].rotation.set(p[TLP], b[TIP] ? p[TLY] : 0, b[TIP] ? 0 : p[TLY])
    if (b[TIP]) b[TIP].rotation.set(p[TPP], p[TPY], 0)
    for (let l = 0; l < 4; l++) {
      const L = this.limbs[l], q = FOOT + l * 3
      // where the toe is wanted, seen from the tilted body
      const wy = L.toe[0] + p[q + 1] - this.bodyY - p[Y], wz = L.toe[1] + p[q] - p[Z]
      const ty = wy * c - wz * s, tz = wy * s + wz * c, tilt = p[q + 2] - pitch, ct = Math.cos(tilt), st = Math.sin(tilt)
      const ay = ty - (L.foot[0] * ct - L.foot[1] * st) - L.hip[0], az = tz - (L.foot[0] * st + L.foot[1] * ct) - L.hip[1]
      const d = Math.min((L.up + L.low) * 0.998, Math.max(Math.abs(L.up - L.low) * 1.02, Math.hypot(ay, az)))
      const u = ang(ay, az) + L.side * Math.acos(THREE.MathUtils.clamp((L.up * L.up + d * d - L.low * L.low) / (2 * L.up * d), -1, 1))
      const to = ang(ay, az), ky = Math.cos(u) * L.up, kz = Math.sin(u) * L.up, low = ang(Math.cos(to) * d - ky, Math.sin(to) * d - kz)
      const ru = wrap(u - L.aU), rl = wrap(low - L.aL - ru)
      b[leg(l, 0)].rotation.x = ru
      b[leg(l, 1)].rotation.x = rl
      b[leg(l, 2)].rotation.x = wrap(tilt - ru - rl)
    }
  }
}

/** feet for a gait: `phase` runs 0-1 per stride, `at` is each leg's place in it, `duty` the share spent on the ground */
export function gait(p: Pose, phase: number, at: number[], duty: number, reach: number, lift: number, fold: [number, number]) {
  for (let l = 0; l < 4; l++) {
    const t = (((phase + at[l]) % 1) + 1) % 1, q = FOOT + l * 3
    if (t < duty) p[q] += reach * (1 - (2 * t) / duty)
    else {
      const k = (t - duty) / (1 - duty), a = Math.sin(k * Math.PI)
      p[q] += reach * (-1 + 2 * k * k * (3 - 2 * k))
      p[q + 1] += lift * a
      p[q + 2] += fold[l < 2 ? 0 : 1] * a * (1 - k * 0.6)
    }
  }
}
