import { useState, useSyncExternalStore } from 'react'
import { clock, fmt, getSnapshot, periodOf, PRESETS, setCycle, setHour, setPlaying, subscribe } from '../env/time'
import { getWeatherSnapshot, setAutoWeather, setIntensity, setSound, setWeather, subscribeWeather, weather, WEATHERS, type WeatherId } from '../env/weather'
import { getWild, setWild, subscribeWild } from '../wildlife/store'
import { startAudio } from '../env/weatherAudio'

const CYCLES = [1, 3, 6, 12, 24] // real minutes per day

const CLOUD = 'M7.5 15.5h9a3.5 3.5 0 0 0 .3-7A5 5 0 0 0 7.2 9.6 3 3 0 0 0 7.5 15.5z'
const WX_ICON: Record<WeatherId, string> = {
  clear: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  cloudy: 'M7 18h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.6A3.2 3.2 0 0 0 7 18z',
  lightRain: CLOUD + 'M9.5 18.5l-.7 2M14.5 18.5l-.7 2',
  heavyRain: CLOUD + 'M8.5 18l-1 3M12 18l-1 3M15.5 18l-1 3',
  fog: 'M5 7h11M3.5 11h17M6 15h13M4 19h10',
  snow: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.6l2 1.6 2-1.6M10 19.4l2-1.6 2 1.6',
  storm: CLOUD + 'M12.6 16.5l-2 3h3l-1.8 3',
}
const Svg = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)

export function TimePanel() {
  useSyncExternalStore(subscribe, getSnapshot)
  useSyncExternalStore(subscribeWeather, getWeatherSnapshot)
  const wild = useSyncExternalStore(subscribeWild, getWild)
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
          <div className="cycle">
            <span>Wildlife</span>
            <button className={'wx-pill' + (wild ? ' active' : '')} aria-pressed={wild} aria-label="Wildlife" onClick={() => setWild(!wild)} title="Show or hide the animals">{wild ? 'On' : 'Off'}</button>
          </div>
          <div className="weather" role="group" aria-label="Weather">
            <div className="wx-head">
              <span>Weather · <em>{WEATHERS.find((w) => w.id === weather.target)!.label}</em></span>
              <button className={'wx-pill' + (weather.auto ? ' active' : '')} aria-pressed={weather.auto} onClick={() => setAutoWeather(!weather.auto)} title="Let the weather change by itself">Auto</button>
              <button
                className={'wx-sound' + (weather.sound ? '' : ' off')}
                aria-pressed={weather.sound}
                aria-label={weather.sound ? 'Mute ambience' : 'Play ambience'}
                title={weather.sound ? 'Mute ambience' : 'Play ambience'}
                onClick={() => (setSound(!weather.sound), !weather.sound || startAudio())}
              >
                <Svg d={weather.sound ? 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11' : 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9.5l5 5M21 9.5l-5 5'} />
              </button>
            </div>
            <div className="wx-row">
              {WEATHERS.map((w) => (
                <button key={w.id} className={weather.target === w.id ? 'active' : ''} aria-pressed={weather.target === w.id} aria-label={w.label} title={w.label} onClick={() => setWeather(w.id)}>
                  <Svg d={WX_ICON[w.id]} />
                </button>
              ))}
            </div>
            <label className="cycle">
              <span>Intensity</span>
              <input className="wx-intensity" type="range" min={0.3} max={1} step={0.05} value={weather.intensity} onChange={(e) => setIntensity(+e.target.value)} aria-label="Weather intensity" />
            </label>
          </div>
        </div>
      )}
    </section>
  )
}
