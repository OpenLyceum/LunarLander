/**
 * LunarLanderModel.ts
 *
 * Top-level, view-independent model. Holds the lander, terrain and score, and
 * advances the physics on a fixed timestep using the original Flash equations.
 *
 * Coordinates: the lander's positionProperty is its ABSOLUTE location (x, yAbs)
 * in model metres. The terrain surface elevation at x is terrain.surfaceY(x);
 * the lander has landed when yAbs ≤ surfaceY(x). The "altitude" readout is the
 * clearance yAbs − surfaceY(x).
 */
import {
  BooleanProperty,
  DerivedProperty,
  Emitter,
  NumberProperty,
  Property,
  type TReadOnlyProperty,
} from "scenerystack/axon";
import { Vector2 } from "scenerystack/dot";
import type { TModel } from "scenerystack/joist";
import { TimeModel } from "../../common/TimeModel.js";
import LunarLanderConstants from "../../LunarLanderConstants.js";
import type { LunarLanderPreferencesModel } from "../../preferences/LunarLanderPreferencesModel.js";
import lunarLanderQueryParameters from "../../preferences/lunarLanderQueryParameters.js";
import { CrashCause } from "./CrashCause.js";
import { CrashState } from "./CrashState.js";
import { Lander } from "./Lander.js";
import { ScoreKeeper } from "./ScoreKeeper.js";
import { Terrain } from "./Terrain.js";
import type { UnscoredReason } from "./UnscoredReason.js";

const {
  GRAVITY,
  MAX_THRUST,
  ISP,
  SOFT_SPEED,
  HARD_SPEED,
  LEVEL_ANGLE_TOLERANCE,
  THRUST_STEP,
  TILT_STEP,
  LOW_FUEL_FRACTION,
  INITIAL_FUEL,
  FIXED_DT,
  MAX_CATCHUP_STEPS,
  INITIAL_ALTITUDE,
  LANDER_RADIUS,
  LANDER_BODY_HEIGHT,
} = LunarLanderConstants;

export class LunarLanderModel implements TModel {
  public readonly terrain: Terrain;
  public readonly lander: Lander;
  public readonly scoreKeeper = new ScoreKeeper();

  public readonly crashStateProperty = new Property<CrashState>(CrashState.IN_FLIGHT);
  public readonly landingSpeedProperty = new NumberProperty(0);
  // Why the flight ended in a crash, or null if it has not crashed.
  public readonly crashCauseProperty = new Property<CrashCause | null>(null);
  // Why the latest survivable landing earned no points, or null if it scored.
  public readonly unscoredReasonProperty = new Property<UnscoredReason | null>(null);
  // True once no further flight is possible: after a crash, or on the ground with an empty tank.
  public readonly isGameOverProperty: TReadOnlyProperty<boolean>;

  // Paused until the player presses Start; then gated by the Play/Pause control.
  public readonly timer = new TimeModel();
  // True while a modal dialog covers the sim. Holds the flight without changing the play state.
  public readonly isSuspendedProperty: TReadOnlyProperty<boolean>;
  public readonly hasStartedProperty = new BooleanProperty(false);

  public readonly showVectorsProperty = new BooleanProperty(lunarLanderQueryParameters.showVectors);

  public readonly lowFuelProperty: TReadOnlyProperty<boolean>;

  // Readout conveniences (derived from the lander state).
  public readonly altitudeProperty: TReadOnlyProperty<number>;
  public readonly rangeProperty: TReadOnlyProperty<number>;
  public readonly vXProperty: TReadOnlyProperty<number>;
  public readonly vYProperty: TReadOnlyProperty<number>;

  // One-shot view/sound triggers.
  public readonly tiltEmitter = new Emitter<[number]>({ parameters: [{ valueType: "number" }] });
  public readonly explosionEmitter = new Emitter();
  // Emitted only when the engine consumes the last fuel, never for crash damage.
  public readonly outOfFuelEmitter = new Emitter();

