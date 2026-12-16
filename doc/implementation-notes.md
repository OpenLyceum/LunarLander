# Implementation Notes - Lunar Lander

Developer-facing notes on the architecture. The physics itself is documented for educators in
[model.md](./model.md).

## Architecture Overview

Lunar Lander is a single-screen SceneryStack port of the classic PhET Flash *Lunar Lander*, with
physics constants and integration formulas taken verbatim from the ActionScript source.

```
src/
  main.ts, brand.ts, splash.ts, assert.ts, init.ts
  LunarLanderColors.ts, LunarLanderConstants.ts, LunarLanderNamespace.ts
  common/
    TimeModel.ts                      template-owned play/pause + clock model
    LunarLanderButtonOptions.ts
  i18n/StringManager.ts, strings_*.json
  preferences/
    LunarLanderPreferencesModel.ts, LunarLanderPreferencesNode.ts
    lunarLanderQueryParameters.ts
  lunar-lander/
    LunarLanderScreen.ts
    model/
      LunarLanderModel.ts             TModel: step, controls, landing/collision
      Lander.ts                       position, velocity, angle, thrust, fuel, mass
      Terrain.ts, TerrainData.ts      seeded deterministic surface, zones, boulders
      ScoreKeeper.ts                  per-zone scoring
      CrashState.ts                   IN_FLIGHT | SOFT_LANDED | HARD_LANDED | CRASH_LANDED
    view/
      LunarLanderScreenView.ts        camera zoom, keyboard, world assembly
      StarfieldNode.ts, TerrainNode.ts, LanderNode.ts
      VectorsNode.ts, ExplosionNode.ts, MessageNode.ts
      ControlPanel.ts, ReadoutsNode.ts, FuelGaugeNode.ts
      AttitudeIndicatorNode.ts, ScoreReadoutNode.ts
      ThrottleControlNode.ts, StartOverlayNode.ts
      LunarLanderSoundView.ts         synthesized tambo audio
      LunarLanderHotkeyData.ts
      LunarLanderScreenSummaryContent.ts, LunarLanderKeyboardHelpContent.ts
```

Data flows Model → View through AXON `Property` objects and one-shot `Emitter`s (`tiltEmitter`,
`explosionEmitter`, `outOfFuelEmitter`). Empty-tank events fire only for engine consumption,
after collision resolution, so crashes never announce fuel depletion.

## Key design decisions

- **Flash-fidelity physics.** `stepInternal` uses the original constant-acceleration (exact kinematic) update, `GRAVITY`
  = 1.6, `MASS_EMPTY` = 6839, `MAX_THRUST` = 45000, `ISP` = 3050, fuel burn Δm = F·Δt/ISP.
  Do not "modernize" integrator or constants without an explicit fidelity break.
- **Absolute coordinates.** `Lander.positionProperty` is (x, y_abs) in model metres. Altitude
  readout = y_abs − `terrain.surfaceY(x)`. Landing test: y_abs ≤ surfaceY(x).
- **Fixed timestep.** `FIXED_DT` = 0.04 s, `MAX_CATCHUP_STEPS` = 5. Game paused until
  `startGame()` sets `hasStartedProperty` and `timer.isPlayingProperty` (composed via
  `src/common/TimeModel.ts`, which uses the template options API).
- **CrashState terminal.** `CRASH_LANDED` stops physics until Reset All. Boulder hit zeros fuel,
  fires `explosionEmitter`.
- **Level attitude test.** The angle is reduced modulo a full turn before comparing its magnitude
  with `LEVEL_ANGLE_TOLERANCE` (0.2 rad), treating full rotations and either tilt direction equally.
- **Terrain.** `TerrainData.ts` generates pads, slopes, boulders from a fixed PRNG seed (same
  surface every game); `ScoreKeeper` uses zone index and
  `SPOT_SCORES` palette (width ↔ points inverse relationship in data).
