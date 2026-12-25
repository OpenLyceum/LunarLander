/**
 * main.ts
 *
 * Entry point for the simulation. Initializes SceneryStack, creates the
 * screens, and starts the main event loop.
 *
 * !! CRITICAL IMPORT ORDER !!
 * brand.js MUST be the first import. Each module imports the next, so the import nesting is
 *
 *   main → brand → splash → assert → init
 *
 * and therefore the actual EXECUTION order (deepest import runs first) is the reverse:
 *
 *   init → assert → splash → brand → main
 *
 * SceneryStack requires this exact load order. Never reorder these imports.
 */

// brand.js MUST be first; importing it runs the whole chain (init→assert→splash→brand) before main.
import "./brand.js";

import { BooleanProperty } from "scenerystack/axon";
import { onReadyToLaunch, PreferencesModel, Sim } from "scenerystack/sim";
import { Tandem } from "scenerystack/tandem";
import { StringManager } from "./i18n/StringManager.js";
import LunarLanderColors from "./LunarLanderColors.js";
import { LunarLanderScreen } from "./lunar-lander/LunarLanderScreen.js";
import { LunarLanderPreferencesModel } from "./preferences/LunarLanderPreferencesModel.js";
import { LunarLanderPreferencesNode } from "./preferences/LunarLanderPreferencesNode.js";

onReadyToLaunch(() => {
  const stringManager = StringManager.getInstance();

  // Simulation-specific preferences; initial values come from lunarLanderQueryParameters.
  const lunarLanderPreferences = new LunarLanderPreferencesModel(Tandem.ROOT.createTandem("preferences"));

  // True while a dialog or menu covers the sim; the flight is held until it closes.
  const isPopupShowingProperty = new BooleanProperty(false);

  const screens = [
    new LunarLanderScreen({
      preferences: lunarLanderPreferences,
      isSuspendedProperty: isPopupShowingProperty,
      // The screen name Property updates automatically when the locale changes
      name: stringManager.getScreenNames().lunarLanderStringProperty,
      tandem: Tandem.ROOT.createTandem("lunarLanderScreen"),
      backgroundColorProperty: LunarLanderColors.spaceBackgroundColorProperty,
    }),
  ];

  const sim = new Sim(stringManager.getTitleStringProperty(), screens, {
    preferencesModel: new PreferencesModel({
      visualOptions: {
        // Adds a "Projector Mode" toggle in Preferences → Visual
        supportsProjectorMode: true,
        // Adds the Preferences → Visual toggle for mouse/touch hover highlights.
        // Keyboard focus highlights are always on. See Baton ACCESSIBILITY.md → Feature flags.
        supportsInteractiveHighlights: true,
      },
      simulationOptions: {
        customPreferences: [
          {
            createContent: (tandem: Tandem) => new LunarLanderPreferencesNode(lunarLanderPreferences, tandem),
          },
        ],
      },
      localizationOptions: {
        // Adds a language picker in Preferences → Language
        supportsDynamicLocale: true,
      },
      audioOptions: {
        // Initializes tambo and the Audio preferences. Pair with supportsSound in src/init.ts.
        supportsSound: true,
      },
    }),

    // Optional: fill in credits shown in Help → About
    credits: {
      leadDesign: "Mike Dubson (original Flash simulation)",
      softwareDevelopment: "OpenLyceum (SceneryStack port)",
      thanks:
        "Inspired by the original Lunar Lander from PhET Interactive Simulations, University of Colorado Boulder. This is not an official PhET product.",
    },
  });

  // The top layer always holds the input barrier; any other child is an open popup.
  sim.topLayer.childrenChangedEmitter.addListener(() => {
    isPopupShowingProperty.value = sim.topLayer.children.length > 1;
  });

  sim.start();
});
