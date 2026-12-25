/**
 * LunarLanderScreen.ts
 *
 * The single screen: wires the model and view factories and passes screen-level
 * options (name, background color, tandem) to the parent Screen class.
 */
import type { TReadOnlyProperty } from "scenerystack/axon";
import { type EmptySelfOptions, optionize } from "scenerystack/phet-core";
import type { ScreenOptions } from "scenerystack/sim";
import { Screen } from "scenerystack/sim";
import type { Tandem } from "scenerystack/tandem";
import LunarLanderColors from "../LunarLanderColors.js";
import type { LunarLanderPreferencesModel } from "../preferences/LunarLanderPreferencesModel.js";
import { LunarLanderModel } from "./model/LunarLanderModel.js";
import { LunarLanderKeyboardHelpContent } from "./view/LunarLanderKeyboardHelpContent.js";
import { LunarLanderScreenView } from "./view/LunarLanderScreenView.js";

type LunarLanderScreenOptions = ScreenOptions & {
  tandem: Tandem;
  preferences: LunarLanderPreferencesModel;
  // Holds the flight while true, such as when a dialog covers the screen.
  isSuspendedProperty?: TReadOnlyProperty<boolean>;
};

export class LunarLanderScreen extends Screen<LunarLanderModel, LunarLanderScreenView> {
  public constructor(options: LunarLanderScreenOptions) {
    super(
      () => new LunarLanderModel(options.preferences, options.isSuspendedProperty),
      (model) => new LunarLanderScreenView(model, { tandem: options.tandem.createTandem("view") }),
      optionize<LunarLanderScreenOptions, EmptySelfOptions, ScreenOptions>()(
        {
          backgroundColorProperty: LunarLanderColors.spaceBackgroundColorProperty,
          // Adds the standard keyboard-help "?" button to the navigation bar.
          createKeyboardHelpNode: () => new LunarLanderKeyboardHelpContent(),
        },
        options,
      ),
    );
  }
}
