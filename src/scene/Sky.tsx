// Sky dome (gradient, sun, painted mountain ranges), billboard clouds and distant floating isles.
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import { cloudTexture } from '../lib/textures'
import { mergeGeometries, rockGeometry } from '../lib/geometry'
import { windTime } from '../lib/wind'
import { env } from '../env/environment'
import { weather, wu } from '../env/weather'
import { dragonHail } from './world'

const E = env.u

/** One sky material, shared by the visible dome and the IBL capture scene. */
let skyMat: THREE.ShaderMaterial | undefined
export function skyMaterial() {
  return (skyMat ??= new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: windTime,
      uSunDir: E.uSunDir, uMoonDir: E.uMoonDir, uZenith: E.uZenith, uMid: E.uMid, uHorizon: E.uHorizon,
      uCloudLit: E.uCloudLit, uMtn: E.uMtn, uStars: E.uStars, uKeyColor: E.uKeyColor,
      uCloudShade: E.uCloudShade, uCloud: wu.uCloud, uFlash: wu.uFlash, uBolt: wu.uBolt,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStars, uCloud, uFlash;
      uniform vec3 uSunDir, uMoonDir, uZenith, uMid, uHorizon, uCloudLit, uMtn, uKeyColor, uCloudShade, uBolt;
      varying vec3 vDir;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += n2(p) * a; p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      float range(float a, float p, float amp){
        return amp * (0.5 * abs(sin(3.0*a + p)) + 0.28 * abs(sin(7.0*a + p*1.7)) + 0.15 * abs(sin(13.0*a + p*2.3)) + 0.07 * sin(29.0*a + p));
      }
      void main(){
        vec3 d = normalize(vDir);
        float e = d.y;
        float az = atan(d.z, d.x);
        float sunH = max(dot(d, uSunDir), 0.0);
        // horizon glows toward the sun (sunrise / sunset bloom of colour)
        vec3 horizon = mix(uHorizon, uHorizon * 1.25 + vec3(0.05, 0.02, 0.0), pow(sunH, 3.0));
        vec3 col = mix(horizon, uMid, smoothstep(0.0, 0.22, e));
        col = mix(col, uZenith, smoothstep(0.22, 0.85, e));

        // stars: hashed cells on the sphere, twinkling, fading toward the horizon
        if (uStars > 0.001) {
          vec3 sp = d * 170.0; vec3 cell = floor(sp); float rnd = h3(cell);
          vec3 off = vec3(h3(cell + 1.3), h3(cell + 2.7), h3(cell + 4.1)) - 0.5;
          float star = smoothstep(0.28, 0.0, length(fract(sp) - 0.5 - off * 0.5)) * step(0.972, rnd);
          float tw = 0.6 + 0.4 * sin(uTime * (1.5 + rnd * 4.0) + rnd * 40.0);
          vec3 sc = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.92, 0.8), h3(cell + 9.0));
          // faint milky band
          float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.2, -1.0))) * 3.5, 2.0)) * 0.08;
          col += (sc * star * tw * (0.6 + rnd * 2.0) + vec3(0.6, 0.65, 0.9) * band) * uStars * smoothstep(0.02, 0.25, e);
        }

        // far range, near range and a lone snow-capped peak — tinted by the time of day
        float far = 0.018 + range(az, 1.3, 0.05);
        float nearMask = smoothstep(-0.2, 0.4, sin(2.0*az + 0.7));
        float near = -0.01 + range(az, 4.1, 0.06) * nearMask;
        float fa = 2.2, fw = 0.36;
        float fuji = 0.17 * (1.0 - abs(az - fa) / fw);
        fuji = min(fuji, 0.135 + 0.006 * sin(az * 90.0));
        vec3 farCol = mix(horizon, uMtn * 1.15, 0.5);
        vec3 nearCol = mix(horizon, uMtn * 0.85, 0.72);
        if (e < far) col = mix(farCol, horizon, smoothstep(far, -0.03, e) * 0.6);
        if (e < fuji) {
          vec3 fc = mix(uMtn, horizon, smoothstep(fuji, -0.02, e) * 0.55);
          float snow = smoothstep(fuji - 0.05 + 0.012 * sin(az * 60.0), fuji - 0.035, e);
          col = mix(fc, mix(vec3(0.97, 0.96, 1.0) * (0.35 + 0.65 * length(uCloudLit) / 1.7), uCloudLit * 1.05, 0.5), snow * step(0.09, fuji));
        }
        if (e < near) col = mix(nearCol, horizon, smoothstep(near, -0.03, e) * 0.7);

        // sea of clouds below the horizon
        vec3 sea = mix(horizon, uCloudLit, 0.45);
        col = mix(col, sea, smoothstep(0.0, -0.04, e));
        col = mix(col, mix(uMid, uZenith, 0.25), smoothstep(-0.03, -0.35, e));
        col = mix(col, mix(uMid, uZenith, 0.6) * 0.85, smoothstep(-0.35, -1.0, e));

        // weather deck: an overcast of rolling cloud projected on a high ceiling, drifting with the wind
        float cov = 0.0;
        if (uCloud > 0.002 && e > -0.06) {
          vec2 q = d.xz / (max(e, 0.0) + 0.09) * 0.32 + vec2(uTime * 0.012, uTime * 0.007);
          float c = fbm(q) * 0.75 + fbm(q * 3.1 - uTime * 0.02) * 0.25;
          cov = smoothstep(1.0 - uCloud * 0.95, 1.12 - uCloud * 0.55, c + uCloud * 0.25) * smoothstep(-0.06, 0.06, e);
          vec3 cc = mix(uCloudShade, uCloudLit, smoothstep(0.25, 0.85, c) * 0.8 + 0.1);
          col = mix(col, cc, cov);
        }

        // lightning: a forked stroke from the cloud base, and the whole deck lit from inside
        if (uBolt.z > 0.01 && e > 0.0 && e < 0.5) {
          float x = uBolt.x + (n2(vec2(e * 7.0, uBolt.y)) - 0.5) * 0.16 + (n2(vec2(e * 31.0, uBolt.y + 3.0)) - 0.5) * 0.04;
          float da = abs(mod(az - x + 3.14159, 6.28318) - 3.14159) * (1.0 + e);
          float fork = abs(mod(az - x - (0.32 - e) * 0.35 + 3.14159, 6.28318) - 3.14159) * step(e, 0.3) * step(0.12, e);
          float core = exp(-da * 700.0) + 0.6 * exp(-(fork + step(fork, 0.0)) * 900.0);
          col += vec3(0.85, 0.9, 1.25) * uBolt.z * (core * 3.0 + exp(-da * 35.0) * 0.25) * smoothstep(0.5, 0.36, e);
        }
        col += vec3(0.45, 0.5, 0.68) * uFlash * (0.35 + 0.65 * cov);

        // sun: glow + disc (only while above the clouds)
        float sunVis = smoothstep(-0.06, 0.02, uSunDir.y) * (1.0 - cov * 0.92);
        vec3 sunC = normalize(uKeyColor + 1e-4) * 1.2 + vec3(0.3, 0.2, 0.05);
        col += sunC * (pow(sunH, 6.0) * 0.25 + pow(sunH, 60.0) * 0.4) * sunVis + vec3(1.6, 1.45, 1.2) * smoothstep(0.9993, 0.9996, sunH) * sunVis;

        // moon: shaded disc with soft halo
        float mh = dot(d, uMoonDir);
        float moonVis = smoothstep(-0.05, 0.05, uMoonDir.y) * (1.0 - smoothstep(-0.06, 0.02, uSunDir.y) * 0.85) * (1.0 - cov * 0.95);
        float disc = smoothstep(0.99935, 0.9996, mh);
        vec3 mp = (d - uMoonDir) * 90.0;
        float maria = 0.75 + 0.25 * sin(mp.x * 3.1 + 1.0) * sin(mp.y * 2.7 + mp.z * 1.9);
        col = mix(col, vec3(1.25, 1.22, 1.12) * maria, disc * moonVis);
        col += vec3(0.55, 0.62, 0.85) * (pow(max(mh, 0.0), 300.0) * 0.45 + pow(max(mh, 0.0), 18.0) * 0.08) * moonVis;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
}

