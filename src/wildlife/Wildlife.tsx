// Wildlife: everything that lives on the islands besides people. One component, one update per frame, no React re-renders
// except when the setting is switched. To add a species: build its meshes here and update them in the same frame callback.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clock } from '../env/time'
import { weather } from '../env/weather'
import { explore, player } from '../explore/store'
import { rng } from '../lib/noise'
import { homesBuild } from '../scene/Architecture'
import { expansionOf, getAncientTrees, getMountainRocks } from '../scene/expansion'
import { rockSpots, SHRUBS } from '../scene/placements'
import { rockAt } from '../scene/Props'
import { flowerSpots, treeSets } from '../scene/Vegetation'
import {
  battle, greatTree, hamlet, heightAt, hollow, isFree, LEVELS, lower, mansion, mountain, grandVillage, radialT, sanctuary, upper, village, waterY, type Level, type V2,
} from '../scene/world'
import { Birds } from './birds'
import { butterflies, dragonflies, meet, type Home } from './insects'
import { cat } from './cat'
import { Cranes } from './cranes'
import { deer } from './deer'
import { Ducks } from './ducks'
import { fox } from './fox'
import { attach, clear, drop, pair, perches, Pool, roam, type Node } from './habitat'
import { Herd, type Species, type World } from './herd'
import { Koi } from './koi'
import { macaque } from './macaque'
import { getWild, subscribeWild } from './store'
import { Turtles } from './turtles'

type Kind = 'deer' | 'fox' | 'cat' | 'macaque'
const by = (L: Level, x: number, z: number): V2 => [L.cx + x, L.cz + z]
/** kind, level, centre of the home range, radius, head count */
const HERDS: [Kind, Level, V2, number, number][] = [
  ['deer', greatTree, by(greatTree, -4, -12), 10, 5], ['deer', mountain, by(mountain, -10, 18), 11, 4], ['deer', mountain, by(mountain, 23, 5), 9, 3], ['deer', hollow, by(hollow, 1, 0), 8, 3], ['deer', hollow, by(hollow, -14, 13), 9, 3], ['deer', sanctuary, by(sanctuary, -3, -2), 11, 3],
  ['fox', greatTree, by(greatTree, 13.5, 6.5), 8, 2], ['fox', hollow, by(hollow, 5, -10), 9, 2], ['fox', upper, [-4.6, 0], 6, 1],
  ['macaque', greatTree, by(greatTree, -7, 12), 8, 4], ['macaque', mountain, by(mountain, -8, -18.9), 9, 5],
  ['cat', grandVillage, by(grandVillage, 0, 2), 7, 3], ['cat', grandVillage, by(grandVillage, -18, 7), 7, 2], ['cat', grandVillage, by(grandVillage, 12, -12), 7, 2], ['cat', grandVillage, by(grandVillage, -12, -17), 6, 1],
]
const PONDS: [Level, number][] = [[upper, 5], [mansion, 7], [sanctuary, 6], [greatTree, 8], [village, 5], [hamlet, 3], [grandVillage, 4], [hollow, 3], [battle, 6]]
/** 0 spot-billed duck, 1 mallard drake, 2 mallard hen */
const DUCKS: [Level, number[]][] = [[village, [1, 2, 0]], [greatTree, [0, 0, 0]], [sanctuary, [1, 2]], [battle, [0, 0, 1, 2]], [mansion, [0, 0]], [mountain, [0, 1, 2]]]
const TURTLES: [Level, number][] = [[greatTree, 3], [sanctuary, 2], [village, 2], [upper, 1], [hamlet, 2], [grandVillage, 2], [battle, 2]]
/** flock size and mix: 0 sparrow, 1 white-eye, 2 tit */
const BIRDS: [Level, number, number[]][] = [[grandVillage, 7, [0]], [grandVillage, 5, [0]], [greatTree, 6, [2]], [greatTree, 5, [1]], [hollow, 6, [0]], [upper, 6, [0, 0, 1]], [battle, 7, [0]], [battle, 5, [2]]]
const BUTTERFLIES: [Level, number][] = [[grandVillage, 30], [mountain, 36], [upper, 24], [battle, 30], [greatTree, 22], [sanctuary, 18]]
const DRAGONFLIES: [Level, number][] = [[upper, 6], [greatTree, 9], [mountain, 9], [village, 8], [sanctuary, 8], [grandVillage, 7], [battle, 8], [lower, 4], [mansion, 7]]

export function Wildlife() {
  const on = useSyncExternalStore(subscribeWild, getWild)
  return <Animals on={on} />
}

