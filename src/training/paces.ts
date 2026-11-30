/**
 * Training paces from one recent race result, using the Daniels–Gilbert
 * running formulas (the basis of "VDOT" tables). Pure functions (unit-tested).
 */

/** Oxygen cost (ml/kg/min) of running at `v` metres per minute. */
export function vo2AtSpeed(v: number): number {
  return -4.6 + 0.182258 * v + 0.000104 * v * v;
}

/** Fraction of VO₂max that can be sustained for `tMin` minutes. */
export function fractionSustained(tMin: number): number {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * tMin) + 0.2989558 * Math.exp(-0.1932605 * tMin);
}

/** Fitness score (VDOT) from a race: distance in metres, time in seconds. */
export function vdotFromRace(meters: number, seconds: number): number {
  const tMin = seconds / 60;
  const v = meters / tMin;
  return vo2AtSpeed(v) / fractionSustained(tMin);
}

/** Speed (m/min) whose oxygen cost is `vo2` — inverse of vo2AtSpeed. */
export function speedForVo2(vo2: number): number {
  const a = 0.000104;
  const b = 0.182258;
  const c = -4.6 - vo2;
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

/** Pace (sec/km) at a given fraction of VDOT. */
export function paceAtIntensity(vdot: number, fraction: number): number {
  const v = speedForVo2(vdot * fraction);
  return (1000 / v) * 60;
}

/** Riegel race-time prediction: T₂ = T₁ × (D₂/D₁)^1.06 */
export function riegel(seconds: number, fromMeters: number, toMeters: number): number {
  return seconds * Math.pow(toMeters / fromMeters, 1.06);
}

/** Predicted race time (sec) at `meters` for a VDOT, solved numerically. */
export function raceTimeForVdot(vdot: number, meters: number): number {
  // vdotFromRace is decreasing in time, so bisect.
  let lo = meters / 500; // 30 km/h — faster than anyone
  let hi = meters / 1.5; // walking
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdotFromRace(meters, mid) > vdot) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export type Zone = 'easy' | 'long' | 'steady' | 'tempo' | 'interval' | 'rep' | 'race';

export const ZONES: Zone[] = ['easy', 'long', 'steady', 'tempo', 'interval', 'rep', 'race'];

export const ZONE_LABEL: Record<Zone, string> = {
  easy: 'Easy',
  long: 'Long',
  steady: 'Steady',
  tempo: 'Tempo',
  interval: 'Interval',
  rep: 'Repetition',
  race: 'Race',
};

/**
 * Share of VDOT for each training zone, tuned so a VDOT of 50 lands on
 * Daniels' published paces (E ≈ 5:19, M ≈ 4:31, T ≈ 4:16, I ≈ 3:55, R ≈ 3:40 /km).
 * "steady" is marathon effort; "race" is filled from the goal distance instead.
 */
const ZONE_FRACTION: Record<Exclude<Zone, 'race'>, number> = {
  easy: 0.67,
  long: 0.7,
  steady: 0.82,
  tempo: 0.88,
  interval: 0.98,
  rep: 1.06,
};

export type ZonePaces = Record<Zone, number>;

export type RaceResult = { meters: number; seconds: number };

export const COMMON_DISTANCES = [
  { label: '1 mile', meters: 1609.34 },
  { label: '5K', meters: 5000 },
  { label: '10K', meters: 10000 },
  { label: 'Half', meters: 21097.5 },
  { label: 'Marathon', meters: 42195 },
];

/** All zone paces (sec/km) for a VDOT. Race pace is for `goalMeters` (default 5K). */
export function zonePaces(vdot: number, goalMeters = 5000): ZonePaces {
  const out = {} as ZonePaces;
  for (const z of Object.keys(ZONE_FRACTION) as (keyof typeof ZONE_FRACTION)[]) {
    out[z] = Math.round(paceAtIntensity(vdot, ZONE_FRACTION[z]));
  }
  out.race = Math.round(raceTimeForVdot(vdot, goalMeters) / (goalMeters / 1000));
  return out;
}

/** Default profile before a race time is entered: steady ≈ 5:30 /km. */
export const DEFAULT_VDOT = 38;