export function SkyDome() {
  const ref = useRef<THREE.Mesh>(null!)
  // fixed over the archipelago, until the camera zooms out so far that it would leave the dome: from there it is drawn along
  useFrame(({ camera }) => {
    const d = camera.position.length()
    ref.current.position.copy(camera.position).multiplyScalar(Math.max(0, 1 - 260 / d))
  })
  return (
    <mesh ref={ref} material={skyMaterial()} frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[500, 48, 24]} />
    </mesh>
  )
}

const cloudVert = /* glsl */ `
  uniform float uTime; uniform vec3 uHole;
  varying vec2 vUv; varying float vShade; varying vec3 vCW;
  #include <fog_pars_vertex>
  void main(){
    vUv = uv;
    vec3 c = instanceMatrix[3].xyz;
    float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
    float speed = instanceMatrix[2].x;           // packed drift speed
    c.x = mod(c.x + uTime * speed + 180.0, 360.0) - 180.0;
    // the cloud sea dips round Dragon Hail, the one island low enough to touch it
    if (c.y < -25.0) c.y -= 17.0 * smoothstep(uHole.z + 24.0, uHole.z, distance(c.xz, uHole.xy));
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 w = c + right * position.x * sx + up * position.y * sy;
    vShade = position.y + 0.5;
    vCW = w;
    vec4 mvPosition = viewMatrix * vec4(w, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`

