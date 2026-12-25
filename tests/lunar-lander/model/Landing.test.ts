import { Vector2 } from "scenerystack/dot";
import { beforeEach, describe, expect, it } from "vitest";
import LunarLanderConstants from "../../../src/LunarLanderConstants.js";
import { CrashCause } from "../../../src/lunar-lander/model/CrashCause.js";
import { CrashState } from "../../../src/lunar-lander/model/CrashState.js";
import { LunarLanderModel } from "../../../src/lunar-lander/model/LunarLanderModel.js";
import { UnscoredReason } from "../../../src/lunar-lander/model/UnscoredReason.js";
import { LunarLanderPreferencesModel } from "../../../src/preferences/LunarLanderPreferencesModel.js";

const { FIXED_DT, GRAVITY, LANDER_BODY_HEIGHT, LANDER_RADIUS, SOFT_LANDING_BONUS, SPOT_SCORES } = LunarLanderConstants;
const DEGREE = Math.PI / 180;

describe("Landing", () => {
  let model: LunarLanderModel;

  beforeEach(() => {
    model = new LunarLanderModel(new LunarLanderPreferencesModel());
    model.startGame();
  });

  /** Put the lander in flight just above the ground at x, so the next step touches down at `speed`. */
  function touchDown(x: number, speed: number, angle = 0): void {
    model.crashStateProperty.value = CrashState.IN_FLIGHT;
    model.lander.thrustProperty.value = 0;
    model.lander.angleProperty.value = angle;
    model.lander.positionProperty.value = new Vector2(x, model.terrain.surfaceY(x) + 1e-6);
    model.lander.velocityProperty.value = new Vector2(0, -(speed - GRAVITY * FIXED_DT));
    model.step(FIXED_DT);
  }

  function padCenters(): { x: number; zoneIndex: number }[] {
    return model.terrain.segments.flatMap((segment) =>
      segment.kind === "flat" ? [{ x: (segment.x0 + segment.x1) / 2, zoneIndex: segment.zoneIndex }] : [],
    );
  }

  it.each([
    [1.99, CrashState.SOFT_LANDED],
    [2.01, CrashState.HARD_LANDED],
    [5.99, CrashState.HARD_LANDED],
    [6.01, CrashState.CRASH_LANDED],
  ])("classifies a level landing at %f m/s", (speed, expected) => {
    touchDown(model.terrain.startX, speed);
    expect(model.landingSpeedProperty.value).toBeCloseTo(speed, 6);
    expect(model.crashStateProperty.value).toBe(expected);
  });

  it.each([
    [1, 9, null],
    [1, 12, CrashCause.TILT],
    [1, -12, CrashCause.TILT],
    [8, 0, CrashCause.SPEED],
    [8, 12, CrashCause.SPEED_AND_TILT],
  ])("explains a landing at %f m/s tilted by %f degrees", (speed, degrees, cause) => {
    touchDown(model.terrain.startX, speed, degrees * DEGREE);
    expect(model.crashCauseProperty.value).toBe(cause);
    model.reset();
    expect(model.crashCauseProperty.value).toBeNull();
  });

  it("scores soft and hard landings by pad value, once per pad", () => {
    const [first, second] = padCenters();
    if (!(first && second)) {
      throw new Error("The terrain must contain two pads");
    }
    touchDown(first.x, 1);
    const firstScore = (SPOT_SCORES[first.zoneIndex] ?? 0) + SOFT_LANDING_BONUS;
    expect(model.scoreKeeper.scoreProperty.value).toBe(firstScore);
    expect(model.unscoredReasonProperty.value).toBeNull();

    touchDown(first.x, 1);
    expect(model.scoreKeeper.scoreProperty.value).toBe(firstScore);
    expect(model.unscoredReasonProperty.value).toBe(UnscoredReason.USED_PAD);

    touchDown(second.x, 4);
    expect(model.scoreKeeper.scoreProperty.value).toBe(firstScore + (SPOT_SCORES[second.zoneIndex] ?? 0));
    expect(model.unscoredReasonProperty.value).toBeNull();
    expect(model.scoreKeeper.nbrSoftLandingsProperty.value).toBe(1);
    expect(model.scoreKeeper.nbrHardLandingsProperty.value).toBe(1);
    expect([...model.scoreKeeper.usedZonesProperty.value]).toEqual([first.zoneIndex, second.zoneIndex]);

    model.reset();
    expect(model.scoreKeeper.usedZonesProperty.value.size).toBe(0);
  });

  it("explains that a landing on a slope earns no points", () => {
    touchDown(20, 1);
    expect(model.terrain.zoneAt(20)).toBe(0);
    expect(model.crashStateProperty.value).toBe(CrashState.SOFT_LANDED);
    expect(model.unscoredReasonProperty.value).toBe(UnscoredReason.OFF_PAD);
    expect(model.scoreKeeper.scoreProperty.value).toBe(0);
  });

  it("finds the nearest unused pad on either side", () => {
    const [first, second] = padCenters();
    if (!(first && second)) {
      throw new Error("The terrain must contain two pads");
    }
    const { terrain } = model;
    expect(terrain.nearestPad(first.x, new Set())).toEqual({ zoneIndex: first.zoneIndex, offset: 0 });
    expect(terrain.nearestPad(first.x, new Set([first.zoneIndex]))?.zoneIndex).toBe(second.zoneIndex);
    expect(terrain.nearestPad(first.x, new Set([first.zoneIndex]))?.offset).toBeGreaterThan(0);
    expect(terrain.nearestPad(terrain.maxX, new Set())?.offset).toBeLessThan(0);
    expect(terrain.nearestPad(first.x, new Set(padCenters().map((pad) => pad.zoneIndex)))).toBeNull();
  });

  // The model position is at the feet, so the body center is LANDER_BODY_HEIGHT above it.
  it.each([
    ["above", 0, 1],
    ["left", -1, 0],
    ["right", 1, 0],
  ])("hits a boulder on contact from %s but not on a near miss", (_side, directionX, directionY) => {
    const boulder = model.terrain.boulders[0];
    if (!boulder) {
      throw new Error("The terrain must contain a boulder");
    }
    const crashesWithGap = (gap: number): boolean => {
      model.reset();
      model.startGame();
      const distance = boulder.radius + LANDER_RADIUS + gap;
      // Keep the side approaches clear of the sloping ground, which would end the flight first.
      const angle = directionY === 1 ? Math.PI / 2 : Math.PI / 4;
      const x = boulder.x + (directionX === 0 ? 0 : directionX * distance * Math.cos(angle));
      const centerY = boulder.surface + boulder.radius + distance * Math.sin(angle);
      model.lander.positionProperty.value = new Vector2(x, centerY - LANDER_BODY_HEIGHT);
      model.step(FIXED_DT);
      return model.crashCauseProperty.value === CrashCause.BOULDER;
    };
    expect(crashesWithGap(0.2)).toBe(false);
    expect(crashesWithGap(-0.2)).toBe(true);
  });

  it("lets the feet come down to the top of a boulder", () => {
    const boulder = model.terrain.boulders[0];
    if (!boulder) {
      throw new Error("The terrain must contain a boulder");
    }
    const top = boulder.surface + 2 * boulder.radius;
    model.lander.positionProperty.value = new Vector2(boulder.x, top + 20);
    model.lander.velocityProperty.value = new Vector2(0, -10);
    for (let i = 0; i < 200 && model.crashStateProperty.value === CrashState.IN_FLIGHT; i++) {
      model.step(FIXED_DT);
    }
    expect(model.crashCauseProperty.value).toBe(CrashCause.BOULDER);
    // Within one physics step of contact, at about 13 m/s.
    expect(Math.abs(model.lander.positionProperty.value.y - top)).toBeLessThan(0.6);
  });

  it("ends the game after a crash, or on the ground with an empty tank", () => {
    touchDown(model.terrain.startX, 1);
    expect(model.isGameOverProperty.value).toBe(false);
    model.lander.remainingFuelProperty.value = 0;
    expect(model.isGameOverProperty.value).toBe(true);

    model.reset();
    expect(model.isGameOverProperty.value).toBe(false);
    model.startGame();
    model.lander.remainingFuelProperty.value = 0;
    expect(model.isGameOverProperty.value).toBe(false);
    touchDown(model.terrain.startX, 8);
    expect(model.isGameOverProperty.value).toBe(true);
  });
});
