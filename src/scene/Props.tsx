// Lanterns, torii, bridges, cliff stairs, rocks and the quiet traces of the hero who lives here.
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rockGeometry, taperedTube } from '../lib/geometry'
import { puffTexture } from '../lib/textures'
import { addWind, windTime } from '../lib/wind'
import { heightAt, lower, STAIRS, stairAt, upper, type Level } from './world'
import { geo, mats } from './materials'
import { SAKURA_POS } from './Sakura'
import { Chochin } from './Architecture'
import { env } from '../env/environment'
import { BRIDGE, bridgeDeckY, LANTERNS, PLANKS, rockSpots, TORII } from './placements'

type P3 = [number, number, number]
const at = (L: Level, x: number, z: number, dy = 0): P3 => [x, heightAt(L, x, z) + dy, z]
const cone6 = new THREE.ConeGeometry(0.5, 1, 6)

// ---------- glow ----------
const glowMat = new THREE.SpriteMaterial({ map: puffTexture(), color: '#ffb35c', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 })

function Glow({ p, size = 1, seed = 0 }: { p: P3; size?: number; seed?: number }) {
  const ref = useRef<THREE.Sprite>(null!)
  useFrame(() => {
    const t = windTime.value
    const f = 1 + Math.sin(t * 7 + seed) * 0.04 + Math.sin(t * 13.3 + seed * 2) * 0.03
    ref.current.scale.setScalar(size * f)
  })
  return <sprite ref={ref} position={p} material={glowMat} />
}

// ---------- stone lanterns ----------
/** Kasuga-dōrō: tall pillar lantern. */
function Kasuga({ p, s = 1, r = 0 }: { p: P3; s?: number; r?: number }) {
  const M = mats()
  return (
    <group position={p} scale={s} rotation-y={r}>
      <mesh geometry={geo.cyl6} position-y={0.08} scale={[0.62, 0.16, 0.62]} material={M.stone} castShadow receiveShadow />
      <mesh geometry={geo.cyl6} position-y={0.22} scale={[0.46, 0.12, 0.46]} material={M.stone} castShadow />
      <mesh geometry={geo.cyl} position-y={0.75} scale={[0.2, 1.0, 0.2]} material={M.stoneMoss} castShadow />
      <mesh geometry={geo.cyl6} position-y={1.3} scale={[0.52, 0.12, 0.52]} material={M.stone} castShadow />
      <mesh geometry={geo.cyl6} position-y={1.55} scale={[0.36, 0.38, 0.36]} material={M.paper} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={geo.box} position-y={1.55} rotation-y={(i * Math.PI) / 3} scale={[0.4, 0.4, 0.06]} material={M.stone} castShadow />
      ))}
      <mesh geometry={cone6} position-y={1.92} scale={[0.88, 0.36, 0.88]} material={M.stoneMoss} castShadow />
      <mesh geometry={geo.sphere} position-y={2.16} scale={0.16} material={M.stone} castShadow />
      <mesh geometry={cone6} position-y={2.27} scale={[0.1, 0.12, 0.1]} material={M.stone} />
      <Glow p={[0, 1.55, 0]} size={1.4} seed={p[0]} />
    </group>
  )
}

/** Yukimi-dōrō: wide-roofed snow-viewing lantern on three legs. */
function Yukimi({ p, s = 1, r = 0 }: { p: P3; s?: number; r?: number }) {
  const M = mats()
  return (
    <group position={p} scale={s} rotation-y={r}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2
        return <mesh key={i} geometry={geo.cyl6} position={[Math.cos(a) * 0.32, 0.3, Math.sin(a) * 0.32]} rotation={[Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]} scale={[0.1, 0.64, 0.1]} material={M.stone} castShadow />
      })}
      <mesh geometry={geo.cyl6} position-y={0.66} scale={[0.6, 0.1, 0.6]} material={M.stone} castShadow />
      <mesh geometry={geo.cyl6} position-y={0.86} scale={[0.4, 0.32, 0.4]} material={M.paper} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={geo.box} position-y={0.86} rotation-y={(i * Math.PI) / 3} scale={[0.44, 0.34, 0.06]} material={M.stone} castShadow />
      ))}
      <mesh geometry={cone6} position-y={1.18} scale={[1.45, 0.34, 1.45]} material={M.stoneMoss} castShadow />
      <mesh geometry={geo.sphere} position-y={1.38} scale={0.17} material={M.stone} castShadow />
      <Glow p={[0, 0.86, 0]} size={1.3} seed={p[2]} />
    </group>
  )
}

