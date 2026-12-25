import { useEffect, useState } from 'react'
import { explore, player } from '../explore/store'
import { SHOPS, type Shop } from '../scene/features'

const REACH = 2.3

/** "E to browse" near a stall in explore modes; E opens the stall's panel, E / Esc / walking away close it. */
export function ShopUI() {
  const [near, setNear] = useState<Shop | null>(null)
  const [open, setOpen] = useState(false)

  // a slow poll of the explorer's position: React only hears about it when the nearest stall changes
  useEffect(() => {
    const id = setInterval(() => {
      let best: Shop | null = null, bd = REACH
      if (explore.mode !== 'free') for (const s of SHOPS) {
        const d = Math.hypot(s.x - player.pos.x, s.z - player.pos.z)
        if (d < bd && Math.abs(s.y - player.pos.y) < 1.5) (best = s), (bd = d)
      }
      setNear(best)
      if (!best) setOpen(false)
    }, 150)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return
      if (e.code === 'KeyE' && near) {
        setOpen((o) => {
          if (!o) document.exitPointerLock?.()
          return !o
        })
      } else if (e.code === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [near])

  if (!near) return null
  if (!open) return <div className="shop-prompt"><kbd>E</kbd> Browse {near.name}</div>
  return (
    <section className="shop" role="dialog" aria-label={near.name}>
      <header>
        <span className="shop-jp" aria-hidden>{near.jp}</span>
        <div>
          <h2>{near.name}</h2>
          <p>{near.blurb}</p>
        </div>
        <button className="close" onClick={() => setOpen(false)} aria-label="Close" title="Close (E / Esc)">×</button>
      </header>
      <ul>
        {near.items.map(([name, note, price]) => (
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
