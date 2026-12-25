/**
 * LunarLanderScreenView.ts
 *
 * Top-level view: builds the (uniform-scale, inverted-Y) model-view transform,
 * assembles the scene (starfield, terrain, lander, vectors), the instrument
 * panel, score, on-screen throttle controls, and the global keyboard controls.
 * Overlays and sound are layered on in later steps.
 */
import { DerivedProperty } from "scenerystack/axon";
import { Bounds2, Matrix3, toFixed, Vector2 } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";
import { type EmptySelfOptions, optionize } from "scenerystack/phet-core";
import { ModelViewTransform2, StringUtils } from "scenerystack/phetcommon";
import { HBox, HotkeyData, KeyboardListener, Node } from "scenerystack/scenery";
import { PlayPauseButton, ResetAllButton } from "scenerystack/scenery-phet";
import { ScreenView, type ScreenViewOptions } from "scenerystack/sim";
import type { Tandem } from "scenerystack/tandem";
import { Utterance } from "scenerystack/utterance-queue";
import { FLAT_RESET_ALL_BUTTON_OPTIONS } from "../../common/LunarLanderButtonOptions.js";
import { StringManager } from "../../i18n/StringManager.js";
import LunarLanderConstants from "../../LunarLanderConstants.js";
import { CrashCause } from "../model/CrashCause.js";
import { CrashState } from "../model/CrashState.js";
import type { LunarLanderModel } from "../model/LunarLanderModel.js";
import { ControlPanel } from "./ControlPanel.js";
import { ExplosionNode } from "./ExplosionNode.js";
import { LanderNode } from "./LanderNode.js";
import { createLandingReasonProperty, getTiltText } from "./LandingOutcomeText.js";
import { fullThrustHotkeyData, LunarLanderKey, thrustHotkeyData, tiltHotkeyData } from "./LunarLanderHotkeyData.js";
import { LunarLanderScreenSummaryContent } from "./LunarLanderScreenSummaryContent.js";
import { LunarLanderSoundView } from "./LunarLanderSoundView.js";
import { MessageNode } from "./MessageNode.js";
import { ScoreReadoutNode } from "./ScoreReadoutNode.js";
import { StarfieldNode } from "./StarfieldNode.js";
import { StartOverlayNode } from "./StartOverlayNode.js";
import { TerrainNode } from "./TerrainNode.js";
import { ThrottleControlNode } from "./ThrottleControlNode.js";
import { VectorsNode } from "./VectorsNode.js";

type LunarLanderScreenViewOptions = ScreenViewOptions & { tandem: Tandem };

const {
  SCREEN_VIEW_MARGIN,
  CONTROL_PANEL_WIDTH,
  MODEL_MIN_Y,
  MODEL_MAX_ALTITUDE,
  ZOOM_START_ALTITUDE,
  ZOOM_MAX,
  ZOOM_OUT_TOP_FRACTION,
  ZOOM_OUT_MIN,
  CAMERA_DEAD_ZONE_FRACTION,
} = LunarLanderConstants;

export class LunarLanderScreenView extends ScreenView {
  protected readonly modelViewTransform: ModelViewTransform2;
  protected readonly playAreaViewBounds: Bounds2;
  protected readonly model: LunarLanderModel;
  // Holds the world-space scene (terrain, lander, explosion); its matrix
  // is the camera that zooms toward the landing site as the lander descends.
  private readonly worldNode: Node;
  private readonly terrainNode: TerrainNode;
  private readonly vectorsNode: VectorsNode;
  private readonly landerNode: LanderNode;
  private readonly explosionNode: ExplosionNode;
  private readonly soundView: LunarLanderSoundView;
  // Model x the camera is centred on; only moves when the lander leaves the
  // central dead-zone, so the view holds still while the lander roams the middle.
  private cameraFocusX: number;

