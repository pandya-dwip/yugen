// Starts the workers the moment the page opens, so islands, inhabitants and grass are worked out by the time the main thread
// has built the houses, whose meshes they finish as they come. What a worker can't deliver is computed on the main thread.
import type * as THREE from 'three'
import { DEFS } from '../explore/characters'
import { keepFigure } from '../explore/characters/rig'
import { fill, finish, finisher, type Rough } from '../lib/finish'
import { turf, type Turf } from '../scene/turf'
import { LEVELS, type Level } from '../scene/world'
import { computeParts, unpackFigure, unpackIsland, type Job, type Msg, type Parts } from './work'

const islands = LEVELS.map((_, i) => i).sort((a, b) => LEVELS[b].span - LEVELS[a].span)
const todo: Job[] = [...islands.map((island) => ({ island })), ...DEFS.map((d) => ({ figure: d.id })), ...islands.map((turf) => ({ turf }))]
const parts = new Map<number, Parts>(), turfs = new Map<number, Turf>()
/** meshes still to be filled in */
const open = new Map<number, { g: THREE.BufferGeometry; rough: Rough }>()
const idle: Worker[] = []
let alive = 0, sent = 0, closing: (() => void) | undefined

function take(data: Msg) {
  if ('figure' in data) keepFigure(data.figure, unpackFigure(data))
  else if ('turf' in data) turfs.set(data.turf, data)
  else if ('island' in data) parts.set(data.island, unpackIsland(data))
  else {
    fill(open.get(data.mesh)!.g, data.done)
    open.delete(data.mesh)
  }
}
function next(w: Worker) {
  const job = todo.shift()
  if (job) return w.postMessage(job)
  idle.push(w)
  close()
}
function close() {
  if (!closing || idle.length < alive) return
  for (const w of idle.splice(0)) w.terminate()
  alive = 0
  finisher.send = null
  for (const { g, rough } of open.values()) fill(g, finish(rough))
  open.clear()
  closing()
}
/** call once everything has been handed out: resolves when it is all back, and lets the workers go */
export const jobsDone = () => new Promise<void>((resolve) => {
  closing = resolve
  close()
})

try {
  for (let k = Math.min(4, (navigator.hardwareConcurrency || 2) - 1); k > 0; k--) {
    const w = new Worker(new URL('./world.worker.ts', import.meta.url), { type: 'module' })
    alive++
    w.onmessage = ({ data }: MessageEvent<Msg>) => (take(data), next(w))
    w.onerror = () => {
      w.terminate()
      w.onerror = w.onmessage = null
      if (!--alive) finisher.send = null
      close()
    }
    next(w)
  }
} catch { /* no workers here */ }
if (alive) finisher.send = (g, rough) => {
  open.set(++sent, { g, rough })
  todo.push({ mesh: sent, rough })
  const w = idle.pop()
  if (w) next(w)
}

export const islandTurf = (L: Level) => turfs.get(LEVELS.indexOf(L)) ?? turf(L)

/** an island's parts; handed over once */
export function islandParts(L: Level): Parts {
  const i = LEVELS.indexOf(L), hit = parts.get(i)
  parts.delete(i)
  return hit ?? computeParts(i)
}
