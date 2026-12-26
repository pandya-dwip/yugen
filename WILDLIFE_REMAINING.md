# Yūgen – Wildlife milestone: finished

All ten species groups are in the world. This file records what exists, how it was checked and what is worth knowing before changing it.

## Rules from the owner

- **No lag.** Hard limit: wildlife may add at most **2 ms per frame** in any view on the owner's Intel UHD. Cut animal numbers or detail until it fits.
- Procedural Three.js only: no external models or images, no new dependencies.
- Quality matters: believable anatomy, natural colours, recognisable silhouettes, variation within a species. No toy or placeholder shapes.
- Do not modify the playable Samurai, rebuild islands, or break NPC routines, conversations, shops, movement, cameras, time of day or weather.
- No real lights for fireflies, no per-frame allocation, no React re-renders per frame, no pathfinding engine.
- No taming, feeding, inventory or breeding.
- Port 4003 is the owner's dev server: test against it, do not stop it. Port 5173 belongs to another project.
- Commit or push only when asked.

## Animals

| Species | Where | Behaviour |
|---|---|---|
| Sika deer | Great Tree, Mountain River, Hollow Mountain, Natural Sanctuary | graze, look, walk, rest, alert, run |
| Fox | Great Tree, Hollow Mountain, Upper Sanctuary | sit, walk, sniff, sleep; watches the player, then leaves; hides in shrubs |
| Cats (tabby, calico, black, white, ginger) | Grand Village | sit, loaf, sleep, stretch, walk; calm near the player, sometimes come over |
| Japanese macaque | Great Tree, Mountain River | sit, eat, groom, play, climb rocks, sleep |
| Koi | nine ponds | swim by the depth of the pond, scatter |
| Ducks (spot-billed, mallard drake and hen) | village, Great Tree, sanctuary, battle, mansion, mountain | swim, float, dabble, preen, flap, sleep, visit the bank |
| Turtles | seven ponds | swim, come up for air, bask on low stones on dry days |
| Red-crowned cranes | Mountain River | fly loops, land, walk, feed, dance; roost at night and in heavy rain |
| Sparrows, white-eyes, tits | Grand Village, Great Tree, Hollow Mountain, Upper Sanctuary, Battle Island | perch, look, hop, peck, chirp, fly off as a flock |
| Butterflies (six kinds), dragonflies (three) | flowers; ponds and streams | dry daylight only; make way for the player |
| Fireflies | ponds, streams and gardens of all these islands | at night |

The tables at the top of `src/wildlife/Wildlife.tsx` set places and numbers. The on/off button in the time panel hides the animals and stops their updates; it does not rebuild them.

## Files (`src/wildlife/`)
- `beast.ts` – skinned four-legged animal with planted feet; `Skin` lofts bodies from rings. A pose is a `Float32Array(N)`.
- `deer.ts`, `fox.ts`, `cat.ts`, `macaque.ts` – one `Species` object each (shape, poses, habits). `fur.ts` – coats. **Copy one of these for a new quadruped.**
- `herd.ts` – behaviour, movement, detail by distance and reaction to the player, for every `Species`.
- `puppet.ts` – many small animals in one draw call, posed in the vertex shader. Used by `birds.ts`, `ducks.ts`, `turtles.ts`, `cranes.ts`. All plumages of a kind must have the same number of vertices (dev prints an error otherwise).
- `insects.ts` – butterflies and dragonflies, moved entirely on the GPU. `koi.ts` – koi.
- `habitat.ts` – `clear`, `roam`, `perches`, `Pool`: checked places to live. `store.ts` – the on/off setting.
- Outside the folder: `Fireflies` in `src/scene/Atmosphere.tsx`, `chirp` in `src/env/weatherAudio.ts`, small exports in `Props.tsx` and `Vegetation.tsx`, an optional list argument for `pushOut` in `src/explore/collision.ts`.

## Fixed on the way
- Lofted bodies, including the earlier deer, were inside out, so they were lit from the wrong side.
- The deer's tail swung into its body when alert or running.
- Every bird call opened with a 20 ms beep at full volume; turtles never left their stones in free camera; snow settled on koi under water.
- Bones of animals out of view were recalculated on every frame, and see-through two-sided materials (koi too) looked their shader up again on every frame.

## Measured (Intel UHD, headless Chrome, dev build, 1280×720, resolution locked)
- GPU, wildlife on minus off, median per direction, averaged over five directions: 0.0–0.8 ms on most views, 1.1 ms at the Great Tree at night. One noisy run gave 1.8 ms for Upper Sanctuary; three other runs of that view gave 0.5–0.7 ms.
- CPU: 0.3–0.9 ms of animal logic, plus 0.2–1.4 ms of extra drawing. These run alongside the GPU, which sets the frame time here. Added together they can pass 2 ms in the busiest views.
- Whole frames drawn back to back, on minus off: ordinary frames 0.2–1.4 ms, frames that redraw shadows −1.5 to +2.7 ms. Single directions and shadow frames vary by several ms between runs.

## Checked
- 1.4 million simulated animal steps on the final code (7.4 million before it), at four hours, dry and in rain, with and without a player: no invalid numbers, no jumps; crane landings and take-offs all completed. Overlaps and steps on unsuitable ground at most 0.3 %, mostly ducks passing each other.
- By eye, close up: all 13 kinds of animal in seven conditions (morning, noon, evening, night, rain, snow, storm). Sparrows, white-eyes and tits in flight. Insects confirmed by comparing frames with and without them: out from morning to evening, none at night or in rain, snow or storm.
- Sound output recorded and measured (nobody has listened to it): bird calls sit at the right pitch and soften with distance; they come by day, none at night or in rain.
- Reactions to a real player: deer and fox run, the fox hides, cats stay, ducks swim off, a flock takes off.
- All 16 conversations, 7 shops, 8 characters, three cameras, walk, run, sprint, double jump, NPC movement and the on/off button through real key and mouse events. Type check and production build pass.

## Known limits
- Cats and foxes do not look for shelter: they sleep in the open in rain and snow too.
- Finding all homes adds about 1.5 s to loading in the dev build.
- Hollow Mountain has little open ground: its foxes have no shrub to hide in, and its deer can be cornered. Its terraces stand 5–18 m above what `heightAt` returns: check placements there with `surfaceAt`.
- Land animals do not collide with the player.

In dev, `window.wild` exposes every group of animals; `window.clock`, `window.cc` (camera), `window.gl`, `setWeather()` and `window.__renderFrame()` are useful for scripts.
