// The fight as the rest of the game sees it. The interface re-renders on a change of phase only; bars are painted
// straight to the page by whoever holds `hud`. The player's side reads `me` and `foe` every frame.
import { explore, setCharacter } from '../explore/store'
import { FIGHTERS, MINDS, STYLES, type FighterId, type MindId, type WeaponId } from './data'
import type { Attack, Fighter } from './fighter'
import type { Effects } from './fx'
import type { Stage } from './pose'

export type Phase = 'none' | 'choose' | 'fight' | 'over'
export const fight = {
  phase: 'none' as Phase,
  /** standing before the sparring partner */
  near: false,
  /** weapon and opponent, settled before the fight and fixed until it ends */
  weapon: 'katana' as WeaponId,
  mind: 'steady' as MindId,
  won: false,
  me: null as Fighter | null,
  foe: null as Fighter | null,
  /** held and pressed since the last frame; what to do about them is up to the fighter */
  block: false,
  /** the light attack is still held down */
  hold: false,
  /** how the player's fighter is shown (set by Explorer), and the camera shake a blow asks for, 0–1 */
  stage: null as Stage | null,
  kick: 0,
  /** the effects pool, also used for dust underfoot; 0–1: how nearly the air dash is ready again */
  fx: null as Effects | null,
  dash: 1,
  want: null as Attack | null,
  dodge: false,
  /** the way the player's keys point, in the world */
  wx: 0,
  wz: 0,
}
export const hud: { bars: Record<'hp' | 'stamina' | 'foe' | 'foeStamina' | 'charge' | 'dash', HTMLElement | null>; word: (w: string) => void; hurt: () => void } =
  { bars: { hp: null, stamina: null, foe: null, foeStamina: null, charge: null, dash: null }, word: () => {}, hurt: () => {} }

const subs = new Set<() => void>()
const take = () => ({ phase: fight.phase, near: fight.near, weapon: fight.weapon, mind: fight.mind, won: fight.won })
let snap = take()
export const watch = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const seen = () => snap
export function set(o: Partial<ReturnType<typeof take>>) {
  Object.assign(fight, o)
  snap = take()
  subs.forEach((f) => f())
}

export const isFighter = (id: string): id is FighterId => (FIGHTERS as readonly string[]).includes(id)
/** open the choice of weapon and opponent */
export const choose = () => {
  document.exitPointerLock?.()
  set({ phase: 'choose' })
}
/** another of the three steps in, where the last one stood */
export function pickFighter(id: FighterId) {
  setCharacter(id)
  explore.req.goHome = false
}
export const foeStyle = () => STYLES[MINDS[fight.mind].style]