// ---------- torii ----------
function bentBeam(len: number, h: number, d: number, bend: number) {
  const g = new THREE.BoxGeometry(len, h, d, 20, 1, 1)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (len / 2)
    p.setY(i, p.getY(i) + bend * Math.pow(Math.abs(x), 2.5))
  }
  g.computeVertexNormals()
  return g
}

function Torii({ p, r }: { p: P3; r: number }) {
  const M = mats()
  const { kasagi, shimaki, rope } = useMemo(() => {
    const pts = [-1, -0.5, 0, 0.5, 1].map((t) => new THREE.Vector3(t * 1.0, 2.15 - (1 - t * t) * 0.14, 0.02))
    return { kasagi: bentBeam(3.3, 0.16, 0.36, 0.22), shimaki: bentBeam(3.0, 0.16, 0.28, 0.16), rope: taperedTube(new THREE.CatmullRomCurve3(pts), 16, 6, 0.06, 0.05) }
  }, [])
  return (
    <group position={p} rotation-y={r}>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={geo.cyl} position={[s * 1.0, 1.4, 0]} scale={[0.2, 2.8, 0.2]} material={M.lacquer} castShadow />
          <mesh geometry={geo.cyl} position={[s * 1.0, 0.12, 0]} scale={[0.27, 0.24, 0.27]} material={M.lacquerDark} castShadow />
        </group>
      ))}
      <mesh geometry={geo.box} position-y={2.3} scale={[2.6, 0.15, 0.17]} material={M.lacquer} castShadow />
      <mesh geometry={geo.box} position-y={2.62} scale={[0.17, 0.48, 0.12]} material={M.lacquer} castShadow />
      <mesh geometry={shimaki} position-y={2.88} material={M.lacquer} castShadow />
      <mesh geometry={kasagi} position-y={3.02} material={M.lacquerDark} castShadow />
      <mesh geometry={rope} position-y={-0.15} material={M.rope} castShadow />
      {/* paper lanterns hung from the tie beam */}
      <Chochin p={[-0.62, 2.0, 0.14]} />
      <Chochin p={[0.62, 2.0, 0.14]} />
      {[-0.6, -0.2, 0.2, 0.6].map((x) => (
        <mesh key={x} position={[x, 1.75, 0.05]} material={M.plaster}>
          <planeGeometry args={[0.09, 0.32]} />
        </mesh>
      ))}
    </group>
  )
}

