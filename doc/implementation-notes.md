# Lunar Lander — Implementation Notes

See the [model](model.md) for flight, scoring and the landing thresholds.

## Architecture

`LunarLanderModel` coordinates `Lander`, `Terrain`, `ScoreKeeper` and the
play clock in `timer`. `Lander.positionProperty` stores absolute metres.
`altitudeProperty` subtracts `terrain.surfaceY(x)` and clamps at zero.
`rangeProperty` returns x directly. Both `LunarLanderScreenView` and the
screen summary consume these readouts. `showVectors` defaults to true
in `src/preferences/lunarLanderQueryParameters.ts`. The model follows
preference changes and reapplies the setting on reset.

## Key design decisions

- `startGame` opens the flight controls and starts the timer. `step` feeds
  the timer frame time but limits the physics accumulator to five 40 ms
  steps. Use `stepInternal` for fuel consumption and collision decisions.
  A crash makes subsequent physics steps inert until reset.
- The view draws `lander.displayPositionProperty`, interpolated between the
  last two physics positions, so motion stays smooth above 25 frames/s.
- `src/main.ts` sets `isSuspendedProperty` while a dialog or menu is open. The
  flight holds without touching the play state, so it resumes as it was.
- `TerrainData.ts` builds a reproducible landscape from a seeded generator.
  The launch coordinate comes from `terrain.startX`, which the generator
  overwrites with the center of the starting pad. Pad indices for scoring
  start at one. Zero is reserved for unscored terrain.
- Clamp horizontal position before sampling terrain. Test boulders before
  ground contact and save the speed before zeroing velocity. Ground
  contact wraps tilt with `atan2(sin θ, cos θ)`. `FATAL_SPEED` selects
  wording in `MessageNode` after a crash and plays no part in deciding
  whether the landing is survivable.
- Check depletion after resolving collisions. `outOfFuelEmitter` signals
  engine consumption alone. The low-fuel listener also checks for positive
  fuel so a crash cannot trigger a spurious alarm. `LunarLanderSoundView`
  and the accessible responses depend on this distinction.

## Camera and accessibility

The camera transforms `worldNode`, leaving instruments fixed. `VectorsNode` sits
above it and outside the zoom, so arrow length depends on the vector alone.
Pad badges are scaled by the inverse zoom to stay legible. Zoom rises
from 1× at 70 m clearance to 3× at touchdown. Horizontal follow uses a
dead zone in model coordinates. On ascent the camera zooms out to 0.16×
and then pans vertically to keep the craft visible. Reset recenters it.

`LunarLanderHotkeyData.ts` supplies both help and controls. Held Up/Down
adjust thrust and Left/Right adjust tilt. Space jumps to full thrust or
cuts it if already full. Handle it once per press and defer to a focused
button or checkbox. Alt+K and Alt+R belong to the play and reset buttons.

## Testing

`Landing.test.ts` covers landing limits, crash causes, scoring and boulder
contact. `Flight.test.ts` covers trajectories, frame rates, the terrain walls,
pausing and display interpolation. `flight-feedback.spec.ts` checks arrow
scale, focus, dialogs, engine sound and spoken text in a browser.

`LunarLanderModel.test.ts` compares free fall with powered flight, tests
full rotations in both directions, and covers fuel depletion on the same
step as impact. `tests/browser/flight-controls.spec.ts` checks camera
tracking through ascent and descent, key repetition and the distinction
between audio and accessible warnings for depletion and crash damage.