/** rocks to climb for the macaques, with a seat beside a few places; shrubs to vanish into for the foxes */
function furnish(kind: Kind, L: Level, [cx, cz]: V2, R: number, nodes: Node[], seed: number) {
  const r = rng(seed)
  if (kind === 'fox') {
    let n = 0
    for (const [S, x, z, s] of SHRUBS) if (S === L && s >= 0.42 && n < 4 && Math.hypot(x - cx, z - cz) < R + 3 && attach(L, nodes, { x, z, r: s, den: true })) n++
  }
  if (kind !== 'macaque') return
  for (let i = 0, n = 0, open = nodes.length; i < open && n < 4; i += 2) { const was = nodes.length; pair(L, nodes, i, 0.5, r); if (nodes.length > was) n++ }
  let n = 0
  rockSpots().forEach((s, i) => {
    if (s.L !== L || s.s < 0.42 || s.s > 1.3 || n > 4 || Math.hypot(s.x - cx, s.z - cz) > R + 2) return
    const { g, m } = rockAt(i), y = drop(g, m, s.x, s.z)
    if (y !== null && y - heightAt(L, s.x, s.z) > 0.15 && attach(L, nodes, { x: s.x, z: s.z, y, r: s.s })) n++
  })
}

/** homes over flowers that stand in the open */
function meadow(L: Level, n: number, r: () => number): Home[] {
  const out: Home[] = [], at = flowerSpots(L)
  for (let k = 0; k < n * 14 && out.length < n && at.length; k++) {
    const [x, z] = at[Math.floor(r() * at.length)], R = 1.3 + r() * 1.3
    if (radialT(L, x, z) < 0.93 && clear(L, x, z, R)) out.push([x, heightAt(L, x, z), z, R, 0.32])
  }
  return out
}
function shore(L: Level, n: number, r: () => number): Home[] {
  // over the pond, and one in three along the stream
  return Array.from({ length: n }, (_, i) => {
    if (i % 3 === 2 && L.stream.length > 2) {
      const k = 1 + Math.floor(r() * (L.stream.length - 2)), [a, b] = [L.stream[k], L.stream[k + 1]], t = r()
      return [a[0] + (b[0] - a[0]) * t, waterY(L), a[1] + (b[1] - a[1]) * t, Math.min(1.4, L.streamWidth + 0.4), 0]
    }
    const a = r() * 6.28, d = r() * L.pond.r * 0.5
    return [L.pond.x + Math.cos(a) * d, waterY(L), L.pond.z + Math.sin(a) * d, L.pond.r * 0.62, 0]
  })
}

