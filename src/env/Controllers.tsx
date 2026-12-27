// Time → environment → lights / fog / IBL / bloom. Everything runs in the render loop; no React state.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js'
import { explore } from '../explore/store'
import { tickWind } from '../lib/wind'
import { clock, hourDelta, tickClock } from './time'
import { env, evaluate } from './environment'
import { fogUniforms } from './heightFog'
import { dragonHail, WORLD_BOUNDS } from '../scene/world'
import { applyWeather, tickWeather, weather } from './weather'
import { tickAudio } from './weatherAudio'
import { emissives } from '../scene/materials'
import { skyMaterial } from '../scene/Sky'

const look = new THREE.Vector3()

/** Advances the clock and wind, then evaluates the environment — runs before everything else. */
export function TimeController() {
  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1)
    camera.getWorldDirection(look)
    tickWeather(dt, Math.atan2(look.z, look.x))
    tickAudio(dt)
    tickWind(dt)
    tickClock(dt)
    evaluate(clock.current, applyWeather)
    // light-on-dark overlay text after dusk (DOM touched only when it flips)
    const night = env.n.glow < 0.6
    if (night !== document.body.classList.contains('night')) document.body.classList.toggle('night', night)
  }, -2)
  return null
}

const mid = new THREE.Vector3()
let frame = 0

/** Sun/moon key light with shadows, sky/ground hemisphere, fills — and every emissive in the scene. */
export function LightingController() {
  const key = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const amb = useRef<THREE.AmbientLight>(null!)
  const fill = useRef<THREE.DirectionalLight>(null!)
  const bounce = useRef<THREE.DirectionalLight>(null!)
  const glowing = useMemo(emissives, [])
  useFrame(({ camera, gl }) => {
    const { c, n, u } = env
    // the shadow frustum follows the camera across the islands, snapped to an 8 m grid so it doesn't shimmer
    const mx = Math.round(camera.position.x / 8) * 8, mz = Math.round(camera.position.z / 8) * 8
    // ponytail: shadows redraw every other frame on foot, every fourth in the free camera (at once when the frustum jumps)
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = ++frame % (explore.mode === 'free' ? 4 : 2) === 0 || mx !== mid.x || mz !== mid.z
    mid.set(mx, 0, mz)
    key.current.position.copy(env.keyDir).multiplyScalar(60).add(mid)
    key.current.target.position.copy(mid)
    key.current.target.updateMatrixWorld()
    key.current.color.copy(c.key)
    key.current.intensity = n.keyI * (env.sunDir.y > 0 ? env.sunUp : env.moonUp)
    hemi.current.color.copy(c.hemiSky)
    hemi.current.groundColor.copy(c.hemiGround)
    // lightning lights everything from the sky at once
    const fl = weather.flash
    hemi.current.intensity = n.hemiI + fl * 1.8
    amb.current.intensity = 0.12 + n.glow * 0.1 + fl * 0.5
    amb.current.color.copy(c.hemiSky)
    fill.current.intensity = 0.25 + n.glow * 0.45
    fill.current.color.copy(c.hemiSky)
    bounce.current.intensity = 0.15 + n.glow * 0.3
    bounce.current.color.copy(c.cloudLit)
    const lamps = u.uLamps.value
    for (const [m, day, night] of glowing) m.emissiveIntensity = day + (night - day) * lamps
  }, -1)
  return (
    <>
      <hemisphereLight ref={hemi} />
      <ambientLight ref={amb} />
      <directionalLight ref={fill} position={[-30, 10, -25]} />
      <directionalLight ref={bounce} position={[5, -30, 10]} />
      <directionalLight
        ref={key}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
        shadow-radius={2.5}
        shadow-camera-left={-82}
        shadow-camera-right={82}
        shadow-camera-top={82}
        shadow-camera-bottom={-82}
        shadow-camera-near={5}
        shadow-camera-far={200}
      />
    </>
  )
}

const ALL = new THREE.Box3(new THREE.Vector3(...WORLD_BOUNDS.min), new THREE.Vector3(...WORLD_BOUNDS.max)), BALL = new THREE.Sphere()

