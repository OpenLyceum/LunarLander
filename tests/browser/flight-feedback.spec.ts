import { expect, type Page, test } from "@playwright/test";
import type { Node } from "scenerystack/scenery";
import type { LunarLanderModel } from "../../src/lunar-lander/model/LunarLanderModel.js";

type Arrow = Node & { tailX: number; tailY: number; tipX: number; tipY: number };
type FeedbackView = Node & {
  landerNode: Node;
  worldNode: Node;
  vectorsNode: Node;
  soundView: { thrust: { outputLevel: number } };
};

test.beforeEach(async ({ page }) => {
  await page.goto("/?ea");
  // The Start button exists only once the model and view have been built.
  await page.getByRole("button", { name: "Start", exact: true }).focus();
  await page.keyboard.press("Space");
});

/** Pause at the given clearance above the starting pad, with a velocity and tilt (degrees). */
async function placeLander(page: Page, altitude: number, vY: number, degrees = 0): Promise<void> {
  await page.evaluate(
    ([clearance, velocityY, tilt]) => {
      const model = window.phet["joist"].sim.screens[0]?.model as LunarLanderModel;
      model.timer.isPlayingProperty.value = false;
      const { positionProperty, velocityProperty, angleProperty } = model.lander;
      const x = model.terrain.startX;
      const position = positionProperty.value;
      positionProperty.value = position.plusXY(x - position.x, model.terrain.surfaceY(x) + clearance - position.y);
      velocityProperty.value = velocityProperty.value.timesScalar(0).plusXY(0, velocityY);
      angleProperty.value = (tilt * Math.PI) / 180;
    },
    [altitude, vY, degrees] as const,
  );
}

test("velocity arrow has a fixed scale and is drawn above the lander", async ({ page }) => {
  const measure = () =>
    page.evaluate(() => {
      const view = window.phet["joist"].sim.screens[0]?.view as unknown as FeedbackView;
      // Children are the labeled acceleration and velocity arrows; each holds its arrow first.
      const arrow = view.vectorsNode.children[1]?.children[0] as Arrow;
      const siblings = view.vectorsNode.parent?.children ?? [];
      const craft = view.globalToLocalBounds(view.landerNode.localToGlobalBounds(view.landerNode.localBounds));
      return {
        length: Math.hypot(arrow.tipX - arrow.tailX, arrow.tipY - arrow.tailY),
        isAboveWorld: siblings.indexOf(view.vectorsNode) > siblings.indexOf(view.worldNode),
        startsInCraft: craft.containsCoordinates(arrow.tailX, arrow.tailY),
      };
    });

  const lengths: number[] = [];
  for (const altitude of [1000, 100, 30, 10, 1]) {
    await placeLander(page, altitude, -2);
    const arrow = await measure();
    expect(arrow.isAboveWorld).toBe(true);
    expect(arrow.startsInCraft).toBe(true);
    lengths.push(arrow.length);
  }
  for (const length of lengths) {
    expect(length).toBeCloseTo(24, 6);
  }
  await placeLander(page, 10, -5);
  expect((await measure()).length).toBeCloseTo(60, 6);
});

test("a keyboard start moves focus to the full-thrust button", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Full Thrust", exact: true })).toBeFocused();
});

test("the vectors checkbox exposes its state, and Space on it does not fire the engine", async ({ page }) => {
  const checkbox = page.getByRole("checkbox", { name: "Vectors", exact: true });
  await expect(checkbox).toBeChecked();
  await checkbox.focus();
  await page.keyboard.press("Space");
  await expect(checkbox).not.toBeChecked();
  expect(
    await page.evaluate(() => {
      const model = window.phet["joist"].sim.screens[0]?.model as LunarLanderModel;
      return model.lander.thrustProperty.value;
    }),
  ).toBe(0);
});

test("an open dialog holds the flight and silences the engine", async ({ page }) => {
  const read = () =>
    page.evaluate(() => {
      const screen = window.phet["joist"].sim.screens[0];
      const model = screen?.model as LunarLanderModel;
      const view = screen?.view as unknown as FeedbackView;
      return {
        y: model.lander.positionProperty.value.y,
        isPlaying: model.timer.isPlayingProperty.value,
        level: view.soundView.thrust.outputLevel,
      };
    });
  await page.keyboard.press("Space");
  expect((await read()).level).toBeCloseTo(0.18, 6);

  await page.getByRole("button", { name: "Keyboard Shortcuts" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await read()).level).toBe(0);
  const held = await read();
  // Let the simulation run through several physics steps' worth of frames.
  await page.evaluate(async () => {
    for (let i = 0; i < 20; i++) {
      await new Promise(requestAnimationFrame);
    }
  });
  expect(await read()).toEqual({ y: held.y, isPlaying: true, level: 0 });

  await page.keyboard.press("Escape");
  await expect.poll(async () => (await read()).y).not.toBe(held.y);
  expect((await read()).level).toBeCloseTo(0.18, 6);

  await page.keyboard.press("Alt+k");
  expect(await read()).toMatchObject({ isPlaying: false, level: 0 });
});

test("a tilted landing is explained, and the screen summary reports the end of the game", async ({ page }) => {
  await placeLander(page, 50, 0, -9);
  await expect(page.getByText("Tilted 9 degrees left.")).toBeAttached();
  await expect(page.getByText("Above an unused landing pad")).toBeAttached();

  await placeLander(page, 0.01, -1, 12);
  await page.evaluate(() => {
    const model = window.phet["joist"].sim.screens[0]?.model as LunarLanderModel;
    model.timer.isPlayingProperty.value = true;
    model.step(0.04);
  });
  await expect(page.getByText(/Game over\. The lander crashed\. Tilted too far \(11\.5° or more\)\./)).toBeAttached();
  await expect(page.getByRole("button", { name: "Full Thrust", exact: true })).toHaveAttribute("aria-disabled", "true");
});
