/** Run history: saved on finish, read by Home and the run summary. */
import { db } from './db';

export type SegmentResult = {
  label: string;
  targetPaceSec: number;
  targetCadence: number;
  meters: number;
  seconds: number;
  steps: number;
};

export type RunRecord = {
  id: string;
  startedAt: number;
  name: string;
  meters: number;
  seconds: number;
  steps: number;
  avgCadence: number;
  elevationGain: number;
  /** Downsampled route for thumbnails. */
  route: { lat: number; lon: number }[];
  /** Seconds for each full km. */
  kmSplits: number[];
  segments: SegmentResult[];
  music: { playlistName: string; songs: number; avgBpm: number | null };
  planName: string | null;
};

export function saveRun(r: RunRecord) {
  db().runSync('INSERT OR REPLACE INTO runs (id, started_at, json) VALUES (?, ?, ?)', r.id, r.startedAt, JSON.stringify(r));
}

export function listRuns(limit = 50): RunRecord[] {
  return db()
    .getAllSync<{ json: string }>('SELECT json FROM runs ORDER BY started_at DESC LIMIT ?', limit)
    .map((row) => JSON.parse(row.json) as RunRecord);
}

export function getRun(id: string): RunRecord | null {
  const row = db().getFirstSync<{ json: string }>('SELECT json FROM runs WHERE id = ?', id);
  return row ? (JSON.parse(row.json) as RunRecord) : null;
}

export function deleteRun(id: string) {
  db().runSync('DELETE FROM runs WHERE id = ?', id);
}

/** Fastest time over `meters` within any single run, from its km splits. */
export function bestEffort(runs: RunRecord[], meters: number): number | null {
  const km = Math.round(meters / 1000);
  let best: number | null = null;
  for (const r of runs) {
    const s = r.kmSplits;
    for (let i = 0; i + km <= s.length; i++) {
      const t = s.slice(i, i + km).reduce((a, b) => a + b, 0);
      if (best == null || t < best) best = t;
    }
  }
  return best;
}
