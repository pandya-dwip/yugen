// Island landmass: grassy tops, faceted rocky undersides, hanging roots and drifting rock shards.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { noise3, rng } from '../lib/noise'
import { groundTexture, type GroundBounds } from '../lib/textures'
import { mergeGeometries, rockGeometry, taperedTube } from '../lib/geometry'
import { addWind } from '../lib/wind'
import { patchRock } from '../lib/rockShader'
import { injectFog } from '../env/heightFog'
import { rockDetail } from '../lib/textures'
import { bodyRadius, heightAt, LEVELS, lower, radialT, rockOffset, sanctuary, upper, village, type Level } from './world'
import { paintDistrictExtras, paintUpperExtras, paintLowerExtras, paintVillageExtras } from './groundExtras'
import { VILLAGE_RIVER_ANGLE } from './village'

const FIXED: Partial<Record<Level['name'], GroundBounds>> = {
  upper: { minX: -12.5, minZ: -12.5, size: 25 },
  lower: { minX: -5.5, minZ: 4, size: 15 },
  village: { minX: village.cx - 18, minZ: village.cz - 18, size: 36 },
}
export const boundsOf = (L: Level): GroundBounds => FIXED[L.name] ?? { minX: L.cx - L.span, minZ: L.cz - L.span, size: L.span * 2 }
const paintOf = (L: Level) => ({ upper: paintUpperExtras, lower: paintLowerExtras, village: paintVillageExtras } as Partial<Record<Level['name'], Parameters<typeof groundTexture>[2]>>)[L.name] ?? paintDistrictExtras(L)

const TAU = Math.PI * 2

