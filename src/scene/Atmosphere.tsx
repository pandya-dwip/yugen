// Fireflies, sunlit dust and god rays — all GPU-animated, faded in and out by the environment.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import { puffTexture } from '../lib/textures'
import { windTime } from '../lib/wind'
import { env } from '../env/environment'
import { battle, grandVillage, greatTree, hamlet, heightAt, hollow, isFree, lower, mansion, mountain, pondDist, radialT, sanctuary, spring, upper, village, waterY, type Level } from './world'

const E = env.u

function points(count: number, place: (r: () => number) => [number, number, number], seed: number) {
  const r = rng(seed)
  const pos: number[] = [], sd: number[] = []
  for (let i = 0; i < count; i++) {
    pos.push(...place(r))
    sd.push(r(), r(), r(), r())
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('seed', new THREE.Float32BufferAttribute(sd, 4))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(2, -2, 6), 30)
  return g
}

function groundSpot(r: () => number): [number, number, number] {
  // two thirds over gardens and water, a third anywhere free on the upper lawn
  for (let k = 0; k < 50; k++) {
    const L: Level = r() < 0.45 ? lower : upper
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * L.radius(a) * 0.92
    const x = L.cx + Math.cos(a) * d, z = L.cz + Math.sin(a) * d
    if (isFree(L, x, z, 0.4) || r() < 0.2) return [x, heightAt(L, x, z) + 0.3 + r() * 1.6, z]
  }
  return [lower.cx, lower.topY + 1, lower.cz]
}

/** the other islands' fireflies: over the ponds, along the streams and in the grass around them */
const GLOW: [Level, number][] = [[greatTree, 55], [mountain, 60], [sanctuary, 40], [village, 32], [grandVillage, 34], [hamlet, 22], [mansion, 24], [hollow, 28], [battle, 34], [spring, 14]]
const glowSpot = (L: Level) => (r: () => number): [number, number, number] => {
  for (let k = 0; k < 50; k++) {
    let x: number, z: number
    if (r() < 0.35 && L.stream.length > 2) {
      const i = Math.floor(r() * (L.stream.length - 1)), t = r(), [a, b] = [L.stream[i], L.stream[i + 1]]
      x = a[0] + (b[0] - a[0]) * t + (r() - 0.5) * 4; z = a[1] + (b[1] - a[1]) * t + (r() - 0.5) * 4
    } else { const a = r() * Math.PI * 2, d = L.pond.r * (0.4 + r() * 2.6); x = L.pond.x + Math.cos(a) * d; z = L.pond.z + Math.sin(a) * d }
    if (radialT(L, x, z) < 0.94 && (pondDist(L, x, z) < 1 || isFree(L, x, z, 0.4))) return [x, Math.max(heightAt(L, x, z), waterY(L)) + 0.3 + r() * 1.3, z]
  }
  return [L.pond.x, waterY(L) + 0.6, L.pond.z]
}

/** Night-time fireflies drifting low over the gardens, each with its own blink rhythm. */
function Fireflies() {
  const { geo, more, mat } = useMemo(() => {
    const geo = points(160, groundSpot, 5)
    // one cloud per island, so only the ones in view are drawn
    const more = GLOW.map(([L, n], i) => { const g = points(n, glowSpot(L), 60 + i); g.computeBoundingSphere(); g.boundingSphere!.radius += 1.5; return g })
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: windTime, uFlies: E.uFlies, uMap: { value: puffTexture() } },
      vertexShader: /* glsl */ `
        uniform float uTime, uFlies; attribute vec4 seed; varying float vA;
        void main(){
          float t = uTime * (0.25 + seed.x * 0.3) + seed.y * 40.0;
          vec3 p = position + vec3(sin(t) * 0.9 + sin(t * 2.3) * 0.3, sin(t * 1.7 + seed.z * 6.0) * 0.35, cos(t * 0.8) * 0.9);
          float blink = pow(max(sin(uTime * (1.1 + seed.w) + seed.z * 30.0), 0.0), 3.0);
          vA = blink * uFlies;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = vA > 0.001 ? (40.0 + seed.w * 30.0) / -mv.z : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying float vA;
        void main(){
          float a = texture2D(uMap, gl_PointCoord).a;
          gl_FragColor = vec4(vec3(1.4, 1.25, 0.45) * a * vA, a * vA);
        }`,
    })
    return { geo, more, mat }
  }, [])
  const ref = useRef<THREE.Group>(null!)
  useFrame(() => void (ref.current.visible = E.uFlies.value > 0.001))
  return <group ref={ref}>{[geo, ...more].map((g, i) => <points key={i} geometry={g} material={mat} renderOrder={5} />)}</group>
}

