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

## Not yet verified / to do next
1. Walk test in Explore mode (third person): cross each of the 6 links; check the step-up at both ends (STEP_UP 0.5).
2. Mansion courtyard reachable on foot: gate at x 8.4, veranda step stones.
3. Placement overlaps: trees and rocks clipping halls; hamlet and dojo groves near rims.
4. FPS on integrated GPU: M4 was about 42. Shadows now cover ±50, so resolution is lower; raise the mapSize or tighten it if it looks soft.
5. Free-camera HOME framing (Scene.tsx `HOME`): currently a wide overview; tweak to taste.
6. Bundle is 1.42 MB (warning only); code-split later if needed.

## Key places
- Island shapes and paths: `src/scene/world.ts`, after `waterY`.
- Builders: `src/scene/districts.ts`, which reuses the `Kit` from `village.ts`.
- Dev server: `npx vite --port 5288 --strictPort`.
