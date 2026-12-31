// The weapons as things: one per entry in WEAPONS, modelled around the right-hand grip, +Y toward the tip and +Z the edge.
// Made once with the roster's own kit and finishes, and shared by everyone who carries one.
import * as THREE from 'three'
import { ball, block, disc, lock, Model, ringG, rope, sweep, tube, type Geo, type MatKey } from '../explore/characters/kit'
import { getMaterials } from '../explore/characters/materials'
import { WEAPONS, type WeaponId } from './data'

const STEEL = '#d3dae2', IRON = '#5a5f69', GOLD = '#c9a24c', CORD = '#8e2a2e'
type Put = (mat: MatKey, g: Geo, col: string) => void
/** blade from y0 upward, bending away from its edge */
const blade = (y0: number, len: number, wide: number, bend: number) =>
  sweep([[0, 1], [0.35, 0.96], [0.7, 0.9], [0.92, 0.8], [1, 0.12]].map(([t, w]) => ({ p: [0, y0 + len * t, -bend * t * t], a: 0.0045 * (1 - 0.4 * t), b: wide * w, n: 1.3 })), { seg: 10, sub: 4, caps: 3 })
const guardDisc = (put: Put, r: number) => {
  put('metal', disc(r, 0.008, [0, 0.07, 0], [0, 0, 0], 18), IRON)
  put('metal', disc(0.017, 0.024, [0, 0.084, 0]), GOLD)
}
const shaft = (put: Put, y0: number, y1: number, col: string) => {
  put('wood', tube([[0, y0, 0], [0, (y0 + y1) / 2, 0], [0, y1, 0]], [0.0155, 0.0165, 0.0155], { seg: 12, sub: 2 }), col)
  for (const y of [-0.42, -0.3, -0.06, 0.06]) put('cloth', disc(0.018, 0.025, [0, y, 0]), '#20242c')
}
const hilt = (put: Put, y0: number, y1: number, r: number, cord = CORD) => {
  put('cloth', rope([[0, y0, 0], [0, (y0 + y1) / 2, 0], [0, y1, 0]], r, { twist: 1.6, sub: 10 }), cord)
  put('metal', disc(r * 1.15, 0.016, [0, y0, 0]), GOLD)
}
const BUILD: Record<WeaponId, (put: Put) => void> = {
  katana(put) {
    hilt(put, -0.2, 0.06, 0.0155)
    put('metal', disc(0.041, 0.008, [0, 0.07, 0], [0, 0, 0], 18), IRON)
    put('metal', disc(0.017, 0.026, [0, 0.086, 0]), GOLD)
    put('metal', blade(0.095, 0.74, 0.0165, 0.045), STEEL)
  },
  twinBlades(put) {
    hilt(put, -0.075, 0.055, 0.0145)
    put('metal', disc(0.029, 0.007, [0, 0.062, 0], [0, 0, 0], 4), IRON)
    put('metal', blade(0.066, 0.42, 0.015, 0.006), STEEL)
  },
  staff(put) {
    put('wood', tube([[0, -0.85, 0], [0, 0, 0], [0, 0.85, 0]], [0.0155, 0.0175, 0.0155], { seg: 12, sub: 2 }), '#6b4326')
    for (const s of [-1, 1]) {
      put('metal', disc(0.0185, 0.07, [0, s * 0.82, 0]), '#7d6a48')
      put('metal', ball([0, s * 0.855, 0], 0.0175, 10), '#7d6a48')
    }
    for (const y of [-0.38, -0.26, -0.06, 0.06]) put('cloth', disc(0.0188, 0.03, [0, y, 0]), CORD)
  },
  wakizashi(put) {
    hilt(put, -0.09, 0.055, 0.015, '#24443c')
    guardDisc(put, 0.036)
    put('metal', blade(0.082, 0.52, 0.0155, 0.028), STEEL)
  },
  tanto(put) {
    hilt(put, -0.075, 0.05, 0.0145, '#2a2430')
    put('metal', disc(0.021, 0.008, [0, 0.056, 0]), GOLD)
    put('metal', blade(0.06, 0.28, 0.0145, 0.006), STEEL)
  },
  naginata(put) {
    shaft(put, -0.85, 0.84, '#5a1f1c')
    put('metal', disc(0.032, 0.01, [0, 0.84, 0], [0, 0, 0], 16), GOLD)
    put('metal', blade(0.845, 0.48, 0.021, 0.13), STEEL)
    put('cloth', disc(0.0215, 0.09, [0, 0.77, 0]), '#e9dcc0')
  },
  yari(put) {
    shaft(put, -0.95, 1.14, '#2b2320')
    put('metal', sweep([[1.13, 0.012], [1.2, 0.019], [1.3, 0.026], [1.42, 0.016], [1.53, 0.002]].map(([y, b]) => ({ p: [0, y, 0], a: 0.007, b, n: 1.2 })), { seg: 8, sub: 3, caps: 3 }), STEEL)
    put('cloth', disc(0.034, 0.07, [0, 1.06, 0], [0, 0, 0], 14, 0.018), CORD) // a tassel under the head
    put('metal', ball([0, -0.95, 0], 0.02, 10), IRON)
  },
  kanabo(put) {
    hilt(put, -0.24, 0.08, 0.018, '#2d2a2a')
    put('metal', tube([[0, 0.08, 0], [0, 0.5, 0], [0, 0.92, 0]], [0.021, 0.038, 0.05], { seg: 8, sub: 2 }), IRON)
    for (let y = 0; y < 6; y++) for (let i = 0; i < 6; i++) {
      const w = ((i + (y % 2) / 2) / 6) * Math.PI * 2, h = 0.34 + y * 0.105, r = 0.03 + (h - 0.34) * 0.034
      put('metal', ball([Math.cos(w) * r, h, Math.sin(w) * r], 0.0125, 6), '#8d8676')
    }
    put('metal', disc(0.054, 0.02, [0, 0.92, 0]), '#8d8676')
  },
  jitte(put) {
    hilt(put, -0.09, 0.055, 0.0145, '#6e2230')
    put('metal', tube([[0, 0.05, 0], [0, 0.26, 0], [0, 0.46, 0]], [0.0115, 0.0105, 0.0085], { seg: 8, sub: 2 }), IRON)
    put('metal', tube([[0, 0.075, 0], [0, 0.08, 0.042], [0, 0.1, 0.05], [0, 0.155, 0.048]], [0.008, 0.0075, 0.007, 0.004], { seg: 6, sub: 3 }), IRON)
    put('metal', ringG([0, -0.108, 0], 0.017, 0.0035, [0, Math.PI / 2, 0]), GOLD)
  },
  kusarigama(put) {
    put('wood', tube([[0, -0.2, 0], [0, 0.05, 0], [0, 0.31, 0]], [0.0155, 0.0145, 0.0165], { seg: 10, sub: 2 }), '#4d3324')
    put('metal', disc(0.02, 0.05, [0, 0.29, 0]), IRON)
    put('metal', lock([[0, 0.29, 0.01], [0, 0.305, 0.1], [0, 0.275, 0.19], [0, 0.2, 0.26]], [1, 0, 0], 0.045, 0.008, 0.04, 0.9), STEEL)
  },
  nodachi(put) {
    hilt(put, -0.34, 0.06, 0.0165, '#7a1f1f')
    guardDisc(put, 0.046)
    put('metal', blade(0.095, 1.07, 0.0195, 0.085), STEEL)
  },
  tachi(put) {
    hilt(put, -0.24, 0.06, 0.0155, '#4a3568')
    put('metal', disc(0.044, 0.009, [0, 0.07, 0], [0, 0, 0], 4), GOLD)
    put('metal', disc(0.019, 0.05, [0, 0.1, 0]), GOLD)
    put('metal', blade(0.1, 0.82, 0.0165, 0.12), STEEL)
  },
  tessen(put) { // open: overlapping iron leaves about a pivot
    for (let i = -5; i <= 5; i++) {
      const w = i * 0.19, r = 0.2
      put('metal', block(0.004, 0.27, 0.062, [i % 2 ? 0.003 : -0.003, 0.02 + Math.cos(w) * r, Math.sin(w) * r], [w, 0, 0]), i % 2 ? '#8e2a2e' : '#33363d')
      put('metal', block(0.011, 0.012, 0.064, [0, 0.02 + Math.cos(w) * 0.33, Math.sin(w) * 0.33], [w, 0, 0]), GOLD)
    }
    put('metal', tube([[0, -0.08, 0], [0, 0.03, 0]], 0.012, { seg: 8 }), IRON)
    put('metal', ball([0, 0.02, 0], 0.017, 8), GOLD)
  },
  odachi(put) {
    hilt(put, -0.42, 0.06, 0.018, '#efe6d2')
    put('metal', disc(0.056, 0.012, [0, 0.07, 0], [0, 0, 0], 8), GOLD)
    put('metal', disc(0.023, 0.07, [0, 0.11, 0]), GOLD)
    put('metal', blade(0.1, 1.35, 0.0235, 0.12), '#eceaf4')
    for (const y of [-0.3, -0.18, -0.06]) put('metal', disc(0.0205, 0.012, [0, y, 0]), GOLD)
  },
}

