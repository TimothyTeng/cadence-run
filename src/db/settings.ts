/**
 * App settings, calibration and the runner's paces — a zustand store saved to SQLite.
 */
import { create } from 'zustand';

import { DEFAULT_MATCH, type MatchOptions } from '../bpm/match';
import { addSample, EMPTY_CALIBRATION, stepsPerKm, type Calibration } from '../run/calibration';
import { DEFAULT_VDOT, vdotFromRace, zonePaces, type RaceResult, type ZonePaces } from '../training/paces';
import type { Workout } from '../training/workout';
import { kvGet, kvSet } from './db';

export type Settings = {
  heightCm: number;
  weightKg: number;
  tolerance: number;
  allowHalfDouble: boolean;
  /** Voice: split time and pace every km. */
  kmCues: boolean;
  /** Voice + vibration at each stage change. */
  stageCues: boolean;
  /** Change song immediately for stages under 3 min (off = let the song finish). */
  switchShortSegments: boolean;
  /** Recent race result the training paces are based on. */
  race: RaceResult | null;
  /** Distance used for "Race" pace. */
  goalMeters: number;
  /** Pace for "Simple" runs. */
  simplePaceSec: number;
};

const DEFAULTS: Settings = {
  heightCm: 175,
  weightKg: 70,
  tolerance: DEFAULT_MATCH.tolerance,
  allowHalfDouble: DEFAULT_MATCH.allowHalfDouble,
  kmCues: true,
  stageCues: true,
  switchShortSegments: false,
  race: null,
  goalMeters: 5000,
  simplePaceSec: 330,
};

type State = {
  loaded: boolean;
  settings: Settings;
  calibration: Calibration;
  /** The plan being edited in Setup → Advanced. */
  plan: Workout | null;
  load: () => void;
  update: (patch: Partial<Settings>) => void;
  addCalibration: (paceSec: number, steps: number, meters: number) => void;
  finishCalibrationRun: () => void;
  resetCalibration: () => void;
  setPlan: (w: Workout | null) => void;
};

export const useSettings = create<State>((set, get) => ({
  loaded: false,
  settings: DEFAULTS,
  calibration: EMPTY_CALIBRATION,
  plan: null,
  load: () => {
    if (get().loaded) return;
    set({
      loaded: true,
      settings: { ...DEFAULTS, ...kvGet<Partial<Settings>>('settings', {}) },
      calibration: kvGet<Calibration>('calibration', EMPTY_CALIBRATION),
      plan: kvGet<Workout | null>('plan', null),
    });
  },
  update: (patch) => {
    const settings = { ...get().settings, ...patch };
    kvSet('settings', settings);
    set({ settings });
  },
  addCalibration: (paceSec, steps, meters) => {
    const calibration = addSample(get().calibration, paceSec, steps, meters);
    set({ calibration });
  },
  finishCalibrationRun: () => {
    const calibration = { ...get().calibration, runs: get().calibration.runs + 1 };
    kvSet('calibration', calibration);
    set({ calibration });
  },
  resetCalibration: () => {
    kvSet('calibration', EMPTY_CALIBRATION);
    set({ calibration: EMPTY_CALIBRATION });
  },
  setPlan: (plan) => {
    kvSet('plan', plan);
    set({ plan });
  },
}));

/** Derived helpers (call inside components with the store values). */
export function vdotOf(s: Settings): number {
  return s.race ? vdotFromRace(s.race.meters, s.race.seconds) : DEFAULT_VDOT;
}

export function pacesOf(s: Settings): ZonePaces {
  return zonePaces(vdotOf(s), s.goalMeters);
}

export function matchOf(s: Settings): MatchOptions {
  return { tolerance: s.tolerance, allowHalfDouble: s.allowHalfDouble };
}

export function strideFn(cal: Calibration, heightCm: number) {
  return (paceSec: number) => stepsPerKm(cal, paceSec, heightCm);
}
