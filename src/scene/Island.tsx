// Island landmass: grassy tops, faceted rocky undersides, hanging roots and drifting rock shards.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { noise3, rng, smoothstep } from '../lib/noise'
import { groundTexture, type GroundBounds } from '../lib/textures'
import { mergeGeometries, rockGeometry, taperedTube } from '../lib/geometry'
import { Cards, leafMaterial } from '../lib/foliage'
import { lod } from '../lib/lod'
import { patchRock } from '../lib/rockShader'
import { injectFog } from '../env/heightFog'
import { rockDetail } from '../lib/textures'
import { cliffOf, heightAt, LEVELS, radialT, sanctuary, spurDrop, upper, village, wallRadius, type Level } from './world'
import { paintDistrictExtras, paintUpperExtras, paintLowerExtras, paintVillageExtras } from './groundExtras'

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
        const rag = noise3(Math.cos(a) * R * 1.1, L.seed, Math.sin(a) * R * 1.1)
        r = R + (i === NR + 1 ? 0.1 + rag * 0.1 : 0.06 + rag * 0.08)
        y = e - (i === NR + 1 ? 0.1 : 0.22 + rag * 0.62)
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
  // from afar: the same ground through every other ring and spoke (the ragged lip keeps its rings)
  const rings = [...Array.from({ length: NR / 2 + 1 }, (_, i) => i * 2), NR + 1, NR + LIP], coarse: number[] = []
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < NS; j += 2) {
      const a = rings[i] * (NS + 1) + j, b = rings[i + 1] * (NS + 1) + j
      coarse.push(a, a + 2, b, b, a + 2, b + 2)
    }
  const far = new THREE.BufferGeometry()
  for (const k of ['position', 'uv', 'normal']) far.setAttribute(k, g.attributes[k])
  far.setIndex(coarse)
  return { near: g, far }
}

