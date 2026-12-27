// Builds what the scene needs before it is mounted, in slices, while workers do the islands: the page keeps breathing and
// nothing is waited for twice. Every builder caches its result, so the components simply pick it up.
import { world } from '../explore/collision'
import { arenaBuilds } from './arena'
import { homesBuild } from './Architecture'
import { districtsBuild } from './districts'
import { dragonBuilds } from './dragonHail'
import { expansionBuilds } from './expansion'
import { frontierBuilds } from './frontier'
import { jobsDone } from '../jobs'
import { lampsBuild } from './lamps'
import { villageBuild } from './village'

const breathe = () => new Promise<void>((r) => setTimeout(r))
let started: Promise<void> | undefined
export const prepareWorld = () => (started ??= (async () => {
  for (const step of [villageBuild, districtsBuild, frontierBuilds, arenaBuilds, dragonBuilds, expansionBuilds, homesBuild, world, lampsBuild]) {
    await breathe()
    step()
  }
  await jobsDone()
})())
