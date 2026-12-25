// Falling weather: rain streaks, snowflakes and ground splashes. Each is one draw call animated on the GPU inside a box
// that wraps around the camera, so the same few thousand particles serve every island; density is just a draw range.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rng } from '../lib/noise'
import { windGust, windTime } from '../lib/wind'
import { env } from '../env/environment'
import { weather, wu } from '../env/weather'
import { surfaceAt } from '../explore/collision'

const E = env.u
const WIND = new THREE.Vector2(0.82, 0.57) // same heading as the vegetation wind

/** seeds in [0,1)^4, one per particle */
function seeds(n: number, seed: number) {
  const r = rng(seed), a = new Float32Array(n * 4)
  for (let i = 0; i < a.length; i++) a[i] = r()
  return a
}

/**
 * shared wrap: particle i sits at seed * box + its share of the travelled offset, folded into a box held just in front of
 * the camera (so nearly every particle is in view); `edge` fades particles near the box faces, where they wrap around
 */
const WRAP = /* glsl */ `
  uniform vec3 uBox, uOffset, uCenter;
  float edge;
  vec3 wrapped(vec4 s, float speedK){
    vec3 p = s.xyz * uBox + uOffset * speedK;
    vec3 q = mod(p - uCenter + uBox * 0.5, uBox) - uBox * 0.5;
    vec3 f = abs(q) / (uBox * 0.5);
    edge = 1.0 - smoothstep(0.7, 1.0, max(max(f.x, f.z), f.y));
    return q + uCenter;
  }`
const look = new THREE.Vector3()
/** box centre: `ahead` metres along the view and a little above the eye, so the box fills the visible air, not the ground */
function centre(cam: THREE.Camera, ahead: number, out: THREE.Vector3) {
  cam.getWorldDirection(look)
  out.copy(cam.position).addScaledVector(look, ahead)
  out.y = Math.max(out.y, cam.position.y + 2)
  return out
}

function Rain() {
  const N = 9000
  const ref = useRef<THREE.Mesh>(null!)
  const { geo, mat, off } = useMemo(() => {
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0)
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = quad.index
    geo.setAttribute('position', quad.attributes.position)
    geo.setAttribute('uv', quad.attributes.uv)
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(N, 41), 4))
    geo.instanceCount = 0
    const off = new THREE.Vector3()
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uBox: { value: new THREE.Vector3(30, 22, 30) }, uOffset: { value: off }, uCenter: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() },
        uAmbient: E.uAmbient, uKeyColor: E.uKeyColor, uFlash: wu.uFlash, uHeavy: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform vec3 uVel; uniform float uHeavy;
        varying float vA; varying vec2 vUv;
        ${WRAP}
        void main(){
          float k = 0.85 + aSeed.w * 0.3;
          vec3 p = wrapped(aSeed, k);
          vec3 dir = normalize(uVel);
          vec3 side = normalize(cross(normalize(cameraPosition - p), dir)); // winding faces the camera
          float len = (0.45 + aSeed.w * 0.35) * (0.8 + uHeavy * 0.5);
          vec3 w = p + dir * (-position.y) * len + side * position.x * (0.014 + uHeavy * 0.008);
          float d = length(cameraPosition - p);
          // thin out where the box wraps and right in front of the lens
          vA = edge * smoothstep(1.0, 3.5, d);
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAmbient, uKeyColor; uniform float uFlash;
        varying float vA; varying vec2 vUv;
        void main(){
          float a = sin(vUv.y * 3.14159) * sqrt(max(0.0, 1.0 - abs(vUv.x - 0.5) * 2.0)) * vA * 0.42;
          vec3 col = uAmbient * 1.35 + uKeyColor * 0.08 + vec3(0.05) + vec3(0.9, 0.95, 1.1) * uFlash * 0.8;
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { geo, mat, off }
  }, [])
  useFrame(({ camera }, dt) => {
    const r = weather.cur.rain
    geo.instanceCount = Math.round(N * Math.min(1, r * 1.05))
    if (!(ref.current.visible = geo.instanceCount > 0)) return
    // falls at 7–10 m/s, slanting downwind with the gusts
    const g = windGust.value * (0.9 + weather.cur.storm), v = mat.uniforms.uVel.value as THREE.Vector3
    v.set(WIND.x * g * 1.6, -(7 + r * 3), WIND.y * g * 1.6)
    off.addScaledVector(v, Math.min(dt, 0.1))
    mat.uniforms.uHeavy.value = r
    centre(camera, 12, mat.uniforms.uCenter.value)
  })
  return <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={7} visible={false} />
}