  public constructor(model: LunarLanderModel, providedOptions: LunarLanderScreenViewOptions) {
    // Provide the accessible screen summary (Interactive Description) read by screen readers.
    const options = optionize<LunarLanderScreenViewOptions, EmptySelfOptions, ScreenViewOptions>()(
      {
        screenSummaryContent: new LunarLanderScreenSummaryContent(model),
      },
      providedOptions,
    );
    super(options);
    this.model = model;

    const layoutBounds = this.layoutBounds;
    const margin = SCREEN_VIEW_MARGIN;

    // Play area: everything left of the right-hand control column.
    const playLeft = margin;
    const playTop = margin;
    const playRight = layoutBounds.maxX - CONTROL_PANEL_WIDTH - 2 * margin;
    const playBottom = layoutBounds.maxY - margin;
    const playW = playRight - playLeft;
    const playH = playBottom - playTop;

    // Uniform-scale inverted-Y mapping. The play area is filled edge-to-edge; the
    // base (unzoomed) view shows the full altitude band [MODEL_MIN_Y, MAX_ALTITUDE]
    // vertically, and horizontally a window of the (much wider than one screen)
    // moon, sized from the play-area aspect so the scale stays uniform. The camera
    // then pans this window to follow the lander left/right and zooms it toward the
    // landing site as it descends.
    this.playAreaViewBounds = new Bounds2(playLeft, playTop, playRight, playBottom);
    const modelViewHeight = MODEL_MAX_ALTITUDE - MODEL_MIN_Y;
    const modelViewWidth = modelViewHeight * (playW / playH);
    const terrainCenterX = (model.terrain.minX + model.terrain.maxX) / 2;
    const modelBounds = new Bounds2(
      terrainCenterX - modelViewWidth / 2,
      MODEL_MIN_Y,
      terrainCenterX + modelViewWidth / 2,
      MODEL_MAX_ALTITUDE,
    );
    this.modelViewTransform = ModelViewTransform2.createRectangleInvertedYMapping(modelBounds, this.playAreaViewBounds);

    const starfield = new StarfieldNode(layoutBounds);
    this.terrainNode = new TerrainNode(model.terrain, this.modelViewTransform, model.scoreKeeper.usedZonesProperty);
    this.vectorsNode = new VectorsNode(model);
    this.landerNode = new LanderNode(model, this.modelViewTransform);
    this.explosionNode = new ExplosionNode(model, this.modelViewTransform);

    // World layer carries everything anchored to model space; the camera matrix
    // applied to it zooms in on the landing site. The camera node clips to the
    // play area so the zoomed world never spills under the panels or off the top.
    // The vectors sit above the world layer, unzoomed, so their scale stays fixed.
    this.worldNode = new Node({ children: [this.terrainNode, this.landerNode, this.explosionNode] });
    const cameraNode = new Node({
      children: [this.worldNode, this.vectorsNode],
      clipArea: Shape.bounds(this.playAreaViewBounds),
    });
    // Start centred on the lander; the dead-zone tracking takes over from there.
    this.cameraFocusX = model.lander.displayPositionProperty.value.x;
    model.lander.displayPositionProperty.link(() => this.updateCamera());

    const messageNode = new MessageNode(
      model,
      new Vector2(this.playAreaViewBounds.centerX, this.playAreaViewBounds.minY + this.playAreaViewBounds.height * 0.3),
    );

    const controlPanel = new ControlPanel(model);
    controlPanel.right = layoutBounds.maxX - margin;
    controlPanel.top = margin;

    const scoreReadout = new ScoreReadoutNode(model);
    scoreReadout.left = layoutBounds.minX + margin;
    scoreReadout.top = layoutBounds.minY + margin;

    const throttleControl = new ThrottleControlNode(model);
    throttleControl.left = layoutBounds.minX + margin;
    throttleControl.bottom = layoutBounds.maxY - margin;

    const a11y = StringManager.getInstance().getLunarLanderA11yStrings();
    const resetAllButton = new ResetAllButton({
      ...FLAT_RESET_ALL_BUTTON_OPTIONS,
      listener: () => {
        this.interruptSubtreeInput();
        model.reset();
        this.reset();
      },
      tandem: providedOptions.tandem.createTandem("resetAllButton"),
      accessibleName: a11y.resetAllStringProperty,
    });

    // Play/Pause drives the model directly; only meaningful while a game is under way.
    const playPauseButton = new PlayPauseButton(model.timer.isPlayingProperty, {
      radius: 23,
      enabledProperty: new DerivedProperty(
        [model.hasStartedProperty, model.isGameOverProperty],
        (hasStarted, isGameOver) => hasStarted && !isGameOver,
      ),
      tandem: providedOptions.tandem.createTandem("playPauseButton"),
      startPlayingAccessibleName: a11y.playPauseStartStringProperty,
      endPlayingAccessibleName: a11y.playPauseEndStringProperty,
    });

    const bottomControls = new HBox({
      spacing: 10,
      align: "center",
      children: [playPauseButton, resetAllButton],
      right: layoutBounds.maxX - margin,
      bottom: layoutBounds.maxY - margin,
    });

    const startOverlay = new StartOverlayNode(model, this.playAreaViewBounds, (startedFromFocus) => {
      model.startGame();
      // Leave the focus alone after a mouse or touch start, so no highlight appears.
      if (startedFromFocus) {
        throttleControl.focusFlightControls();
      }
    });

    this.soundView = new LunarLanderSoundView(model);

    this.children = [
      starfield,
      cameraNode,
      messageNode,
      controlPanel,
      scoreReadout,
      throttleControl,
      bottomControls,
      startOverlay,
    ];

    // Nest the interactive nodes under the ScreenView's "Control Area" landmark
    // so the PDOM gets a sensible heading hierarchy (the Flight Controls heading
    // sits below the Control Area heading) instead of a flat list of <h1>s. The
    // Start button comes first since it's the entry point before play begins.
    this.pdomControlAreaNode.pdomOrder = [startOverlay, throttleControl, controlPanel, bottomControls];

    this.addKeyboardControls(model);
    this.addAccessibleAlerts(model);
  }

