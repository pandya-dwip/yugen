// The weapons as things: one per entry in WEAPONS, modelled around the right-hand grip, +Y toward the tip and +Z the edge.
// Made once with the roster's own kit and finishes, and shared by everyone who carries one.
import * as THREE from 'three'
import { ball, disc, Model, rope, sweep, tube, type Geo, type MatKey } from '../explore/characters/kit'
import { getMaterials } from '../explore/characters/materials'
import { WEAPONS, type WeaponId } from './data'

const STEEL = '#d3dae2', IRON = '#5a5f69', GOLD = '#c9a24c', CORD = '#8e2a2e'
type Put = (mat: MatKey, g: Geo, col: string) => void
/** blade from y0 upward, bending away from its edge */
const blade = (y0: number, len: number, wide: number, bend: number) =>
  sweep([[0, 1], [0.35, 0.96], [0.7, 0.9], [0.92, 0.8], [1, 0.12]].map(([t, w]) => ({ p: [0, y0 + len * t, -bend * t * t], a: 0.0045 * (1 - 0.4 * t), b: wide * w, n: 1.3 })), { seg: 10, sub: 4, caps: 3 })
const hilt = (put: Put, y0: number, y1: number, r: number) => {
  put('cloth', rope([[0, y0, 0], [0, (y0 + y1) / 2, 0], [0, y1, 0]], r, { twist: 1.6, sub: 10 }), CORD)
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
}

const made = new Map<WeaponId, [MatKey, THREE.BufferGeometry][]>()
export interface Arms { right: THREE.Group; left: THREE.Group | null }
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
  return { right: one(), left: WEAPONS[id].grip === 'pair' ? one() : null }
}
