// Environmental clock: plain mutable state read by the render loop; React only hears minute changes.

export const clock = {
  /** hour the user selected (0–24) */
  target: 17.2,
  /** hour the world is actually showing — eases toward target */
  current: 17.2,
  playing: false,
  /** real minutes per in-world day */
  cycleMinutes: 6,
}

export const PRESETS = [
  { label: 'Sunrise', hour: 6.0 },
  { label: 'Morning', hour: 8.5 },
  { label: 'Noon', hour: 12.0 },
  { label: 'Golden Hour', hour: 17.2 },
  { label: 'Sunset', hour: 18.5 },
  { label: 'Midnight', hour: 0.0 },
] as const

const PERIODS: [number, string][] = [
  [2.0, 'Midnight'],
  [4.8, 'Night'],
  [7.0, 'Sunrise'],
  [10.5, 'Morning'],
  [15.8, 'Daytime'],
  [18.0, 'Golden Hour'],
  [19.1, 'Sunset'],
  [20.4, 'Twilight'],
  [23.0, 'Night'],
  [24.0, 'Midnight'],
]

export function periodOf(hour: number) {
  const h = ((hour % 24) + 24) % 24
  return PERIODS.find(([end]) => h < end)![1]
}

export const fmt = (hour: number) => {
  const m = Math.floor((((hour % 24) + 24) % 24) * 60)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Shortest signed distance from a to b on a 24h circle. */
export const hourDelta = (a: number, b: number) => ((((b - a) % 24) + 36) % 24) - 12

// ---- tiny store so the panel re-renders only when the shown minute / play state changes ----
const listeners = new Set<() => void>()
let snapshot = ''
export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const getSnapshot = () => snapshot
export function notify() {
  const s = `${Math.floor(clock.target * 60)}|${clock.playing}|${clock.cycleMinutes}`
  if (s !== snapshot) {
    snapshot = s
    listeners.forEach((l) => l())
  }
}
notify()

/** Advance the clock; called once per frame by TimeController. */
export function tickClock(dt: number) {
  if (clock.playing) clock.target = (clock.target + (dt * 24) / (clock.cycleMinutes * 60)) % 24
  const d = hourDelta(clock.current, clock.target)
  // ease along the shortest arc; fast enough to feel responsive, slow enough to read as a transition
  clock.current = (clock.current + d * (1 - Math.exp(-dt * 2.6)) + 24) % 24
  notify()
}

export function setHour(h: number) {
  clock.target = ((h % 24) + 24) % 24
  notify()
}
export function setPlaying(p: boolean) {
  clock.playing = p
  notify()
}
export function setCycle(min: number) {
  clock.cycleMinutes = min
  notify()
}
