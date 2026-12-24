// Renders the village builder's output: one merged mesh per material, one point cloud for every lantern
// glow, and instanced flowers for the garden beds. Trees, shrubs, bamboo, rocks and grass of the village
// come from the shared vegetation components (their placements include the village level).
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import { puffTexture } from '../lib/textures'
import { addWind } from '../lib/wind'
import { env } from '../env/environment'
import { flowerGeometry } from './Vegetation'
import { heightAt, village, type Level } from './world'
import { inVillageBed, villageBuild, type WBox } from './village'
import { districtsBuild } from './districts'
import { expansionBuilds, getAncientTrees, getMountainRocks } from './expansion'
import { mats } from './materials'

/** the village, every district island, and expansion islands: merged meshes, giant trees, glows, flower beds */
export function Village() {
  const builds = [villageBuild(), ...districtsBuild(), ...expansionBuilds()]
  const ancient = useMemo(getAncientTrees, [])
  const mtnRocks = useMemo(getMountainRocks, [])
  const glows = useMemo(() => {
    const all = builds.flatMap((b) => [...b.glows])
    return new Float32Array(all)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <group>
      {builds.map((b, j) =>
        b.meshes.map(({ mat, geo }, i) => <mesh key={j * 100 + i} geometry={geo} material={mat} castShadow receiveShadow />),
      )}
      {/* The 5 colossal ancient trees of The Great Tree Village (2 draw calls total!) */}
      <mesh geometry={ancient.wood} material={mats().treeWood} castShadow receiveShadow />
      <mesh geometry={ancient.canopy} material={ancient.canopyMat} castShadow receiveShadow />
      {/* Sculpted angular cliff crags & waterfall boulders of Mountain River Village (1 draw call!) */}
      <mesh geometry={mtnRocks} material={mats().vertexFlat} castShadow receiveShadow />
      <Glows data={glows} />
      <Beds />
    </group>
  )
}

function Glows({ data }: { data: Float32Array }) {
  const ref = useRef<THREE.PointsMaterial>(null!)
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array((data.length / 4) * 3)
    for (let i = 0; i < data.length / 4; i++) pos.set([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], i * 3)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [data])
  // same warm pools as the sanctuary's lantern sprites, faded in with the lamps
  useFrame(() => void (ref.current.opacity = 0.6 * env.u.uLamps.value))
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial ref={ref} size={1.15} map={puffTexture()} color="#ffb35c" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

function Beds() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { items, geo, mat } = useMemo(() => {
    const r = rng(808)
    const palettes = [['#f4a3bd', '#fffaf0'], ['#ffd75e', '#ff8f6b'], ['#b9a3f0', '#9fd3ff'], ['#ff8f6b', '#fffaf0']].map((p) => p.map((h) => new THREE.Color(h)))
    const items: { x: number; y: number; z: number; ry: number; s: number; c: THREE.Color }[] = []
    const beds: [WBox, Level][] = [
      ...villageBuild().beds.map((b): [WBox, Level] => [b, village]),
      ...districtsBuild().flatMap((d) => d.beds.map((b): [WBox, Level] => [b, d.L ?? village])),
      ...expansionBuilds().flatMap((d) => d.beds.map((b): [WBox, Level] => [b, d.L])),
    ]
    beds.forEach(([b, L], bi) => {
      const pal = palettes[bi % palettes.length], n = Math.round(b.hw * b.hd * 4 * 55)
      const R = Math.hypot(b.hw, b.hd)
      for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
        const x = b.x + (r() * 2 - 1) * R, z = b.z + (r() * 2 - 1) * R
        if (!inVillageBed(b, x, z)) continue
        items.push({ x, y: heightAt(L, x, z), z, ry: r() * 6.3, s: 0.7 + r() * 0.6, c: pal[r() < 0.7 ? 0 : 1] })
        k++
      }
    })
    return { items, geo: flowerGeometry(), mat: addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.1) }
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3()
    items.forEach((it, i) => {
      m.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromEuler(e.set(0, it.ry, 0)), s.setScalar(it.s))
      ref.current!.setMatrixAt(i, m)
      ref.current!.setColorAt(i, it.c)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [items])
  return <instancedMesh ref={ref} args={[geo, mat, Math.max(1, items.length)]} />
}
