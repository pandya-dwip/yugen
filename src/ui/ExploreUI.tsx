import { useState, useSyncExternalStore } from 'react'
import { CHARACTER_IDS, CHARACTER_ISLAND, CHARACTER_LABEL, explore, getSnapshot, MODE_LABEL, setCharacter, setGuide, setMode, subscribe, travelTo, type CamMode } from '../explore/store'
import { seen, watch } from '../combat/store'
import { TRAVEL } from '../scene/world'

const ICON: Record<CamMode, string> = {
  first: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  third: 'M12 4a2.6 2.6 0 1 0 0 5.2A2.6 2.6 0 0 0 12 4zM7 20l1.6-6.5L12 11l3.4 2.5L17 20M9 13l-3 2M15 13l3 2',
  free: 'M12 3l3 3h-2v4h4V8l3 3-3 3v-2h-4v4h2l-3 3-3-3h2v-4H7v2l-3-3 3-3v2h4V6H9z',
}
const KEYS: [string, string[]][] = [
  ['Move', ['W', 'A', 'S', 'D']],
  ['Run', ['Shift']],
  ['Air dash', ['Z']],
  ['Jump', ['Space']],
  ['Double jump', ['Space ×2']],
  ['Look', ['Mouse']],
  ['Camera', ['V']],
  ['Character', ['C']],
  ['Release', ['Esc']],
  ['Return', ['R']],
]
/** left and right mouse buttons, or the keys beside them */
const FIGHT_KEYS: [string, string[]][] = [
  ['Light', ['LMB', 'J']],
  ['Heavy', ['F', 'K']],
  ['Charged heavy', ['Hold LMB', 'J']],
  ['Block (hold)', ['RMB', 'L']],
  ['Parry', ['Block late']],
  ['Dodge', ['Q']],
  ['Air dash', ['Z']],
  ['Move', ['W', 'A', 'S', 'D']],
  ['Run', ['Shift']],
  ['Camera', ['V']],
]

export function ExploreUI() {
  const s = useSyncExternalStore(subscribe, getSnapshot)
  const { phase } = useSyncExternalStore(watch, seen), fighting = phase === 'fight' || phase === 'over'
  const [charOpen, setCharOpen] = useState(false)
  const exploring = s.mode !== 'free'
  return (
    <>
      <nav className="mode-switch" aria-label="Camera mode">
        {(['first', 'third', 'free'] as CamMode[]).map((m) => (
          <button
            key={m}
            className={s.mode === m ? 'active' : ''}
            aria-pressed={s.mode === m}
            title={MODE_LABEL[m] + ' (V cycles)'}
            onClick={(e) => {
              setMode(m)
              e.currentTarget.blur() // keep Space for jumping, not for re-pressing the button
            }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d={ICON[m]} />
            </svg>
            <span>{MODE_LABEL[m]}</span>
          </button>
        ))}
      </nav>
      <div className="char-picker" aria-label="Playable character">
        <button
          className="char-toggle"
          aria-expanded={charOpen}
          title="Switch playable character (C cycles)"
          onClick={(e) => {
            setCharOpen((v) => !v)
            e.currentTarget.blur()
          }}
        >
          <span className="char-dot" aria-hidden />
          <span>{CHARACTER_LABEL[s.character]}</span>
          <span className={'chev' + (charOpen ? ' open' : '')} aria-hidden>▾</span>
        </button>
        {charOpen && (
          <div className="char-menu">
            {CHARACTER_IDS.map((id) => (
              <button
                key={id}
                className={s.character === id ? 'active' : ''}
                aria-pressed={s.character === id}
                disabled={fighting}
                title={CHARACTER_ISLAND[id]}
                onClick={(e) => {
                  setCharacter(id)
                  setCharOpen(false)
                  e.currentTarget.blur()
                }}
              >
                <span className="char-name">{CHARACTER_LABEL[id]}</span>
                <span className="char-island">{CHARACTER_ISLAND[id]}</span>
              </button>
            ))}
            <span className="char-travel">Travel to</span>
            {TRAVEL.map((t, i) => (
              <button
                key={t.name}
                onClick={(e) => {
                  travelTo(i)
                  setCharOpen(false)
                  e.currentTarget.blur()
                }}
              >
                <span className="char-name">{t.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {exploring &&
        (s.guide ? (
          <aside className="explore-guide" aria-label="Explore controls">
            <header>
              <span className="dot" aria-hidden />
              <span>{fighting ? 'Fighting' : 'Exploring'} · {MODE_LABEL[s.mode]}</span>
              <button className="close" onClick={() => setGuide(false)} aria-label="Hide controls" title="Hide controls">×</button>
            </header>
            <dl>
              {(fighting ? FIGHT_KEYS : KEYS).map(([label, keys]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dd>
                </div>
              ))}
            </dl>
            <div className="guide-actions">
              <button onClick={() => (explore.req.respawn = true)}>Return to start</button>
              <button onClick={() => setMode('free')}>Free camera</button>
            </div>
          </aside>
        ) : (
          <button className="guide-pill" onClick={() => setGuide(true)} aria-label="Show explore controls">
            <span className="dot" aria-hidden /> Exploring · controls
          </button>
        ))}
      <div className="veil" aria-hidden />
    </>
  )
}
