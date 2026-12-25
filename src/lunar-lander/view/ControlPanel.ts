/**
 * ControlPanel.ts
 *
 * The right-hand instrument panel: an attitude indicator, the numeric readouts,
 * the fuel gauge, and the Vectors checkbox with a legend for the arrows. Sound is
 * controlled by the navigation-bar speaker, so it is not duplicated here.
 */
import type { TReadOnlyProperty } from "scenerystack/axon";
import { HBox, type Node, Text, VBox } from "scenerystack/scenery";
import { ArrowNode, PhetFont } from "scenerystack/scenery-phet";
import { Checkbox, Panel } from "scenerystack/sun";
import { StringManager } from "../../i18n/StringManager.js";
import LunarLanderColors from "../../LunarLanderColors.js";
import type { LunarLanderModel } from "../model/LunarLanderModel.js";
import { AttitudeIndicatorNode } from "./AttitudeIndicatorNode.js";
import { FuelGaugeNode } from "./FuelGaugeNode.js";
import { ReadoutsNode } from "./ReadoutsNode.js";

const LABEL_FONT = new PhetFont(14);
const LEGEND_FONT = new PhetFont(12);
const LABEL_MAX_WIDTH = 150;

/** A sample arrow with its symbol and meaning, such as "v: velocity". */
function createLegendRow(
  labelProperty: TReadOnlyProperty<string>,
  fill: typeof LunarLanderColors.velocityVectorColorProperty,
): Node {
  return new HBox({
    spacing: 6,
    children: [
      new ArrowNode(0, 0, 24, 0, { headWidth: 10, headHeight: 10, tailWidth: 4, stroke: null, fill }),
      new Text(labelProperty, {
        font: LEGEND_FONT,
        fill: LunarLanderColors.foregroundColorProperty,
        maxWidth: LABEL_MAX_WIDTH,
      }),
    ],
  });
}

export class ControlPanel extends Panel {
  public constructor(model: LunarLanderModel) {
    const controls = StringManager.getInstance().getControlStrings();
    const a11y = StringManager.getInstance().getLunarLanderA11yStrings();

    const vectors = StringManager.getInstance().getVectorStrings();

    const vectorsCheckbox = new Checkbox(
      model.showVectorsProperty,
      new Text(controls.vectorsStringProperty, {
        font: LABEL_FONT,
        fill: LunarLanderColors.foregroundColorProperty,
        maxWidth: LABEL_MAX_WIDTH,
      }),
      {
        boxWidth: 20,
        checkboxColor: LunarLanderColors.foregroundColorProperty,
        checkboxColorBackground: LunarLanderColors.readoutBackgroundColorProperty,
        accessibleName: controls.vectorsStringProperty,
        accessibleHelpText: a11y.vectorsHelpTextStringProperty,
      },
    );
    vectorsCheckbox.touchArea = vectorsCheckbox.localBounds.dilated(8);

    const vectorsGroup = new VBox({
      align: "left",
      spacing: 6,
      children: [
        vectorsCheckbox,
        createLegendRow(vectors.velocityLegendStringProperty, LunarLanderColors.velocityVectorColorProperty),
        createLegendRow(vectors.accelerationLegendStringProperty, LunarLanderColors.accelerationVectorColorProperty),
      ],
    });

    const content = new VBox({
      align: "center",
      spacing: 12,
      children: [
        new AttitudeIndicatorNode(model.lander.angleProperty),
        new ReadoutsNode(model),
        new FuelGaugeNode(model),
        vectorsGroup,
      ],
    });

    super(content, {
      fill: LunarLanderColors.panelFillProperty,
      stroke: LunarLanderColors.panelStrokeProperty,
      cornerRadius: 6,
      xMargin: 12,
      yMargin: 10,
      align: "center",
    });
  }
}
