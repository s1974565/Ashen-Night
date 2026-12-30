# Ashen Night 1.0.0

This release builds on 0.20.0 (`017e770`). [The playable HTML](../play/ashen-night.html) includes the game, fonts, audio and story. The save key remains v3. Campaign order, simulation cadence, difficulty, swarm limits and the user's quality selection are unchanged.

## Player-visible changes

- A pilot killed with a mech beacon in hand now spends exactly one reserve. Reinforcement cancels the armed mech request. An already dispatched mech still counts toward that reinforcement. Throwing during the drop is blocked through the landing step.
- Battle input uses physical key positions even during IME composition. A missing code falls back to a legacy letter or a recognized key label, including Korean two-set input. X cancels the strike. Right click remains the rocket trigger.
- The charger's two front tusks fade from armor brown to red. The tint uses existing vertices. Beetles and chargers now show their rear weak points with a bright golden glow. Their eyes and flank seams are dimmer. The changes affect vertex colors only. Size, armor, weak points and attack timing are unchanged.
- The three graphics presets now use distinct meshes and lighting budgets. The cockpit frame remains visible at the edges of the HUD.

## Model and lighting measurements

The reference for this table is the first TypeScript build with the original mesh detail. Each sample includes one of each of ten crowd variants and four allied variants, including both body and glow. There were 28 draw calls in all four cases.

| Preset and distance | Triangles before | Triangles after | Vertices before | Vertices after |
| --- | ---: | ---: | ---: | ---: |
| Low, also medium far | 12,014 | 10,204 | 36,042 | 19,245 |
| Medium near | 26,215 | 16,797 | 78,645 | 28,985 |
| High far | 12,014 | 11,102 | 36,042 | 20,468 |
| High near | 44,458 | 44,458 | 133,374 | 133,374 |

Indexed geometry reuses vertices while preserving face order. The low preset keeps the shell, horns and plated knees of chargers and beetles. Across 128 sampled directions per model, the largest change in extent was 0.7% of the model diameter. Enemies that use detailed hull rays keep their original mesh profiles. The distant swarm uses 14 triangles per low-quality unit, down from 20. Medium and high retain 20.

Low reserves one light for props and one for effects, down from two each. The particle emission scale went from 0.5 to 0.35. It skips shadow camera updates and shadow warmup and avoids creating bloom and light-shaft passes. Global lighting, muzzle flashes, warning marks and targeting cues remain.

## Whole-game measurements

The minified game went from 4,999,245 bytes in 0.20.0 to 4,484,070 bytes, a 10.3% reduction. The sound worker bundles the sample recipes with fewer dependencies. Its minified script is about 122 kB, down from 663 kB. All 629 variants of 249 samples matched the original channel data at 24 kHz.

The first-night crowd scene uses replay seed 37 and replenishes enemies up to 1,950. Triangle totals include repeated draws in multiple passes. The comparison uses the same preset before and after the graphics work.

| Preset | Draws before / after | Triangles per frame before / after | Pixel ratio | Shadow map |
| --- | ---: | ---: | --- | --- |
| Low | 207 / 211 | 1.76 M / 1.62 M | 0.7 | Off |
| Medium | 326 / 326 | 3.82 M / 3.43 M | 0.7–1.0 | 2048² |
| High | 337 / 337 | 4.26 M / 4.00 M | 0.85–1.5 | 4096² |

The next table compares medium-quality WebGL buffer update ranges with 0.20.0. It excludes initial allocation and textures. The first scene had 1,947–1,948 nearby enemies and 1–2 in the distant swarm. Night seven had 1,998 nearby and 14,111–14,154 distant. Scheduling can shift the samples slightly.

| Scene | 0.20.0 bytes per frame | 1.0.0 bytes per frame | Reduction |
| --- | ---: | ---: | ---: |
| First night | 799,292 | 306,319 | 62% |
| Seventh night | 903,814 | 578,279 | 36% |

