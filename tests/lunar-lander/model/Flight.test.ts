import { BooleanProperty } from "scenerystack/axon";
import { Vector2 } from "scenerystack/dot";
import { describe, expect, it } from "vitest";
import LunarLanderConstants from "../../../src/LunarLanderConstants.js";
import { LunarLanderModel } from "../../../src/lunar-lander/model/LunarLanderModel.js";
import { LunarLanderPreferencesModel } from "../../../src/preferences/LunarLanderPreferencesModel.js";

const { FIXED_DT, GRAVITY, INITIAL_FUEL, ISP, MASS_EMPTY, MAX_THRUST } = LunarLanderConstants;

function createStartedModel(isSuspendedProperty = new BooleanProperty(false)): LunarLanderModel {
  const model = new LunarLanderModel(new LunarLanderPreferencesModel(), isSuspendedProperty);
  model.startGame();
  return model;
}

describe("Flight", () => {
  it("follows the free-fall trajectory", () => {
    const model = createStartedModel();
    const start = model.lander.positionProperty.value;
    for (let i = 0; i < 100; i++) {
      model.step(FIXED_DT);
    }
    const time = 100 * FIXED_DT;
    expect(model.lander.positionProperty.value.y - start.y).toBeCloseTo(-0.5 * GRAVITY * time * time, 6);
    expect(model.lander.velocityProperty.value.y).toBeCloseTo(-GRAVITY * time, 6);
  });

  it("burns fuel at F / v_e and matches the rocket equation at full thrust", () => {
    const model = createStartedModel();
    model.toggleFullThrust();
    for (let i = 0; i < 250; i++) {
      model.step(FIXED_DT);
    }
    const time = 250 * FIXED_DT;
    const burned = (MAX_THRUST * time) / ISP;
    expect(INITIAL_FUEL - model.lander.remainingFuelProperty.value).toBeCloseTo(burned, 6);
    const initialMass = MASS_EMPTY + INITIAL_FUEL;
    const deltaV = ISP * Math.log(initialMass / (initialMass - burned)) - GRAVITY * time;
    expect(model.lander.velocityProperty.value.y).toBeCloseTo(deltaV, 1);
  });

  it("gives the same flight at different frame rates", () => {
    const fly = (framesPerSecond: number): LunarLanderModel => {
      const model = createStartedModel();
      model.toggleFullThrust();
      model.tiltRight();
      // Half a step of slack, so rounding cannot drop the last physics step.
      model.step(FIXED_DT / 2);
      for (let i = 0; i < 4 * framesPerSecond; i++) {
        model.step(1 / framesPerSecond);
      }
      return model;
    };
    const slow = fly(25).lander;
    const fast = fly(60).lander;
    expect(fast.positionProperty.value.x).toBeCloseTo(slow.positionProperty.value.x, 9);
    expect(fast.positionProperty.value.y).toBeCloseTo(slow.positionProperty.value.y, 9);
    expect(fast.remainingFuelProperty.value).toBeCloseTo(slow.remainingFuelProperty.value, 9);
  });

  it("moves the displayed position on every frame, between the physics positions", () => {
    const model = createStartedModel();
    model.lander.velocityProperty.value = new Vector2(10, 0);
    let previousX = model.lander.displayPositionProperty.value.x;
    const frameSteps: number[] = [];
    for (let i = 0; i < 60; i++) {
      model.step(1 / 60);
      const x = model.lander.displayPositionProperty.value.x;
      frameSteps.push(x - previousX);
      previousX = x;
    }
    // The display starts to move with the first physics step (the third frame).
    for (const frameStep of frameSteps.slice(3)) {
      expect(frameStep).toBeCloseTo(10 / 60, 6);
    }
    model.reset();
    expect(model.lander.displayPositionProperty.value.equals(model.lander.positionProperty.value)).toBe(true);
  });

  it.each(["left", "right"])("stops horizontal motion at the %s end of the terrain", (side) => {
    const model = createStartedModel();
    const { minX, maxX } = model.terrain;
    const edge = side === "left" ? minX : maxX;
    model.lander.positionProperty.value = new Vector2(edge, 150);
    model.lander.velocityProperty.value = new Vector2(side === "left" ? -10 : 10, 0);
    model.step(FIXED_DT);
    expect(model.lander.positionProperty.value.x).toBe(edge);
    expect(model.lander.velocityProperty.value.x).toBe(0);
  });

  it("holds the flight while suspended and leaves the play state alone", () => {
    const isSuspendedProperty = new BooleanProperty(false);
    const model = createStartedModel(isSuspendedProperty);
    const start = model.lander.positionProperty.value;
    isSuspendedProperty.value = true;
    model.step(1);
    expect(model.lander.positionProperty.value).toBe(start);
    expect(model.timer.isPlayingProperty.value).toBe(true);
    isSuspendedProperty.value = false;
    model.step(FIXED_DT);
    expect(model.lander.positionProperty.value.y).toBeLessThan(start.y);
  });

  it("updates the acceleration at once when the controls change while paused", () => {
    const model = createStartedModel();
    model.timer.isPlayingProperty.value = false;
    model.toggleFullThrust();
    const mass = MASS_EMPTY + INITIAL_FUEL;
    expect(model.lander.accelerationProperty.value.y).toBeCloseTo(MAX_THRUST / mass - GRAVITY, 9);
    model.tiltRight();
    expect(model.lander.accelerationProperty.value.x).toBeGreaterThan(0);
  });
});