function Snow() {
  const N = 12000
  const ref = useRef<THREE.Points>(null!)
  const { geo, mat, off } = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)) // unused: positions come from the seeds
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds(N, 43), 4))
    geo.setDrawRange(0, 0)
    const off = new THREE.Vector3()
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uBox: { value: new THREE.Vector3(32, 24, 32) }, uOffset: { value: off }, uCenter: { value: new THREE.Vector3() }, uTime: windTime, uPx: { value: 600 },
        uAmbient: E.uAmbient, uKeyColor: E.uKeyColor, uFlash: wu.uFlash,
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime, uPx; varying float vA;
        ${WRAP}
        void main(){
          vec3 p = wrapped(aSeed, 0.7 + aSeed.w * 0.6);
          // each flake tumbles on its own small loop
          float t = uTime * (0.6 + aSeed.w * 0.7) + aSeed.x * 40.0;
          p += vec3(sin(t) * 0.35, sin(t * 1.7) * 0.08, cos(t * 0.8) * 0.35);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vA = edge * smoothstep(0.3, 1.0, d);
          gl_PointSize = d > 0.0 ? (0.06 + aSeed.y * 0.06) * uPx / d : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAmbient, uKeyColor; uniform float uFlash; varying float vA;
        void main(){
          float r = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.15, r) * vA * 0.9;
          vec3 col = uAmbient * 1.1 + uKeyColor * 0.12 + vec3(0.8, 0.85, 1.0) * uFlash;
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { geo, mat, off }
  }, [])
  useFrame(({ size, gl, camera }, dt) => {
    const n = Math.round(N * Math.min(1, weather.cur.snow))
    geo.setDrawRange(0, n)
    if (!(ref.current.visible = n > 0)) return
    const g = windGust.value
    off.x += WIND.x * g * 0.9 * dt
    off.z += WIND.y * g * 0.9 * dt
    off.y -= 1.1 * Math.min(dt, 0.1)
    centre(camera, 13, mat.uniforms.uCenter.value)
    mat.uniforms.uPx.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={7} visible={false} />
}

/** Crowns of spray where drops hit the ground, roofs and water near the camera. */
function Splashes() {
  const N = 240
  const ref = useRef<THREE.Points>(null!)
  const { geo, mat, st } = useMemo(() => {
    const data = new Float32Array(N * 4).fill(-99) // xyz + birth time
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    const attr = new THREE.BufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aHit', attr)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: windTime, uPx: { value: 600 }, uAmbient: E.uAmbient },
      vertexShader: /* glsl */ `
        attribute vec4 aHit; uniform float uTime, uPx; varying float vT;
        void main(){
          vT = (uTime - aHit.w) / 0.32;
          vec4 mv = viewMatrix * vec4(aHit.xyz + vec3(0.0, 0.04 + vT * 0.06, 0.0), 1.0);
          gl_PointSize = vT >= 0.0 && vT < 1.0 && mv.z < 0.0 ? (0.08 + vT * 0.16) * uPx / -mv.z : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAmbient; varying float vT;
        void main(){
          vec2 q = gl_PointCoord - 0.5; q.y *= 1.6;
          float r = length(q);
          float ring = smoothstep(0.12, 0.0, abs(r - 0.18 - vT * 0.22)) * (1.0 - vT);
          gl_FragColor = vec4(uAmbient * 1.05, ring * 0.55);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { geo, mat, st: { attr, data, next: 0, acc: 0, last: -99 } }
  }, [])
  useFrame(({ camera, size, gl }, dt) => {
    const r = weather.cur.rain
    // stay drawn a moment after the rain stops so the last crowns finish
    ref.current.visible = r >= 0.02 || windTime.value - st.last < 0.5
    if (r < 0.02) return
    // ponytail: one collision query per splash (~0.05 ms, ≤160/s); a cached height grid if surfaceAt ever shows up in profiles
    st.acc += dt * 160 * r
    const t = windTime.value, cx = camera.position.x, cz = camera.position.z, cy = camera.position.y
    let n = 0
    while (st.acc >= 1 && n++ < 12) {
      st.acc -= 1
      const a = Math.random() * Math.PI * 2, d = 1 + Math.sqrt(Math.random()) * 13
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = surfaceAt(x, z, cy + 8).h
      if (h === -Infinity || cy - h > 30) continue
      const i = st.next, o = i * 4
      st.next = (i + 1) % N
      st.data[o] = x, st.data[o + 1] = h, st.data[o + 2] = z, st.data[o + 3] = t + Math.random() * 0.05
      st.last = t
    }
    st.acc = Math.min(st.acc, 1)
    st.attr.needsUpdate = true
    mat.uniforms.uPx.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
  })
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={6} visible={false} />
}

export function Weather() {
  return (
    <>
      <Rain />
      <Snow />
      <Splashes />
    </>
  )
}
