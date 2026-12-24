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

export const HOME = { pos: [25, 9, 36] as const, target: [0.8, -3.6, 4.5] as const }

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
        minDistance={7}
        maxDistance={75}
        minPolarAngle={0.12}
        maxPolarAngle={Math.PI * 0.62}
        smoothTime={0.35}
        draggingSmoothTime={0.12}
        dollySpeed={0.6}
        azimuthRotateSpeed={0.6}
        polarRotateSpeed={0.6}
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
