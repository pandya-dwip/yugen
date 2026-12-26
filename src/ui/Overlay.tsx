import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import type { CameraControls } from '@react-three/drei'
import { HOME } from '../scene/Scene'
import { explore, getSnapshot, subscribe } from '../explore/store'

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)

export function Overlay({ controls }: { controls: RefObject<CameraControls | null> }) {
  const [full, setFull] = useState(false)
  const [hint, setHint] = useState(true)
  const { mode, locked } = useSyncExternalStore(subscribe, getSnapshot)
  const exploring = mode !== 'free'

  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    const t = setTimeout(() => setHint(false), 9000)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      clearTimeout(t)
    }
  }, [])

  // in Explore Mode the same buttons drive the follow camera
  const zoom = (k: number) => (exploring ? (explore.req.zoom -= k * 0.25) : controls.current?.dolly(k * Math.max(1, controls.current.distance / 60), true)) // longer steps from further away
  const reset = () => (exploring ? (explore.req.resetCam = true) : controls.current?.setLookAt(...HOME.pos, ...HOME.target, true))
  const toggleFs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())

  return (
    <div className="overlay">
      <header className="title">
        <h1>幽玄 <span>Yūgen</span></h1>
        <p>the hidden sanctuary</p>
      </header>
      <nav className="controls" aria-label="Camera">
        <button onClick={() => zoom(6)} title="Zoom in" aria-label="Zoom in"><Icon d="M12 5v14M5 12h14" /></button>
        <button onClick={() => zoom(-6)} title="Zoom out" aria-label="Zoom out"><Icon d="M5 12h14" /></button>
        <button onClick={reset} title="Reset camera" aria-label="Reset camera"><Icon d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" /></button>
        <button onClick={toggleFs} title={full ? 'Exit fullscreen' : 'Fullscreen'} aria-label="Toggle fullscreen">
          <Icon d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
        </button>
      </nav>
      <p className={'hint' + ((exploring ? locked : !hint) ? ' faded' : '')} onMouseEnter={() => setHint(true)}>
        {!exploring
          ? 'WASD / Arrows fly · E/Space up · Q down · Shift boost · Drag orbit · V explore'
          : locked
            ? 'Esc releases the mouse'
            : 'Click the scene to look around · WASD to walk'}
      </p>
    </div>
  )
}
