# Yūgen — Milestone 5 status (2026-12-24)

## Done
- New islands (world.ts `LEVELS`):
  - mansion (west, C-shaped mansion and courtyard)
  - dojo (north)
  - hamlet (south)
  - sanctuary and spring crag (south-west)
- Links (world.ts `LINKS`, built in districts.ts `links()`):
  - rope: upper→mansion
  - stone: upper→dojo
  - walk: village→dojo
  - arch: mansion→sanctuary
  - rope: sanctuary→hamlet
  - steps: lower→hamlet
- Content is all in `src/scene/districts.ts`:
  - mansion halls, wings, gate, courtyard pond, bridges and training ground;
  - dojo, archery range, dry garden and pavilion;
  - 5 varied cottages with wells and vegetable patches;
  - sanctuary pavilion, cloud terrace and grand sakura.
- Water: the spring falls into the sanctuary pond, and the sanctuary and hamlet streams spill off their rims (Water.tsx).
- Collision: district solids and surfs are added in collision.ts; terrain checks walls under any higher island.
- Per-level vegetation through `Level.veg` (density, hue, tint, palette, bamboo).
- Checks: `tsc` OK, `npm run build` OK, the dev page loads with 0 errors, overview screenshot `.playwright-mcp/m5-overview.png`.

## Verified (Explore mode, third person)
- All 6 links crossed in both directions (12/12): each walk ends on the target island.
- Mansion courtyard reached on foot through the east gate.
- Trees clipping buildings or the rim fixed: hamlet maple, blossom and maple2; sanctuary maple2; spring pine.

## Still to do
1. FPS on integrated GPU: M4 was about 42. Shadows now cover ±50, so resolution is lower; raise the mapSize or tighten it if it looks soft.
2. Free-camera HOME framing (Scene.tsx `HOME`): currently a wide overview; tweak to taste.
3. Bundle is 1.42 MB (warning only); code-split later if needed.

## Key places
- Island shapes and paths: `src/scene/world.ts`, after `waterY`.
- Builders: `src/scene/districts.ts`, which reuses the `Kit` from `village.ts`.
- Dev server: `npx vite --port 5288 --strictPort`.
