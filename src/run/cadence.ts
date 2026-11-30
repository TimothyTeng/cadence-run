/**
 * Core pace ↔ cadence math. Pure functions only (unit-tested).
 *
 *   cadence (steps/min) = stepsPerKm ÷ (paceSec / 60)
 *
 * One step per beat means you cover 1 km in exactly the target time.
 */

export const MIN_PACE_SEC = 150; // 2:30 /km
export const MAX_PACE_SEC = 600; // 10:00 /km
export const PACE_STEP_SEC = 5;

/** Steps per minute needed to hold `paceSec` (seconds per km) with your stride. */
export function cadenceFor(stepsPerKm: number, paceSec: number): number {
  if (paceSec <= 0) return 0;
  return stepsPerKm / (paceSec / 60);
}

/** Inverse: the pace you run at when stepping at `cadence` with your stride. */
export function paceForCadence(stepsPerKm: number, cadence: number): number {
  if (cadence <= 0) return 0;
  return (stepsPerKm / cadence) * 60;
}

export function clampPace(paceSec: number): number {
  return Math.min(MAX_PACE_SEC, Math.max(MIN_PACE_SEC, Math.round(paceSec)));
}

/** "5:30" from 330. */
export function formatPace(paceSec: number | null | undefined): string {
  if (paceSec == null || !isFinite(paceSec) || paceSec <= 0) return '–:––';
  const s = Math.round(paceSec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "41:02" or "1:02:05". */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** "4.42" km from metres. */
export function formatKm(meters: number, digits = 2): string {
  return (meters / 1000).toFixed(digits);
}

/** Pace (sec/km) from a distance and time; null when too little distance to be meaningful. */
export function paceFrom(meters: number, seconds: number): number | null {
  if (meters < 10 || seconds <= 0) return null;
  return seconds / (meters / 1000);
}
