/**
 * MessageNode.ts
 *
 * A transient banner shown after the lander touches down: the landing result
 * (soft / hard / crash / boulder), the reason for a crash or a missing score, the
 * touchdown speed, and a restart prompt once the game is over. Derived entirely
 * from model state, so it updates with the crash state and the locale.
 */
import { DerivedProperty } from "scenerystack/axon";
import type { Vector2 } from "scenerystack/dot";
import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { Node, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { Panel } from "scenerystack/sun";
import { StringManager } from "../../i18n/StringManager.js";
import LunarLanderColors from "../../LunarLanderColors.js";
import LunarLanderConstants from "../../LunarLanderConstants.js";
import { CrashCause } from "../model/CrashCause.js";
import { CrashState } from "../model/CrashState.js";
import type { LunarLanderModel } from "../model/LunarLanderModel.js";
import { createLandingReasonProperty } from "./LandingOutcomeText.js";

const { FATAL_SPEED } = LunarLanderConstants;
const TEXT_MAX_WIDTH = 560;

export class MessageNode extends Node {
  public constructor(model: LunarLanderModel, center: Vector2) {
    const visibleProperty = new DerivedProperty([model.crashStateProperty], (state) => state !== CrashState.IN_FLIGHT);
    super({ visibleProperty, pickable: false });

    const m = StringManager.getInstance().getMessageStrings();

    const resultProperty = new DerivedProperty(
      [
        model.crashStateProperty,
        model.crashCauseProperty,
        model.landingSpeedProperty,
        m.softLandingStringProperty,
        m.hardLandingStringProperty,
        m.crash1StringProperty,
        m.crash2StringProperty,
        m.hitBoulderStringProperty,
      ],
      (state, crashCause, speed, soft, hard, crash1, crash2, boulder) => {
        if (crashCause === CrashCause.BOULDER) {
          return boulder;
        }
        if (state === CrashState.SOFT_LANDED) {
          return soft;
        }
        if (state === CrashState.HARD_LANDED) {
          return hard;
        }
        if (state === CrashState.CRASH_LANDED) {
          return speed > FATAL_SPEED ? crash2 : crash1;
        }
        return "";
      },
    );

    const speedProperty = new DerivedProperty(
      [m.landingSpeedPatternStringProperty, model.landingSpeedProperty],
      (pattern, speed) => StringUtils.fillIn(pattern, { speed: toFixed(speed, 2) }),
    );

    const reasonProperty = createLandingReasonProperty(model);
    const outOfFuelVisibleProperty = new DerivedProperty(
      [model.isGameOverProperty, model.crashStateProperty],
      (isGameOver, state) => isGameOver && state !== CrashState.CRASH_LANDED,
    );
    const detailOptions = {
      font: new PhetFont(14),
      fill: LunarLanderColors.foregroundColorProperty,
      maxWidth: TEXT_MAX_WIDTH,
    };

    const content = new VBox({
      align: "center",
      spacing: 4,
      children: [
        new Text(resultProperty, {
          font: new PhetFont({ size: 18, weight: "bold" }),
          fill: LunarLanderColors.foregroundColorProperty,
          maxWidth: TEXT_MAX_WIDTH,
        }),
        new Text(reasonProperty, {
          ...detailOptions,
          visibleProperty: new DerivedProperty([reasonProperty], (reason) => reason.length > 0),
        }),
        new Text(speedProperty, detailOptions),
        new Text(m.outOfFuelStringProperty, { ...detailOptions, visibleProperty: outOfFuelVisibleProperty }),
        new Text(m.gameOverStringProperty, {
          ...detailOptions,
          font: new PhetFont({ size: 16, weight: "bold" }),
          visibleProperty: model.isGameOverProperty,
        }),
      ],
    });

    const panel = new Panel(content, {
      fill: LunarLanderColors.overlayFillProperty,
      stroke: LunarLanderColors.panelStrokeProperty,
      cornerRadius: 6,
      xMargin: 16,
      yMargin: 10,
    });
    this.addChild(panel);

    // Re-center whenever the content changes (and on locale change).
    panel.localBoundsProperty.link(() => {
      panel.center = center;
    });
  }
}