/** switched off they are only hidden: finding all the homes again would hold up the game */
function Animals({ on }: { on: boolean }) {
  const all = useMemo(() => {
    const r = rng(6060), sum = <T,>(l: T[], f: (t: T) => number) => l.reduce((n, t) => n + f(t), 0)
    const species: Record<Kind, Species> = { deer: deer(), fox: fox(), cat: cat(), macaque: macaque() }, group = new THREE.Group(), herds: Herd[] = [], pools = new Map<Level, Pool>()
    const koi = new Koi(sum(PONDS, (p) => p[1])), ducks = new Ducks(sum(DUCKS, (d) => d[1].length)), turtles = new Turtles(sum(TURTLES, (t) => t[1]), TURTLES.length), birds = new Birds(sum(BIRDS, (b) => b[1]))
    const pool = (L: Level) => { if (!pools.has(L)) pools.set(L, new Pool(L)); return pools.get(L)! }
    const settle = (i: number) => {
      const [kind, L, at, R, n] = HERDS[i], taken = herds.filter((h) => h.L === L).flatMap((h) => h.nodes)
      const nodes = roam(L, ...at, R, 16, 900 + LEVELS.indexOf(L) + (kind === 'deer' ? 0 : 40 + i), taken, kind === 'deer' ? {} : kind === 'cat' ? { gap: 1.2, wide: 0.24, street: true } : { gap: 1.6, wide: 0.35 })
      furnish(kind, L, at, R, nodes, 300 + i)
      const h = new Herd(L, nodes, n, species[kind], 50 + i, i * 7)
      herds.push(h)
      group.add(h.group)
    }
    // the first of each kind at once, so its shader is compiled behind the loading screen; the rest one per frame
    const first = (['deer', 'fox', 'cat', 'macaque'] as Kind[]).map((k) => HERDS.findIndex((h) => h[0] === k))
    // and the mountain's deer, whose spots the cranes keep clear of
    HERDS.forEach((h, i) => { if (h[0] === 'deer' && h[1] === mountain) first.push(i) })
    first.forEach(settle)
    const crowns = Math.max(...((g) => (g.computeBoundingBox(), [g.boundingBox!.max.y]))(getMountainRocks()), ...expansionOf(mountain)!.meshes.map((m) => (m.geo.boundingBox ?? (m.geo.computeBoundingBox(), m.geo.boundingBox!)).max.y))
    const meadowOf = roam(mountain, ...by(mountain, 0, 24), 9, 14, 77, herds.filter((h) => h.L === mountain).flatMap((h) => h.nodes))
    const cranes = new Cranes(mountain, meadowOf, 5, Math.min(crowns, mountain.topY + 22))
    const fliers = butterflies(BUTTERFLIES.flatMap(([L, n]) => meadow(L, n, r)).sort(() => r() - 0.5), r), darters = dragonflies(DRAGONFLIES.flatMap(([L, n]) => shore(L, n, r)).sort(() => r() - 0.5), r)
    const todo = [
      ...HERDS.map((_, i) => i).filter((i) => !first.includes(i)).map((i) => () => settle(i)),
      // turtles first: their stones stand in the water the others swim in
      ...TURTLES.map(([L, n]) => () => turtles.add(pool(L), n)),
      ...PONDS.map(([L, n]) => () => koi.add(pool(L), n)),
      ...DUCKS.map(([L, kinds]) => () => ducks.add(pool(L), kinds)),
      ...[...new Set(BIRDS.map((b) => b[0]))].map((L) => () => {
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
        const branches = treeSets().flatMap((s) => s.items.filter((t) => radialT(L, t.x, t.z) < 1 && Math.abs(t.y - heightAt(L, t.x, t.z)) < 1).map((t) => ({ g: s.wood, m: m.clone().compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.ry ?? 0), new THREE.Vector3(t.s ?? 1, t.s ?? 1, t.s ?? 1)) })))
        if (L === greatTree) for (const t of getAncientTrees().trees) branches.push({ g: t.wood, m: new THREE.Matrix4().setPosition(...t.at) })
        const seats = perches(L, (L === upper ? homesBuild() : expansionOf(L))?.meshes.map((b) => b.geo) ?? [], branches, 800 + LEVELS.indexOf(L)), lawn: V2[] = []
        for (let k = 0; k < 900 && lawn.length < 30; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.85 * L.radius(a), x = L.cx + Math.cos(a) * d, z = L.cz + Math.sin(a) * d; if (isFree(L, x, z, 0.4) && clear(L, x, z, 1.5)) lawn.push([x, z]) }
        for (const b of BIRDS) if (b[0] === L) birds.add(L, seats, lawn, b[1], b[2])
      }),
    ]
    group.add(koi.mesh, ducks.puppets.mesh, turtles.puppets.mesh, turtles.stones, birds.puppets.mesh, cranes.puppets.mesh, fliers.mesh, darters.mesh)
    return { species, koi, ducks, turtles, birds, cranes, fliers, darters, group, herds, todo, frustum: new THREE.Frustum(), pv: new THREE.Matrix4(), world: { hour: 0, rain: 0, snow: 0, px: NaN, py: NaN, pz: NaN, pv: 0 } as World, frame: 0 }
  }, [])
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { wild: all })
    return () => {
      for (const s of Object.values(all.species)) s.dispose()
      for (const o of [all.koi, all.ducks.puppets, all.turtles, all.birds.puppets, all.cranes.puppets, all.fliers, all.darters]) o.dispose()
      for (const h of all.herds) for (const d of h.heads) d.b.mesh.skeleton.dispose()
    }
  }, [all])
  // after the player and camera have moved, before the picture is drawn
  useFrame(({ camera }, delta) => {
    if (!on) return
    const dt = Math.min(delta, 0.1), w = all.world, walking = explore.mode !== 'free', eye = camera.position
    all.todo.shift()?.()
    camera.updateMatrixWorld()
    all.frustum.setFromProjectionMatrix(all.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    w.hour = clock.current
    w.rain = weather.cur.rain
    w.snow = weather.cur.snow
    w.px = walking ? player.pos.x : NaN
    w.py = walking ? player.pos.y : NaN
    w.pz = walking ? player.pos.z : NaN
    w.pv = player.speed
    all.frame++
    for (const h of all.herds) h.update(dt, eye, all.frustum, all.frame, w)
    const night = w.hour > 20 || w.hour < 5
    all.koi.update(dt, eye, w.px, w.pz, night ? 1 : w.snow * 0.8)
    all.ducks.update(dt, eye, w)
    all.turtles.update(dt, eye, w)
    all.birds.update(dt, eye, all.frustum, w)
    all.cranes.update(dt, eye, all.frustum, w)
    // insects are out in dry daylight, coming and going with the sun
    const day = THREE.MathUtils.smoothstep(w.hour, 6, 7.8) * (1 - THREE.MathUtils.smoothstep(w.hour, 17, 18.8)) * Math.max(0, 1 - w.rain * 5) * Math.max(0, 1 - w.snow * 3)
    all.fliers.show(day, eye)
    all.darters.show(day, eye)
    meet(w)
  }, 0.8)
  return <primitive object={all.group} visible={on} />
}