function topGeometry(L: Level, B: GroundBounds) {
  const huge = L.span > 22
  const big = L.span > 14
  const NR = huge ? 104 : big ? 96 : L.span > 9 ? 72 : 40, NS = huge ? 320 : big ? 340 : L.span > 9 ? 240 : 140, LIP = 2
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= NR + LIP; i++) {
    for (let j = 0; j <= NS; j++) {
      const a = (j / NS) * TAU
      const R = L.radius(a)
      let r: number, y: number
      if (i <= NR) {
        r = (i / NR) * R
        const x = L.cx + Math.cos(a) * r, z = L.cz + Math.sin(a) * r
        y = heightAt(L, x, z)
      } else {
        const e = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R)
        r = R + (i === NR + 1 ? 0.14 : 0.1)
        y = e - (i === NR + 1 ? 0.12 : 0.5)
      }
      const x = L.cx + Math.cos(a) * r, z = L.cz + Math.sin(a) * r
      pos.push(x, y, z)
      uv.push((x - B.minX) / B.size, (z - B.minZ) / B.size)
    }
  }
  for (let i = 0; i < NR + LIP; i++)
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j, b = a + NS + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function bodyGeometry(L: Level) {
  const NS = 220, NV = 64
  const pos: number[] = [], idx: number[] = []
  const tipR = rng(L.seed)
  const tipX = (tipR() - 0.5) * 2.5, tipZ = (tipR() - 0.5) * 2.5
  for (let i = 0; i <= NV; i++) {
    const v = i / NV
    const d = Math.pow(v, 1.25) * L.depth
    for (let j = 0; j <= NS; j++) {
      const a = (j / NS) * TAU
      const R = L.radius(a)
      const y0 = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R) - 0.22
      let r = i === 0 ? R - 0.02 : bodyRadius(L, a, d) + rockOffset(L, a, d)
      r = Math.max(0, r * (1 - Math.pow(v, 6)))
      const sway = v * v
      pos.push(L.cx + Math.cos(a) * r + tipX * sway, y0 - d, L.cz + Math.sin(a) * r + tipZ * sway)
    }
  }
  for (let i = 0; i < NV; i++)
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j, b = a + NS + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  let g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g = g.toNonIndexed()
  g.computeVertexNormals()

  // per-face colours: soil band, warm strata, moss on ledges, cooler and darker toward the tip
  const p = g.attributes.position as THREE.BufferAttribute
  const nr = g.attributes.normal as THREE.BufferAttribute
  const cols = new Float32Array(p.count * 3)
  const soil = new THREE.Color('#5e4430'), rockA = new THREE.Color('#8b7563'), rockB = new THREE.Color('#9a958c')
  const rockC = new THREE.Color('#6d6159'), moss = new THREE.Color('#58782f'), deep = new THREE.Color('#4a4f5e')
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
    const ny = (nr.getY(i) + nr.getY(i + 1) + nr.getY(i + 2)) / 3
    const d = L.topY - y
    const v = Math.min(1, d / L.depth)
    const n = noise3(x * 0.35, y * 0.5, z * 0.35)
    const band = Math.sin(y * 1.9 + n * 2.5) * 0.5 + 0.5
    c.copy(rockA).lerp(rockB, n).lerp(rockC, band * 0.45)
    if (d < 0.9) c.lerp(soil, 1 - d / 0.9)
    const mossy = Math.max(0, ny - 0.15) * 1.6 + (d < 2.5 ? (1 - d / 2.5) * 0.45 * noise3(x, y * 2, z) : 0)
    c.lerp(moss, Math.min(0.85, mossy))
    c.lerp(deep, v * 0.55)
    c.multiplyScalar(0.92 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.16)
    for (let k = 0; k < 3; k++) c.toArray(cols, (i + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  return g
}

function rootsGeometry() {
  const r = rng(77)
  const parts: THREE.BufferGeometry[] = []
  const add = (L: Level, count: number, dMin: number, dMax: number, lMin: number, lMax: number, skip?: (a: number) => boolean) => {
    for (let i = 0; i < count; i++) {
      const a = r() * TAU
      if (skip?.(a)) continue
      const d = dMin + r() * (dMax - dMin)
      const rr = bodyRadius(L, a, d) + rockOffset(L, a, d) - 0.1
      const start = new THREE.Vector3(L.cx + Math.cos(a) * rr, L.topY - d, L.cz + Math.sin(a) * rr)
      const len = lMin + r() * (lMax - lMin)
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      const pts = [start]
      for (let k = 1; k <= 5; k++) {
        const t = k / 5
        pts.push(
          start.clone()
            .addScaledVector(out, 0.25 * Math.sin(t * 2) + (r() - 0.5) * 0.25)
            .add(new THREE.Vector3((r() - 0.5) * 0.3, -len * t, (r() - 0.5) * 0.3)),
        )
      }
      parts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 14, 5, 0.06 + r() * 0.05, 0.008))
    }
  }
  // upper rim and deeper underside; skip the waterfall's curtain
  const wf = Math.atan2(10, 2.75)
  add(upper, 60, 0.3, 2.2, 1.2, 4.2, (a) => Math.abs(a - wf) < 0.12)
  add(upper, 26, 5, 11, 1.5, 3.5)
  add(lower, 40, 0.25, 1.6, 0.8, 3.0)
  // village: skip the junction (inside the upper body) and the river's fall
  const skipV = (a: number) => Math.abs(a - VILLAGE_RIVER_ANGLE) < 0.1 || radialT(upper, village.cx + Math.cos(a) * village.radius(a), village.cz + Math.sin(a) * village.radius(a)) < 1.15
  add(village, 70, 0.3, 2.0, 1.0, 3.8, skipV)
  add(village, 24, 4, 8, 1.4, 3.2, skipV)
  for (const L of LEVELS.slice(3)) {
    add(L, Math.round(L.span * 3.2), 0.3, 2.0, 1.0, 3.6)
    add(L, Math.round(L.span * 1.1), L.depth * 0.3, L.depth * 0.65, 1.2, 3.0)
  }
  return mergeGeometries(parts)!
}

function vinesGeometry() {
  // leafy curtains: thin strands with leaf cards hanging from the grassy lips
  const r = rng(31)
  const parts: THREE.BufferGeometry[] = []
  const leaf = new THREE.PlaneGeometry(0.11, 0.075)
  const wf = Math.atan2(10, 2.75)
  for (const L of LEVELS) {
    const n = L.veg.vines ?? 100
    for (let i = 0; i < n; i++) {
      const a = r() * TAU
      if (L.name === 'upper' && Math.abs(a - wf) < 0.14) continue
      if (L.name === 'village' && (Math.abs(a - VILLAGE_RIVER_ANGLE) < 0.1 || radialT(upper, L.cx + Math.cos(a) * L.radius(a), L.cz + Math.sin(a) * L.radius(a)) < 1.1)) continue
      const R = L.radius(a) + 0.08
      const top = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R) - 0.3
      const len = 0.4 + Math.pow(r(), 2) * 2.4
      const x = L.cx + Math.cos(a) * R, z = L.cz + Math.sin(a) * R
      for (let k = 0; k < len / 0.07; k++) {
        const y = top - k * 0.07
        const g = leaf.clone()
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(x + (r() - 0.5) * 0.12 + Math.cos(a) * k * 0.004, y, z + (r() - 0.5) * 0.12 + Math.sin(a) * k * 0.004),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 1.2, -a + Math.PI / 2 + (r() - 0.5), r() * 2)),
          new THREE.Vector3(1, 1, 1).multiplyScalar(0.7 + r() * 0.7),
        )
        g.applyMatrix4(m)
        const col = new THREE.Color().setHSL(0.24 + r() * 0.07, 0.45 + r() * 0.2, 0.22 + r() * 0.14)
        const arr = new Float32Array(g.attributes.position.count * 3)
        for (let q = 0; q < g.attributes.position.count; q++) col.toArray(arr, q * 3)
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
        parts.push(g)
      }
    }
  }
  return mergeGeometries(parts)!
}

