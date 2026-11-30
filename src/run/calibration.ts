/**
 * Stride calibration: average steps per km, learned from every run.
 * Pure functions only — persistence lives in src/db/store.ts.
 *
 * Stride lengthens as you speed up, so totals are kept per 30 s/km pace band
 * as well as overall. Old data fades: once a bucket holds more than its cap,
 * it is scaled down so newer runs keep their weight (a rolling average).
 */

export const BAND_SEC = 30;
const BAND_CAP_M = 30_000;
const TOTAL_CAP_M = 60_000;
const MIN_BAND_M = 1_000; // need ≥ 1 km in a band before trusting it
const MIN_TOTAL_M = 500;

export type Bucket = { steps: number; meters: number };
export type Calibration = { total: Bucket; bands: Record<string, Bucket>; runs: number };

export const EMPTY_CALIBRATION: Calibration = { total: { steps: 0, meters: 0 }, bands: {}, runs: 0 };

export function bandKey(paceSec: number): string {
  return String(Math.floor(paceSec / BAND_SEC) * BAND_SEC);
}

function addTo(b: Bucket | undefined, steps: number, meters: number, cap: number): Bucket {
  const next = { steps: (b?.steps ?? 0) + steps, meters: (b?.meters ?? 0) + meters };
  if (next.meters > cap) {
    const k = cap / next.meters;
    next.steps *= k;
    next.meters *= k;
  }
  return next;
}

/** Add one window of running (steps + GPS metres at a given pace). */
export function addSample(cal: Calibration, paceSec: number, steps: number, meters: number): Calibration {
  if (steps <= 0 || meters <= 0) return cal;
  const key = bandKey(paceSec);
  return {
    ...cal,
    total: addTo(cal.total, steps, meters, TOTAL_CAP_M),
    bands: { ...cal.bands, [key]: addTo(cal.bands[key], steps, meters, BAND_CAP_M) },
  };
}

/** Default before any runs: running stride ≈ 0.65 × height. */
export function defaultStepsPerKm(heightCm = 175): number {
  const strideM = (heightCm / 100) * 0.65;
  return 1000 / strideM;
}

const rate = (b: Bucket) => (b.steps / b.meters) * 1000;

/**
 * Steps per km for a pace. Uses that pace band if it has enough data,
 * else the nearest trusted bands (interpolated), else the overall average,
 * else the height-based default.
 */
export function stepsPerKm(cal: Calibration, paceSec?: number, heightCm?: number): number {
  if (paceSec != null) {
    const key = bandKey(paceSec);
    const own = cal.bands[key];
    if (own && own.meters >= MIN_BAND_M) return rate(own);

    const trusted = Object.entries(cal.bands)
      .filter(([, b]) => b.meters >= MIN_BAND_M)
      .map(([k, b]) => ({ center: Number(k) + BAND_SEC / 2, spk: rate(b) }))
      .sort((a, b) => a.center - b.center);
    if (trusted.length >= 2) {
      const lo = [...trusted].reverse().find((t) => t.center <= paceSec);
      const hi = trusted.find((t) => t.center >= paceSec);
      if (lo && hi && lo !== hi) {
        const f = (paceSec - lo.center) / (hi.center - lo.center);
        return lo.spk + f * (hi.spk - lo.spk);
      }
    }
  }
  if (cal.total.meters >= MIN_TOTAL_M) return rate(cal.total);
  return defaultStepsPerKm(heightCm);
}

export function isCalibrated(cal: Calibration): boolean {
  return cal.total.meters >= MIN_TOTAL_M;
}

/**
 * Collects steps + metres during a run into ~15 s windows, then files each
 * window under the pace band it was run at. Windows with poor GPS, stops or
 * non-running speeds are dropped so they don't skew the average.
 */
export class CalibrationWindow {
  private steps = 0;
  private meters = 0;
  private seconds = 0;
  private bad = false;
  constructor(private readonly windowSec = 15) {}

  /** Returns a finished window `{paceSec, steps, meters}` when one completes. */
  push(dSteps: number, dMeters: number, dSec: number, goodGps: boolean) {
    this.steps += Math.max(0, dSteps);
    this.meters += Math.max(0, dMeters);
    this.seconds += Math.max(0, dSec);
    if (!goodGps) this.bad = true;
    if (this.seconds < this.windowSec) return null;

    const done = { steps: this.steps, meters: this.meters, seconds: this.seconds, bad: this.bad };
    this.steps = 0;
    this.meters = 0;
    this.seconds = 0;
    this.bad = false;

    if (done.bad || done.meters < 20 || done.steps < 10) return null;
    const paceSec = done.seconds / (done.meters / 1000);
    if (paceSec < 150 || paceSec > 600) return null; // not running (2:30–10:00 /km)
    const spk = (done.steps / done.meters) * 1000;
    if (spk < 400 || spk > 2000) return null; // sensor glitch
    return { paceSec, steps: done.steps, meters: done.meters };
  }
}