  private timeAccumulator = 0;
  // Position at the start of the latest physics step, for display interpolation.
  private previousPosition: Vector2;
  private isStepping = false;

  private readonly preferences: LunarLanderPreferencesModel;

  public constructor(
    preferences: LunarLanderPreferencesModel,
    isSuspendedProperty: TReadOnlyProperty<boolean> = new BooleanProperty(false),
  ) {
    this.preferences = preferences;
    this.isSuspendedProperty = isSuspendedProperty;
    this.showVectorsProperty.value = preferences.showVectorsProperty.value;
    // Changing the preference mid-game applies immediately, not only after Reset All.
    preferences.showVectorsProperty.lazyLink((showVectors) => {
      this.showVectorsProperty.value = showVectors;
    });
    this.terrain = new Terrain();

    const startX = this.terrain.startX;
    const initialPosition = new Vector2(startX, this.terrain.surfaceY(startX) + INITIAL_ALTITUDE);
    this.lander = new Lander(initialPosition);
    this.previousPosition = initialPosition;
    // A position set outside the physics loop (a reset) is a jump, not motion to interpolate.
    this.lander.positionProperty.lazyLink((position) => {
      if (!this.isStepping) {
        this.previousPosition = position;
        this.lander.displayPositionProperty.value = position;
      }
    });

    this.isGameOverProperty = new DerivedProperty(
      [this.crashStateProperty, this.lander.remainingFuelProperty],
      (crashState, fuel) =>
        crashState === CrashState.CRASH_LANDED || (crashState !== CrashState.IN_FLIGHT && fuel <= 0),
    );

    this.lowFuelProperty = new DerivedProperty(
      [this.lander.remainingFuelProperty],
      (fuel) => fuel <= LOW_FUEL_FRACTION * INITIAL_FUEL,
    );

    this.altitudeProperty = new DerivedProperty([this.lander.positionProperty], (pos) =>
      Math.max(0, pos.y - this.terrain.surfaceY(pos.x)),
    );
    this.rangeProperty = new DerivedProperty([this.lander.positionProperty], (pos) => pos.x);
    this.vXProperty = new DerivedProperty([this.lander.velocityProperty], (v) => v.x);
    this.vYProperty = new DerivedProperty([this.lander.velocityProperty], (v) => v.y);
  }

  // ── Controls ──────────────────────────────────────────────────────────────
  //
  // Thrust and tilt also respond while the game is paused, so a player can set up
  // the next burn without time pressure. The acceleration follows at once.

  /**
   * Set thrust, clamped to [0, MAX_THRUST]. No-op when out of fuel (matches the
   * original) or before the player has pressed Start.
   */
  private setThrust(newThrust: number): void {
    if (!this.hasStartedProperty.value || this.lander.remainingFuelProperty.value <= 0) {
      return;
    }
    this.lander.thrustProperty.value = Math.max(0, Math.min(MAX_THRUST, newThrust));
    this.refreshAcceleration();
  }

  public increaseThrust(): void {
    this.setThrust(this.lander.thrustProperty.value + THRUST_STEP);
  }

  public decreaseThrust(): void {
    this.setThrust(this.lander.thrustProperty.value - THRUST_STEP);
  }

  /** Space bar: toggle between full thrust and zero. */
  public toggleFullThrust(): void {
    this.setThrust(this.lander.thrustProperty.value < MAX_THRUST ? MAX_THRUST : 0);
  }

  public tiltLeft(): void {
    this.tilt(-1);
  }

  public tiltRight(): void {
    this.tilt(1);
  }

  private tilt(direction: number): void {
    if (!this.hasStartedProperty.value || this.crashStateProperty.value === CrashState.CRASH_LANDED) {
      return;
    }
    if (this.crashStateProperty.value === CrashState.IN_FLIGHT) {
      this.lander.angleProperty.value += direction * TILT_STEP;
      this.refreshAcceleration();
    }
    // The RCS puff/sound fire whenever the thrusters are used (even on a pad).
    this.tiltEmitter.emit(direction);
  }

