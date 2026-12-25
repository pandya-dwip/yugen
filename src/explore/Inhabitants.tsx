// Places and animates all 7 unique NPC inhabitants across Yūgen's major islands.
// Each character stands on its true surface (terrain or elevated wooden deck) with collision proxies
// exported to collision.ts so the playable Samurai walks naturally around them.
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { dl, gtl, heightAt, hl, ml, mnl, sl, vl, greatTree, mountain } from '../scene/world'
import {
  buildCaretaker,
  buildMountainKeeper,
  buildOldMaster,
  buildPlayfulWanderer,
  buildResident,
  buildRogueNinja,
  buildMusician,
  updateNpcRim,
  type NpcRig,
} from './npcs'
import { surfaceAt } from './collision'
import { explore } from './store'

export interface NpcPlacement {
  id: string
  x: number
  z: number
  /** exact world Y (undefined = sample highest surface below yMax) */
  y?: number
  yMax?: number
  yaw: number
  r: number
  build: () => NpcRig
}

/** Canonical placements — verified clear of buildings, lanterns, ponds, bridges, and paths. */
export const NPC_PLACEMENTS: NpcPlacement[] = [
  // A. Grand Mansion — Old Master inside the stone-paved private training courtyard, facing the pond & court
  { id: 'oldMaster', x: ml(5.0, 5.8)[0], z: ml(5.0, 5.8)[1], yMax: 2, yaw: -2.4, r: 0.36, build: buildOldMaster },
  // B. Samurai Training Island — Rogue Ninja in secluded side practice area, watching the yard
  { id: 'rogueNinja', x: dl(-5.6, 7.2)[0], z: dl(-5.6, 7.2)[1], yMax: 4, yaw: 1.9, r: 0.34, build: buildRogueNinja },
  // C. Original Residential Village — Friendly Resident right beside the main road & ikodate house
  { id: 'resident', x: vl(-3.6, 4.1)[0], z: vl(-3.6, 4.1)[1], yMax: 2, yaw: 2.6, r: 0.34, build: buildResident },
  // D. Great Tree Village — Playful Wanderer on the elevated Elder Heart Tree Tier-1 wooden deck
  {
    id: 'playfulWanderer',
    x: gtl(1.9, 0.3)[0],
    z: gtl(1.9, 0.3)[1],
    y: heightAt(greatTree, gtl(0.0, -2.2)[0], gtl(0.0, -2.2)[1]) + 3.8,
    yaw: -0.9,
    r: 0.32,
    build: buildPlayfulWanderer,
  },
  // E. Mountain River Village — Mountain Keeper on the Waterfall Viewing Lookout Deck overlooking the falls
  {
    id: 'mountainKeeper',
    x: mnl(-0.3, -6.1)[0],
    z: mnl(-0.3, -6.1)[1],
    y: heightAt(mountain, mnl(-0.8, -6.6)[0], mnl(-0.8, -6.6)[1]) + 0.35,
    yaw: -2.35,
    r: 0.36,
    build: buildMountainKeeper,
  },
  // F. Traditional Hamlet — Elderly Caretaker tending her fenced vegetable garden
  { id: 'caretaker', x: hl(-5.6, 7.8)[0], z: hl(-5.6, 7.8)[1], yMax: 0, yaw: -2.8, r: 0.32, build: buildCaretaker },
  // G. Natural Sanctuary — Wandering Musician playing shamisen beside the grand sakura & pond
  { id: 'musician', x: sl(-2.0, -4.4)[0], z: sl(-2.0, -4.4)[1], yMax: 2, yaw: 0.55, r: 0.34, build: buildMusician },
]

export function Inhabitants() {
  const npcs = useMemo(() => {
    return NPC_PLACEMENTS.map((p) => {
      const rig = p.build()
      const groundY = p.y !== undefined ? p.y : surfaceAt(p.x, p.z, p.yMax ?? 10).h
      rig.root.position.set(p.x, Number.isFinite(groundY) ? groundY : 0, p.z)
      rig.root.rotation.y = p.yaw
      return rig
    })
  }, [])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    updateNpcRim()
    for (const r of npcs) {
      const playingThis = explore.character === r.id
      // a person is a few pixels tall past 90 m: neither drawn nor animated there
      r.root.visible = !playingThis && camera.position.distanceToSquared(r.root.position) < 90 * 90
      if (r.root.visible) r.animate(r, t + r.phaseOffset)
    }
  })

  return (
    <group name="inhabitants">
      {npcs.map((r) => (
        <primitive key={r.id} object={r.root} />
      ))}
    </group>
  )
}