// ---------- arched bridge (taiko-bashi) ----------
function Bridge({ a, b }: { a: [number, number]; b: [number, number] }) {
  const M = mats()
  const ya = heightAt(upper, a[0], a[1]), yb = heightAt(upper, b[0], b[1])
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const len = Math.hypot(dx, dz)
  const rot = -Math.atan2(dz, dx)
  const arch = BRIDGE.arch, N = 13
  const deckY = bridgeDeckY
  const rails = useMemo(
    () =>
      [-1, 1].map((s) => {
        const pts = Array.from({ length: 9 }, (_, i) => {
          const t = i / 8
          return new THREE.Vector3(t * len - len / 2, deckY(t) + 0.55, s * 0.55)
        })
        return taperedTube(new THREE.CatmullRomCurve3(pts), 24, 6, 0.04, 0.04)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [len],
  )
  return (
    <group position={[(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2]} rotation-y={rot}>
      {Array.from({ length: N }, (_, i) => {
        const t = (i + 0.5) / N
        const slope = Math.atan(Math.cos(t * Math.PI) * Math.PI * arch / len + (yb - ya) / len)
        return <mesh key={i} geometry={geo.box} position={[t * len - len / 2, deckY(t), 0]} rotation-z={slope} scale={[len / N - 0.02, 0.07, 1.1]} material={M.woodWarm} castShadow receiveShadow />
      })}
      {[-1, 1].map((s) =>
        [0.04, 0.27, 0.5, 0.73, 0.96].map((t) => (
          <group key={s + '-' + t} position={[t * len - len / 2, deckY(t), s * 0.55]}>
            <mesh geometry={geo.box} position-y={0.3} scale={[0.08, 0.6, 0.08]} material={M.lacquer} castShadow />
            {(t < 0.1 || t > 0.9) && <mesh geometry={geo.sphere} position-y={0.66} scale={[0.12, 0.16, 0.12]} material={M.metal} />}
          </group>
        )),
      )}
      {rails.map((g, i) => (
        <mesh key={i} geometry={g} material={M.lacquer} castShadow />
      ))}
      {/* beams under the deck */}
      {[-0.42, 0.42].map((z) => (
        <mesh key={z} geometry={taperedArch(len, ya, yb, arch)} position-z={z} material={M.woodDark} castShadow />
      ))}
    </group>
  )
}
const archCache = new Map<string, THREE.BufferGeometry>()
function taperedArch(len: number, ya: number, yb: number, arch: number) {
  const k = [len, ya, yb, arch].join()
  if (!archCache.has(k)) {
    const pts = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8
      return new THREE.Vector3(t * len - len / 2, ya + (yb - ya) * t + Math.sin(t * Math.PI) * arch - 0.02, 0)
    })
    archCache.set(k, taperedTube(new THREE.CatmullRomCurve3(pts), 20, 6, 0.08, 0.08))
  }
  return archCache.get(k)!
}

// ---------- cliff stairs ----------
function Stairs() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { steps, rope, posts } = useMemo(() => {
    const steps: THREE.Matrix4[] = [], ropePts: THREE.Vector3[] = [], posts: P3[] = []
    for (let i = 0; i < STAIRS.steps; i++) {
      const { a, r: rr, y } = stairAt(i / (STAIRS.steps - 1))
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, (i % 3) * 0.02)),
        new THREE.Vector3(1.5, 0.18, 0.55),
      )
      steps.push(m)
      if (i % 4 === 0 || i === STAIRS.steps - 1) {
        const ro = rr + 0.68
        posts.push([Math.cos(a) * ro, y + 0.45, Math.sin(a) * ro])
        ropePts.push(new THREE.Vector3(Math.cos(a) * ro, y + 0.78, Math.sin(a) * ro))
      }
    }
    return { steps, rope: taperedTube(new THREE.CatmullRomCurve3(ropePts), 120, 5, 0.03, 0.03), posts }
  }, [])
  useLayoutEffect(() => {
    steps.forEach((m, i) => ref.current!.setMatrixAt(i, m))
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [steps])
  const M = mats()
  const stepGeo = useMemo(() => {
    const g = rockGeometry(4, 1, 0.5)
    g.scale(0.5, 0.6, 0.55)
    return g
  }, [])
  return (
    <group>
      <instancedMesh ref={ref} args={[stepGeo, M.vertexFlat, steps.length]} castShadow receiveShadow />
      {posts.map((p, i) => (
        <mesh key={i} geometry={geo.cyl6} position={p} scale={[0.09, 0.9, 0.09]} material={M.woodDark} castShadow />
      ))}
      <mesh geometry={rope} material={M.rope} />
    </group>
  )
}

// ---------- rocks ----------
function Rocks() {
  const variants = useMemo(() => [rockGeometry(1, 1, 0.6), rockGeometry(7, 1, 0.75), rockGeometry(13, 2, 0.5)], [])
  const spots = rockSpots()
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)]
  const groups = useMemo(() => [0, 1, 2].map((v) => spots.filter((_, i) => i % 3 === v)), [spots])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
    groups.forEach((list, v) => {
      list.forEach((s, i) => {
        e.set(0, s.ry ?? i * 1.7, 0)
        q.setFromEuler(e)
        m.compose(new THREE.Vector3(s.x, heightAt(s.L, s.x, s.z) + (s.dy ?? 0.02), s.z), q, new THREE.Vector3(s.s, s.s * (s.sy ?? 1), s.s))
        refs[v].current!.setMatrixAt(i, m)
      })
      refs[v].current!.instanceMatrix.needsUpdate = true
      refs[v].current!.computeBoundingSphere()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups])
  const M = mats()
  return (
    <group>
      {groups.map((list, v) => (
        <instancedMesh key={v} ref={refs[v]} args={[variants[v], M.vertexFlat, list.length]} castShadow receiveShadow />
      ))}
    </group>
  )
}

