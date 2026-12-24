// Explore-mode state. UI subscribes (useSyncExternalStore); the controller reads/writes the mutable
// fields directly every frame — React only re-renders when the mode or guide visibility changes.
import * as THREE from 'three'

export type CamMode = 'free' | 'third' | 'first'
export const MODES: CamMode[] = ['third', 'first', 'free'] // V cycles in this order
export const MODE_LABEL: Record<CamMode, string> = { first: 'First Person', third: 'Third Person', free: 'Free Camera' }

/** The explorer as other systems see it — future interactions (inspect, sit, lanterns) read from here. */
export const player = {
  pos: new THREE.Vector3(),
  yaw: 0,
  grounded: true,
  speed: 0,
  /** what the explorer is standing on: 'upper' | 'lower' | 'bridge' | 'stairs' | 'house' | … */
  surface: '' as string,
}

export const explore = {
  mode: 'free' as CamMode,
  guide: true,
  locked: false,
  /** one-shot requests from the UI, consumed by the controller */
  req: { respawn: false, resetCam: false, zoom: 0 },
}

const subs = new Set<() => void>()
let snap = { mode: explore.mode, guide: explore.guide, locked: explore.locked }
const notify = () => {
  snap = { mode: explore.mode, guide: explore.guide, locked: explore.locked }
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
export function setGuide(v: boolean) {
  explore.guide = v
  notify()
}
export function setLocked(v: boolean) {
  if (v === explore.locked) return
  explore.locked = v
  notify()
}