const made = new Map<WeaponId, [MatKey, THREE.BufferGeometry][]>()
/** the chain of the kusarigama: links strung from the hand to a weight, in the fighter's own space */
export class Chain {
  static N = 22
  links: THREE.InstancedMesh
  weight: THREE.Mesh
  at = new THREE.Vector3(0.3, 0.8, 0.3)
  constructor() {
    const mat = getMaterials().all.metal
    const m = new Model()
    m.add('metal', ball([0, 0, 0], 0.036, 10), 'body', IRON)
    this.weight = new THREE.Mesh(m.bake().meshes[0][1], mat)
    this.links = new THREE.InstancedMesh(new THREE.TorusGeometry(0.0125, 0.0036, 4, 8), new THREE.MeshStandardMaterial({ color: '#7b808a', metalness: 0.75, roughness: 0.4 }), Chain.N)
    this.links.frustumCulled = false
  }
  /** the middle of the chain has a weight of its own: it trails behind both ends, sags when slack and is pulled in when taut */
  private mid = new THREE.Vector3(0.3, 0.9, 0.3)
  private vel = new THREE.Vector3()
  string(x: number, y: number, z: number, dt: number) {
    const w = this.at, m = this.mid, d = Math.hypot(w.x - x, w.y - y, w.z - z), slack = Math.max(0, 1 - d)
    const k = 260 + 500 * Math.max(0, d - 1), n = Math.ceil(dt / 0.008), h = dt / n
    cv.set((x + w.x) / 2, (y + w.y) / 2 - slack * 0.45, (z + w.z) / 2)
    for (let i = 0; i < n; i++) (cp.copy(cv).sub(m).multiplyScalar(k).addScaledVector(this.vel, -1.1 * Math.sqrt(k)), this.vel.addScaledVector(cp, h), m.addScaledVector(this.vel, h))
    if (m.distanceToSquared(cv) > 1) (m.copy(cv), this.vel.set(0, 0, 0))
    // the curve runs through that middle
    const bx = 2 * m.x - (x + w.x) / 2, by = 2 * m.y - (y + w.y) / 2, bz = 2 * m.z - (z + w.z) / 2
    for (let i = 0; i < Chain.N; i++) {
      const u = (i + 0.5) / Chain.N, a = (1 - u) ** 2, b = 2 * u * (1 - u), e = u * u
      cp.set(a * x + b * bx + e * w.x, a * y + b * by + e * w.y, a * z + b * bz + e * w.z)
      cv.set((1 - u) * (bx - x) + u * (w.x - bx), (1 - u) * (by - y) + u * (w.y - by), (1 - u) * (bz - z) + u * (w.z - bz))
      const l = cv.length() * 2
      cq.setFromUnitVectors(cx, cv.normalize()).multiply(i % 2 ? turnA : turnB)
      this.links.setMatrixAt(i, cm.compose(cp, cq, cs.set(Math.max(1, (l / Chain.N) * 42), 1, 1)))
    }
    this.links.instanceMatrix.needsUpdate = true
    this.weight.position.copy(w)
  }
}
const cp = new THREE.Vector3(), cv = new THREE.Vector3(), cs = new THREE.Vector3(), cx = new THREE.Vector3(1, 0, 0), cq = new THREE.Quaternion(), cm = new THREE.Matrix4()
const turnA = new THREE.Quaternion().setFromAxisAngle(cx, Math.PI / 2), turnB = new THREE.Quaternion()

export interface Arms { right: THREE.Group; left: THREE.Group | null; chain: Chain | null }
export function buildArms(id: WeaponId): Arms {
  if (!made.has(id)) {
    const m = new Model()
    BUILD[id]((mat, g, col) => m.add(mat, g, 'body', col, { ao: [0.9, 1.08] }))
    made.set(id, m.bake().meshes)
  }
  const mats = getMaterials().all, one = () => {
    const g = new THREE.Group()
    for (const [k, geo] of made.get(id)!) {
      const mesh = new THREE.Mesh(geo, mats[k])
      mesh.castShadow = true
      g.add(mesh)
    }
    return g
  }
  return { right: one(), left: WEAPONS[id].grip === 'pair' ? one() : null, chain: id === 'kusarigama' ? new Chain() : null }
}
