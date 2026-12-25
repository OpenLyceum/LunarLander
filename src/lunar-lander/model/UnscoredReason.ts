/**
 * UnscoredReason.ts
 *
 * Why a survivable landing earned no points.
 */
export const UnscoredReason = {
  OFF_PAD: "offPad",
  USED_PAD: "usedPad",
} as const;

export type UnscoredReason = (typeof UnscoredReason)[keyof typeof UnscoredReason];