/** Distance + height fog, exposure and image-based lighting captured from the live sky. */
export function AtmosphereController() {
  const { scene, gl } = useThree()
  const ibl = useMemo(() => {
    const s = new THREE.Scene()
    s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial()))
    return { scene: s, pmrem: new THREE.PMREMGenerator(gl), rt: null as THREE.WebGLRenderTarget | null, hour: -99, at: 0, sky: -1 }
  }, [gl])
  useEffect(() => {
    scene.fog = new THREE.Fog('#ffffff', 110, 420)
    return () => {
      ibl.rt?.dispose()
      ibl.pmrem.dispose()
    }
  }, [scene, ibl])
  useFrame(({ clock: c, camera }) => {
    const { n } = env
    const fog = scene.fog as THREE.Fog
    fog.color.copy(env.c.fog)
    // nights pull the fog closer so the island floats in its own pocket of air
    fog.near = 70 + n.glow * 50
    fog.far = 260 + n.glow * 170
    // weather closes the distance in: fog most, then rain and falling snow (never below ~90 m, so paths stay readable)
    const w = weather.cur, thick = Math.min(1, w.fog * 0.85 + w.rain * 0.3 + w.snow * 0.3)
    fog.near *= 1 - 0.85 * thick
    fog.far = Math.max(90, fog.far * (1 - 0.62 * thick))
    // Fog is weather here, not distance: under a clear sky it begins behind the last island, wherever the camera is. Only
    // fog, rain and snow bring it closer, and seen from outside the archipelago even that starts further off.
    const out = ALL.distanceToPoint(camera.position), last = ALL.getBoundingSphere(BALL).center.distanceTo(camera.position) + BALL.radius
    const clear = 1 - THREE.MathUtils.smoothstep(thick, 0.1, 0.5)
    fog.near = THREE.MathUtils.lerp(fog.near + out, last, clear)
    fog.far = THREE.MathUtils.lerp(fog.far + out * (2 - thick), last + 500, clear)
    const hf = fogUniforms.uHeightFog.value
    // Dragon Hail lies wholly in that layer: looking its way, the air is kept thinner so that it stays readable
    const low = Math.hypot(camera.position.x - dragonHail.cx, camera.position.y - dragonHail.topY, camera.position.z - dragonHail.cz)
    // the mist low between the islands likewise: a trace close by, none from afar, unless the weather brings it
    const mist = Math.min(n.hfog, w.fog * 0.6 + w.rain * 0.08), trace = (n.hfog - mist) * 0.4 * (1 - THREE.MathUtils.smoothstep(low, 60, 160))
    hf.set((mist * (1 - 0.8 * THREE.MathUtils.smoothstep(out, 60, 300)) + trace) * (0.45 + 0.55 * THREE.MathUtils.smoothstep(low, 120, 200)), -26, -3 + n.hfog * 6, 0.03)
    fogUniforms.uHeightFogColor.value.copy(env.c.fog).lerp(env.c.cloudLit, 0.3)
    gl.toneMappingExposure = n.exposure
    scene.environmentIntensity = n.envI
    // re-capture the sky for IBL only when the time has moved noticeably (PMREM is not per-frame work)
    const now = c.elapsedTime
    const sky = weather.cur.cloud + weather.cur.fog
    if ((Math.abs(hourDelta(ibl.hour, env.hour)) > 0.15 || Math.abs(sky - ibl.sky) > 0.04) && now - ibl.at > 0.35) {
      const rt = ibl.pmrem.fromScene(ibl.scene, 0.02, 0.1, 200, { size: 256 })
      ibl.rt?.dispose()
      ibl.rt = rt
      scene.environment = rt.texture
      ibl.hour = env.hour
      ibl.sky = sky
      ibl.at = now
    }
  })
  return null
}

/** HDR render → selective-by-luminance bloom (only lanterns, windows, sun glints exceed the threshold) → tone map. */
/** true once every shader of the world has been compiled; nothing is drawn before that */
export const warm = { done: false }

const allCompiled = (gl: THREE.WebGLRenderer) => (gl.info.programs as unknown as { isReady: () => boolean }[]).every((p) => p.isReady())

/** While the world is still being built the graphics card is idle: let it compile the sky and its lighting, the slowest shaders. */
export function EarlyShaders() {
  const { gl } = useThree()
  useEffect(() => {
    const s = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    s.add(new THREE.Mesh(new THREE.SphereGeometry(1, 4, 2), skyMaterial()))
    gl.setRenderTarget(rt)
    gl.compile(s, new THREE.PerspectiveCamera())
    gl.setRenderTarget(null)
    gl.getContext().flush() // sent off now, not with the first picture
    // once it is ready, one small capture brings in the shaders that filter it; they stay for the real one
    const early = new THREE.PMREMGenerator(gl)
    const t = setInterval(() => {
      if (!allCompiled(gl)) return
      clearInterval(t)
      early.fromScene(s, 0.02, 0.1, 200, { size: 16 }).dispose()
    }, 50)
    return () => clearInterval(t)
  }, [gl])
  return null
}