/** Fine motes that catch low sunlight (sunrise / golden hour) and drift with the breeze. */
function Dust() {
  const { geo, mat } = useMemo(() => {
    const geo = points(260, (r) => {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 13
      return [Math.cos(a) * d + 1, -6 + r() * 12, Math.sin(a) * d + 4]
    }, 9)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: windTime, uRays: E.uRays, uKeyColor: E.uKeyColor, uMap: { value: puffTexture() } },
      vertexShader: /* glsl */ `
        uniform float uTime; attribute vec4 seed; varying float vA;
        void main(){
          float t = uTime * 0.12 + seed.x * 30.0;
          vec3 p = position + vec3(mod(uTime * 0.25 + seed.y * 20.0, 20.0) - 10.0, sin(t) * 0.8, sin(t * 1.3) * 1.2) * vec3(1.0, 1.0, 1.0);
          vA = 0.5 + 0.5 * sin(uTime * (0.5 + seed.z) + seed.w * 20.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (10.0 + seed.w * 10.0) / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uRays; uniform vec3 uKeyColor; varying float vA;
        void main(){
          float a = texture2D(uMap, gl_PointCoord).a * vA * uRays;
          gl_FragColor = vec4(normalize(uKeyColor + 1e-4) * a * 0.9, a);
        }`,
    })
    return { geo, mat }
  }, [])
  return <points geometry={geo} material={mat} renderOrder={5} />
}

/** Soft light shafts: long quads aligned with the sun direction, turned to face the camera around their axis. */
function GodRays() {
  const { geo, mat } = useMemo(() => {
    const r = rng(14)
    const N = 9
    const base = new THREE.PlaneGeometry(1, 1)
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.attributes.position)
    g.setAttribute('uv', base.attributes.uv)
    const off: number[] = []
    for (let i = 0; i < N; i++) {
      const a = r() * Math.PI * 2, d = 2 + r() * 8
      off.push(Math.cos(a) * d + 1, -1 + r() * 4, Math.sin(a) * d + 2, 1.2 + r() * 2.4) // centre xyz + width
    }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(off), 4))
    g.instanceCount = N
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 60)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: windTime, uRays: E.uRays, uSunDir: E.uSunDir, uKeyColor: E.uKeyColor },
      vertexShader: /* glsl */ `
        uniform vec3 uSunDir; attribute vec4 aOff; varying vec2 vUv; varying float vSeed;
        void main(){
          vUv = uv; vSeed = aOff.x * 1.7 + aOff.z;
          vec3 axis = -normalize(uSunDir);
          vec3 c = aOff.xyz - axis * 10.0;            // shafts pour in from the sun side
          vec3 toCam = normalize(cameraPosition - c);
          vec3 side = normalize(cross(axis, toCam));
          vec3 p = c + axis * position.y * 34.0 + side * position.x * aOff.w;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uRays; uniform vec3 uKeyColor; varying vec2 vUv; varying float vSeed;
        void main(){
          float across = sin(vUv.x * 3.14159);
          float along = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
          float breathe = 0.6 + 0.4 * sin(uTime * 0.35 + vSeed);
          float a = across * across * along * breathe * uRays * 0.085;
          gl_FragColor = vec4(normalize(uKeyColor + 1e-4) * 1.2 * a, a);
        }`,
    })
    return { geo: g, mat }
  }, [])
  return <mesh geometry={geo} material={mat} renderOrder={6} frustumCulled={false} />
}

export function Atmosphere() {
  return (
    <>
      <Fireflies />
      <Dust />
      <GodRays />
    </>
  )
}
