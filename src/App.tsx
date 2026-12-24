import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import type { CameraControls } from '@react-three/drei'
import * as THREE from 'three'
import { HOME, Scene } from './scene/Scene'
import { Overlay } from './ui/Overlay'
import { TimePanel } from './ui/TimePanel'
import { ExploreUI } from './ui/ExploreUI'
import { clock } from './env/time'

/** Dev benchmark: renders `n` frames back-to-back with a GPU sync, returning ms per frame (not vsync-capped). */
function bench(n = 40) {
  const { gl, scene, camera } = (window as unknown as { r3f: { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera } }).r3f
  const ctx = gl.getContext()
  const px = new Uint8Array(4)
  const w = window as unknown as { __renderFrame?: () => void }
  const draw = () => (w.__renderFrame ? w.__renderFrame() : gl.render(scene, camera))
  draw()
  ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px)
  const t0 = performance.now()
  for (let i = 0; i < n; i++) {
    draw()
    ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px)
  }
  return +((performance.now() - t0) / n).toFixed(2)
}

export function App() {
  const controls = useRef<CameraControls | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!ready || !controls.current) return
    // keep the orbit target near the island so panning never loses it
    controls.current.setBoundary(new THREE.Box3(new THREE.Vector3(-14, -14, -14), new THREE.Vector3(14, 6, 20)))
    controls.current.setLookAt(...HOME.pos, ...HOME.target, false)
    if (import.meta.env.DEV) Object.assign(window, { cc: controls.current })
  }, [ready])

  return (
    <>
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ fov: 42, near: 0.3, far: 1200, position: [...HOME.pos] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={(state) => {
          state.gl.toneMappingExposure = 1.05
          if (import.meta.env.DEV) Object.assign(window, { gl: state.gl, r3f: state, bench, clock })
          setReady(true)
        }}
      >
        <Suspense fallback={null}>
          <Scene controls={controls} />
        </Suspense>
      </Canvas>
      <Overlay controls={controls} />
      <TimePanel />
      <ExploreUI />
    </>
  )
}
