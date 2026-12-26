# Yūgen – Wildlife milestone: what is done, what remains

Read this first, then `src/wildlife/`. Stage 1 (performance headroom, koi, deer) is complete. Everything under "Remaining" is not started.

## Rules from the owner

- **No lag.** Hard limit: wildlife may add at most **2 ms per frame** in any view on the owner's Intel UHD. Cut animal numbers or detail until it fits.
- Procedural Three.js only: no external models or images, no new dependencies.
- Quality matters: believable anatomy, natural colours, recognisable silhouettes, variation within a species. No toy or placeholder shapes.
- Do not modify the playable Samurai, rebuild islands, or break NPC routines, conversations, shops, movement, cameras, time of day or weather.
- No real lights for fireflies, no per-frame allocation, no React re-renders per frame, no pathfinding engine.
- No taming, feeding, inventory or breeding.
- Port 4003 is the owner's dev server: test against it, do not stop it. Port 5173 belongs to another project.
- Commit or push only when asked.

## Done

### Animals
| | Where | Count |
|---|---|---|
| Sika deer | Great Tree 5, Mountain River 4 + 3, Hollow Mountain 2 (central garden) + 2 (lawn by the entrance), Natural Sanctuary (`sanctuary`) 3 | 19 |
| Koi | upper, mansion, sanctuary, greatTree, village, hamlet, grandVillage, hollow, battle ponds | 47 |

- Deer: graze, look, stand, walk, rest, alert, run. Mostly graze in the morning and evening, rest at midday and night, walk less in rain. Heads go up at about 9 m; they run at 3.6 m, or 6.5 m if the player is running.
- Koi: six colour types, swim depth follows the pond bed, scatter when the player is within 1.7 m, slower at night and in snow.
- On/off switch: "Wildlife" in the time panel (not saved between visits).

### Files
- `src/wildlife/beast.ts` – reusable four-legged animal: `Skin` (lofts a body from rings with colours and bone weights), `Beast` (skeleton, planted feet through two-bone IK), `gait()`, pose indices. A pose is a `Float32Array(N)`, so any two poses blend.
- `src/wildlife/deer.ts` – deer shape, coat shader, poses. **Copy this file's structure for a new quadruped.**
- `src/wildlife/herd.ts` – deer behaviour, movement, detail by distance, reaction to the player.
- `src/wildlife/habitat.ts` – `roam()` gives checked land spots joined by checked straight walks; `Pool` is a pond depth map.
- `src/wildlife/koi.ts` – one `InstancedMesh` for all koi, animated in the vertex shader.
- `src/wildlife/Wildlife.tsx` – mounts everything, one `useFrame` at priority 0.8. Homes and ponds are tables at the top (`HERDS`, `PONDS`).
- `src/wildlife/store.ts` – the on/off setting.

### Performance work
- `src/lib/lod.tsx`: shadow casters whose shadow cannot reach the view are skipped (`shades`); buildings get a coarse shape past 45 m and in the shadow map (`coarsen`); past 60 m an island's buildings become one mesh (`Whole`). This is prepared behind the loading screen, about 1.3 s extra in dev.
- Grass is drawn in 15 m patches, rocks are culled one by one, bamboo has a far shape, terrain switches to its far shape sooner.

### Measurements (Intel UHD, 1280×720, averaged over five directions, ms: ordinary frame / frame that redraws shadows)
| View | Before, GPU | Now with animals, GPU | Before, CPU draw | Now with animals, CPU draw |
|---|---|---|---|---|
| Grand Village | 7.3 / 10.4 | 9.0 / 10.5 | 6.2 / 10.0 | 5.0 / 6.9 |
| Upper Sanctuary | 10.5 / 15.7 | 11.7 / 14.5 | 6.8 / 12.9 | 7.8 / 11.1 |
| Great Tree | 10.4 / 15.6 | 9.8 / 12.8 | 6.8 / 12.5 | 6.3 / 8.9 |
| Mansion | 8.9 / 14.7 | 9.0 / 12.2 | 5.3 / 11.6 | 5.6 / 9.5 |