// ---------- hero's traces ----------
function Makiwara({ p }: { p: P3 }) {
  const M = mats()
  return (
    <group position={p} rotation-z={0.05}>
      <mesh geometry={geo.box} position-y={0.75} scale={[0.14, 1.5, 0.14]} material={M.woodAged} castShadow />
      <mesh geometry={geo.cyl} position-y={1.15} scale={[0.26, 0.42, 0.26]} material={M.rope} castShadow />
      {[1.0, 1.3].map((y) => (
        <mesh key={y} geometry={geo.cyl} position-y={y} scale={[0.28, 0.04, 0.28]} material={M.woodDark} />
      ))}
    </group>
  )
}

function bannerTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 384
  const g = c.getContext('2d')!
  g.fillStyle = '#efe5d0'
  g.fillRect(0, 0, 128, 384)
  g.fillStyle = '#2d3d6b'
  g.fillRect(0, 0, 128, 26)
  g.fillRect(0, 358, 128, 26)
  g.fillStyle = '#b8352a'
  g.beginPath()
  g.arc(64, 96, 38, 0, 7)
  g.fill()
  g.fillStyle = '#1d1814'
  g.font = 'bold 74px "Yu Mincho", "MS Mincho", serif'
  g.textAlign = 'center'
  g.fillText('勇', 64, 230)
  g.fillText('心', 64, 320)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Banner({ p, r = 0 }: { p: P3; r?: number }) {
  const M = mats()
  const { cloth, clothMat } = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.6, 1.8, 6, 12)
    g.translate(0.32, 0, 0)
    const m = new THREE.MeshStandardMaterial({ map: bannerTexture(), roughness: 1, side: THREE.DoubleSide })
    return { cloth: g, clothMat: addWind(m, 0.12, 'position.x * position.x * 2.0') }
  }, [])
  return (
    <group position={p} rotation-y={r}>
      <mesh geometry={geo.cyl} position-y={1.6} scale={[0.06, 3.2, 0.06]} material={M.woodDark} castShadow />
      <mesh geometry={geo.cyl} position={[0.33, 3.05, 0]} rotation-z={Math.PI / 2} scale={[0.04, 0.7, 0.04]} material={M.woodDark} />
      <mesh geometry={cloth} position-y={2.1} material={clothMat} castShadow />
    </group>
  )
}

/** Weathered memorial stone with a shimenawa rope and an old blade resting against it. */
function Memorial({ p }: { p: P3 }) {
  const M = mats()
  const { stone, rope } = useMemo(() => {
    const s = rockGeometry(29, 2, 0.35)
    s.scale(0.42, 0.95, 0.28)
    s.translate(0, 0.75, 0)
    const pts = Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2
      return new THREE.Vector3(Math.cos(a) * 0.45, 0.95 + Math.sin(a * 2) * 0.02, Math.sin(a) * 0.32)
    })
    return { stone: s, rope: taperedTube(new THREE.CatmullRomCurve3(pts, true), 48, 6, 0.045, 0.045) }
  }, [])
  return (
    <group position={p} rotation-y={-0.9}>
      <mesh geometry={stone} material={M.vertexFlat} castShadow receiveShadow />
      <mesh geometry={rope} material={M.rope} castShadow />
      {[-0.2, 0.05, 0.3].map((x) => (
        <mesh key={x} position={[x, 0.78, 0.33]} material={M.plaster}>
          <planeGeometry args={[0.07, 0.22]} />
        </mesh>
      ))}
      {/* sword leaning against the stone */}
      <group position={[0.42, 0.02, 0.22]} rotation={[0.1, 0, 0.32]}>
        <mesh geometry={geo.box} position-y={0.55} scale={[0.04, 1.05, 0.012]} material={M.metal} castShadow />
        <mesh geometry={geo.cyl} position-y={1.14} scale={[0.1, 0.02, 0.1]} material={M.lacquerDark} />
        <mesh geometry={geo.cyl} position-y={1.32} scale={[0.04, 0.34, 0.04]} material={M.cloth} />
      </group>
      {/* offering */}
      <mesh geometry={geo.box} position={[0, 0.1, 0.5]} scale={[0.42, 0.2, 0.26]} material={M.woodPale} castShadow />
      <mesh geometry={geo.cyl} position={[-0.1, 0.24, 0.5]} scale={[0.08, 0.08, 0.08]} material={M.plaster} />
      <mesh geometry={geo.sphere} position={[0.1, 0.25, 0.5]} scale={0.1} material={M.lacquer} />
    </group>
  )
}

