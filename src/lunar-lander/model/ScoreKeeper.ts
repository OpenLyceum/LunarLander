/**
 * ScoreKeeper.ts
 *
 * Tracks the player's score and landing tallies. Mirrors ScoreKeeper.as:
 *   - each zone scores at most once (the first time it is landed on)
 *   - a crash landing "uses up" the zone but earns no points
 *   - a soft landing in a fresh scored zone earns a bonus
 */
import { NumberProperty, Property } from "scenerystack/axon";
import LunarLanderConstants from "../../LunarLanderConstants.js";
import { CrashState } from "./CrashState.js";
import { UnscoredReason } from "./UnscoredReason.js";

export class ScoreKeeper {
  public readonly scoreProperty = new NumberProperty(0);
  public readonly nbrSoftLandingsProperty = new NumberProperty(0);
  public readonly nbrHardLandingsProperty = new NumberProperty(0);

  // Indices of the zones that have already been landed on.
  public readonly usedZonesProperty = new Property<ReadonlySet<number>>(new Set());

  /**
   * Record a landing in the given zone. zoneIndex 0 means "not on a scored pad".
   * Scoring happens only the first time a zone is touched and only for
   * non-crash landings (matching the original).
   *
   * Returns why a survivable landing earned no points, or null if it scored (or crashed).
   */
  public recordLanding(zoneIndex: number, crashState: CrashState): UnscoredReason | null {
    const survived = crashState !== CrashState.CRASH_LANDED;
    if (zoneIndex <= 0) {
      return survived ? UnscoredReason.OFF_PAD : null;
    }
    if (this.usedZonesProperty.value.has(zoneIndex)) {
      return survived ? UnscoredReason.USED_PAD : null;
    }
    this.usedZonesProperty.value = new Set([...this.usedZonesProperty.value, zoneIndex]);

    if (!survived) {
      return null;
    }

    const zoneScore = LunarLanderConstants.SPOT_SCORES[zoneIndex] ?? 0;
    this.scoreProperty.value += zoneScore;

    if (crashState === CrashState.SOFT_LANDED) {
      this.nbrSoftLandingsProperty.value += 1;
      this.scoreProperty.value += LunarLanderConstants.SOFT_LANDING_BONUS;
    } else if (crashState === CrashState.HARD_LANDED) {
      this.nbrHardLandingsProperty.value += 1;
    }
    return null;
  }

  public reset(): void {
    this.scoreProperty.reset();
    this.nbrSoftLandingsProperty.reset();
    this.nbrHardLandingsProperty.reset();
    this.usedZonesProperty.reset();
  }
}