/** A coarse body, drawn into the shadow map only: islands shade each other without re-drawing all their rock. */
function shadeGeometry(L: Level) {
  const NS = 40, NV = 8, pos: number[] = [], idx: number[] = []
  for (let j = 0; j <= NS; j++) for (let i = 0; i <= NV; i++) {
    const a = (j / NS) * TAU, d = (i / NV) * L.depth * 0.8, r = i === NV ? 0 : Math.max(0, (i ? wallRadius(L, a, d) : L.radius(a)) - 0.4)
    pos.push(L.cx + Math.cos(a) * r, L.topY - 0.5 - d, L.cz + Math.sin(a) * r)
    if (j < NS && i < NV) { const q = j * (NV + 1) + i, b = q + NV + 1; idx.push(q, b, q + 1, q + 1, b, b + 1) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}
const casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

function bodyGeometry(L: Level, detail = 1) {
  const NS = Math.round((L.span > 14 ? 260 : 200) * detail), NV = 60 * detail, cliff = cliffOf(L)
  const pos: number[] = [], idx: number[] = []
  for (let j = 0; j <= NS; j++) {
    // one column per direction: turf lip → soil → cliff → belly, with the hanging spurs added below the cliff
    const a = (j / NS) * TAU, R = L.radius(a)
    const y0 = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R) - 0.22
    for (let i = 0; i <= NV; i++) {
      const v = i / NV, d = Math.pow(v, 1.12) * L.depth * 0.86, t = d / L.depth
      let r = i === 0 ? R - 0.02 : wallRadius(L, a, d)
      r = Math.max(0, r) * (1 - Math.pow(v, 9))
      const x = L.cx + Math.cos(a) * r, z = L.cz + Math.sin(a) * r
      pos.push(x, y0 * (1 - v * v) + L.topY * v * v - d - spurDrop(L, x, z) * smoothstep(cliff * 0.9, cliff + 0.3, t), z)
    }
  }
  for (let j = 0; j < NS; j++)
    for (let i = 0; i < NV; i++) {
      const a = j * (NV + 1) + i, b = a + NV + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  let g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g = g.toNonIndexed()
  g.computeVertexNormals()

  // per-face colours: dark topsoil, ochre subsoil, then alternating beds of rock, moss on the shelves, cooler toward the tips
  const p = g.attributes.position as THREE.BufferAttribute
  const nr = g.attributes.normal as THREE.BufferAttribute
  const cols = new Float32Array(p.count * 3)
  const top = new THREE.Color('#4b3626'), sub = new THREE.Color('#8a6a48')
  const beds = ['#8f8378', '#a89a86', '#776d66', '#b0a088', '#857a70', '#96806a'].map((h) => new THREE.Color(h))
  const moss = new THREE.Color('#56702f'), deep = new THREE.Color('#5a6070'), c = new THREE.Color()
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
    const ny = (nr.getY(i) + nr.getY(i + 1) + nr.getY(i + 2)) / 3
    const n = noise3(x * 0.35, y * 0.5, z * 0.35), a = Math.atan2(z - L.cz, x - L.cx), R = L.radius(a)
    const d = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R) - y, v = Math.min(1, d / L.depth)
    // beds dip gently across the island and wander with the noise
    const s = y * 0.85 + (x + z) * 0.05 + n * 1.7, k = Math.floor(s), q = smoothstep(0.72, 1, s - k), m = beds.length
    c.copy(beds[((k % m) + m) % m]).lerp(beds[(((k + 1) % m) + m) % m], q)
    const soil = 0.55 + noise3(x * 0.8, 2, z * 0.8) * 0.9 // the soil hangs lower in some places
    if (d < soil + 0.7) c.lerp(sub, 1 - smoothstep(soil * 0.7, soil + 0.7, d))
    if (d < soil) c.lerp(top, 1 - smoothstep(soil * 0.45, soil, d))
    const wet = noise3(x * 0.5 + 9, y * 0.12, z * 0.5) // damp streaks run down the face
    if (wet > 0.62) c.multiplyScalar(1 - (wet - 0.62) * 0.9)
    const mossy = Math.max(0, ny - 0.1) * 1.8 + (d < 4 ? (1 - d / 4) * 0.7 * Math.max(0, noise3(x * 0.8, y * 0.5, z * 0.8) - 0.35) : 0)
    c.lerp(moss, Math.min(0.85, mossy))
    c.lerp(deep, v * 0.4)
    c.multiplyScalar(0.94 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.2)
    for (let f = 0; f < 3; f++) c.toArray(cols, (i + f) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  return g
}

/** where nothing may hang: waterfalls and the junction of the village with the sanctuary */
const blocked = (L: Level, a: number, pad = 1) => {
  const x = L.cx + Math.cos(a) * L.radius(a), z = L.cz + Math.sin(a) * L.radius(a)
  const end = L.stream[L.stream.length - 1]
  if (end && Math.hypot(end[0] - x, end[1] - z) < L.streamWidth + pad) return true
  if (L === upper && Math.abs(a - 0.6) < 0.5) return true // the cliff stairs
  return L === village && radialT(upper, x, z) < 1.15
}

/** Roots grip the cliff: each follows the rock face down, forks, and only its tip hangs free. */
function rootsGeometry() {
  const r = rng(77)
  return LEVELS.map((L) => {
    const parts: THREE.BufferGeometry[] = []
    const n = Math.round(L.span * 2.6)
    for (let i = 0; i < n; i++) {
      const a0 = r() * TAU
      if (blocked(L, a0, 0.6)) continue
      const deep = r() < 0.25, d0 = deep ? L.depth * (0.2 + r() * 0.2) : 0.15 + r() * 0.5
      const len = 1.2 + r() * (deep ? 2.2 : 3.6), R = L.radius(a0), y0 = heightAt(L, L.cx + Math.cos(a0) * R, L.cz + Math.sin(a0) * R) - 0.22
      const run = (a: number, d: number, l: number, rad: number, drift: number) => {
        const pts: THREE.Vector3[] = [], S = 7
        for (let k = 0; k <= S; k++) {
          const t = k / S, dd = d + l * t, aa = a + (drift * t + Math.sin(t * 5 + i) * 0.12 + (r() - 0.5) * 0.08) / R
          const rr = wallRadius(L, aa, dd) + 0.03 + (k > S - 2 ? (k - S + 2) * 0.09 : 0)
          pts.push(new THREE.Vector3(L.cx + Math.cos(aa) * rr, y0 - dd, L.cz + Math.sin(aa) * rr))
        }
        parts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 14, 5, rad, 0.01))
      }
      const drift = (r() - 0.5) * 1.6, rad = 0.05 + r() * 0.07
      run(a0, d0, len, rad, drift)
      run(a0 + (drift * 0.35) / R, d0 + len * 0.35, len * (0.4 + r() * 0.4), rad * 0.55, drift + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6))
    }
    return mergeGeometries(parts)!
  })
}