- Animals on versus off, same page: up to 1.2 ms GPU on an ordinary frame, 1.0 ms on a shadow frame. Deer and koi logic is about 0.1 ms.
- Shadow frames are mostly cheaper, which was the main source of stutter. Ordinary frames are not clearly faster.
- Real-play frame times vary by ±10 ms between runs. Compare old and new back to back, with the resolution locked (it adapts by itself), and prefer the `EXT_disjoint_timer_query_webgl2` GPU timer.

### Checked
- 1.2 million simulated deer steps over four hours of the day: never off valid ground, no jumps, rare overlaps (56).
- Koi: 83 of 56,400 samples touched very shallow water or the pond bed.
- All 16 conversations, the tested shops, character switching and NPC routines still work. Type check and production build pass.
- **Not checked:** wildlife in rain, snow and storm by eye; deer at night by eye; the on/off button by clicking.

### Known limits of stage 1
- The Hollow Mountain herds and the second Mountain herd have only 3–5 spots, so a chased deer can be cornered and the player can walk up to it. Hollow Mountain's terraces stand 5–18 m above the terrain that `heightAt` returns: check placements there with `surfaceAt`.
- Deer do not collide with the player.
- `herd.ts` is written for deer (it imports `deerPose`, `WALK`, `RUN`, `EASE`, `STRIDE`). For foxes, cats and macaques, pass those in as a species object instead of copying the file.

## Remaining

Suggested order. Measure after each group.

1. **Japanese fox** (Great Tree, Hollow Mountain, Upper Sanctuary): sit, walk, observe; watches the player, then leaves; sometimes disappears into shrubs (`SHRUBS` in `src/scene/placements.ts`). Use `Beast`.
2. **Village cats** (Grand Village houses, market, gardens): several coats (tabby, calico, black, white, ginger); sit, sleep, stretch, walk; relaxed near the player and sometimes approach; rest at set times.
3. **Japanese macaque** (Great Tree, mountain and forest): sit, walk, climb suitable rocks (`rockSpots`), groom or play together. Red face, short tail, thick grey-brown fur.
4. **Ducks** (ponds): swim, float, rest, sometimes on the bank. Use `Pool`.
5. **Freshwater turtles** (ponds): slow swim, rest on rocks.
6. **Cranes** (Mountain River, open sky): smooth looping flight, natural wing beat, sometimes land. White with black neck and wing tips, red crown.
7. **Small birds** (Grand Village, Great Tree, Hollow Mountain, Upper Sanctuary, Battle Island): perch on roofs, branches and fences, look, hop, chirp, fly off in small groups when the player is near. Mostly daytime. Limit how many move at once.
8. **Butterflies** (flowers, sakura, gardens; Grand Village, Mountain River, Upper Sanctuary, Battle Island): irregular flight, several colours, daytime, drift away from the player. One instanced mesh, animated on the GPU.
9. **Dragonflies** (ponds and rivers): dart and hover. Same approach as butterflies.
10. **Fireflies**: already exist on the upper and lower islands only (`Fireflies` in `src/scene/Atmosphere.tsx`, night fade through `uFlies`). Extend to ponds and gardens on other islands.

### For every species
- Tie to the existing `clock.current` (`src/env/time.ts`) and `weather.cur` (`src/env/weather.ts`). No second time system.
- Keep off paths, NPC trails, buildings and other animals. Aquatic animals stay in water, flying ones in sensible bounds.
- Freeze or hide by distance as `herd.ts` does, and use a light shape when far.
- Put meshes in the scene at mount so their shaders compile behind the loading screen, and dispose of them in the cleanup in `Wildlife.tsx`.

### Final testing
- Each species on its islands at morning, noon, evening and night, and in rain, snow and storm.
- GPU time with wildlife on versus off (at most 2 ms).
- Conversations, shops, NPC routines, character switching, all three camera modes, double jump and sprint.
- `npx tsc -p tsconfig.json --noEmit` and `npm run build`.

In dev, `window.wild` exposes the herds, koi and their group; `window.clock`, `window.cc` (camera), `window.gl` and `window.__renderFrame()` are useful for scripts.