The tables measure workload in a stand-in WebGL context. Early Chrome checks used SwiftShader, which timed out after ten minutes waiting for the medium-quality opening drop at 960×540. Browser tests now request hardware acceleration by default. Set `ASHEN_GL=software` to reproduce the software rendering path.

On an NVIDIA RTX PRO 6000 Blackwell with Chrome and Direct3D 11, the opening drop took 21.13 seconds at 960×540 on medium and 21.13 seconds at 3840×2160 on high. Both match the 21.1 seconds of simulated time. The measurements cover the interval from clicking to drop until the mech is controllable. Frame rates during large battles and on low-end GPUs remain unmeasured.

## Simulation and renderer checks

- `test/dev-trace.mjs` played all seven story missions separately with the same bot, seed 3 and 60 Hz steps. Across 262,664 ticks the checkpoint hashes, final random values and victory ticks matched 0.20.0. The trace records inputs, player state and ordered scalar event data on each step, plus selected world state every second. Dedicated regression tests cover the corrected mech-call case.
- The comparison of 75 canonical body and tessellation combinations found color changes only on the charger tusks and the glow layers of beetles and chargers. All 50 collision trees and the results of 30,600 rays against posed models matched.
- The map and navigation comparisons covered ten missions over 90 steps each, 5,958 road projections, 24 boarding cases and 3,403,800 navigation link checks. Local destruction now invalidates nearby cached links. Convoy searches skip distant groups of road segments.
- Distant swarm walks stop at the highest occupied slot. Counts use a cell index on large waves and retain exact distance checks. Slot reuse, visit order, random sampling and the dawn reversal stay intact. With a live prefix of 12,000 out of 40,000 slots, wave, run and loss uploads fall from 1,160,000, 480,000 and 40,000 bytes to 348,000, 144,000 and 12,000 respectively. Full occupancy still needs the full buffer.
- A 126-frame scenery comparison preserved geometry, lamps, particles and weather state. The medium rain and mist sample requested 361,376 bytes of updates, down from 734,848.

## Maintenance and validation

The game has 798 strict TypeScript modules. The first migration had 810. Files shorter than 30 lines fell from 106 to 85. Non-null assertions fell from 1,570 to 974 and casts excluding `as const` from 811 to 569. The source contains no explicit `any` types or TypeScript suppression directives. Remaining assertions include mission-specific state and rendering pools. The largest file is the effects data table at 1,052 lines.

The [architecture](ARCHITECTURE.md) describes import boundaries for values and types. Runtime import cycles are checked separately. [The theme guide](DEVELOPMENT.md#changing-colors-and-type) describes the OKLCH palette and typography. Converting the palette reproduced the original RGB values at all 2,232 numeric and hex color uses examined before the final glow adjustment. The build supplies Three.js with precomputed sRGB constants. Static comparisons covered 497 CSS color uses and 246 font declarations. Canvas checks matched 22,612 compass commands.

Tests now check story outcomes, localized values and the effects of upgrades without prescribing dialogue or duplicating balance tables. The story smoke test samples 32 seeded paths once, with separate tests for key branches. Scene tests check loading progress during existing builds. Timing comparisons use the [benchmarks](../test/README.md#while-developing).

Strict TypeScript and 864 automated tests passed. All 21 standard headless scenarios, the trial and both campaign branches passed across the release checks. Three parallel scenarios reached the harness's landing timeout and passed when rerun with fewer concurrent jobs. Both campaign branches reached the seventh dawn at 748 seconds. Chrome completed the first battle with audio running.

The browser layout check covered 27 scenes in Korean and English at nine sizes from 800×900 to 3840×2160. Chrome also received synthetic IME events. A physical Windows IME session has not been tested. A composition event with no key identity cannot identify a movement direction. After the final canvas focus adjustment, 62 focused tests, a 26-event check in the packaged HTML, menus and graphics quality recovery passed.

Run `npm run typecheck`, `npm test` and the [browser and campaign checks](../test/README.md) before packaging. The developer shortcut `?night=N` can overwrite the active save, as in 0.20.0. Use a separate browser profile or the isolated trial for testing.