export function PostFX() {
  const { gl, scene, camera, size } = useThree()
  const fx = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
    const composer = new EffectComposer(gl, target)
    composer.addPass(new RenderPass(scene, camera))
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.45, 1.0)
    // glow is a blur: half resolution looks the same and costs about 4 ms less on Intel UHD
    const { setSize } = bloom
    bloom.setSize = (w, h) => setSize.call(bloom, w / 2, h / 2)
    composer.addPass(bloom)
    composer.addPass(new OutputPass())
    // ponytail: FXAA, not MSAA — 4x MSAA on the half-float target cost ~10 ms/frame on Intel UHD
    composer.addPass(new FXAAPass())
    return { composer, bloom }
  }, [gl, scene, camera])
  // adaptive resolution: only the 3D targets shrink (the last pass scales them up), so the canvas and the UI stay sharp
  const res = useRef({ scale: 1, time: 0, frames: 0, wait: 0, backoff: 10 })
  const adapt = (dt: number) => {
    const r = res.current
    if (dt > 0.5) return // tab was hidden
    r.time += dt
    r.wait -= dt
    if (++r.frames < 40) return
    const ms = (r.time / r.frames) * 1000
    r.time = r.frames = 0
    let next = r.scale
    if (ms > 24 && r.scale > 0.8) {
      next = r.scale - 0.1
      // each drop doubles the wait before trying a sharper picture again, so it never flips back and forth
      r.wait = r.backoff
      r.backoff = Math.min(120, r.backoff * 2)
    } else if (ms < 18 && r.scale < 1 && r.wait <= 0) next = r.scale + 0.1
    next = Math.min(1, Math.max(0.8, Math.round(next * 10) / 10))
    if (next !== r.scale) fx.composer.setPixelRatio(gl.getPixelRatio() * (r.scale = next))
  }
  useEffect(() => {
    fx.composer.setPixelRatio(gl.getPixelRatio() * res.current.scale)
    fx.composer.setSize(size.width, size.height)
  }, [fx, gl, size])
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __renderFrame: () => fx.composer.render(), __fx: fx, warm })
    return () => fx.composer.dispose()
  }, [fx])
  const started = useRef(false), uploads = useRef<THREE.Texture[]>([])
  useFrame((_, dt) => {
    if (!warm.done) {
      // let the driver compile the whole world's shaders side by side instead of one by one inside the first frame
      if (!started.current) {
        started.current = true
        gl.setRenderTarget(fx.composer.readBuffer) // programs depend on the target's colour space
        gl.compile(scene, camera)
        // the glow's own passes too, which would otherwise be compiled one by one inside the first frame
        const passes = new THREE.Scene(), { bloom } = fx, quad = new THREE.PlaneGeometry(2, 2).deleteAttribute('normal') // like the passes' own triangle
        for (const m of [bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial]) passes.add(new THREE.Mesh(quad, m))
        gl.compile(passes, camera)
        gl.setRenderTarget(null)
        gl.getContext().flush()
        // meanwhile the textures go up, a few per frame, instead of all with the first picture
        const maps = new Set<THREE.Texture>()
        scene.traverse((o) => {
          const m = (o as THREE.Mesh).material
          for (const k of Array.isArray(m) ? m : m ? [m] : []) for (const v of Object.values(k)) if ((v as THREE.Texture | null)?.isTexture && (v as THREE.Texture).image) maps.add(v as THREE.Texture)
        })
        uploads.current = [...maps]
      } else if (allCompiled(gl) && !uploads.current.length) warm.done = true
      for (const t of uploads.current.splice(0, 4)) gl.initTexture(t)
      gl.getContext().flush()
      return
    }
    // lanterns earn a softer, wider glow at night; daytime bloom is reserved for sun glints
    const lamps = env.u.uLamps.value
    fx.bloom.strength = 0.2 + lamps * 0.32
    fx.bloom.radius = 0.35 + lamps * 0.25
    fx.bloom.threshold = 1.1 - lamps * 0.1
    adapt(dt)
    fx.composer.render(dt)
  }, 1)
  return null
}
