import { useState, useSyncExternalStore } from 'react'
import { clock, fmt, getSnapshot, periodOf, PRESETS, setCycle, setHour, setPlaying, subscribe } from '../env/time'

const CYCLES = [1, 3, 6, 12, 24] // real minutes per day

export function TimePanel() {
  useSyncExternalStore(subscribe, getSnapshot)
  const [open, setOpen] = useState(true)
  const minutes = Math.floor(clock.target * 60)

  return (
    <section className={'time-panel' + (open ? '' : ' closed')} aria-label="Time of day">
      <header>
        <button className="time-readout" onClick={() => setOpen(!open)} aria-expanded={open} title={open ? 'Collapse' : 'Expand'}>
          <span className="clock">{fmt(clock.target)}</span>
          <span className="period">{periodOf(clock.target)}</span>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden className="chev">
            <path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <button
          className={'play' + (clock.playing ? ' on' : '')}
          onClick={() => setPlaying(!clock.playing)}
          aria-label={clock.playing ? 'Pause time cycle' : 'Play time cycle'}
          title={clock.playing ? 'Pause' : 'Play day cycle'}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
            {clock.playing ? <path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /> : <path d="M8 5l11 7-11 7z" fill="currentColor" />}
          </svg>
        </button>
      </header>
      {open && (
        <div className="time-body">
          <input
            type="range"
            min={0}
            max={1439}
            step={1}
            value={minutes}
            onChange={(e) => setHour(+e.target.value / 60)}
            aria-label="Time of day"
            aria-valuetext={`${fmt(clock.target)}, ${periodOf(clock.target)}`}
          />
          <div className="ticks" aria-hidden>
            <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>
          </div>
          <div className="presets">
            {PRESETS.map((p) => (
              <button key={p.label} onClick={() => setHour(p.hour)} className={Math.abs(clock.target - p.hour) < 0.05 ? 'active' : ''}>
                {p.label}
              </button>
            ))}
          </div>
          <label className="cycle">
            <span>Day length</span>
            <select value={clock.cycleMinutes} onChange={(e) => setCycle(+e.target.value)}>
              {CYCLES.map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </label>
        </div>
      )}
    </section>
  )
}