- **Camera.** View zooms from `ZOOM_START_ALTITUDE` toward `ZOOM_MAX` at touchdown; pans with
  a horizontal dead zone and follows high ascents vertically once minimum zoom is reached — see
  `src/LunarLanderConstants.ts`.
- **Preferences & query parameters.** `?showVectors=` (boolean, default `true`, public in
  `src/preferences/lunarLanderQueryParameters.ts`) initializes
  `LunarLanderPreferencesModel.showVectorsProperty`, surfaced in Preferences → Simulation
  (`LunarLanderPreferencesNode`). `LunarLanderModel` lazy-links to it so mid-game changes apply
  immediately and persist across `reset()`.
- **Constants.** Physics, scoring, camera, and layout constants live at `src/LunarLanderConstants.ts`.

## View components

- **LunarLanderScreenView** — inverted-Y `ModelViewTransform2`, dynamic camera on `worldNode`,
  keyboard (held ↑↓ thrust and ←→ tilt repeat, Space full thrust toggles once; Space is ignored when a button has focus so
  it doesn't double-fire). Pause/play and reset are the stock Alt+K / Alt+R hotkeys of the
  Play/Pause and Reset All buttons — no single-character game shortcuts (WCAG 2.1.4).
- **LanderNode**, **TerrainNode**, **StarfieldNode** — scene inside zoomable world.
- **Instrument cluster** — fuel gauge, attitude indicator, altitude/range/speed readouts, score.
- **ThrottleControlNode** — on-screen touch buttons mirroring keyboard.
- **StartOverlayNode** — gates play until Start pressed.
- **LunarLanderSoundView** — procedural thrust, RCS puff, low-fuel alarm, explosion (tambo
  oscillators + noise).

`LunarLanderScreenSummaryContent` is the fleet reference for live model-derived current-details in
screen summaries.

## Disposal conventions

Single-screen, session-lifetime nodes. The screen view and every node in it
(`LunarLanderScreenView`, `LunarLanderSoundView`, `FuelGaugeNode`, `VectorsNode`, `LanderNode`,
`StartOverlayNode`, `ScoreReadoutNode`) are built once and live as long as the sim, so their
`link`s, `multilink`s and `addListener`s are never removed and those classes have no `dispose()`.
`LunarLanderSoundView` generators register with the sound manager for the sim's lifetime. There is
no dynamic entity add/remove. `tests/memory-leak.test.ts` therefore covers the models only:
`LunarLanderModel` via create/drop + `forceGC`, and `TimeModel` via `describeDisposalLeaks`
(`idempotentDispose: true`).

## Testing

Requires Node >= 26 (`engines.node` / `devEngines.runtime`); TypeScript tooling scripts run
natively with `node`.

- `npm test` (Vitest):
  - `tests/lunar-lander/model/LunarLanderModel.test.ts` — gravity fall with zero thrust,
    reset restores `IN_FLIGHT`, full-rotation landings, and engine depletion versus crash fuel loss
  - `tests/memory-leak.test.ts` — WeakRef/GC regression suite (`LunarLanderModel`, `TimeModel`)
- `npm run test:browser` — runs `tests/browser/flight-controls.spec.ts` (ascent/descent camera
  tracking and reset, keyboard repetition, Space/button activation, and audio/accessibility fuel
  warnings) in Chromium
- `npm run test:soak` — headless (`tests/soak/headless.soak.ts` via `npm run test:soak:headless`)
  and browser Reset-All (`tests/soak/browser.spec.ts` via `npm run test:soak:browser`) memory soaks
- `npm run test:fuzz` (`test:fuzz:quick`, `test:fuzz:long`) — Playwright fuzz smoke
  (`tests/fuzz/fuzz.spec.ts`)
- `npm run test:architecture` — Node test runner specs (`tests/architecture.node-test.ts`,
  `tests/biome-plugins.node-test.ts`)

CI gate: `npm run lint && npm run check && npm run check:architecture && npm run check:unused && npm run build && npm test`.

## Multi-screen simulations

Single-screen.
