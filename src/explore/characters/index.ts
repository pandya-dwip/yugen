// The seven playable characters (besides the Samurai). Each file owns one complete design.
import { makeRig, type CharacterDef } from './rig'
import { villager } from './villager'
import { oldMaster } from './oldMaster'
import { ninja } from './ninja'
import { wanderer } from './wanderer'
import { keeper } from './keeper'
import { caretaker } from './caretaker'
import { musician } from './musician'
export { animateNpcMotion, isolateNpcMaterials, setNpcHidden, type NpcMotion, type NpcRig } from './rig'
export { updateNpcRim } from './materials'
const build = (d: CharacterDef) => () => makeRig(d)

export const buildResident = build(villager)
export const buildOldMaster = build(oldMaster)
export const buildRogueNinja = build(ninja)
export const buildPlayfulWanderer = build(wanderer)
export const buildMountainKeeper = build(keeper)
export const buildCaretaker = build(caretaker)
export const buildMusician = build(musician)
