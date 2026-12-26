// The seven playable characters (besides the Samurai), one file each, and the townsfolk in folk.ts.
import { makeRig, type CharacterDef } from './rig'
import { villager } from './villager'
import { oldMaster } from './oldMaster'
import { ninja } from './ninja'
import { wanderer } from './wanderer'
import { keeper } from './keeper'
import { caretaker } from './caretaker'
import { musician } from './musician'
import { PRISONERS } from './prisoners'
import { apprentice, artist, fisherman, herbalist, maiden, merchant, monk, storyteller, warrior } from './folk'
export { animateNpcMotion, isolateNpcMaterials, setNpcAct, setNpcDetail, setNpcHidden, type NpcMotion, type NpcRig } from './rig'
export { updateNpcRim } from './materials'
export { actOf } from './acts'
const build = (d: CharacterDef) => (islander = false) => makeRig(d, islander)

/** everyone, for the workers that model them ahead of time */
export const DEFS: CharacterDef[] = [villager, oldMaster, ninja, wanderer, keeper, caretaker, musician, monk, merchant, maiden, apprentice, herbalist, storyteller, fisherman, warrior, artist, ...PRISONERS]

export const buildPrisoner = (id: string) => build(PRISONERS.find((d) => d.id === id)!)
export const buildResident = build(villager)
export const buildOldMaster = build(oldMaster)
export const buildRogueNinja = build(ninja)
export const buildPlayfulWanderer = build(wanderer)
export const buildMountainKeeper = build(keeper)
export const buildCaretaker = build(caretaker)
export const buildMusician = build(musician)
export const buildMonk = build(monk)
export const buildMerchant = build(merchant)
export const buildMaiden = build(maiden)
export const buildApprentice = build(apprentice)
export const buildHerbalist = build(herbalist)
export const buildStoryteller = build(storyteller)
export const buildFisherman = build(fisherman)
export const buildWarrior = build(warrior)
export const buildArtist = build(artist)
