/**
 * Follows the runner through a planned run's stages by distance or time.
 * Pure functions only (unit-tested); the run store holds the state.
 */
import { estimate, type PlannedSegment } from '../training/workout';

export type TrackerState = {
  index: number;
  /** Run distance (m) and elapsed time (s) when the current stage started. */
  startMeters: number;
  startSec: number;
  finished: boolean;
};

export const initTracker = (): TrackerState => ({ index: 0, startMeters: 0, startSec: 0, finished: false });

/** How far through a stage the runner is, and what remains. */
export function segmentProgress(seg: PlannedSegment, st: TrackerState, meters: number, sec: number) {
  const doneMeters = meters - st.startMeters;
  const doneSec = sec - st.startSec;
  if (seg.length.kind === 'distance') {
    const total = seg.length.meters;
    return {
      fraction: isFinite(total) ? Math.min(1, doneMeters / total) : 0,
      remainingMeters: Math.max(0, total - doneMeters),
      remainingSec: undefined as number | undefined,
      complete: doneMeters >= total,
    };
  }
  const total = seg.length.seconds;
  return {
    fraction: Math.min(1, doneSec / total),
    remainingMeters: undefined as number | undefined,
    remainingSec: Math.max(0, total - doneSec),
    complete: doneSec >= total,
  };
}

/**
 * Advance through any completed stages. `changed` is true when the stage
 * index moved (the caller announces the new stage and updates the DJ).
 */
export function step(segs: PlannedSegment[], st: TrackerState, meters: number, sec: number) {
  let state = st;
  let changed = false;
  while (!state.finished && segmentProgress(segs[state.index], state, meters, sec).complete) {
    if (state.index >= segs.length - 1) {
      state = { ...state, finished: true };
      break;
    }
    state = { index: state.index + 1, startMeters: meters, startSec: sec, finished: false };
    changed = true;
  }
  return { state, changed };
}

/** Jump to the next stage now. */
export function skipSegment(segs: PlannedSegment[], st: TrackerState, meters: number, sec: number): TrackerState {
  if (st.index >= segs.length - 1) return { ...st, finished: true };
  return { index: st.index + 1, startMeters: meters, startSec: sec, finished: false };
}

/** Make one stage longer (+200 m for distance stages, +60 s for time stages by default). */
export function extendSegment(
  segs: PlannedSegment[],
  index: number,
  by: { meters?: number; seconds?: number } = { meters: 200, seconds: 60 },
): PlannedSegment[] {
  return segs.map((s, i) => {
    if (i !== index) return s;
    const length =
      s.length.kind === 'distance'
        ? { kind: 'distance' as const, meters: s.length.meters + (by.meters ?? 200) }
        : { kind: 'time' as const, seconds: s.length.seconds + (by.seconds ?? 60) };
    return { ...s, length, ...estimate(length, s.paceSec) };
  });
}

/** Change one stage's pace (and optionally all later stages in the same zone). */
export function adjustPace(
  segs: PlannedSegment[],
  index: number,
  deltaSec: number,
  applyToRemainingSameZone = false,
): PlannedSegment[] {
  const zone = segs[index]?.zone;
  return segs.map((s, i) => {
    const hit = i === index || (applyToRemainingSameZone && i > index && s.zone === zone);
    if (!hit) return s;
    const paceSec = Math.max(150, Math.min(600, s.paceSec + deltaSec));
    return { ...s, paceSec, ...estimate(s.length, paceSec) };
  });
}

/** Seconds left in the current stage, using the runner's actual pace if known. */
export function secondsLeft(
  seg: PlannedSegment,
  st: TrackerState,
  meters: number,
  sec: number,
  paceSec?: number | null,
): number {
  const p = segmentProgress(seg, st, meters, sec);
  if (p.remainingSec != null) return p.remainingSec;
  const rm = p.remainingMeters ?? 0;
  if (!isFinite(rm)) return Number.POSITIVE_INFINITY;
  return (rm / 1000) * (paceSec && paceSec > 0 ? paceSec : seg.paceSec);
}

/**
 * Which stage will the runner be in `aheadSec` from now, and how long will be
 * left in it then? Assumes the current stage continues at the runner's actual
 * pace and later stages are run on target.
 */
export function predictSegmentAt(
  segs: PlannedSegment[],
  st: TrackerState,
  meters: number,
  sec: number,
  aheadSec: number,
  currentPaceSec?: number | null,
): { index: number; secLeftThen: number } {
  let i = st.index;
  let left = secondsLeft(segs[i], st, meters, sec, currentPaceSec);
  let remaining = Math.max(0, aheadSec);
  while (remaining >= left && i < segs.length - 1) {
    remaining -= left;
    i++;
    left = segs[i].estSec;
  }
  return { index: i, secLeftThen: Math.max(0, left - remaining) };
}
