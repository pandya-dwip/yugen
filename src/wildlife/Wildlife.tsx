// Wildlife: everything that lives on the islands besides people. One component, one update per frame, no React re-renders
// except when the setting is switched. To add a species: build its meshes here and update them in the same frame callback.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clock } from '../env/time'
import { weather } from '../env/weather'
import { explore, player } from '../explore/store'
import { battle, greatTree, hamlet, hollow, LEVELS, mansion, mountain, grandVillage, sanctuary, upper, village, type Level } from '../scene/world'
import { deerKit, Herd, type World } from './herd'
import { Pool, roam } from './habitat'
import { Koi } from './koi'
import { getWild, subscribeWild } from './store'

/** level, centre of the home range (from the level's centre), radius, head count */
const HERDS: [Level, number, number, number, number][] = [[greatTree, -4, -12, 10, 5], [mountain, -10, 18, 11, 4], [mountain, 23, 5, 9, 3], [hollow, 1, 0, 8, 3], [hollow, -14, 13, 9, 3], [sanctuary, -3, -2, 11, 3]]
const PONDS: [Level, number][] = [[upper, 5], [mansion, 7], [sanctuary, 6], [greatTree, 8], [village, 5], [hamlet, 3], [grandVillage, 4], [hollow, 3], [battle, 6]]

export function Wildlife() {
  const on = useSyncExternalStore(subscribeWild, getWild)
  return on ? <Animals /> : null
}

function Animals() {
  const all = useMemo(() => {
    const kit = deerKit(), koi = new Koi(PONDS.reduce((n, p) => n + p[1], 0)), group = new THREE.Group(), herds: Herd[] = []
    // homes are worked out one per frame, so none of them can be felt
    const todo = [
      ...HERDS.map(([L, x, z, r, n], i) => () => {
        const h = new Herd(L, roam(L, L.cx + x, L.cz + z, r, 16, 900 + LEVELS.indexOf(L)), n, kit, 50 + i, i * 7)
        herds.push(h)
        group.add(h.group)
      }),
      ...PONDS.map(([L, n]) => () => koi.add(new Pool(L), n)),
    ]
    group.add(koi.mesh)
    todo.shift()!() // one herd at once, so its shader is compiled behind the loading screen
    return { kit, koi, group, herds, todo, frustum: new THREE.Frustum(), pv: new THREE.Matrix4(), world: { hour: 0, rain: 0, px: NaN, pz: NaN, pv: 0 } as World, frame: 0 }
  }, [])
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { wild: all })
    return () => {
      all.kit.dispose()
      all.koi.dispose()
      for (const h of all.herds) for (const d of h.deer) d.b.mesh.skeleton.dispose()
    }
  }, [all])
  // after the player and camera have moved, before the picture is drawn
  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1), w = all.world, on = explore.mode !== 'free'
    all.todo.shift()?.()
    camera.updateMatrixWorld()
    all.frustum.setFromProjectionMatrix(all.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    w.hour = clock.current
    w.rain = weather.cur.rain
    w.px = on ? player.pos.x : NaN
    w.pz = on ? player.pos.z : NaN
    w.pv = player.speed
    all.frame++
    for (const h of all.herds) h.update(dt, camera.position, all.frustum, all.frame, w)
    const night = w.hour > 20 || w.hour < 5
    all.koi.update(dt, camera.position, w.px, w.pz, night ? 1 : weather.cur.snow * 0.8)
  }, 0.8)
  return <primitive object={all.group} />
}
