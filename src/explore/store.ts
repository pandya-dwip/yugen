// Explore-mode state. UI subscribes (useSyncExternalStore); the controller reads/writes the mutable
// fields directly every frame — React only re-renders when mode, character, or guide visibility changes.
import * as THREE from 'three'

export type CamMode = 'free' | 'third' | 'first'
export const MODES: CamMode[] = ['third', 'first', 'free'] // V cycles in this order
export const MODE_LABEL: Record<CamMode, string> = { first: 'First Person', third: 'Third Person', free: 'Free Camera' }

export const CHARACTER_IDS = [
  'samurai',
  'oldMaster',
  'rogueNinja',
  'resident',
  'playfulWanderer',
  'mountainKeeper',
  'caretaker',
  'musician',
] as const
export type CharacterId = (typeof CHARACTER_IDS)[number]
export const CHARACTER_LABEL: Record<CharacterId, string> = {
  samurai: 'Samurai',
  oldMaster: 'Old Master',
  rogueNinja: 'Rogue Ninja',
  resident: 'Resident',
  playfulWanderer: 'Wanderer',
  mountainKeeper: 'Mountain Keeper',
  caretaker: 'Caretaker',
  musician: 'Musician',
}

/** The explorer as other systems see it — future interactions (inspect, sit, lanterns) read from here. */
export const player = {
  pos: new THREE.Vector3(),
  yaw: 0,
  grounded: true,
  speed: 0,
  /** what the explorer is standing on: 'upper' | 'lower' | 'bridge' | 'stairs' | 'house' | … */
  surface: '' as string,
}

export const CHARACTER_ISLAND: Record<CharacterId, string> = {
  samurai: 'Upper Sanctuary',
  oldMaster: 'Grand Mansion',
  rogueNinja: 'Training Island',
  resident: 'Residential Village',
  playfulWanderer: 'Great Tree Village',
  mountainKeeper: 'Mountain River',
  caretaker: 'Traditional Hamlet',
  musician: 'Natural Sanctuary',
}

export const explore = {
  mode: 'free' as CamMode,
  character: 'samurai' as CharacterId,
  guide: true,
  locked: false,
  /** one-shot requests from the UI, consumed by the controller */
  req: { respawn: false, resetCam: false, zoom: 0, goHome: false, travel: -1 },
}

const subs = new Set<() => void>()
let snap = { mode: explore.mode, character: explore.character, guide: explore.guide, locked: explore.locked }
const notify = () => {
  snap = { mode: explore.mode, character: explore.character, guide: explore.guide, locked: explore.locked }
  subs.forEach((f) => f())
}
export const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const getSnapshot = () => snap

export function setMode(m: CamMode) {
  if (m === explore.mode) return
  explore.mode = m
  notify()
}
export const cycleMode = () => setMode(MODES[(MODES.indexOf(explore.mode) + 1) % MODES.length])
export function setCharacter(c: CharacterId) {
  if (c === explore.character) return
  explore.character = c
  explore.req.goHome = true
  notify()
}
/** walk in at one of the named island spots (world.ts TRAVEL); the free camera hands over to third person */
export function travelTo(i: number) {
  explore.req.travel = i
  if (explore.mode === 'free') setMode('third')
}
export const cycleCharacter = () => setCharacter(CHARACTER_IDS[(CHARACTER_IDS.indexOf(explore.character) + 1) % CHARACTER_IDS.length])
export function setGuide(v: boolean) {
  explore.guide = v
  notify()
}
export function setLocked(v: boolean) {
  if (v === explore.locked) return
  explore.locked = v
  notify()
}