  /** Acceleration (m/s²) from the engine and gravity for the lander's current state. */
  private computeAcceleration(): Vector2 {
    const { thrustProperty, angleProperty, remainingFuelProperty, massProperty } = this.lander;
    const force = remainingFuelProperty.value > 0 ? thrustProperty.value : 0;
    const angle = angleProperty.value;
    const mass = massProperty.value;
    return new Vector2((force * Math.sin(angle)) / mass, (force * Math.cos(angle)) / mass - GRAVITY);
  }

  /** Match the reported acceleration to the controls without waiting for the next physics step. */
  private refreshAcceleration(): void {
    const acceleration = this.computeAcceleration();
    // On the ground, the surface supports the lander until the engine can lift it.
    const isHeldBySurface = this.crashStateProperty.value !== CrashState.IN_FLIGHT && acceleration.y <= 0;
    this.lander.accelerationProperty.value = isHeldBySurface ? Vector2.ZERO : acceleration;
  }

  /** Dismiss the start overlay and begin play. */
  public startGame(): void {
    this.hasStartedProperty.value = true;
    this.timer.isPlayingProperty.value = true;
  }

  // ── Stepping ────────────────────────────────────────────────────────────────

  public step(dt: number): void {
    if (this.isSuspendedProperty.value) {
      return;
    }
    this.timer.step(dt);
    if (!this.timer.isPlayingProperty.value) {
      return;
    }
    this.timeAccumulator = Math.min(this.timeAccumulator + dt, FIXED_DT * MAX_CATCHUP_STEPS);
    while (this.timeAccumulator >= FIXED_DT && this.timer.isPlayingProperty.value) {
      this.timeAccumulator -= FIXED_DT;
      this.previousPosition = this.lander.positionProperty.value;
      this.isStepping = true;
      this.stepInternal(FIXED_DT);
      this.isStepping = false;
    }

    // Draw the lander part-way between the last two physics positions. On the ground
    // there is no motion to smooth, so show the exact touchdown position.
    const position = this.lander.positionProperty.value;
    this.lander.displayPositionProperty.value =
      this.crashStateProperty.value === CrashState.IN_FLIGHT
        ? this.previousPosition.blend(position, Math.min(1, this.timeAccumulator / FIXED_DT))
        : position;
  }

