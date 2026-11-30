/**
 * Structured runs: a plan made of stages (segments), each with its own pace.
 * Pure functions only (unit-tested).
 */
import type { Zone, ZonePaces } from './paces';

export type SegmentLength = { kind: 'distance'; meters: number } | { kind: 'time'; seconds: number };

export type Segment = {
  id: string;
  label: string;
  /** Zone the pace comes from. 'custom' uses `paceSec`. */
  zone: Zone | 'custom';
  /** Overrides the zone pace when set. */
  paceSec?: number;
  /** Added to the resolved pace (e.g. −3 s/km for a negative-split second half). */
  paceOffsetSec?: number;
  length: SegmentLength;
};

export type Block = { id: string; repeat: number; segments: Segment[] };

export type Workout = { id: string; name: string; kind: WorkoutKind; blocks: Block[] };

export type WorkoutKind = 'custom' | 'intervals' | 'tempo' | 'long' | 'race' | 'progression' | 'free';

/** A segment with its repeat expanded and its pace resolved. */
export type PlannedSegment = {
  index: number;
  label: string;
  zone: Zone | 'custom';
  paceSec: number;
  length: SegmentLength;
  /** Estimated duration at the target pace. */
  estSec: number;
  /** Estimated distance at the target pace. */
  estMeters: number;
};

let _id = 0;
export const uid = (p = 's') => `${p}${Date.now().toString(36)}${(_id++).toString(36)}`;

export function resolvePace(seg: Segment, paces: ZonePaces): number {
  const base = seg.paceSec ?? (seg.zone === 'custom' ? paces.steady : paces[seg.zone]);
  return base + (seg.paceOffsetSec ?? 0);
}

export function estimate(length: SegmentLength, paceSec: number) {
  if (length.kind === 'distance') {
    return { estMeters: length.meters, estSec: (length.meters / 1000) * paceSec };
  }
  return { estSec: length.seconds, estMeters: (length.seconds / paceSec) * 1000 };
}

/** Flatten repeats into an ordered list ("Rep 3/6"), resolving each pace. */
export function expandWorkout(w: Workout, paces: ZonePaces): PlannedSegment[] {
  const out: PlannedSegment[] = [];
  for (const block of w.blocks) {
    const n = Math.max(1, Math.floor(block.repeat));
    for (let r = 0; r < n; r++) {
      for (const seg of block.segments) {
        const paceSec = resolvePace(seg, paces);
        out.push({
          index: out.length,
          label: n > 1 ? `${seg.label} ${r + 1}/${n}` : seg.label,
          zone: seg.zone,
          paceSec,
          length: seg.length,
          ...estimate(seg.length, paceSec),
        });
      }
    }
  }
  return out;
}

export function totals(segs: PlannedSegment[]) {
  const meters = segs.reduce((s, x) => s + x.estMeters, 0);
  const seconds = segs.reduce((s, x) => s + x.estSec, 0);
  return { meters, seconds, avgPaceSec: meters > 0 ? seconds / (meters / 1000) : 0 };
}

/** A single-stage plan for a "Simple" run at one pace with no fixed end. */
export function freeRun(paceSec: number): PlannedSegment[] {
  return [
    {
      index: 0,
      label: 'Run',
      zone: 'custom',
      paceSec,
      length: { kind: 'distance', meters: Number.POSITIVE_INFINITY },
      estSec: Number.POSITIVE_INFINITY,
      estMeters: Number.POSITIVE_INFINITY,
    },
  ];
}

export function lengthLabel(len: SegmentLength): string {
  if (len.kind === 'distance') {
    if (!isFinite(len.meters)) return 'Open';
    return len.meters >= 1000 ? `${+(len.meters / 1000).toFixed(2)} km` : `${Math.round(len.meters)} m`;
  }
  const m = Math.floor(len.seconds / 60);
  const s = Math.round(len.seconds % 60);
  return s ? `${m}:${String(s).padStart(2, '0')} min` : `${m} min`;
}
