// Who sits in which cell of Dragon Hail, and their days, laid out in the cell's own frame (x along the row, +z toward the
// bars, which stand at z = 1.9). Kept within reach of a visitor at the bars.
import { DH, dhl, dragonHail } from '../scene/world'
import type { NpcPlacement } from './Inhabitants'
import type { Routine } from './routines'

type P2 = [number, number]
/** the two rows of cells, as built in scene/dragonHail.ts */
const WEST = { x: -17.4, z: -13, ry: Math.PI / 2, n: 5, bay: 4 }, EAST = { x: 17.4, z: -10.2, ry: -Math.PI / 2, n: 4, bay: 3.9 }
/** cell floor above the island's nominal top: the yard, then the slab */
export const CELL_FLOOR = 0.18
const Y = dragonHail.topY + 0.5 + CELL_FLOOR
const HOME: P2 = [0.153, 1]

interface Inmate { id: string; row: typeof WEST; cell: number; pace: number; day: Routine['day'] }
const INMATES: Inmate[] = [
  { id: 'bandit', row: WEST, cell: 4, pace: 1.0, day: ['bars left right', 'bars right bars left', 'bars slump', 'slump slump bars'] },
  { id: 'pickpocket', row: WEST, cell: 3, pace: 1.0, day: ['beg left slump', 'beg bars right', 'beg slump', 'slump'] },
  { id: 'oldInmate', row: WEST, cell: 1, pace: 0.5, day: ['slump left', 'slump bars', 'slump still', 'slump'] },
  { id: 'smuggler', row: EAST, cell: 0, pace: 1.1, day: ['left right bars', 'bars left right slump', 'right left bars', 'slump bars'] },
  { id: 'heretic', row: EAST, cell: 1, pace: 0.7, day: ['still', 'still right', 'still bars', 'still'] },
  { id: 'ronin', row: EAST, cell: 3, pace: 0.9, day: ['still left', 'right slump left', 'still slump', 'slump'] },
]
/** cell frame → world */
const at = ({ row: { x, z, ry, n, bay }, cell }: Inmate, [a, b]: P2): P2 => {
  const u = (cell + 0.5 - n / 2) * bay + a, c = Math.cos(ry), s = Math.sin(ry)
  return dhl(x + u * c + b * s, z - u * s + b * c)
}

export const prisonPlacements = (build: (id: string) => NpcPlacement['build']): NpcPlacement[] =>
  INMATES.map((p) => { const [x, z] = at(p, HOME); return { id: p.id, x, z, y: Y, yaw: DH.yaw + p.row.ry, r: 0.3, build: build(p.id) } })

export const PRISON_DAYS: Record<string, Routine> = Object.fromEntries(INMATES.map((p) => {
  const [hx, hz] = at(p, HOME), off = (q: P2): P2 => { const [x, z] = at(p, q); return [x - hx, z - hz] }
  return [p.id, {
    pace: p.pace,
    trail: ([[-1.05, 0.75], HOME, [HOME[0], 1.55], HOME, [1.05, 0.75]] as P2[]).map(off),
    spots: {
      left: { at: 0, face: off([-0.6, 3]), secs: 5 },
      right: { at: 4, face: off([0.6, 3]), secs: 5 },
      bars: { at: 2, face: off([HOME[0], 3]), act: 'bars', secs: 26 },
      beg: { at: 2, face: off([HOME[0], 3]), act: 'beg', secs: 24 },
      slump: { at: 4, face: off([0.6, 3]), act: 'slump', secs: 45 },
      still: { at: 1, face: off([HOME[0], 3]), act: 'still', secs: 60 },
    },
    day: p.day,
  } satisfies Routine]
}))
