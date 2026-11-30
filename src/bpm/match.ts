/**
 * Song ↔ cadence matching. Pure functions only (unit-tested).
 */

export type Track = {
  id: string;
  uri: string;
  name: string;
  artists: string;
  durationMs: number;
  bpm: number | null;
};

export type MatchOptions = {
  /** ± BPM still counted as a match. */
  tolerance: number;
  /** Count a song at half or double the cadence (85 BPM fits 170 spm). */
  allowHalfDouble: boolean;
};

export const DEFAULT_MATCH: MatchOptions = { tolerance: 3, allowHalfDouble: true };

/** The tempo the runner actually steps to: the song BPM, or ×2 / ÷2 if that is closer. */
export function effectiveBpm(songBpm: number, cadence: number, allowHalfDouble = true): number {
  if (!allowHalfDouble) return songBpm;
  const options = [songBpm, songBpm * 2, songBpm / 2];
  return options.reduce((best, b) => (Math.abs(b - cadence) < Math.abs(best - cadence) ? b : best));
}

export function bpmOffset(songBpm: number, cadence: number, allowHalfDouble = true): number {
  return Math.abs(effectiveBpm(songBpm, cadence, allowHalfDouble) - cadence);
}

export function matches(
  songBpm: number | null | undefined,
  cadence: number,
  opts: MatchOptions = DEFAULT_MATCH,
): boolean {
  if (songBpm == null || songBpm <= 0) return false;
  return bpmOffset(songBpm, cadence, opts.allowHalfDouble) <= opts.tolerance;
}

/** True when the song is being used at half/double time for this cadence. */
export function isHalfOrDouble(songBpm: number, cadence: number, allowHalfDouble = true): boolean {
  return effectiveBpm(songBpm, cadence, allowHalfDouble) !== songBpm;
}

export type Ranked = { track: Track; offset: number; match: boolean; score: number };

export type RankOptions = MatchOptions & {
  /** Prefer songs whose length fits this many seconds (e.g. time left in a workout segment). */
  targetDurationSec?: number;
  /** Recently played ids — pushed to the back so songs don't repeat. */
  recentIds?: string[];
  /** Ids never to return (e.g. the song playing now). */
  excludeIds?: string[];
};

/**
 * Score a track for a cadence; lower is better.
 * - Non-matches always rank below matches.
 * - Within matches, small BPM offsets help a little; fitting the segment length helps more.
 * - Recently played songs go last.
 */
export function scoreTrack(track: Track, cadence: number, opts: RankOptions): Ranked | null {
  if (track.bpm == null || track.bpm <= 0) return null;
  const offset = bpmOffset(track.bpm, cadence, opts.allowHalfDouble);
  const match = offset <= opts.tolerance;
  let score = match ? offset * 2 : 100 + offset * 10;

  if (opts.targetDurationSec != null && opts.targetDurationSec > 0) {
    const dur = track.durationMs / 1000;
    const gap = opts.targetDurationSec - dur;
    // Ending a little early is fine (the next song fits the next segment);
    // running long into the next segment is worse.
    score += gap >= 0 ? gap / 30 : -gap / 15;
  }

  if (opts.recentIds?.length) {
    const idx = opts.recentIds.indexOf(track.id);
    if (idx >= 0) score += 1000 - idx; // most recent = most penalised (recentIds newest first)
  }
  return { track, offset, match, score };
}

export function rankTracks(tracks: Track[], cadence: number, opts: RankOptions = DEFAULT_MATCH): Ranked[] {
  const exclude = new Set(opts.excludeIds ?? []);
  const out: Ranked[] = [];
  for (const t of tracks) {
    if (exclude.has(t.id)) continue;
    const r = scoreTrack(t, cadence, opts);
    if (r) out.push(r);
  }
  return out.sort((a, b) => a.score - b.score);
}

export function countMatches(tracks: Track[], cadence: number, opts: MatchOptions = DEFAULT_MATCH): number {
  return tracks.reduce((n, t) => n + (matches(t.bpm, cadence, opts) ? 1 : 0), 0);
}

/** "86 BPM half-time" style label for a song at a cadence. */
export function bpmLabel(songBpm: number, cadence: number, allowHalfDouble = true): string {
  const eff = effectiveBpm(songBpm, cadence, allowHalfDouble);
  const b = Math.round(songBpm);
  if (eff > songBpm) return `${b} BPM half-time`;
  if (eff < songBpm) return `${b} BPM double-time`;
  return `${b} BPM`;
}