/** Ivy and moss curtains spilling over the lips, thick in some stretches and absent in others. */
function vinesGeometry() {
  const r = rng(31), lo = new THREE.Color('#38562a'), hi = new THREE.Color('#86a24e')
  return LEVELS.map((L) => {
    const cards = new Cards()
    const n = Math.round((L.veg.vines ?? 100) * 1.5)
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, R = L.radius(a)
      if (blocked(L, a, 0.5) || noise3(Math.cos(a) * 3 + L.seed, 1, Math.sin(a) * 3) < 0.36 + r() * 0.12) continue
      const y0 = heightAt(L, L.cx + Math.cos(a) * R, L.cz + Math.sin(a) * R), len = 0.7 + Math.pow(r(), 1.8) * 3.4, w = 0.42 + r() * 0.5
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(w).addScaledVector(out, (r() - 0.5) * 0.3)
      const c = lo.clone().lerp(hi, r()), nrm = out.clone().add(new THREE.Vector3(0, 0.6, 0)).normalize()
      cards.strip('ivy', [0, 0.3, 0.65, 1].map((v) => {
        const d = v * len, rr = v === 0 ? R - 0.05 : Math.max(R + 0.1, wallRadius(L, a, Math.max(0.05, d - 0.2)) + 0.1)
        return { c: new THREE.Vector3(L.cx + out.x * rr, y0 + 0.02 - d, L.cz + out.z * rr), h: side, n: nrm, v, col: c.clone().multiplyScalar(1 - v * 0.25) }
      }), r() < 0.5)
    }
    return cards.geometry()
  })
}

