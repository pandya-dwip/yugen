import { useEffect, useState } from 'react'
import { islanders } from '../explore/Inhabitants'
import { PEOPLE, talk, type Person } from '../explore/people'
import { fight } from '../combat/store'
import { explore, player } from '../explore/store'
import { SHOPS, type Shop } from '../scene/features'

type Target = { key: string; shop: Shop; person?: undefined } | { key: string; person: Person; shop?: undefined }
const SHOP_REACH = 2.3, TALK_REACH = 2.5
// one Target per stall or person, made on first sight (stalls register while the world is being built)
const targets = new Map<string, Target>()
const target = (key: string, shop?: Shop) => {
  if (!targets.has(key)) targets.set(key, shop ? { key, shop } : { key, person: PEOPLE[key] })
  return targets.get(key)!
}

/** The nearest stall or person in reach; whoever is already open keeps the floor a little longer. */
function nearest(open: string | null): Target | null {
  if (explore.mode === 'free' || fight.phase !== 'none') return null
  let best: Target | null = null, bd = Infinity
  const offer = (t: Target, x: number, y: number, z: number, reach: number) => {
    const d = Math.hypot(x - player.pos.x, z - player.pos.z), held = t.key === open
    if (d > reach * (held ? 1.3 : 1) || Math.abs(y - player.pos.y) > 1.5) return
    if (held || d < bd) (best = t), (bd = held ? -1 : d)
  }
  for (const s of SHOPS) offer(target('shop:' + s.name, s), s.x, s.y, s.z, SHOP_REACH)
  for (const r of islanders) if (r.id !== explore.character) offer(target(r.id), r.root.position.x, r.root.position.y, r.root.position.z, TALK_REACH)
  return best
}

const sitFor = (c: HTMLCanvasElement | null) => { talk.portrait = c }

/** One prompt and one panel for everything you can walk up to. E opens and continues; E, Esc, × or walking away close. */
export function InteractUI() {
  const [near, setNear] = useState<Target | null>(null)
  const [open, setOpen] = useState<{ key: string; page: number } | null>(null)
  const shown = near && open?.key === near.key ? open : null

  // a slow poll of the explorer's position: React only hears about it when the nearest target changes
  useEffect(() => {
    const id = setInterval(() => {
      const t = nearest(open?.key ?? null)
      setNear(t)
      if (open && t?.key !== open.key) setOpen(null)
    }, 150)
    return () => clearInterval(id)
  }, [open])

  const advance = () => {
    if (!near) return
    if (!shown) {
      if (near.shop) document.exitPointerLock?.() // a conversation keeps the mouse, so play resumes at once
      setOpen({ key: near.key, page: 0 })
    } else if (near.person && shown.page < near.person.lines.length - 1) setOpen({ key: near.key, page: shown.page + 1 })
    else setOpen(null)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return
      if (e.code === 'KeyE') advance()
      else if (e.code === 'Escape') setOpen(null)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const speaking = shown && near?.person ? near.key : null
  useEffect(() => {
    talk.id = speaking
    return () => { talk.id = null }
  }, [speaking])

  if (!near) return null
  if (!shown) return <div className="shop-prompt"><kbd>E</kbd> {near.shop ? `Browse ${near.shop.name}` : `Talk to ${near.person.name}`}</div>
  const close = <button className="close" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(null)} aria-label="Close" title="Close (Esc)">×</button>
  if (near.person) {
    const { name, jp, role, about, lines } = near.person, last = shown.page === lines.length - 1
    return (
      <section className="shop talk" role="dialog" aria-label={name}>
        <canvas key={near.key} ref={sitFor} width={208} height={256} role="img" aria-label={`${name}, ${role}`} />
        <div className="talk-body">
          <header>
            <div>
              <h2>{name} <span aria-hidden>{jp}</span></h2>
              <p>{role} · {about}</p>
            </div>
            {close}
          </header>
          <p className="talk-line" key={shown.page} aria-live="polite">{lines[shown.page]}</p>
          {/* keep focus on the page, so Space still jumps afterwards */}
          <button className="talk-next" onMouseDown={(e) => e.preventDefault()} onClick={advance}><kbd>E</kbd> {last ? 'Farewell' : 'Continue'}</button>
        </div>
      </section>
    )
  }
  const { shop } = near
  return (
    <section className="shop" role="dialog" aria-label={shop.name}>
      <header>
        <span className="shop-jp" aria-hidden>{shop.jp}</span>
        <div>
          <h2>{shop.name}</h2>
          <p>{shop.blurb}</p>
        </div>
        {close}
      </header>
      <ul>
        {shop.items.map(([name, note, price]) => (
          <li key={name}>
            <span className="shop-name">{name}</span>
            <span className="shop-note">{note}</span>
            <span className="shop-price">{price}</span>
          </li>
        ))}
      </ul>
      <footer>Just looking · <kbd>E</kbd> or <kbd>Esc</kbd> to close</footer>
    </section>
  )
}