  /**
   * Announce one-shot state changes to screen readers via accessible responses
   * (aria-live). These complement the live "current details" in the screen
   * summary by speaking up the moment something important happens.
   *
   * All links are lazy and only fire on transitions that occur during play, so
   * they stay silent during a reset (which moves the same Properties backwards).
   */
  private addAccessibleAlerts(model: LunarLanderModel): void {
    const strings = StringManager.getInstance();
    const alerts = strings.getLunarLanderA11yStrings().alerts;
    const gameOverStringProperty = strings.getMessageStrings().gameOverStringProperty;
    const landingReasonProperty = createLandingReasonProperty(model);

    // Game start (Start button or first liftoff).
    model.hasStartedProperty.lazyLink((started) => {
      if (started) {
        this.addAccessibleResponse(alerts.startedStringProperty.value);
      }
    });

    // Landing outcome. crashState only advances out of IN_FLIGHT during play; a
    // reset moves it back to IN_FLIGHT, which we deliberately ignore.
    model.crashStateProperty.lazyLink((crashState) => {
      if (crashState === CrashState.IN_FLIGHT) {
        return;
      }
      if (model.crashCauseProperty.value === CrashCause.BOULDER) {
        this.addAccessibleResponse(`${alerts.hitBoulderStringProperty.value} ${gameOverStringProperty.value}`);
        return;
      }
      const pattern =
        crashState === CrashState.SOFT_LANDED
          ? alerts.softLandingStringProperty.value
          : crashState === CrashState.HARD_LANDED
            ? alerts.hardLandingStringProperty.value
            : alerts.crashStringProperty.value;
      const outcome = StringUtils.fillIn(pattern, {
        speed: toFixed(model.landingSpeedProperty.value, 1),
        score: model.scoreKeeper.scoreProperty.value,
      });
      const gameOver = model.isGameOverProperty.value ? gameOverStringProperty.value : "";
      this.addAccessibleResponse(
        [outcome, landingReasonProperty.value, gameOver].filter((sentence) => sentence.length > 0).join(" "),
      );
    });

    // Reusing one Utterance means that only the final tilt is read while a control is held.
    const tiltUtterance = new Utterance();
    model.tiltEmitter.addListener(() => {
      if (model.crashStateProperty.value === CrashState.IN_FLIGHT) {
        tiltUtterance.alert = getTiltText(model);
        this.addAccessibleResponse(tiltUtterance);
      }
    });

    // Only engine consumption emits out-of-fuel; crash damage stays silent.
    model.lowFuelProperty.lazyLink((low) => {
      if (low && model.lander.remainingFuelProperty.value > 0) {
        this.addAccessibleResponse(alerts.lowFuelStringProperty.value);
      }
    });
    model.outOfFuelEmitter.addListener(() => {
      const outOfFuel = alerts.outOfFuelStringProperty.value;
      this.addAccessibleResponse(
        model.isGameOverProperty.value ? `${outOfFuel} ${gameOverStringProperty.value}` : outOfFuel,
      );
    });
  }

