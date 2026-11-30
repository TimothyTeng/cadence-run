/**
 * BPM cache on the phone, so each song is looked up once.
 * Order: your tap-tempo override → cache → ReccoBeats → GetSongBPM → unknown.
 */
import { db } from '../db/db';
import { getSongBpmEnabled, lookupBpm } from './getsongbpm';
import type { Track } from './match';
import { fetchTempos } from './reccobeats';

const RETRY_UNKNOWN_MS = 14 * 24 * 3600 * 1000; // try unknown songs again after 2 weeks

type Row = { track_id: string; bpm: number | null; source: string; manual: number; updated_at: number };

export function cachedBpms(ids: string[]): Map<string, Row> {
  const out = new Map<string, Row>();
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const rows = db().getAllSync<Row>(
      `SELECT * FROM bpm WHERE track_id IN (${chunk.map(() => '?').join(',')})`,
      ...chunk,
    );
    for (const r of rows) out.set(r.track_id, r);
  }
  return out;
}

export function setBpm(trackId: string, bpm: number | null, source: string, manual = false) {
  db().runSync(
    'INSERT OR REPLACE INTO bpm (track_id, bpm, source, manual, updated_at) VALUES (?, ?, ?, ?, ?)',
    trackId,
    bpm,
    source,
    manual ? 1 : 0,
    Date.now(),
  );
}

export function clearManualBpm(trackId: string) {
  db().runSync('DELETE FROM bpm WHERE track_id = ? AND manual = 1', trackId);
}

/** Fill in `bpm` on every track, looking up any not yet cached. */
export async function resolveBpms(
  tracks: Track[],
  onProgress?: (done: number, total: number) => void,
): Promise<Track[]> {
  const ids = [...new Set(tracks.map((t) => t.id))];
  const cache = cachedBpms(ids);
  const now = Date.now();
  const todo = ids.filter((id) => {
    const r = cache.get(id);
    return !r || (r.bpm == null && !r.manual && now - r.updated_at > RETRY_UNKNOWN_MS);
  });

  let done = ids.length - todo.length;
  onProgress?.(done, ids.length);

  for (let i = 0; i < todo.length; i += 40) {
    const chunk = todo.slice(i, i + 40);
    let tempos = new Map<string, number>();
    try {
      tempos = await fetchTempos(chunk);
    } catch {
      // network/API trouble: leave uncached so we retry next time
      done += chunk.length;
      onProgress?.(done, ids.length);
      continue;
    }
    for (const id of chunk) {
      let bpm = tempos.get(id) ?? null;
      let source = bpm != null ? 'reccobeats' : 'none';
      if (bpm == null && getSongBpmEnabled()) {
        const t = tracks.find((x) => x.id === id)!;
        bpm = await lookupBpm(t.name, t.artists);
        if (bpm != null) source = 'getsongbpm';
      }
      setBpm(id, bpm != null ? Math.round(bpm * 10) / 10 : null, source);
      cache.set(id, { track_id: id, bpm, source, manual: 0, updated_at: now });
    }
    done += chunk.length;
    onProgress?.(done, ids.length);
  }

  return tracks.map((t) => ({ ...t, bpm: cache.get(t.id)?.bpm ?? null }));
}
