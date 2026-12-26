// Where grass can stand. The terrain's say in it is worked out by a worker; what the buildings cover is taken out afterwards.
import { fbm2, rng } from '../lib/noise'
import { covered, isOpen, type Level } from './world'

export function scatter(L: Level, count: number, seed: number, accept: (x: number, z: number, r: () => number) => boolean) {
  const r = rng(seed)
  const out: [number, number][] = []
  const R = L.span
  let tries = 0
  for (; out.length < count && tries < count * 30; tries++) {
    const x = L.cx + (r() * 2 - 1) * R, z = L.cz + (r() * 2 - 1) * R
    if (accept(x, z, r)) out.push([x, z])
  }
  return out
}

const grassy = (L: Level) => (x: number, z: number, r: () => number) => fbm2(x * 0.33 + 5, z * 0.33, 2) > -0.42 + r() * 0.2 && isOpen(L, x, z, 0.08)
/** every spot the terrain allows, in scatter order, whatever stands on it; `cut` = stopped before the last try */
export function turf(L: Level) {
  const spots: number[] = [], accept = grassy(L), r = rng(L.seed), R = L.span, n = L.veg.grass
  let tries = 0
  for (; spots.length < n * 6 && tries < n * 30; tries++) {
    const x = L.cx + (r() * 2 - 1) * R, z = L.cz + (r() * 2 - 1) * R
    if (accept(x, z, r)) spots.push(x, z)
  }
  return { spots: new Float64Array(spots), cut: tries < n * 30 }
}
export type Turf = ReturnType<typeof turf>

/** the island's tufts: the first ones no building covers */
export function grassSpots(L: Level, { spots, cut }: Turf) {
  const out: [number, number][] = [], n = L.veg.grass
  for (let i = 0; i < spots.length && out.length < n; i += 2) if (!covered(L, spots[i], spots[i + 1])) out.push([spots[i], spots[i + 1]])
  if (out.length === n || !cut) return out
  const accept = grassy(L)
  return scatter(L, n, L.seed, (x, z, r) => accept(x, z, r) && !covered(L, x, z))
}