const cloudFrag = /* glsl */ `
  uniform sampler2D uMap; uniform float uOpacity;
  uniform vec3 uCloudLit, uCloudShade, uSunDir, uKeyColor;
  varying vec2 vUv; varying float vShade; varying vec3 vCW;
  #include <fog_pars_fragment>
  void main(){
    float a = texture2D(uMap, vUv).a;
    vec3 col = mix(uCloudShade, uCloudLit * 1.04, smoothstep(0.1, 0.8, vShade));
    // silver lining on clouds between the viewer and the sun
    float toward = max(dot(normalize(vCW - cameraPosition), uSunDir), 0.0);
    col += normalize(uKeyColor + 1e-4) * pow(toward, 8.0) * (1.0 - a) * 0.9 * smoothstep(-0.05, 0.05, uSunDir.y);
    gl_FragColor = vec4(col, a * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`

interface CloudLayer { /** live opacity (weather), instead of the fixed `opacity` */ op?: { value: number }; count: number; rMin: number; rMax: number; yMin: number; yMax: number; sMin: number; sMax: number; seed: number; opacity: number; /** keep |z| at least this large: clouds drift along x, so they never cross the islands */ clearZ?: number }

function Clouds(o: CloudLayer) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: {
          ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
          uMap: { value: null }, uOpacity: { value: o.opacity }, uHole: { value: new THREE.Vector3(dragonHail.cx, dragonHail.cz, dragonHail.span + 8) },
          uCloudLit: env.u.uCloudLit, uCloudShade: env.u.uCloudShade, uSunDir: env.u.uSunDir, uKeyColor: env.u.uKeyColor,
        },
        vertexShader: cloudVert,
        fragmentShader: cloudFrag,
      }),
    [o.opacity],
  )
  useMemo(() => {
    mat.uniforms.uMap.value = cloudTexture()
    mat.uniforms.uTime = windTime
    if (o.op) mat.uniforms.uOpacity = o.op
  }, [mat, o.op])
  useLayoutEffect(() => {
    const r = rng(o.seed)
    const m = new THREE.Matrix4()
    for (let i = 0; i < o.count; i++) {
      const a = r() * Math.PI * 2, d = o.rMin + Math.sqrt(r()) * (o.rMax - o.rMin)
      const s = o.sMin + r() * (o.sMax - o.sMin)
      const z = o.clearZ ? (i % 4 === 3 ? 1 : -1) * (o.clearZ + r() * (o.rMax - o.clearZ)) : Math.sin(a) * d
      // column 0/1 = scale, column 2.x = drift speed, column 3 = centre
      m.set(s, 0, 0.3 + r() * 0.5, Math.cos(a) * d, 0, s * 0.5, 0, o.yMin + r() * (o.yMax - o.yMin), 0, 0, 1, z, 0, 0, 0, 1)
      ref.current!.setMatrixAt(i, m)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }, [o])
  // a layer faded out by the weather costs nothing
  useFrame(() => void (o.op && (ref.current!.visible = o.op.value > 0.005)))
  return <instancedMesh ref={ref} args={[undefined, mat, o.count]} frustumCulled={false} renderOrder={-1}>
    <planeGeometry args={[1, 1]} />
  </instancedMesh>
}