  /** Advance the physics by exactly one fixed slice, using the original equations. */
  private stepInternal(h: number): void {
    if (this.crashStateProperty.value === CrashState.CRASH_LANDED) {
      return; // terminal — no flight after a crash until reset
    }

    const lander = this.lander;
    const pos = lander.positionProperty.value;
    const vel = lander.velocityProperty.value;
    const fuelBefore = lander.remainingFuelProperty.value;
    const thrust = lander.thrustProperty.value;

    let x = pos.x;
    let y = pos.y;
    let vX = vel.x;
    let vY = vel.y;

    const eff = fuelBefore > 0 ? thrust : 0;
    let { x: aX, y: aY } = this.computeAcceleration();

    // Exact constant-acceleration update over the slice (identical to the Flash original).
    x += h * vX + 0.5 * h * h * aX;
    y += h * vY + 0.5 * h * h * aY;
    vX += aX * h;
    vY += aY * h;

    // Burn fuel at the mass flow rate F / ISP; cut thrust when the tank is empty.
    const fuel = Math.max(0, fuelBefore - (eff * h) / ISP);
    lander.remainingFuelProperty.value = fuel;
    if (fuel <= 0) {
      lander.thrustProperty.value = 0;
    }

    // The terrain edges are walls: stop horizontal motion there, otherwise the
    // stale v_x would show in the readout and inflate the landing speed.
    const clampedX = Math.max(this.terrain.minX, Math.min(this.terrain.maxX, x));
    if (clampedX !== x) {
      x = clampedX;
      vX = 0;
      aX = 0;
    }
    const surf = this.terrain.surfaceY(x);

    if (this.crashStateProperty.value === CrashState.IN_FLIGHT) {
      const isBoulderHit = this.terrain.boulderHit(x, y + LANDER_BODY_HEIGHT, LANDER_RADIUS);
      if (isBoulderHit || y <= surf) {
        const speed = Math.hypot(vX, vY);
        vX = 0;
        vY = 0;
        aX = 0;
        aY = 0;
        if (isBoulderHit) {
          this.landingSpeedProperty.value = speed;
          this.crash(CrashCause.BOULDER);
        } else {
          y = surf;
          this.touchDown(x, speed);
        }
      }
    } else if (y > surf) {
      // Was resting on a pad and has now lifted off.
      this.crashStateProperty.value = CrashState.IN_FLIGHT;
    } else {
      // Still resting on the pad.
      y = surf;
      vX = 0;
      vY = 0;
      aX = 0;
      aY = 0;
    }

    lander.positionProperty.value = new Vector2(x, y);
    lander.velocityProperty.value = new Vector2(vX, vY);
    lander.accelerationProperty.value = new Vector2(aX, aY);
    // Wait until collisions are resolved so a crash on this slice only reports
    // the crash, even when the engine also used the last fuel before impact.
    if (fuelBefore > 0 && fuel <= 0 && this.crashCauseProperty.value === null) {
      this.outOfFuelEmitter.emit();
    }
  }

  /** Resolve ground contact at x with the given speed: a scored or unscored landing, or a crash. */
  private touchDown(x: number, speed: number): void {
    const lander = this.lander;
    lander.thrustProperty.value = 0;
    this.landingSpeedProperty.value = speed;

    // The original literally tested `angle < 0.2` (signed); the corrected,
    // symmetric test treats either tilt direction equally. Compare the
    // orientation modulo a full turn, since tilt controls accumulate angle.
    const isLevel = Math.abs(lander.orientation) < LEVEL_ANGLE_TOLERANCE;
    const isSlowEnough = speed < HARD_SPEED;
    lander.angleProperty.value = 0;

    const isSurvived = isLevel && isSlowEnough;
    const softOrHard = speed < SOFT_SPEED ? CrashState.SOFT_LANDED : CrashState.HARD_LANDED;
    const newState = isSurvived ? softOrHard : CrashState.CRASH_LANDED;
    this.unscoredReasonProperty.value = this.scoreKeeper.recordLanding(this.terrain.zoneAt(x), newState);

    if (isSurvived) {
      this.crashStateProperty.value = newState;
    } else if (isLevel) {
      this.crash(CrashCause.SPEED);
    } else {
      this.crash(isSlowEnough ? CrashCause.TILT : CrashCause.SPEED_AND_TILT);
    }
  }

  /** End the game: the remaining fuel is lost and no further flight is possible until reset. */
  private crash(cause: CrashCause): void {
    this.lander.remainingFuelProperty.value = 0;
    this.lander.thrustProperty.value = 0;
    // Set the cause first, so that listeners to the crash state can explain it.
    this.crashCauseProperty.value = cause;
    this.crashStateProperty.value = CrashState.CRASH_LANDED;
    this.explosionEmitter.emit();
  }

  public reset(): void {
    this.lander.reset();
    this.scoreKeeper.reset();
    this.crashStateProperty.reset();
    this.landingSpeedProperty.reset();
    this.crashCauseProperty.reset();
    this.unscoredReasonProperty.reset();
    this.timer.reset();
    this.hasStartedProperty.reset();
    this.showVectorsProperty.reset();
    this.showVectorsProperty.value = this.preferences.showVectorsProperty.value;
    this.timeAccumulator = 0;
  }
}