/** Painted ground + world-space detail so close-ups never look blurry, and macro tone variation. */
function groundMaterial(map: THREE.Texture) {
  const m = new THREE.MeshLambertMaterial({ map })
  m.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uDetail = { value: rockDetail().height }
    s.vertexShader = 'varying vec3 vGW;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader =
      'uniform sampler2D uDetail;\nvarying vec3 vGW;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float gd = texture2D(uDetail, vGW.xz * 0.9).r * 0.6 + texture2D(uDetail, vGW.xz * 0.23 + 0.5).r * 0.4;
        diffuseColor.rgb *= 0.86 + gd * 0.3;`,
      )
  }
  m.customProgramCacheKey = () => 'ground-detail'
  return m
}

export function Island() {
  const data = useMemo(() => {
    const tops = LEVELS.map((L) => ({
      geo: topGeometry(L, boundsOf(L)),
      map: groundTexture(L, boundsOf(L), paintOf(L)),
    }))
    const bodies = LEVELS.map(bodyGeometry)
    return { tops, bodies, roots: rootsGeometry(), vines: vinesGeometry() }
  }, [])

  const rockMats = useMemo(
    () => LEVELS.map((L) => patchRock(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 }), { mode: 'radial', center: [L.cx, L.cz], disp: 0.16, scale: 0.32, moss: 0.55 })),
    [],
  )
  const groundMats = useMemo(() => data.tops.map((t) => groundMaterial(t.map)), [data])
  const rootMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4b3a2a', roughness: 1 }), [])
  const vineMat = useMemo(
    () => addWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.09, '1.0', 0.6),
    [],
  )

  return (
    <group>
      {data.tops.map((t, i) => (
        <mesh key={i} geometry={t.geo} material={groundMats[i]} receiveShadow />
      ))}
      {data.bodies.map((g, i) => (
        <mesh key={i} geometry={g} material={rockMats[i]} castShadow receiveShadow />
      ))}
      <mesh geometry={data.roots} material={rootMat} castShadow />
      <mesh geometry={data.vines} material={vineMat} />
      <FloatingShards />
    </group>
  )
}

/** A handful of small rock shards orbiting lazily around the island. */
function FloatingShards() {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const { geo, items } = useMemo(() => {
    const r = rng(5)
    // drifting between the islands (kept clear of every rock body); a cluster haunts the scenic sanctuary
    const clear = (x: number, z: number) => LEVELS.every((L) => radialT(L, x, z) > 1.35)
    const items = Array.from({ length: 16 }, (_, i) => {
      const around = i >= 9, cx = around ? sanctuary.cx : 0, cz = around ? sanctuary.cz : 0
      let a = (i / (around ? 7 : 9)) * TAU + r() * 0.5
      const dist = around ? 14 + r() * 4 : 15.5 + r() * 7
      for (let k = 0; k < 18 && !clear(cx + Math.cos(a) * dist, cz + Math.sin(a) * dist); k++) a += 0.35
      return { cx, cz, a, dist, y: around ? -1 - r() * 6 : -4 - r() * 9, s: 0.22 + r() * 0.5, ph: r() * TAU, spin: r() * TAU }
    })
    const g = rockGeometry(12, 1, 0.75)
    g.scale(1, 1.4, 1)
    // pull the bottom down into a point so each shard reads as a mini island
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 1.8)
    g.computeVertexNormals()
    return { geo: g, items }
  }, [])
  const shardMat = useMemo(() => patchRock(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), { mode: 'object', disp: 0.06, scale: 0.8, moss: 0.7 }), [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const e = useMemo(() => new THREE.Euler(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    items.forEach((it, i) => {
      e.set(0, it.spin + t * 0.03, 0)
      q.setFromEuler(e)
      m.compose(
        new THREE.Vector3(it.cx + Math.cos(it.a) * it.dist, it.y + Math.sin(t * 0.4 + it.ph) * 0.35, it.cz + Math.sin(it.a) * it.dist),
        q,
        new THREE.Vector3(it.s, it.s, it.s),
      )
      ref.current.setMatrixAt(i, m)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[geo, undefined, items.length]} castShadow receiveShadow frustumCulled={false}>
      <primitive object={shardMat} attach="material" />
    </instancedMesh>
  )
}