/** Tsukubai: stone basin fed by a bamboo pipe — the lower garden's water collection. */
function Tsukubai({ p }: { p: P3 }) {
  const M = mats()
  const bamboo = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8fae55', roughness: 0.6 }), [])
  return (
    <group position={p} rotation-y={0.8}>
      <mesh geometry={geo.cyl6} position-y={0.22} scale={[0.75, 0.44, 0.75]} material={M.stoneMoss} castShadow receiveShadow />
      <mesh position-y={0.45} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.26, 20]} />
        <meshStandardMaterial color="#3f8a86" roughness={0.1} metalness={0.2} />
      </mesh>
      {[-0.55, -1.0].map((x) => (
        <mesh key={x} geometry={geo.cyl6} position={[x, 0.4, 0]} scale={[0.07, 0.8, 0.07]} material={M.woodAged} castShadow />
      ))}
      <mesh geometry={geo.cyl} position={[-0.55, 0.72, 0]} rotation-z={Math.PI / 2 - 0.12} scale={[0.07, 1.3, 0.07]} material={bamboo} castShadow />
      <mesh geometry={geo.cyl} position={[0.05, 0.6, 0]} scale={[0.02, 0.2, 0.02]}>
        <meshBasicMaterial color="#cfeeee" transparent opacity={0.6} />
      </mesh>
      <mesh geometry={geo.cyl} position={[0.35, 0.52, 0.15]} rotation-z={0.9} scale={[0.02, 0.55, 0.02]} material={bamboo} />
    </group>
  )
}

function Planks({ a, b, L }: { a: [number, number]; b: [number, number]; L: Level }) {
  const M = mats()
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const len = Math.hypot(dx, dz)
  return (
    <group position={[(a[0] + b[0]) / 2, Math.max(heightAt(L, ...a), heightAt(L, ...b)) + 0.06, (a[1] + b[1]) / 2]} rotation-y={-Math.atan2(dz, dx)}>
      {[-0.22, 0, 0.22].map((z) => (
        <mesh key={z} geometry={geo.box} position-z={z} scale={[len, 0.06, 0.2]} material={M.woodAged} castShadow receiveShadow />
      ))}
    </group>
  )
}

// ---------- assembly ----------
export function Props() {
  return (
    <group>
      {LANTERNS.map((l, i) => {
        const C = l.kind === 'kasuga' ? Kasuga : Yukimi
        return <C key={i} p={at(l.L, l.x, l.z, l.dy ?? 0)} s={l.s} r={l.r} />
      })}
      <Torii p={at(upper, TORII.x, TORII.z, -0.05)} r={Math.atan2(TORII.dir[0], TORII.dir[1])} />
      <Bridge a={BRIDGE.a} b={BRIDGE.b} />
      <Planks a={PLANKS.a} b={PLANKS.b} L={lower} />
      <Stairs />
      <Rocks />
      <Makiwara p={at(upper, -7.3, 0.7)} />
      <Banner p={at(upper, -5.9, 0.2)} r={-0.3} />
      <Banner p={at(upper, -0.6, -0.1)} r={0.2} />
      <Memorial p={at(upper, SAKURA_POS[0] + 1.3, SAKURA_POS[2] - 1.5)} />
      <Tsukubai p={at(lower, 1.25, 12.2)} />
    </group>
  )
}

/** The few real lights — warm lantern pools, no shadows. */
export function LanternLights() {
  const refs = useRef<(THREE.PointLight | null)[]>([])
  const lights: { p: P3; i: number }[] = [
    { p: at(upper, -2.9, 1.0, 1.6), i: 6 },
    { p: at(upper, 0.15, 2.35, 1.0), i: 3 },
    { p: at(upper, -4.7, -0.2, 2.6), i: 4 },
    { p: at(lower, -0.4, 15.6, 1.6), i: 4 },
  ]
  useFrame(() => {
    const t = windTime.value
    const lamps = env.u.uLamps.value
    // intensity only — the light count never changes, so no shader recompiles as lamps fade
    refs.current.forEach((l, k) => l && (l.intensity = lights[k].i * lamps * 1.4 * (1 + Math.sin(t * 6 + k * 3) * 0.06)))
    glowMat.opacity = 0.62 * lamps
  })
  return (
    <group>
      {lights.map((l, k) => (
        <pointLight key={k} ref={(el) => { refs.current[k] = el }} position={l.p} color="#ffb060" intensity={l.i} distance={7} decay={1.6} />
      ))}
    </group>
  )
}
