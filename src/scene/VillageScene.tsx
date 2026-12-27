// Renders the village builder's output: one merged mesh per material, one point cloud for every lantern
// glow, and instanced flowers for the garden beds. Trees, shrubs, bamboo, rocks and grass of the village
// come from the shared vegetation components (their placements include the village level).
import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import { Field, lodBuilt, LodMesh, Whole, type Inst } from '../lib/lod'
import { env } from '../env/environment'
import { lampUniforms } from '../env/heightFog'
import { FLOWER_KINDS, flowerGeometry, flowerMaterial } from './Vegetation'
import { heightAt, village, type Level } from './world'
import { inVillageBed, villageBuild, type Kit, type WBox } from './village'
import { districtsBuild } from './districts'
import { expansionBuilds, getAncientTrees, getMountainRocks } from './expansion'
import { casts, mats } from './materials'
import { lampsBuild } from './lamps'
import { bakeLampLight } from './lampLight'

/** the village, every district island, and expansion islands: merged meshes, giant trees, glows, flower beds */
export function Village() {
  const builds = [villageBuild(), ...districtsBuild(), ...expansionBuilds()]
  const ancient = useMemo(getAncientTrees, [])
  const mtnRocks = useMemo(getMountainRocks, [])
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
      <Lamps />
      <Glows />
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

/** The halo of every lamp in one draw call. It never shrinks below a few pixels, so the islands still twinkle from afar. */
function Glows() {
  const { geo, mat } = useMemo(() => {
    const { lights, dragon } = lampsBuild(), n = (lights.length + dragon.length) / 4, pos = new Float32Array(n * 3), size = new Float32Array(n)
    ;[...lights, ...dragon].forEach((v, i) => { if (i % 4 === 3) size[i >> 2] = v; else pos[(i >> 2) * 3 + (i % 4)] = v })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('size', new THREE.BufferAttribute(size, 1))
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uOn: env.u.uLamps, uH: { value: 500 } },
      vertexShader: /* glsl */ `
        uniform float uH, uOn, fogNear, fogFar; attribute float size; varying float vA, vFar;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = -mv.z, px = (0.5 + 0.8 * min(size, 1.6)) * projectionMatrix[1][1] * uH / max(d, 0.1), least = uH * 0.011;
          vFar = smoothstep(least * 2.0, least * 0.7, px);
          vA = uOn * (1.0 - smoothstep(fogNear, fogFar, d) * 0.92);
          mv.xyz *= 1.0 - min(0.3 + d * 0.003, d * 0.3) / max(d, 0.1); // in front of its own lantern
          gl_PointSize = uOn > 0.01 ? max(px, least) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA, vFar;
        void main(){
          float r = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, 1.0 - r);
          vec3 c = vec3(1.0, 0.46, 0.11) * a * a * 0.5 + vec3(2.7, 1.5, 0.6) * smoothstep(0.8, 0.0, r) * vFar;
          gl_FragColor = vec4(c * vA, 1.0);
        }`,
    })
    return { geo, mat }
  }, [])
  useMemo(() => bakeLampLight(lampsBuild().lights), [])
  useFrame(({ size, gl }) => {
    mat.uniforms.uH.value = (size.height * gl.getPixelRatio()) / 2
    lampUniforms.uLampOn.value = env.u.uLamps.value
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={4} />
}

/** the lamps along the paths and in the gardens */
function Lamps() {
  return <group>{lampsBuild().fields.map((f, i) => f.items.length > 0 && <Field key={i} items={f.items} g={f.geo} mat={f.mat} max={170} />)}</group>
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
