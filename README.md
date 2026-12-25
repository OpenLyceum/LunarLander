# Lunar Lander

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

**[Launch the simulation](https://openlyceum.github.io/LunarLander/)**

A [SceneryStack](https://scenerystack.org/) port of the classic PhET **Lunar Lander** simulation. Pilot a
lunar module to a soft landing by managing thrust and tilt while fuel runs down and terrain hazards loom.

## Features

- Thrust and tilt controls via keyboard and on-screen buttons
- Soft, hard, and crash landings with per-zone scoring on narrow flat pads
- Physics model matching the original (lunar gravity, mass-flow fuel burn, fixed timestep)
- Synthesized tambo sound effects and a fixed (seeded, identical every game) terrain with boulders
- English, French, and Spanish UI, projector color profile, and PWA support

### How to Play

| Control | Keyboard | On-screen |
|---|---|---|
| More / less thrust | ↑ / ↓ | thrust ▲ / ▼ |
| Tilt left / right | ← / → | ◄ / ► |
| Toggle full thrust | Space | "Full Thrust" |
| Pause / play | Alt+K | Play/Pause |
| Reset | Alt+R | Reset All |

Land gently (under 2 m/s and roughly level) for a **soft landing** plus a bonus;
under 6 m/s is a **hard landing**; a faster touchdown, or a tilt of 11.5° or more, is a crash. Each flat zone
scores once. The number below each pad is its value (the 5-point pads are the widest and
the 50-point pads the narrowest), and a check mark replaces it once the pad has been used.
Don't touch the boulders. The game ends when you crash, or when you are on the ground
without fuel.

Thrust and tilt still respond while the game is paused, so you can set up a burn without
time pressure. When a button or checkbox has keyboard focus, Space activates that control.

### Physics

The model reproduces the original equations and constants exactly:
lunar gravity `g = 1.6 m/s²`, empty mass `6839 kg`, descent fuel `816.5 kg`,
max thrust `45000 N`, effective exhaust velocity `3050 m/s` (fuel burns at
ṁ = F / vₑ). It integrates on a fixed `40 ms` timestep with real-frame accumulation,
so trajectories match the tuned original regardless of frame rate.

## Quick Start

Requires **Node 26+** (run `nvm alias default 26` to select it locally). npm warns on
older Node, where scripts may fail. In Claude Code cloud sessions, `.claude/hooks/session-start.sh`
installs Node 26 and dependencies automatically.

```bash
npm install
npm run icons    # generate PNG icons from public/icons/icon.svg
npm start        # dev server → http://localhost:5173
```

## Scripts

| Command | Description |
|---|---|
| `npm start` / `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check + production build → `dist/` |
| `npm run build:single` | Type-check + self-contained single-file HTML build |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run Vitest unit tests (includes memory-leak suite) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:browser` | Run the sim's Playwright specs in `tests/browser/` |
| `npm run test:fuzz` | Playwright fuzz smoke: pointer (`?fuzz`) + keyboard (`?fuzzBoard`), with `?ea`, 30s each |
| `npm run test:fuzz -- 90` | Same fuzz for 90 seconds (`--duration 90` or `FUZZ_DURATION=90` also work) |
| `npm run test:fuzz:quick` | Shorter fuzz smoke (10s) |
| `npm run test:fuzz:long` | Longer fuzz smoke (300s) |
| `npm run test:soak` | By-hand leak soaks: headless, then browser |
| `npm run test:soak:headless` | Headless soak only (`tests/soak/headless.soak.ts`) |
| `npm run test:soak:browser` | Browser soak only (`tests/soak/browser.spec.ts`) |
| `npm run test:architecture` | Node tests of the dependency-cruiser and Biome plugin rules |
| `npm run check` | TypeScript type check (sources, scripts and tests) |
| `npm run watch` | TypeScript type check in watch mode |
| `npm run lint` | Biome check (warnings fail too) |
| `npm run check:unused` / `npm run knip` | Report unused files, exports, and dependencies (also a required CI step) |
| `npm run check:architecture` | dependency-cruiser layer and cycle rules on `src/` (also in pre-push, release and CI) |
| `npm run format` | Auto-format all files |
| `npm run fix` | Lint + auto-fix |
| `npm run icons` | Regenerate PNG icons from `public/icons/icon.svg` |
| `npm run release` | `check && lint && check:architecture && build && test`, then version patch + push tags |
| `npm run clean` | Remove `dist/` |

## Tech Stack

| Tool | Version | Purpose |
|---|---|---|
| [SceneryStack](https://scenerystack.org/) | ^3.0.0 | Simulation framework |
| [Vite](https://vitejs.dev/) | ^8 | Build tool + dev server |
| [TypeScript](https://www.typescriptlang.org/) | ^7 | Type-safe JavaScript |
| [Biome](https://biomejs.dev/) | ^2.5 | Linting + formatting |
| [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) | ^2 | PWA + service worker |

### Project Structure

```
src/
  init.ts assert.ts splash.ts brand.ts main.ts   # SceneryStack bootstrap chain
  LunarLanderNamespace.ts                         # namespace for color registration
  LunarLanderColors.ts                            # dynamic colors (dark + projector)
  LunarLanderConstants.ts                         # physics + layout constants
  i18n/
    StringManager.ts                              # singleton i18n accessor (key-parity checked)
    strings_en.json  strings_es.json  strings_fr.json
  lunar-lander/
    LunarLanderScreen.ts                          # Screen (model + view factories)
    model/
      CrashState.ts  Lander.ts                    # flight state + kinematics
      CrashCause.ts  UnscoredReason.ts            # why a landing crashed or earned nothing
      Terrain.ts  TerrainData.ts                  # seeded terrain generator + queries
      ScoreKeeper.ts                              # per-zone scoring
      LunarLanderModel.ts                         # step / landing / collision / scoring
    view/
      LunarLanderScreenView.ts                    # transform, assembly, keyboard
      StarfieldNode TerrainNode LanderNode        # scene
      VectorsNode ExplosionNode MessageNode
      ControlPanel ReadoutsNode FuelGaugeNode     # instruments
      AttitudeIndicatorNode ScoreReadoutNode
      ThrottleControlNode                         # on-screen touch controls
      StartOverlayNode                            # intro overlay
      LandingOutcomeText                          # shared landing explanations
      LunarLanderSoundView.ts                     # synthesized tambo sound
scripts/
  generate-icons.ts                               # PNG/ICO from public/icons/icon.svg
```

## License

GNU Affero General Public License v3.0 or later — see [OpenLyceum org license](https://github.com/OpenLyceum/.github/blob/main/LICENSE). The original PhET simulation is Copyright © University of Colorado; this is an independent reimplementation.

## Contributing

See [OpenLyceum contributing guidelines](https://github.com/OpenLyceum/.github/blob/main/CONTRIBUTING.md).
Report bugs via GitHub Issues; use org issue templates.