/** Painted ground + world-space detail so close-ups never look blurry, and macro tone variation. */
function groundMaterial(map: THREE.Texture) {
  const m = new THREE.MeshLambertMaterial({ map })
  m.onBeforeCompile = (s) => {
    injectFog(s)
    s.uniforms.uDetail = { value: rockDetail().height }
    s.uniforms.uDetailN = { value: rockDetail().normal }
    s.vertexShader = 'varying vec3 vGW;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader =
      'uniform sampler2D uDetail;\nuniform sampler2D uDetailN;\nvarying vec3 vGW;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float gd = texture2D(uDetail, vGW.xz * 0.9).r * 0.6 + texture2D(uDetail, vGW.xz * 0.23 + 0.5).r * 0.4;
        diffuseColor.rgb *= 0.86 + gd * 0.3;
        // turf lets go of steep ground: bedded rock shows instead of a stretched lawn
        vec3 gN = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz);
        float steep = smoothstep(0.76, 0.6, gN.y + (gd - 0.5) * 0.35);
        float side = smoothstep(0.35, 0.65, abs(gN.x) / (abs(gN.x) + abs(gN.z) + 1e-4));
        if (steep > 0.0) {
          float hs = mix(texture2D(uDetail, vGW.xy * 0.32).r, texture2D(uDetail, vGW.zy * 0.32).r, side) * 0.6
                   + mix(texture2D(uDetail, vGW.xy * 1.1).r, texture2D(uDetail, vGW.zy * 1.1).r, side) * 0.4;
          float bed = vGW.y * 1.25 + hs * 1.6 + (vGW.x + vGW.z) * 0.06;
          float tone = fract(sin(floor(bed) * 12.9898) * 43758.5453), seam = smoothstep(0.0, 0.14, fract(bed)) * smoothstep(1.0, 0.9, fract(bed));
          vec3 rock = mix(vec3(0.155, 0.148, 0.135), vec3(0.30, 0.272, 0.228), tone * 0.55 + hs * 0.45) * (0.5 + smoothstep(0.2, 0.62, hs) * 0.6) * (0.74 + seam * 0.26);
          rock = mix(rock, vec3(0.105, 0.150, 0.045), smoothstep(0.42, 0.72, gN.y + (hs - 0.5) * 0.7) * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep);
        }`,
      ).replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (steep > 0.0) {
          vec3 na = texture2D(uDetailN, vGW.xy * 0.32).xyz * 2.0 - 1.0, nb = texture2D(uDetailN, vGW.zy * 0.32).xyz * 2.0 - 1.0;
          vec3 nd = mix(vec3(na.xy, 0.0), vec3(0.0, nb.yx), side);
          normal = normalize(normal + (viewMatrix * vec4(nd, 0.0)).xyz * steep * 0.9);
        }`,
      )
  }
  m.customProgramCacheKey = () => 'ground-detail-rock'
  return m
}

const nearTop = lod(0, 35), farTop = lod(35), nearBody = lod(0, 60), farBody = lod(60), nearRoots = lod(0, 100)

export function Island() {
  const data = useMemo(() => {
    const tops = LEVELS.map((L) => ({
      geo: topGeometry(L, boundsOf(L)),
      map: groundTexture(L, boundsOf(L), paintOf(L)),
    }))
    const bodies = LEVELS.map((L) => ({ near: bodyGeometry(L), far: bodyGeometry(L, 0.5) }))
    return { tops, bodies, shades: mergeGeometries(LEVELS.map(shadeGeometry)), roots: rootsGeometry(), vines: vinesGeometry() }
  }, [])

  const rockMats = useMemo(
    () => LEVELS.map((L) => patchRock(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { mode: 'radial', center: [L.cx, L.cz], disp: 0.16, scale: 0.32, moss: 0.55 })),
    [],
  )
  const groundMats = useMemo(() => data.tops.map((t) => groundMaterial(t.map)), [data])
  const rootMat = useMemo(() => new THREE.MeshLambertMaterial({ color: '#4b3a2a' }), [])
  const vineMat = useMemo(() => leafMaterial(0.05, '1.0', 0.8), [])

  return (
    <group>
      {data.tops.map((t, i) => (
        <group key={i}>
          <mesh ref={nearTop} geometry={t.geo.near} material={groundMats[i]} receiveShadow />
          <mesh ref={farTop} geometry={t.geo.far} material={groundMats[i]} receiveShadow />
        </group>
      ))}
      {data.bodies.map((g, i) => (
        <group key={i}>
          <mesh ref={nearBody} geometry={g.near} material={rockMats[i]} receiveShadow />
          <mesh ref={farBody} geometry={g.far} material={rockMats[i]} receiveShadow />
        </group>
      ))}
      {data.shades && <mesh geometry={data.shades} material={casterMat} castShadow />}
      {data.roots.map((g, i) => <mesh key={i} ref={nearRoots} geometry={g} material={rootMat} />)}
      {data.vines.map((g, i) => <mesh key={i} geometry={g} material={vineMat} />)}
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
  const shardMat = useMemo(() => patchRock(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { mode: 'object', disp: 0.06, scale: 0.8, moss: 0.7 }), [])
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
