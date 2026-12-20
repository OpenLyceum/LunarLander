# Lunar Lander — Model

The [implementation notes](implementation-notes.md) cover timing, camera tracking and warnings.

## Overview

Pilot a lander from rest 120 m above the center of the twentieth pad.
It starts upright with the engine off. Press Start, change thrust and tilt,
and watch the velocity and acceleration arrows. The range readout gives
horizontal coordinate x in metres. Altitude is clearance above the ground
directly below, so it can change during level flight over hills.

## Quantities and units

| Quantity | Setting |
|---|---|
| Downward gravity g | 1.6 m/s² |
| Mass excluding usable fuel | 6,839 kg |
| Initial fuel | 816.5 kg |
| Thrust F | 0–45,000 N in 2,250 N increments |
| Tilt θ | 3° increments from vertical, positive to the right |
| Effective exhaust speed | 3,050 m/s |
| Low-fuel threshold | 10% of the initial supply or less |

## Powered flight

With y upward and m the total mass at the start of a step,

aₓ = (F/m) sin θ and aᵧ = (F/m) cos θ − g.

The same thrust gives greater acceleration as fuel burns. Tilting trades
vertical support for horizontal acceleration. Over h = 0.04 s the model
holds acceleration fixed and updates both components using

**r**₁ = **r**₀ + h**v**₀ + ½h²**a**, **v**₁ = **v**₀ + h**a**.

Fuel decreases by Fh/(3,050 m/s), with a minimum of zero. The last
powered step uses the full commanded thrust if any fuel remains at its
start. Subsequent free flight has gravity alone.

## Touchdown and scoring

Ground contact uses total speed √(vₓ² + vᵧ²) and the smallest tilt from
upright after removing full turns. A tilt of 0.2 rad (about 11.5°) or
more in either direction causes a crash. For smaller tilts the outcomes are

| Speed | Outcome on first visit to a pad |
|---|---|
| Below 2 m/s | Soft landing, pad value plus 10 points |
| At least 2 but below 6 m/s | Hard landing, pad value |
| At least 6 m/s | Crash, no points |

The 40 pads are 14 m wide for 5 points, 10 m for 10 or 20 points,
8 m for 30 or 40 points and 7 m for 50 points. Only the first visit
to a pad contributes to the score and landing counts. Slopes permit
unscored landings. A successful touchdown cuts thrust and sets the craft
upright. With fuel left it can lift off again. A crash empties the tank
and ends the flight.

## Simplifications and assumptions

Gravity is uniform. There is no drag or rotational inertia. Terrain repeats
on every reset, including 35 boulders. Ground contact tests the lander's
reference point against the local elevation, regardless of slope or
footprint. Boulders use a separate circle test with a 6 m lander radius.
Contact with one takes precedence and always causes a crash. Reaching
beyond either end of the terrain stops horizontal motion.

## References

PhET Interactive Simulations, [Lunar Lander](https://phet.colorado.edu/en/simulations/lunar-lander),
the Flash simulation that inspired this port.
