/**
 * LunarLanderScreenSummaryContent.ts
 *
 * The accessible screen summary read by screen readers (SceneryStack's
 * Interactive Description). It describes the play area, the controls, an
 * interaction hint, and — most importantly — a live "current details" paragraph
 * that reflects the lander's state (altitude, position, velocity, tilt, thrust,
 * fuel, score, nearest unused pad, or how the game ended) so a screen-reader user
 * can re-read the situation at any time. Live
 * one-shot events (landings, crashes, low fuel) are announced separately via
 * accessible responses from LunarLanderScreenView.
 */

import { DerivedProperty } from "scenerystack/axon";
import { roundSymmetric, toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { ScreenSummaryContent } from "scenerystack/sim";
import { StringManager } from "../../i18n/StringManager.js";
import LunarLanderConstants from "../../LunarLanderConstants.js";
import { CrashCause } from "../model/CrashCause.js";
import { CrashState } from "../model/CrashState.js";
import type { LunarLanderModel } from "../model/LunarLanderModel.js";
import { createLandingReasonProperty, getTiltText } from "./LandingOutcomeText.js";

export class LunarLanderScreenSummaryContent extends ScreenSummaryContent {
  public constructor(model: LunarLanderModel) {
    const a11y = StringManager.getInstance().getLunarLanderA11yStrings();
    const summary = a11y.screenSummary;
    const details = a11y.currentDetails;

    const pads = a11y.nearestPad;
    const landingReasonProperty = createLandingReasonProperty(model);

    // Direction and distance to the closest pad that can still score.
    const getPadText = (): string => {
      const pad = model.terrain.nearestPad(model.rangeProperty.value, model.scoreKeeper.usedZonesProperty.value);
      if (!pad) {
        return pads.noneStringProperty.value;
      }
      const pattern =
        pad.offset === 0
          ? pads.belowStringProperty.value
          : pad.offset < 0
            ? pads.leftStringProperty.value
            : pads.rightStringProperty.value;
      return StringUtils.fillIn(pattern, {
        distance: Math.ceil(Math.abs(pad.offset)),
        points: LunarLanderConstants.SPOT_SCORES[pad.zoneIndex] ?? 0,
      });
    };

    const getPattern = (): string => {
      if (model.crashStateProperty.value === CrashState.IN_FLIGHT) {
        return details.inFlightStringProperty.value;
      }
      if (model.crashCauseProperty.value === CrashCause.BOULDER) {
        return details.hitBoulderStringProperty.value;
      }
      if (model.crashStateProperty.value === CrashState.CRASH_LANDED) {
        return details.crashedStringProperty.value;
      }
      return model.isGameOverProperty.value
        ? details.landedWithoutFuelStringProperty.value
        : details.landedStringProperty.value;
    };

    // Live snapshot of the lander state. Numbers are rounded so the text only
    // changes when a meaningful (readable) value changes rather than every frame.
    const currentDetailsProperty = DerivedProperty.deriveAny(
      [
        model.hasStartedProperty,
        model.crashStateProperty,
        model.isGameOverProperty,
        model.altitudeProperty,
        model.rangeProperty,
        model.vXProperty,
        model.vYProperty,
        model.lander.angleProperty,
        model.lander.thrustProperty,
        model.lander.remainingFuelProperty,
        model.scoreKeeper.scoreProperty,
        model.scoreKeeper.usedZonesProperty,
        landingReasonProperty,
        ...Object.values(details),
        ...Object.values(pads),
        ...Object.values(a11y.tilt),
      ],
      () =>
        model.hasStartedProperty.value
          ? StringUtils.fillIn(getPattern(), {
              altitude: roundSymmetric(model.altitudeProperty.value),
              range: roundSymmetric(model.rangeProperty.value),
              vx: toFixed(model.vXProperty.value, 1),
              vy: toFixed(model.vYProperty.value, 1),
              tilt: getTiltText(model),
              thrust: roundSymmetric(model.lander.thrustProperty.value),
              fuel: roundSymmetric(model.lander.remainingFuelProperty.value),
              score: model.scoreKeeper.scoreProperty.value,
              pad: getPadText(),
              reason: landingReasonProperty.value,
            })
          : details.beforeStartStringProperty.value,
    );

    super({
      playAreaContent: summary.playAreaStringProperty,
      controlAreaContent: summary.controlAreaStringProperty,
      currentDetailsContent: currentDetailsProperty,
      interactionHintContent: summary.interactionHintStringProperty,
    });
  }
}
