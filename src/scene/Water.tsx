// Pond & stream surfaces, the connecting waterfall, a trickle off the lower ledge, splash, droplets and mist.
// All water is shader-lit from the shared environment uniforms, so it follows the time of day.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from '../lib/geometry'
import { rng } from '../lib/noise'
import { puffTexture, waterNormal } from '../lib/textures'
import { windTime } from '../lib/wind'
import { env } from '../env/environment'
import { wu } from '../env/weather'
import { battle, BATTLE_FALLS, distToPolyline, DRAGON_FALL, dragonHail, greatTree, hamlet, hollow, HOLLOW_FALLS, heightAt, LEVELS, lower, mountain, MOUNTAIN_FALLS, pondDist, radialT, sanctuary, SPRING_FALL, waterfall, waterY, WATER_Y_LOWER, WATER_Y_VILLAGE, WATERFALL_TIME, type Level, type V2 } from './world'
import { CASCADE, RIVER_FALL } from './village'

const NOISE = /* glsl */ `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}`

const E = env.u
const fogMerge = (u: Record<string, THREE.IUniform>) => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u })

// ---------- pond & streams ----------
function surfaceMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: fogMerge({
      uTime: windTime,
      uNormal: { value: waterNormal() },
      uKeyDir: E.uKeyDir, uKeyColor: E.uKeyColor, uZenith: E.uZenith, uHorizon: E.uHorizon, uAmbient: E.uAmbient, uLamps: E.uLamps,
      uRain: wu.uRain,
    }),
    vertexShader: /* glsl */ `
      attribute vec2 flow; attribute float depth;
      varying vec3 vW; varying vec2 vFlow; varying float vDepth;
      #include <fog_pars_vertex>
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vFlow = flow; vDepth = depth;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLamps, uRain; uniform sampler2D uNormal;
      uniform vec3 uKeyDir, uKeyColor, uZenith, uHorizon, uAmbient;
      varying vec3 vW; varying vec2 vFlow; varying float vDepth;
      #include <fog_pars_fragment>
      ${NOISE}
      vec3 nrm(vec2 uv){ return texture2D(uNormal, uv).xzy * 2.0 - 1.0; }
      void main(){
        vec2 p = vW.xz;
        float speed = length(vFlow);
        // flow-map technique: two phases sliding along the flow, cross-faded so nothing stretches
        float ph0 = fract(uTime * 0.22), ph1 = fract(uTime * 0.22 + 0.5);
        float wgt = abs(ph0 * 2.0 - 1.0);
        vec2 f = vFlow * 2.4;
        vec3 n0 = nrm(p * 0.42 - f * ph0), n1 = nrm(p * 0.42 - f * ph1 + 0.37);
        vec3 n = mix(n0, n1, wgt);
        // slow cross-drifting layer keeps still water alive
        n += nrm(p * 0.9 + vec2(uTime * 0.021, -uTime * 0.017)) * 0.6 + nrm(p * 1.7 - vec2(uTime * 0.03, uTime * 0.012)) * 0.35;
        // scattered ripple rings on calm water
        vec2 cell = floor(p / 1.6); vec2 lc = fract(p / 1.6) - 0.5 - (vec2(hash(cell), hash(cell + 7.1)) - 0.5) * 0.5;
        float life = fract(uTime * 0.18 + hash(cell + 3.3)); float rr = length(lc) * 1.6;
        float ring = sin(rr * 26.0 - life * 22.0) * exp(-rr * 4.0) * (1.0 - life) * step(0.45, hash(cell + 9.2)) * (1.0 - min(speed * 3.0, 1.0));
        n.xz += normalize(lc + 1e-4) * ring * 0.6;
        // rain: two staggered layers of small rings, each drop's ring spreading and fading in about a second
        if (uRain > 0.002) for (int k = 0; k < 2; k++) {
          float fk = float(k);
          vec2 q = p / 0.42 + fk * 0.53, rc = floor(q);
          vec2 rl = fract(q) - 0.5 - (vec2(hash(rc + fk), hash(rc + 5.3 + fk)) - 0.5) * 0.5;
          float rlife = fract(uTime * (0.85 + 0.4 * hash(rc + 2.1)) + hash(rc + 4.7 + fk));
          float rd = length(rl) * 0.42, rad = rlife * 0.2;
          float rring = sin((rd - rad) * 150.0) * exp(-pow((rd - rad) * 38.0, 2.0)) * (1.0 - rlife) * step(1.0 - uRain * 0.85, hash(rc + 8.1 + fk * 3.0));
          n.xz += normalize(rl + 1e-4) * rring * 2.2;
        }
        n = normalize(vec3(n.x * 0.35, 1.0, n.z * 0.35));

        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(uHorizon, uZenith, smoothstep(0.0, 0.6, r.y));
        // body colour by depth, lit by ambient + key light
        float d = clamp(vDepth, 0.0, 1.0);
        vec3 shallow = vec3(0.24, 0.42, 0.36), deep = vec3(0.025, 0.15, 0.18);
        vec3 body = mix(shallow, deep, smoothstep(0.0, 0.9, d)) * (uAmbient * 0.9 + uKeyColor * 0.12);
        body *= 0.92 + vnoise(p * 0.8 + n.xz * 2.0) * 0.16; // subtle refraction-like tint wobble
        vec3 col = mix(body, sky * 0.9, fres * 0.75);
        float spec = pow(max(dot(r, uKeyDir), 0.0), 180.0);
        col += uKeyColor * spec * 0.9 + uKeyColor * pow(max(dot(r, uKeyDir), 0.0), 18.0) * 0.06;
        // warm lantern shimmer at night
        col += vec3(1.0, 0.6, 0.25) * uLamps * smoothstep(0.75, 0.95, vnoise(p * 3.0 + n.xz * 6.0)) * 0.06;
        // foam: along streams and a soft shore line
        // thin streaks drawn out along the current, only where it runs fast
        vec2 fd = speed > 0.01 ? vFlow / speed : vec2(1.0, 0.0);
        vec2 sq = vec2(dot(p, fd) * 1.3 - uTime * speed * 2.6, dot(p, vec2(-fd.y, fd.x)) * 7.0) + n.xz;
        float foam = smoothstep(0.66, 0.92, vnoise(sq) * 0.7 + vnoise(sq * 2.3) * 0.3) * smoothstep(0.2, 0.55, speed) * 0.8;
        foam += smoothstep(0.1, 0.0, d) * smoothstep(0.35, 0.75, vnoise(p * 5.0 + uTime * 0.25)) * 0.5;
        col += foam * 0.35 * uAmbient;
        float a = mix(0.12, 0.93, smoothstep(0.0, 0.62, d)) + fres * 0.35 * smoothstep(0.0, 0.15, d) + foam * 0.3;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

/**
 * Water fills whatever the ground leaves open: a fine grid over every pond and stream, kept only where the bed lies
 * below the surface, with the true depth at each vertex. Shorelines therefore follow the carved banks exactly.
 */
function surfaceGeometry(L: Level, y: number, P: Pick<Level, 'cx' | 'cz' | 'span' | 'pond' | 'stream' | 'streamWidth'> = L, dry?: (x: number, z: number) => boolean) {
  const S = P.span > 22 ? 0.3 : 0.2
  const reach = (x: number, z: number) => pondDist(P, x, z) < (P === L ? 1.45 : 1.15) || distToPolyline(x, z, P.stream) < P.streamWidth * (P === L ? 1.5 : 1.1) + 0.2
  const n = Math.ceil((P.span * 2) / S), at = (i: number) => i * S - P.span
  const pos: number[] = [], flow: number[] = [], depth: number[] = [], idx: number[] = []
  const id = new Map<number, number>(), bedAt = new Map<number, number>()
  const bed = (i: number, j: number) => {
    const k = i * (n + 2) + j
    let v = bedAt.get(k)
    if (v === undefined) {
      const x = P.cx + at(i), z = P.cz + at(j)
      v = reach(x, z) && !dry?.(x, z) && radialT(L, x, z) < 1 + S / 6 ? y - heightAt(L, x, z) : -9
      bedAt.set(k, v)
    }
    return v
  }
  const vert = (i: number, j: number) => {
    const k = i * (n + 2) + j, had = id.get(k)
    if (had !== undefined) return had
    let x = P.cx + at(i), z = P.cz + at(j)
    const dx = x - L.cx, dz = z - L.cz, a = Math.atan2(dz, dx), R = L.radius(a) + 0.06, r = Math.hypot(dx, dz)
    if (r > R - S * 0.7) (x = L.cx + (dx / r) * R), (z = L.cz + (dz / r) * R) // meet the rim cleanly, no stair-steps
    // flow follows the nearest reach of the stream, dying out toward the middle of the pond and along the banks
    let fx = 0, fz = 0, best = Infinity
    for (let q = 0; q < P.stream.length - 1; q++) {
      const [ax, az] = P.stream[q], [bx, bz] = P.stream[q + 1], d = distToPolyline(x, z, [P.stream[q], P.stream[q + 1]])
      const w = 1 / (0.15 + d * d), l = Math.hypot(bx - ax, bz - az)
      fx += ((bx - ax) / l) * w
      fz += ((bz - az) / l) * w
      best = Math.min(best, d)
    }
    const l = Math.hypot(fx, fz) || 1, sp = 0.62 * Math.max(0, 1 - best / (P.streamWidth * 1.7)) * Math.min(1, 0.35 + pondDist(P, x, z) * 0.45)
    pos.push(x, y, z)
    flow.push((fx / l) * sp, (fz / l) * sp)
    depth.push(Math.max(0, y - heightAt(L, x, z)) / 0.75)
    id.set(k, pos.length / 3 - 1)
    return pos.length / 3 - 1
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const d = [bed(i, j), bed(i + 1, j), bed(i, j + 1), bed(i + 1, j + 1)]
      if (Math.max(...d) < -0.02 || Math.max(...d) === -9) continue
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), e = vert(i + 1, j + 1)
      idx.push(a, c, b, b, c, e)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 2))
  g.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1))
  g.setIndex(idx)
  return g
}

// ---------- waterfall ----------
interface FallOpts {
  start: [number, number, number]
  dir: V2
  speed: number
  time: number
  w0: number
  w1: number
  fade?: number // 0 = solid to the end, 1 = fades out entirely (falls into the clouds)
  rate?: number
}

function fallGeometry(o: FallOpts) {
  const NL = 56, NW = 10
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const [dx, dz] = o.dir
  const px = -dz, pz = dx
  const t0 = -0.12 // start a little upstream so the lip is seamless
  let len = 0, lx = 0, ly = 0, lz = 0
  for (let i = 0; i <= NL; i++) {
    const t = t0 + (o.time + 0.06 - t0) * (i / NL)
    const tc = Math.max(0, t)
    const hx = o.start[0] + dx * o.speed * t, hz = o.start[2] + dz * o.speed * t
    const y = o.start[1] - 4.9 * tc * tc + 0.02
    if (i) len += Math.hypot(hx - lx, y - ly, hz - lz)
    lx = hx; ly = y; lz = hz
    const w = o.w0 + (o.w1 - o.w0) * (i / NL)
    for (let j = 0; j <= NW; j++) {
      const s = j / NW - 0.5
      const bulge = Math.cos(s * Math.PI) * 0.12 * Math.min(1, tc * 4) // gentle convex curtain
      pos.push(hx + px * s * w * 2 + dx * bulge, y, hz + pz * s * w * 2 + dz * bulge)
      uv.push(j / NW, len)
    }
  }
  for (let i = 0; i < NL; i++)
    for (let j = 0; j < NW; j++) {
      const a = i * (NW + 1) + j, b = a + NW + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return { g, len }
}

/** layer 0 = main body, 1 = darker back sheet, 2 = fast white spray veil */
function fallMaterial(len: number, fade: number, rate: number, layer: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: fogMerge({
      uTime: windTime, uLen: { value: len }, uFade: { value: fade }, uRate: { value: rate }, uLayer: { value: layer },
      uNormal: { value: waterNormal() }, uKeyDir: E.uKeyDir, uKeyColor: E.uKeyColor, uAmbient: E.uAmbient,
    }),
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLen, uFade, uRate, uLayer; uniform sampler2D uNormal;
      uniform vec3 uKeyDir, uKeyColor, uAmbient;
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      #include <fog_pars_fragment>
      ${NOISE}
      void main(){
        float y = vUv.y;               // distance along the fall
        float k = y / uLen;            // 0 top, 1 bottom
        float accel = y * (1.0 + k * 0.6); // water speeds up as it falls
        vec2 q = vec2(vUv.x * 9.0 + uLayer * 3.7, accel * 1.1 - uTime * uRate);
        float streak = vnoise(vec2(q.x, q.y * 0.35)) * 0.6 + vnoise(q * vec2(2.3, 0.9)) * 0.3 + vnoise(q * vec2(5.0, 0.6)) * 0.1;
        vec3 tn = texture2D(uNormal, vec2(vUv.x * 1.5, accel * 0.25 - uTime * uRate * 0.2)).xyz * 2.0 - 1.0;
        // ragged, breaking edges
        float edgeN = vnoise(vec2(y * 2.0 - uTime * uRate * 0.5, vUv.x * 3.0)) * 0.12;
        float edge = smoothstep(0.0 + edgeN, 0.2 + edgeN, vUv.x) * smoothstep(1.0 - edgeN, 0.8 - edgeN, vUv.x);
        vec3 deep = vec3(0.30, 0.50, 0.54), white = vec3(0.92, 0.96, 1.0);
        float foam = smoothstep(0.4, 0.85, streak) * (0.55 + k * 0.6)
          + smoothstep(0.72, 1.0, k) * (1.0 - uFade) * (0.7 + vnoise(vec2(vUv.x * 14.0, y * 3.0 - uTime * 6.0)) * 0.6)
          + smoothstep(0.08, 0.0, y) * 0.6;
        if (uLayer > 1.5) foam = smoothstep(0.55, 0.9, streak) * 1.4;
        vec3 base = mix(deep * (uLayer > 0.5 && uLayer < 1.5 ? 0.7 : 1.0), white, clamp(foam, 0.0, 1.0));
        // light: ambient + key light wrapping around the curved curtain, a soft glint on the sheet
        vec3 n = normalize(vN + tn * 0.35);
        float diff = 0.55 + 0.45 * max(dot(n, uKeyDir), 0.0);
        vec3 v = normalize(cameraPosition - vW);
        float glint = pow(max(dot(reflect(-v, n), uKeyDir), 0.0), 40.0);
        vec3 col = base * (uAmbient * 0.85 + uKeyColor * 0.18 * diff) + uKeyColor * glint * 0.25;
        float a = (0.5 + streak * 0.5) * edge;
        a *= 1.0 - smoothstep(0.35, 1.0, k) * uFade;
        a *= uLayer > 1.5 ? 0.35 : mix(1.0, 0.6, uLayer);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

function Fall(o: FallOpts) {
  const { geo, mats } = useMemo(() => {
    const { g, len } = fallGeometry(o)
    const rate = o.rate ?? 4.5, fade = o.fade ?? 0
    return { geo: g, mats: [fallMaterial(len, fade, rate, 0), fallMaterial(len, fade, rate * 0.75, 1), fallMaterial(len, fade, rate * 1.45, 2)] }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [dx, dz] = o.dir
  return (
    <group>
      <mesh geometry={geo} material={mats[1]} renderOrder={1} position={[-dx * 0.12, 0, -dz * 0.12]} />
      <mesh geometry={geo} material={mats[0]} renderOrder={2} />
      <mesh geometry={geo} material={mats[2]} renderOrder={3} position={[dx * 0.07, 0, dz * 0.07]} />
    </group>
  )
}

// ---------- splash, droplets, mist ----------
function Splash({ x, y, z, r }: { x: number; y: number; z: number; r: number }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: windTime, uAmbient: E.uAmbient },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uAmbient; varying vec2 vUv;
          ${NOISE}
          void main(){
            vec2 p = vUv - 0.5; float d = length(p) * 2.0; float a = atan(p.y, p.x);
            float rings = sin(d * 18.0 - uTime * 4.0) * 0.5 + 0.5;
            float n = vnoise(vec2(a * 3.0, d * 6.0 - uTime * 2.0));
            float foam = smoothstep(0.55, 0.95, rings * 0.6 + n * 0.6) * smoothstep(1.0, 0.25, d);
            foam += smoothstep(0.35, 0.0, d) * 0.7;
            gl_FragColor = vec4(vec3(0.96, 0.98, 1.0) * uAmbient, foam * 0.8);
          }`,
      }),
    [],
  )
  return (
    <mesh position={[x, y + 0.02, z]} rotation-x={-Math.PI / 2} material={mat} renderOrder={3}>
      <planeGeometry args={[r * 2, r * 2]} />
    </mesh>
  )
}

