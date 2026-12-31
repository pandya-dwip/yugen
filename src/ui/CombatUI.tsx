import { useEffect, useRef, useSyncExternalStore } from 'react'
import { FIGHTERS, MIND_IDS, MINDS, STYLES, WEAPONS } from '../combat/data'
import { ARENAS } from '../combat/arsenal'
import { choose, hud, isFighter, pickFighter, seen, set, watch } from '../combat/store'
import { CHARACTER_LABEL, explore, getSnapshot, setMode, subscribe } from '../explore/store'

function Row<T extends string>({ label, ids, value, on, text }: { label: string; ids: readonly T[]; value: string; on: (id: T) => void; text: (id: T) => [string, string] }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div>
        {ids.map((id) => {
          const [name, note] = text(id)
          return (
            <label key={id}>
              <input type="radio" name={label} checked={value === id} onChange={() => on(id)} />
              <span><b>{name}</b><small>{note}</small></span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

const Bar = ({ of, label }: { of: keyof typeof hud.bars; label: string }) => (
  <div className={'bar ' + of} role="img" aria-label={label}><s /><i ref={(el) => { hud.bars[of] = el }} /></div>
)

/** Before, during and after a fight: the invitation, the choice of weapon, two pairs of bars, the result. */
export function CombatUI() {
  const f = useSyncExternalStore(watch, seen), { character } = useSyncExternalStore(subscribe, getSnapshot)
  const word = useRef<HTMLParagraphElement>(null), hurt = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // restarts a short fade each time, without React
    const flash = (el: HTMLElement | null, ms: number) => el?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' })
    hud.word = (w) => {
      if (word.current) word.current.textContent = w
      flash(word.current, 1100)
    }
    hud.hurt = () => flash(hurt.current, 420)
  }, [])

  if (f.phase === 'none') return f.near ? <button className="shop-prompt spar" onClick={choose}><kbd>E</kbd> Spar in the ring</button> : null
  if (f.phase === 'choose') {
    const start = () => {
      if (explore.mode === 'free') setMode('third')
      set({ phase: 'fight' })
      document.querySelector('canvas')?.requestPointerLock?.()?.catch?.(() => {})
    }
    return (
      <form className="shop duel" aria-label="Before the fight" onSubmit={(e) => { e.preventDefault(); start() }}>
        <header>
          <span className="shop-jp" aria-hidden>手合わせ</span>
          <div>
            <h2>Before the fight</h2>
            <p>What you choose here stays in your hands until it is over.</p>
          </div>
          <button type="button" className="close" onClick={() => set({ phase: 'none' })} aria-label="Close" title="Close (Esc)">×</button>
        </header>
        <Row label="Fighter" ids={FIGHTERS} value={character} on={pickFighter} text={(id) => [CHARACTER_LABEL[id], STYLES[id].note]} />
        {ARENAS.map(([label, ids]) => <Row key={label} label={label} ids={ids} value={f.weapon} on={(weapon) => set({ weapon })} text={(id) => [`${WEAPONS[id].name} ${WEAPONS[id].jp}`, WEAPONS[id].note]} />)}
        <Row label="Opponent" ids={MIND_IDS} value={f.mind} on={(mind) => set({ mind })} text={(id) => [`${MINDS[id].name} · ${WEAPONS[MINDS[id].weapon].name}`, MINDS[id].note]} />
        <button className="begin" disabled={!isFighter(character)} autoFocus>{isFighter(character) ? 'Begin' : 'Choose a fighter'}</button>
      </form>
    )
  }
  return (
    <div className="hud">
      <div className="hurt" ref={hurt} aria-hidden />
      <div className="side foe-side"><b className="crest" aria-hidden>{WEAPONS[MINDS[f.mind].weapon].jp[0]}</b><span>Sparring partner · {MINDS[f.mind].name}</span><Bar of="foe" label="Opponent's health" /><Bar of="foeStamina" label="Opponent's stamina" /></div>
      <p className="word" ref={word} aria-live="polite" />
      {f.phase === 'over' && <p className="verdict" role="status">{f.won ? 'Victory' : 'Defeat'}<span aria-hidden>{f.won ? '勝' : '敗'}</span></p>}
      <div className="side my-side"><Bar of="charge" label="Charge" /><b className="crest" aria-hidden>{WEAPONS[f.weapon].jp[0]}</b><Bar of="hp" label="Your health" /><Bar of="stamina" label="Your stamina" /><Bar of="dash" label="Air dash" /><span>{CHARACTER_LABEL[character]} · {WEAPONS[f.weapon].name}</span></div>
    </div>
  )
}
