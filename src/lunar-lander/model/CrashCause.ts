/**
 * CrashCause.ts
 *
 * Why a flight ended in a crash, so the view can explain it to the player.
 */
export const CrashCause = {
  BOULDER: "boulder",
  SPEED: "speed",
  TILT: "tilt",
  SPEED_AND_TILT: "speedAndTilt",
} as const;

export type CrashCause = (typeof CrashCause)[keyof typeof CrashCause];
