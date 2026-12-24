// Scene composition: lighting, atmosphere, camera rig and every world component.
import type { RefObject } from 'react'
import { CameraControls } from '@react-three/drei'
import { AtmosphereController, LightingController, PostFX, TimeController } from '../env/Controllers'
import { Atmosphere } from './Atmosphere'
import { Island } from './Island'
import { Water } from './Water'
import { Bamboo, Flowers, Garden, Grass, Shrubs, Trees, Undergrowth } from './Vegetation'
import { Sakura } from './Sakura'
import { House, Hut } from './Architecture'
import { LanternLights, Props } from './Props'
import { CloudLayers, DistantIsles, SkyDome } from './Sky'
import { Explorer } from '../explore/Explorer'
import { Village } from './VillageScene'

export const HOME = { pos: [52, 54, 96] as const, target: [-4, -2, -6] as const }

export function Scene({ controls }: { controls: RefObject<CameraControls | null> }) {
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
        maxDistance={200}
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
      <House />
      <Hut />
      <Village />
      <Garden />
      <Props />
      <LanternLights />
      <Atmosphere />
    </>
  )
}
