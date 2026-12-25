# AGENTS.md — Lunar Lander

Sim-specific context for AI assistants. General SceneryStack guidance: [OpenLyceum/.github/AGENTS.md](https://github.com/OpenLyceum/.github/blob/main/AGENTS.md).

## Project

SceneryStack port of the classic PhET Flash *Lunar Lander*. Single screen: pilot the module with thrust and tilt; score zone landings; avoid boulders and high-speed crashes.

Physics for educators: `doc/model.md`. Architecture: `doc/implementation-notes.md`.

## Key files

| Area | Location |
|---|---|
| Screen | `src/lunar-lander/LunarLanderScreen.ts` |
| Model | `model/LunarLanderModel.ts`, `Lander.ts`, `Terrain.ts`, `TerrainData.ts`, `ScoreKeeper.ts`, `CrashState.ts`, `CrashCause.ts`, `UnscoredReason.ts`; constants in `src/LunarLanderConstants.ts` |
| View | `view/LunarLanderScreenView.ts`, `LanderNode.ts`, `TerrainNode.ts`, `ControlPanel.ts`, `VectorsNode.ts`, `ThrottleControlNode.ts`, `StartOverlayNode.ts`, `LandingOutcomeText.ts`, `LunarLanderScreenSummaryContent.ts` |
| Sound | `view/LunarLanderSoundView.ts` — synthesized tambo oscillators + noise burst |
| Colors / strings | `LunarLanderColors.ts`, `src/i18n/StringManager.ts` |

## Model

`LunarLanderModel implements TModel`. The lander's `positionProperty` is its **absolute** location `(x, yAbs)` in model metres; terrain elevation is `terrain.surfaceY(x)`; altitude readout is clearance `yAbs − surfaceY(x)`.

| Property | Type | Meaning |
|---|---|---|
| `lander.{position,velocity,angle,fuel}Property` | various | lander kinematics, tilt, remaining fuel |
| `crashStateProperty` | `Property<CrashState>` | in-flight / soft / hard / crash |
| `lander.displayPositionProperty` | `Vector2Property` | position interpolated between physics steps; the view draws this one |
| `crashCauseProperty` / `unscoredReasonProperty` | `Property<… \| null>` | why a landing crashed / earned no points |
| `isGameOverProperty` | derived | crashed, or on the ground without fuel; disables the controls |
| `timer.isPlayingProperty` | `BooleanProperty` | play/pause after Start |
| `isSuspendedProperty` | `TReadOnlyProperty<boolean>` | true while a dialog covers the sim (wired in `src/main.ts`); holds the flight |
| `hasStartedProperty` | `BooleanProperty` | Start overlay dismissed |
| `showVectorsProperty` | `BooleanProperty` | velocity/acceleration overlays |
| `altitudeProperty` / `rangeProperty` | derived | clearance and horizontal distance |
| `lowFuelProperty` | derived | fuel below warning threshold |

### Stepping & numerics

- Lunar gravity `g = 1.6 m/s²`; empty mass `6839 kg`; max thrust `45000 N`; fuel burn ṁ = F/`ISP` (effective exhaust velocity).
- **Fixed `40 ms` integration timestep** with real-frame accumulator (`FIXED_DT`, `MAX_CATCHUP_STEPS`) — matches original Flash tuning.
- Soft landing: < 2 m/s and roughly level; hard: < 6 m/s; crash above that. A boulder hit is a circle test around the body center, `LANDER_BODY_HEIGHT` above the model position (the feet).
- Terrain is generated in `TerrainData.ts` from a fixed PRNG seed (identical every game) — 40 flat pads (width inversely related to point value), rolling-hill slopes, 35 boulders. Terrain ends are walls: `stepInternal` zeroes `v_x` when the position is clamped.
- Thrust/tilt controls are no-ops until `startGame()`. They deliberately keep working while paused.

## Accessibility

Follows the shared [OpenLyceum accessibility convention](https://github.com/OpenLyceum/Baton/blob/main/ACCESSIBILITY.md).
`LunarLanderScreenView` registers `LunarLanderScreenSummaryContent` (structured regions + live
current-details) via the `screenSummaryContent` super-option, orders the PDOM through
`pdomControlAreaNode`, and exposes a11y strings via `StringManager.getLunarLanderA11yStrings()` (nested under `a11y.lunarLander`). This sim's
`ScreenSummaryContent` is the reference example for live model-derived current-details.

## Compliance carve-outs

None.

## Testing

| Path | Purpose |
|---|---|
| `vitest.config.ts` | `happy-dom` environment, `setupFiles`, `execArgv: ["--expose-gc"]` |
| `tests/setup.ts` | Canvas / AudioContext mocks + `init({ name: "…" })` before SceneryStack imports |
| `tests/**/*.test.ts` | Model/physics unit tests — mirror `src/` under `tests/` |
| `tests/memory-leak.test.ts` | WeakRef + `forceGC` dispose regression (fleet pattern) |

Actual specs:

- `tests/lunar-lander/model/LunarLanderModel.test.ts`
- `tests/lunar-lander/model/Landing.test.ts` — landing limits, crash causes, scoring, boulder contact, game over
- `tests/lunar-lander/model/Flight.test.ts` — trajectory, fuel, frame-rate independence, walls, pause and suspension, display interpolation
- `tests/browser/flight-controls.spec.ts` — camera tracking, held flight keys, and live fuel warnings
- `tests/browser/flight-feedback.spec.ts` — vector scale, focus after Start, dialogs, engine sound, crash and tilt text
- `tests/memory-leak.test.ts`

Run `npm test`. CI runs the suite when a `test` script is present.

## Development notes

- Camera zoom follows altitude (zoom in near ground), then pans vertically above the minimum zoom's altitude range. Throttle and tilt respond to keyboard and on-screen controls; game pauses until Start is pressed.
- Held arrow keys repeat thrust/tilt; Space toggles once per press. Empty-tank warnings use `outOfFuelEmitter`, fired after collision resolution only for engine consumption.
- Keyboard: global ↑↓←→ and Space only (`LunarLanderHotkeyData.ts`). Space is skipped when a button or checkbox has focus so it doesn't double-fire with that control's activation. After a keyboard Start, focus moves to the full-thrust button. Pause/reset use the stock Alt+K / Alt+R hotkeys from `PlayPauseButton` / `ResetAllButton` — don't add single-character game shortcuts (WCAG 2.1.4).
