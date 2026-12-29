// Scene composition: lighting, atmosphere, camera rig and every world component.
import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { CameraControls } from '@react-three/drei'
import { AtmosphereController, LightingController, PostFX, TimeController, warm } from '../env/Controllers'
import { Atmosphere } from './Atmosphere'
import { Island } from './Island'
import { Water } from './Water'
import { Bamboo, Flowers, Grass, Shrubs, Trees, Undergrowth } from './Vegetation'
import { Sakura } from './Sakura'
import { Homes } from './Architecture'
import { LanternLights, Props } from './Props'
import { CloudLayers, DistantIsles, SkyDome } from './Sky'
import { Explorer } from '../explore/Explorer'
import { Inhabitants } from '../explore/Inhabitants'
import { Combat } from '../combat/Combat'
import { Wildlife } from '../wildlife/Wildlife'
import { Village } from './VillageScene'
import { DragonHail } from './DragonHailScene'
import { Weather } from './Weather'
import { LodController, shaped } from '../lib/lod'

export const HOME = { pos: [52, 54, 96] as const, target: [-4, -2, -6] as const }

/** Fires once after the whole scene has mounted and completed two rendered WebGL frames. */
function SceneReady({ onReady }: { onReady?: () => void }) {
  const frames = useRef(0)
  const fired = useRef(false)
  useFrame(() => {
    if (fired.current || !onReady || !warm.done || !shaped()) return
    frames.current += 1
    if (frames.current >= 2) {
      fired.current = true
      onReady()
    }
  })
  return null
}

export function Scene({ controls, onReady }: { controls: RefObject<CameraControls | null>; onReady?: () => void }) {
  return (
    <>
      <TimeController />
      <LightingController />
      <AtmosphereController />
      <PostFX />
      <CameraControls
        ref={controls}
        makeDefault
        minDistance={2.2}
        maxDistance={620} // far enough out for every island to fit in one picture
        minZoom={1}
        maxZoom={1}
        minPolarAngle={0.08}
        maxPolarAngle={Math.PI * 0.85}
        smoothTime={0.28}
        draggingSmoothTime={0.1}
        dollySpeed={0.85}
        azimuthRotateSpeed={0.35}
        polarRotateSpeed={0.35}
        mouseButtons={{ left: 1, middle: 16, right: 2, wheel: 16 }}
        onStart={() => document.body.classList.add('dragging')}
        onEnd={() => document.body.classList.remove('dragging')}
      />
      <Explorer controls={controls} />
      <Inhabitants />
      <Combat />
      <Wildlife />
      <SkyDome />
      <CloudLayers />
      <DistantIsles />
      <Island />
      <Water />
      <Grass />
      <Flowers />
      <Undergrowth />
      <Shrubs />
      <Bamboo />
      <Trees />
      <Sakura />
      <Homes />
      <Village />
      <DragonHail />
      <Props />
      <LanternLights />
      <Atmosphere />
      <Weather />
      <LodController warm={warm} />
      <SceneReady onReady={onReady} />
    </>
  )
}