  private addKeyboardControls(model: LunarLanderModel): void {
    KeyboardListener.createGlobal(this, {
      keyStringProperties: HotkeyData.combineKeyStringProperties([thrustHotkeyData, tiltHotkeyData]),
      fireOnHold: true,
      fire: (_event, keysPressed) => {
        switch (keysPressed) {
          case LunarLanderKey.increaseThrust:
            model.increaseThrust();
            break;
          case LunarLanderKey.decreaseThrust:
            model.decreaseThrust();
            break;
          case LunarLanderKey.tiltLeft:
            model.tiltLeft();
            break;
          case LunarLanderKey.tiltRight:
            model.tiltRight();
            break;
          default:
            break;
        }
      },
    });
    KeyboardListener.createGlobal(this, {
      keyStringProperties: HotkeyData.combineKeyStringProperties([fullThrustHotkeyData]),
      // Space remains a single toggle even when held. A focused button or checkbox
      // already activates on Space, so let its own listener handle that activation.
      fire: (event) => {
        const target = event?.target;
        if (!(target instanceof HTMLButtonElement || target instanceof HTMLInputElement)) {
          model.toggleFullThrust();
        }
      },
    });
  }

  /**
   * Reposition the camera (the worldNode matrix) so the view tracks the lander.
   *
   * Vertically it zooms toward the spot directly beneath the lander as its
   * clearance drops — wide while high, closing in on the landing site near
   * touchdown, like the Flash original — and zooms back out when the lander
   * climbs past the top of the world, so it never disappears off the top edge.
   *
   * Horizontally it pans to follow the lander, but with a central dead-zone: the
   * lander roams a band around the screen centre freely, and only once it strays
   * past the band edge does the view pan to hold it there (the same idea as the
   * zoom, but a translation rather than a scale). Panning is clamped so the
   * wider-than-one-screen moon always fills the play area — the view never slides
   * past its edges.
   *
   * The vertical part scales by z about the focal point f (the surface point
   * under the lander, in base-view pixels), then pans when minimum zoom is reached.
   * z > 1 zooms in (descent), z = 1 is the base view, z < 1 zooms out (ascent).
   * Horizontally the same scale z applies (so zooming out reveals more terrain
   * sideways too); the x-translation c centres the lander's column on-screen.
   */
  private updateCamera(): void {
    const position = this.model.lander.displayPositionProperty.value;
    const surfaceY = this.model.terrain.surfaceY(position.x);
    const altitude = Math.max(0, position.y - surfaceY);

    const f = this.modelViewTransform.modelToViewPosition(new Vector2(position.x, surfaceY));

    // Descent: smoothstep the zoom from 1 (at/above ZOOM_START_ALTITUDE) to ZOOM_MAX (touchdown).
    const t = Math.max(0, Math.min(1, (ZOOM_START_ALTITUDE - altitude) / ZOOM_START_ALTITUDE));
    const eased = t * t * (3 - 2 * t);
    const zIn = 1 + eased * (ZOOM_MAX - 1);

    // Ascent: once the lander would rise above a band near the top edge, zoom out
    // just enough (z < 1) to keep it pinned to that band, anchored on the surface
    // point below it. screen.y = f.y + z·(v.y − f.y); solve for screen.y = targetY.
    const v = this.modelViewTransform.modelToViewPosition(position);
    const targetY = this.playAreaViewBounds.minY + ZOOM_OUT_TOP_FRACTION * this.playAreaViewBounds.height;
    let zOut = 1;
    if (v.y < targetY) {
      zOut = Math.max(ZOOM_OUT_MIN, Math.min(1, (targetY - f.y) / (v.y - f.y)));
    }

    // The two regimes are mutually exclusive (one factor is always 1), so the
    // product is a single scale by either the zoom-in or zoom-out factor.
    const z = zIn * zOut;

    // Horizontal follow with a central dead-zone. The camera tracks a focus model
    // x; the lander's on-screen offset from that focus is z·pxPerMeter·(x − focus).
    // While that stays within the half-band the focus holds; past it the focus
    // advances just enough to pin the lander to the band edge. Tracking the focus
    // in model space means pure vertical motion (zoom) induces no horizontal drift.
    const centerX = this.playAreaViewBounds.centerX;
    const pxPerMeter = this.modelViewTransform.modelToViewDeltaX(1);
    const halfBand = (CAMERA_DEAD_ZONE_FRACTION * this.playAreaViewBounds.width) / 2;
    const offset = z * pxPerMeter * (position.x - this.cameraFocusX);
    if (offset > halfBand) {
      this.cameraFocusX = position.x - halfBand / (z * pxPerMeter);
    } else if (offset < -halfBand) {
      this.cameraFocusX = position.x + halfBand / (z * pxPerMeter);
    }

    // Pan so the focus maps to the play-area centre: with screen.x = z·vx + c and
    // the focus at base-view x vF, c = centerX − z·vF. Clamp c so the terrain's
    // edges never pull inside the play area: z·leftEdge + c ≤ minX, z·rightEdge + c ≥ maxX.
    const leftEdge = this.modelViewTransform.modelToViewX(this.model.terrain.minX);
    const rightEdge = this.modelViewTransform.modelToViewX(this.model.terrain.maxX);
    const cMin = this.playAreaViewBounds.maxX - z * rightEdge;
    const cMax = this.playAreaViewBounds.minX - z * leftEdge;
    const cFocused = centerX - z * this.modelViewTransform.modelToViewX(this.cameraFocusX);
    const c = cMin <= cMax ? Math.max(cMin, Math.min(cMax, cFocused)) : centerX - (z * (leftEdge + rightEdge)) / 2; // terrain narrower than view: centre it

    // Re-sync the focus to what's actually shown (after clamping), so the dead-zone
    // is always measured from the true on-screen centre even against the edges.
    this.cameraFocusX = this.modelViewTransform.viewToModelX((centerX - c) / z);

    // Above the zoom-out limit, pan vertically to keep the lander in the top
    // band instead of letting it leave the clipped play area. Below that limit,
    // preserve the surface-anchored camera used for descent and touchdown.
    const verticalTranslation = Math.max(f.y * (1 - z), targetY - z * v.y);
    this.worldNode.matrix = Matrix3.rowMajor(z, 0, c, 0, z, verticalTranslation, 0, 0, 1);

    // Keep the badges and arrows a constant size on screen.
    this.terrainNode.setBadgeScale(1 / z);
    const bodyCenter = this.modelViewTransform.modelToViewPosition(
      position.plusXY(0, LunarLanderConstants.LANDER_BODY_HEIGHT),
    );
    this.vectorsNode.setOrigin(this.worldNode.matrix.timesVector2(bodyCenter));
  }

  public reset(): void {
    this.landerNode.reset();
    this.explosionNode.reset();
    // Recentre the camera on the (reset) lander rather than leaving it wherever
    // the player last panned to.
    this.cameraFocusX = this.model.lander.displayPositionProperty.value.x;
    this.updateCamera();
  }

  public override step(dt: number): void {
    this.landerNode.step(dt);
    this.explosionNode.step(dt);
    this.soundView.step(dt);
  }
}
