// The one wildlife setting: on or off.
let on = true
const subs = new Set<() => void>()
export const getWild = () => on
export const subscribeWild = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export function setWild(v: boolean) {
  on = v
  subs.forEach((f) => f())
}
