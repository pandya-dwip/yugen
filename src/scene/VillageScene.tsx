// Renders the village builder's output: one merged mesh per material, one point cloud for every lantern
// glow, and instanced flowers for the garden beds. Trees, shrubs, bamboo, rocks and grass of the village
// come from the shared vegetation components (their placements include the village level).
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import { Field, lodBuilt, LodMesh, Whole, type Inst } from '../lib/lod'
import { puffTexture } from '../lib/textures'
import { env } from '../env/environment'
import { FLOWER_KINDS, flowerGeometry, flowerMaterial } from './Vegetation'
import { heightAt, village, type Level } from './world'
import { inVillageBed, villageBuild, type Kit, type WBox } from './village'
import { districtsBuild } from './districts'
import { expansionBuilds, getAncientTrees, getMountainRocks } from './expansion'
import { casts, mats } from './materials'
import { homesBuild } from './Architecture'

/** the village, every district island, and expansion islands: merged meshes, giant trees, glows, flower beds */
export function Village() {
  const builds = [villageBuild(), ...districtsBuild(), ...expansionBuilds()]
  const ancient = useMemo(getAncientTrees, [])
  const mtnRocks = useMemo(getMountainRocks, [])
  const glows = useMemo(() => {
    const all = [...builds.flatMap((b) => [...b.glows]), ...homesBuild().glows]
    return new Float32Array(all)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <group>
      {builds.map((b, j) => <Buildings key={j} meshes={b.meshes} />)}
      {/* the colossal ancient trees of the Great Tree Village */}
      {ancient.trees.map((t, i) => (
        <group key={i} position={t.at}>
          <LodMesh g={t.wood} far={t.farWood} mat={ancient.woodMat} swap={40} />
          <LodMesh g={t.canopy} far={t.farCanopy} mat={ancient.canopyMat} swap={40} />
        </group>
      ))}
      {/* Sculpted angular cliff crags & waterfall boulders of Mountain River Village (1 draw call!) */}
      <mesh geometry={mtnRocks} material={mats().vertexFlat} castShadow receiveShadow />
      <Glows data={glows} />
      <Beds />
    </group>
  )
}

/** an island's buildings: a merged mesh per material, and one for them all from afar */
export function Buildings({ meshes }: { meshes: ReturnType<Kit['meshes']> }) {
  const whole = useMemo(() => new Whole(), [])
  return (
    <>
      {meshes.map((m, i) => <Built key={i} {...m} whole={whole} />)}
      <primitive object={whole.mesh} />
    </>
  )
}

/** one merged mesh of a build; fine carpentry is dropped once it would be thinner than a pixel */
function Built({ mat, geo, far, cast, whole }: ReturnType<Kit['meshes']>[number] & { whole: Whole }) {
  const ref = useMemo(() => lodBuilt(far, whole), [far, whole])
  return <mesh ref={ref} geometry={geo} material={mat} castShadow={cast && casts(mat)} receiveShadow />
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
  const { groups, geos, mat } = useMemo(() => {
    const r = rng(808)
    const palettes = [['#eaa0b8', '#fff6e8'], ['#f2cf68', '#e8906c'], ['#b3a0dc', '#a4c8e4'], ['#e8906c', '#fff6e8']].map((p) => p.map((h) => new THREE.Color(h)))
    const groups: Inst[][] = FLOWER_KINDS.map(() => [])
    const beds: [WBox, Level][] = [
      ...villageBuild().beds.map((b): [WBox, Level] => [b, village]),
      ...districtsBuild().flatMap((d) => d.beds.map((b): [WBox, Level] => [b, d.L ?? village])),
      ...expansionBuilds().flatMap((d) => d.beds.map((b): [WBox, Level] => [b, d.L])),
    ]
    beds.forEach(([b, L], bi) => {
      const pal = palettes[bi % palettes.length], n = Math.round(b.hw * b.hd * 4 * 42)
      const R = Math.hypot(b.hw, b.hd)
      for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
        const x = b.x + (r() * 2 - 1) * R, z = b.z + (r() * 2 - 1) * R
        if (!inVillageBed(b, x, z)) continue
        // one tall and one low plant per bed
        groups[(bi + (r() < 0.62 ? 0 : 1)) % 4].push({ x, y: heightAt(L, x, z), z, ry: r() * 6.3, s: 0.8 + r() * 0.6, color: pal[r() < 0.7 ? 0 : 1] })
        k++
      }
    })
    return { groups, geos: FLOWER_KINDS.map(flowerGeometry), mat: flowerMaterial() }
  }, [])
  return <group>{groups.map((it, i) => <Field key={i} items={it} g={geos[i]} mat={mat} max={60} />)}</group>
}
