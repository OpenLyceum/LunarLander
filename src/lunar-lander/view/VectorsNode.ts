/**
 * VectorsNode.ts
 *
 * Velocity and acceleration arrows anchored at the lander's body center, each
 * labeled at its tip. They are drawn above the lander, in screen coordinates
 * outside the zooming world layer, so equal vectors have equal lengths at every
 * altitude. Toggled by the "Vectors" checkbox (model.showVectorsProperty).
 */
import { Multilink, type TReadOnlyProperty } from "scenerystack/axon";
import { Vector2, Vector2Property } from "scenerystack/dot";
import { Node, Text } from "scenerystack/scenery";
import { ArrowNode, BackgroundNode, PhetFont } from "scenerystack/scenery-phet";
import { StringManager } from "../../i18n/StringManager.js";
import LunarLanderColors from "../../LunarLanderColors.js";
import type { LunarLanderModel } from "../model/LunarLanderModel.js";

const ARROW_OPTIONS = {
  headWidth: 12,
  headHeight: 12,
  tailWidth: 4,
  // Shrink the head of a short arrow, so that small vectors still point clearly.
  isHeadDynamic: true,
  scaleTailToo: true,
  // An outline keeps the arrows readable over the craft and the terrain.
  stroke: LunarLanderColors.spaceBackgroundColorProperty,
  lineWidth: 1,
};

// Fixed on-screen scales converting model magnitudes to a readable arrow length.
const VELOCITY_VECTOR_SCALE = 12; // px per m/s
const ACCELERATION_VECTOR_SCALE = 25; // px per m/s²

// Offset (px) from the arrow tip to the label center, clear of the arrow head.
const LABEL_FORWARD_OFFSET = 6;
const LABEL_SIDE_OFFSET = 14;
const MIN_LABELED_LENGTH = 4; // px — shorter arrows get no label

/** An arrow with a symbol beside its tip. */
class LabeledArrow extends Node {
  private readonly arrow: ArrowNode;
  private readonly label: Node;

  public constructor(
    fill: typeof LunarLanderColors.velocityVectorColorProperty,
    symbolProperty: TReadOnlyProperty<string>,
  ) {
    super();
    this.arrow = new ArrowNode(0, 0, 0, 0, { ...ARROW_OPTIONS, fill });
    this.label = new BackgroundNode(
      new Text(symbolProperty, {
        font: new PhetFont({ size: 14, weight: "bold", style: "italic" }),
        fill: LunarLanderColors.foregroundColorProperty,
      }),
      { xMargin: 3, yMargin: 0, rectangleOptions: { fill: LunarLanderColors.overlayFillProperty, cornerRadius: 3 } },
    );
    this.children = [this.arrow, this.label];
  }

  /** `labelSide` is the side of the arrow for the label: 1 along displacement.perpendicular, -1 opposite. */
  public update(tail: Vector2, displacement: Vector2, labelSide: number): void {
    const tip = tail.plus(displacement);
    this.arrow.setTailAndTip(tail.x, tail.y, tip.x, tip.y);
    this.label.visible = displacement.magnitude >= MIN_LABELED_LENGTH;
    if (this.label.visible) {
      this.label.center = tip
        .plus(displacement.withMagnitude(LABEL_FORWARD_OFFSET))
        .plus(displacement.perpendicular.withMagnitude(labelSide * LABEL_SIDE_OFFSET));
    }
  }
}

export class VectorsNode extends Node {
  private readonly originProperty = new Vector2Property(new Vector2(0, 0));

  public constructor(model: LunarLanderModel) {
    super({ pickable: false, visibleProperty: model.showVectorsProperty });

    const strings = StringManager.getInstance().getVectorStrings();

    const accelerationArrow = new LabeledArrow(
      LunarLanderColors.accelerationVectorColorProperty,
      strings.accelerationSymbolStringProperty,
    );
    const velocityArrow = new LabeledArrow(
      LunarLanderColors.velocityVectorColorProperty,
      strings.velocitySymbolStringProperty,
    );
    this.children = [accelerationArrow, velocityArrow];

    Multilink.multilink(
      [this.originProperty, model.lander.accelerationProperty, model.lander.velocityProperty],
      (origin, acceleration, velocity) => {
        // Screen y points down, model y points up.
        const a = new Vector2(acceleration.x, -acceleration.y).timesScalar(ACCELERATION_VECTOR_SCALE);
        const v = new Vector2(velocity.x, -velocity.y).timesScalar(VELOCITY_VECTOR_SCALE);
        // Each label goes on the side facing away from the other arrow, so neither covers it.
        const velocitySide = a.perpendicular.dot(v) > 0 ? 1 : -1;
        accelerationArrow.update(origin, a, -velocitySide);
        velocityArrow.update(origin, v, velocitySide);
      },
    );
  }

  /** Move the arrows' common tail to the lander's body center, in this node's coordinates. */
  public setOrigin(origin: Vector2): void {
    this.originProperty.value = origin;
  }
}
