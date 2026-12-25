/**
 * LandingOutcomeText.ts
 *
 * Localized explanations of the latest landing, shared by the on-screen message,
 * the screen summary and the accessible alerts so that they always agree.
 */
import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { toDegrees, toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { StringManager } from "../../i18n/StringManager.js";
import LunarLanderConstants from "../../LunarLanderConstants.js";
import { CrashCause } from "../model/CrashCause.js";
import type { LunarLanderModel } from "../model/LunarLanderModel.js";
import { UnscoredReason } from "../model/UnscoredReason.js";

const MAX_TILT_TEXT = toFixed(toDegrees(LunarLanderConstants.LEVEL_ANGLE_TOLERANCE), 1);

/**
 * Why the lander crashed on touchdown, or why a survivable landing earned no points.
 * Empty when there is nothing to explain (a boulder crash has its own message).
 */
export function createLandingReasonProperty(model: LunarLanderModel): TReadOnlyProperty<string> {
  const messages = StringManager.getInstance().getMessageStrings();
  return new DerivedProperty(
    [
      model.crashCauseProperty,
      model.unscoredReasonProperty,
      messages.tooFastStringProperty,
      messages.tooTiltedPatternStringProperty,
      messages.tooFastAndTiltedPatternStringProperty,
      messages.offPadStringProperty,
      messages.usedPadStringProperty,
    ],
    (cause, unscoredReason, tooFast, tooTilted, tooFastAndTilted, offPad, usedPad) => {
      switch (cause) {
        case CrashCause.SPEED:
          return tooFast;
        case CrashCause.TILT:
          return StringUtils.fillIn(tooTilted, { maxTilt: MAX_TILT_TEXT });
        case CrashCause.SPEED_AND_TILT:
          return StringUtils.fillIn(tooFastAndTilted, { maxTilt: MAX_TILT_TEXT });
        case CrashCause.BOULDER:
          return "";
        default:
          break;
      }
      if (unscoredReason === null) {
        return "";
      }
      return unscoredReason === UnscoredReason.USED_PAD ? usedPad : offPad;
    },
  );
}

/** The lander's tilt in words, such as "Tilted 9 degrees left." */
export function getTiltText(model: LunarLanderModel): string {
  const tilt = StringManager.getInstance().getLunarLanderA11yStrings().tilt;
  const degrees = toDegrees(model.lander.orientation);
  const angle = toFixed(Math.abs(degrees), 0);
  if (angle === "0") {
    return tilt.uprightStringProperty.value;
  }
  const pattern = degrees < 0 ? tilt.leftStringProperty.value : tilt.rightStringProperty.value;
  return StringUtils.fillIn(pattern, { angle });
}
