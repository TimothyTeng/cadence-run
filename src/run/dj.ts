/**
 * The DJ's decisions (pure, unit-tested). Spotify calls live in run/engine.ts.
 *
 * Songs change when the current one ends. To keep the beat close to the plan,
 * the DJ looks ahead: it works out which stage you'll be in when the current
 * song finishes and picks a song for that stage's cadence, preferring songs
 * whose length fits the time left in that stage.
 */
import { rankTracks, type MatchOptions, type Ranked, type Track } from '../bpm/match';
import type { PlannedSegment } from '../training/workout';
import { cadenceFor } from './cadence';
import { predictSegmentAt, type TrackerState } from './segmentTracker';

/** Queue the next song this many seconds before the current one ends. */
export const QUEUE_LEAD_SEC = 15;
/** Stages shorter than this may switch songs immediately (if the setting is on). */
export const SHORT_SEGMENT_SEC = 180;

export type DjContext = {
  tracks: Track[];
  segs: PlannedSegment[];
  tracker: TrackerState;
  meters: number;
  sec: number;
  currentPaceSec: number | null;
  /** Your stride for a pace (from calibration). */
  stepsPerKmAt: (paceSec: number) => number;
  match: MatchOptions;
  /** Newest first. */
  recentIds: string[];
  currentTrackId?: string | null;
};

export type DjPick = {
  segmentIndex: number;
  cadence: number;
  pick: Ranked | null;
  /** The next few best options (for the "Up next" list). */
  alternatives: Ranked[];
};

export function cadenceForSegment(seg: PlannedSegment, stepsPerKmAt: (p: number) => number): number {
  return cadenceFor(stepsPerKmAt(seg.paceSec), seg.paceSec);
}

/**
 * Pick the song to play after `aheadSec` seconds (0 = right now).
 */
export function pickSong(ctx: DjContext, aheadSec: number): DjPick {
  const { index, secLeftThen } = predictSegmentAt(
    ctx.segs,
    ctx.tracker,
    ctx.meters,
    ctx.sec,
    aheadSec,
    ctx.currentPaceSec,
  );
  const seg = ctx.segs[index];
  const cadence = cadenceForSegment(seg, ctx.stepsPerKmAt);
  const ranked = rankTracks(ctx.tracks, cadence, {
    ...ctx.match,
    targetDurationSec: isFinite(secLeftThen) && secLeftThen > 0 ? secLeftThen : undefined,
    recentIds: ctx.recentIds,
    excludeIds: ctx.currentTrackId ? [ctx.currentTrackId] : [],
  });
  return { segmentIndex: index, cadence, pick: ranked[0] ?? null, alternatives: ranked.slice(0, 5) };
}

/** Time to queue the next song? */
export function shouldQueue(songRemainingSec: number | null, alreadyQueuedForThisSong: boolean): boolean {
  return !alreadyQueuedForThisSong && songRemainingSec != null && songRemainingSec <= QUEUE_LEAD_SEC;
}

/**
 * On a stage change: switch the song now, or let it finish?
 * Default (your choice) is to let it finish. With "switch for short stages" on,
 * stages under 3 minutes switch straight away — unless the song already fits.
 */
export function switchOnSegmentChange(
  seg: PlannedSegment,
  currentFits: boolean,
  switchShortSegments: boolean,
): boolean {
  if (currentFits) return false;
  return switchShortSegments && seg.estSec < SHORT_SEGMENT_SEC;
}