/** GPU droplets thrown up where the fall hits the pool — positions computed in the vertex shader. */
function Droplets({ x, y, z, count = 90 }: { x: number; y: number; z: number; count?: number }) {
  const { geo, mat } = useMemo(() => {
    const r = rng(77)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(count * 3).fill(0), 3))
    g.setAttribute('seed', new THREE.Float32BufferAttribute(Array.from({ length: count * 4 }, () => r()), 4))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: windTime, uAmbient: E.uAmbient, uOrigin: { value: new THREE.Vector3(x, y, z) }, uMap: { value: puffTexture() } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec3 uOrigin; attribute vec4 seed; varying float vA;
        void main(){
          float life = fract(uTime * (0.7 + seed.x * 0.6) + seed.y);
          float ang = seed.z * 6.2831; float sp = 0.6 + seed.w * 1.4;
          vec3 p = uOrigin + vec3(cos(ang) * 0.35, 0.0, sin(ang) * 0.35)
            + vec3(cos(ang) * sp * life, (1.8 + seed.w * 1.6) * life - 4.9 * life * life, sin(ang) * sp * life);
          vA = (1.0 - life) * step(0.0, p.y - uOrigin.y + 0.05);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (18.0 + seed.x * 14.0) / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform vec3 uAmbient; varying float vA;
        void main(){ gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * uAmbient, texture2D(uMap, gl_PointCoord).a * vA * 0.85); }`,
    })
    return { geo: g, mat: m }
  }, [x, y, z, count])
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={4} />
}

function Mist({ x, y, z, count = 50, spread = 1.0 }: { x: number; y: number; z: number; count?: number; spread?: number }) {
  const ref = useRef<THREE.PointsMaterial>(null!)
  const { geo, seeds } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    const r = rng(42)
    return { geo: g, seeds: Array.from({ length: count }, () => [r(), r() * Math.PI * 2, r()]) }
  }, [count])
  useFrame(() => {
    const t = windTime.value
    const p = geo.attributes.position as THREE.BufferAttribute
    const c = geo.attributes.color as THREE.BufferAttribute
    seeds.forEach(([s, a, k], i) => {
      const life = (t * (0.25 + k * 0.2) + s) % 1
      const rad = (0.2 + life * 1.1) * spread
      p.setXYZ(i, x + Math.cos(a + life) * rad, y + life * 1.6 * spread, z + Math.sin(a + life) * rad)
      const f = Math.sin(life * Math.PI) * 0.2
      c.setXYZ(i, f, f, f)
    })
    p.needsUpdate = c.needsUpdate = true
    ref.current.color.copy(E.uAmbient.value) // mist dims with the light
  })
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial ref={ref} size={1.3 * spread} map={puffTexture()} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

export function Water() {
  const geos = useMemo(() => LEVELS.map((L) => {
    const main = surfaceGeometry(L, waterY(L))
    if (!L.basins) return main
    const pools = L.basins.map((b) => {
      const e = b.stream[b.stream.length - 1], q = b.stream[b.stream.length - 2]
      // stop at the edge it pours over, and where it joins the river's own surface
      const dry = (x: number, z: number) => (b.lip ? (x - e[0]) * (e[0] - q[0]) + (z - e[1]) * (e[1] - q[1]) > 0 : pondDist(L, x, z) < 1.4 || distToPolyline(x, z, L.stream) < L.streamWidth * 1.5)
      return surfaceGeometry(L, L.topY + b.y, { ...b, cx: b.pond.x, cz: b.pond.z, span: 5 }, dry)
    })
    return mergeGeometries([main, ...pools])!
  }), [])
  const mat = useMemo(surfaceMaterial, [])

  const lowerEnd = lower.stream[lower.stream.length - 1]
  const lowerMid = lower.stream[lower.stream.length - 2]
  const ld = Math.hypot(lowerEnd[0] - lowerMid[0], lowerEnd[1] - lowerMid[1])
  const trickleDir: V2 = [(lowerEnd[0] - lowerMid[0]) / ld, (lowerEnd[1] - lowerMid[1]) / ld]
  const land = {
    x: waterfall.start[0] + waterfall.dir[0] * waterfall.speed * WATERFALL_TIME,
    z: waterfall.start[2] + waterfall.dir[1] * waterfall.speed * WATERFALL_TIME,
  }

  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} renderOrder={1} />
      ))}
      <Fall start={waterfall.start} dir={waterfall.dir} speed={waterfall.speed} time={WATERFALL_TIME} w0={0.62} w1={0.95} />
      <Splash x={land.x} y={WATER_Y_LOWER} z={land.z} r={1.5} />
      <Droplets x={land.x} y={WATER_Y_LOWER} z={land.z} />
      <Mist x={land.x} y={WATER_Y_LOWER} z={land.z} />
      <Fall start={[lowerEnd[0], WATER_Y_LOWER, lowerEnd[1]]} dir={trickleDir} speed={1.1} time={1.9} w0={0.36} w1={0.6} fade={1} rate={3.5} />
      <Mist x={lowerEnd[0] + trickleDir[0] * 2.2} y={WATER_Y_LOWER - 14} z={lowerEnd[1] + trickleDir[1] * 2.2} count={24} spread={2} />
      {/* village river spilling off the far rim, and the spring cascade from the sanctuary cliff that feeds it */}
      <Fall start={RIVER_FALL.start} dir={RIVER_FALL.dir} speed={1.5} time={2.4} w0={1.25} w1={1.8} fade={1} rate={3} />
      <Mist x={RIVER_FALL.start[0] + RIVER_FALL.dir[0] * 3.4} y={WATER_Y_VILLAGE - 16} z={RIVER_FALL.start[2] + RIVER_FALL.dir[1] * 3.4} count={26} spread={2.4} />
      <Fall start={CASCADE.start} dir={CASCADE.dir} speed={0.9} time={Math.sqrt((2 * (CASCADE.start[1] - WATER_Y_VILLAGE)) / 9.8)} w0={0.45} w1={0.7} />
      <Splash x={CASCADE.start[0] + CASCADE.dir[0] * 0.55} y={WATER_Y_VILLAGE} z={CASCADE.start[2] + CASCADE.dir[1] * 0.55} r={0.8} />
      {/* the spring crag's fall into the sanctuary pond; the sanctuary and hamlet streams spilling off their rims */}
      <Fall start={SPRING_FALL.start} dir={SPRING_FALL.dir} speed={SPRING_FALL.speed} time={SPRING_FALL.time} w0={0.42} w1={0.7} />
      <Splash x={SPRING_FALL.land[0]} y={waterY(sanctuary)} z={SPRING_FALL.land[1]} r={0.9} />
      <Mist x={SPRING_FALL.land[0]} y={waterY(sanctuary)} z={SPRING_FALL.land[1]} count={30} />
      {[sanctuary, hamlet, greatTree, mountain, dragonHail].map((L) => {
        const e = L.stream[L.stream.length - 1], m = L.stream[L.stream.length - 2], d = Math.hypot(e[0] - m[0], e[1] - m[1])
        return <Fall key={L.name} start={[e[0], waterY(L), e[1]]} dir={[(e[0] - m[0]) / d, (e[1] - m[1]) / d]} speed={L === mountain ? 1.8 : 1.2} time={L === mountain ? 2.6 : 2.0} w0={L.streamWidth * 0.9} w1={L.streamWidth * (L === mountain ? 1.7 : 1.5)} fade={1} rate={3.2} />
      })}
      {/* Mountain River Village: high sanctuary headwater pond + massive main waterfall + 2 flanking cascades + mist */}
      <Fall start={MOUNTAIN_FALLS.main.start} dir={MOUNTAIN_FALLS.main.dir} speed={MOUNTAIN_FALLS.main.speed} time={MOUNTAIN_FALLS.main.time} w0={MOUNTAIN_FALLS.main.w0} w1={MOUNTAIN_FALLS.main.w1} rate={4.6} />
      <Splash x={MOUNTAIN_FALLS.main.land[0]} y={waterY(mountain)} z={MOUNTAIN_FALLS.main.land[1]} r={3.2} />
      <Droplets x={MOUNTAIN_FALLS.main.land[0]} y={waterY(mountain)} z={MOUNTAIN_FALLS.main.land[1]} count={120} />
      <Mist x={MOUNTAIN_FALLS.main.land[0]} y={waterY(mountain)} z={MOUNTAIN_FALLS.main.land[1]} count={65} spread={2.4} />
      <Fall start={MOUNTAIN_FALLS.west.start} dir={MOUNTAIN_FALLS.west.dir} speed={MOUNTAIN_FALLS.west.speed} time={MOUNTAIN_FALLS.west.time} w0={MOUNTAIN_FALLS.west.w0} w1={MOUNTAIN_FALLS.west.w1} rate={4.2} />
      <Splash x={MOUNTAIN_FALLS.west.land[0]} y={waterY(mountain)} z={MOUNTAIN_FALLS.west.land[1]} r={1.6} />
      <Mist x={MOUNTAIN_FALLS.west.land[0]} y={waterY(mountain)} z={MOUNTAIN_FALLS.west.land[1]} count={26} spread={1.5} />
      <Fall start={MOUNTAIN_FALLS.east.start} dir={MOUNTAIN_FALLS.east.dir} speed={MOUNTAIN_FALLS.east.speed} time={MOUNTAIN_FALLS.east.time} w0={MOUNTAIN_FALLS.east.w0} w1={MOUNTAIN_FALLS.east.w1} rate={4.0} />
      <Splash x={MOUNTAIN_FALLS.east.land[0]} y={waterY(mountain)} z={MOUNTAIN_FALLS.east.land[1]} r={1.4} />
      <Mist x={MOUNTAIN_FALLS.east.land[0]} y={waterY(mountain)} z={MOUNTAIN_FALLS.east.land[1]} count={22} spread={1.4} />
      {/* Hollow Mountain: the first-terrace spring falling into the park, and the fountain's four spouts */}
      {HOLLOW_FALLS.map((f, i) => <Fall key={'hf' + i} start={f.start} dir={f.dir} speed={f.speed} time={f.time} w0={f.w0} w1={f.w1} rate={i ? 3.6 : 4} />)}
      <Splash x={HOLLOW_FALLS[0].land[0]} y={hollow.topY + 0.12} z={HOLLOW_FALLS[0].land[1]} r={0.7} />
      <Mist x={HOLLOW_FALLS[0].land[0]} y={hollow.topY + 0.12} z={HOLLOW_FALLS[0].land[1]} count={18} spread={0.8} />
      {/* Dragon Hail: the second stream leaving the front of the island for the clouds */}
      <Fall start={DRAGON_FALL.start} dir={DRAGON_FALL.dir} speed={1.3} time={2.2} w0={1.2} w1={2.2} fade={1} rate={3.6} />
      {/* Battle Island: twin falls from the Celestial Arena down to the lower field */}
      {BATTLE_FALLS.map((f, i) => <Fall key={'bf' + i} start={f.start} dir={f.dir} speed={f.speed} time={f.time} w0={f.w0} w1={f.w1} rate={4.2} />)}
      {BATTLE_FALLS.map((f, i) => <Splash key={'bs' + i} x={f.land[0]} y={battle.topY - 0.1} z={f.land[1]} r={1.5} />)}
      {BATTLE_FALLS.map((f, i) => <Mist key={'bm' + i} x={f.land[0]} y={battle.topY - 0.1} z={f.land[1]} count={24} spread={1.6} />)}
      <Mist x={mountain.stream[mountain.stream.length - 1][0]} y={waterY(mountain) - 18} z={mountain.stream[mountain.stream.length - 1][1]} count={28} spread={3.2} />
    </group>
  )
}