// a thin sea well below the islands, and a few high clouds beyond them that never drift in front of the view
const SEA: CloudLayer = { count: 70, rMin: 20, rMax: 180, yMin: -40, yMax: -30, sMin: 16, sMax: 36, seed: 1, opacity: 0.9 }
const highOp = { value: 0.7 }, bankOp = { value: 0 }
const HIGH: CloudLayer = { count: 9, rMin: 0, rMax: 190, yMin: 8, yMax: 38, sMin: 26, sMax: 46, seed: 2, opacity: 0.7, clearZ: 135, op: highOp }
// fog weather: low banks drifting through the archipelago, below and around the island rims
const BANK: CloudLayer = { count: 34, rMin: 0, rMax: 150, yMin: -16, yMax: -3, sMin: 22, sMax: 44, seed: 3, opacity: 0, op: bankOp }

export function CloudLayers() {
  useFrame(() => {
    highOp.value = 0.7 + wu.uCloud.value * 0.3
    bankOp.value = weather.cur.fog * 0.75
  })
  return (
    <>
      <Clouds {...SEA} />
      <Clouds {...HIGH} />
      <Clouds {...BANK} />
    </>
  )
}

/** Faraway floating isles that hint the world goes on. */
export function DistantIsles() {
  const ref = useRef<THREE.Group>(null!)
  const { geo, isles } = useMemo(() => {
    const rock = rockGeometry(51, 2, 0.85)
    const p = rock.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      p.setY(i, y > 0.2 ? 0.25 + (y - 0.2) * 0.15 : y * (y < 0 ? 3.2 : 1))
    }
    rock.computeVertexNormals()
    const puff = rockGeometry(52, 1, 1)
    const tree = puff.clone().scale(0.22, 0.3, 0.22).translate(0.25, 0.45, 0.1)
    const tree2 = puff.clone().scale(0.16, 0.22, 0.16).translate(-0.3, 0.38, -0.2)
    const cols = (g: THREE.BufferGeometry, c: string) => {
      const col = new THREE.Color(c)
      const a = g.attributes.color as THREE.BufferAttribute
      for (let i = 0; i < a.count; i++) a.setXYZ(i, col.r * (0.85 + (i % 7) * 0.03), col.g, col.b)
      return g
    }
    const geo = mergeGeometries([rock, cols(tree, '#3f6d39'), cols(tree2, '#e6a3b8')])!
    const r = rng(8)
    const isles = [
      { a: 2.3, d: 190, y: 6, s: 5.5 },
      { a: 3.5, d: 210, y: -6, s: 9 },
      { a: 4.5, d: 150, y: 10, s: 3.5 },
      { a: 0.8, d: 220, y: 16, s: 8 },
      { a: 5.7, d: 170, y: 2, s: 5 },
    ].map((it) => ({ ...it, ph: r() * 6 }))
    return { geo, isles }
  }, [])
  const mat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissiveIntensity: 0.06 }), [])
  useFrame(() => {
    const t = windTime.value
    ref.current.children.forEach((c, i) => (c.position.y = isles[i].y + Math.sin(t * 0.2 + isles[i].ph) * 0.8))
    mat.emissive.copy(env.c.fog)
  })
  return (
    <group ref={ref}>
      {isles.map((it, i) => (
        <mesh key={i} geometry={geo} material={mat} position={[Math.cos(it.a) * it.d, it.y, Math.sin(it.a) * it.d]} scale={it.s} rotation-y={it.ph} />
      ))}
    </group>
  )
}
