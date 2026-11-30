/**
 * ReccoBeats (free, no key): song tempo by Spotify track ID, and song
 * recommendations from Spotify seed IDs. Spotify closed its own tempo
 * endpoint to new apps in Nov 2024.
 *
 *   GET https://api.reccobeats.com/v1/audio-features?ids=<spotify ids, ≤40>
 *     → { content: [{ href: "https://open.spotify.com/track/<id>", tempo: 95.977, … }] }
 *   GET https://api.reccobeats.com/v1/track/recommendation?seeds=<spotify ids>&size=<n>
 *     → { content: [{ trackTitle, artists:[{name}], durationMs, href }] }
 * Unknown tracks are simply missing from `content`.
 */
import type { Track } from './match';

const BASE = 'https://api.reccobeats.com/v1';
const MAX_IDS = 40;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const spotifyIdFromHref = (href?: string | null) => href?.match(/track\/([A-Za-z0-9]+)/)?.[1] ?? null;

async function get(url: string, attempt = 0): Promise<any> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (res.status === 429 && attempt < 3) {
    await sleep(Number(res.headers.get('Retry-After') ?? '2') * 1000);
    return get(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`ReccoBeats ${res.status}`);
  return res.json();
}

/** Map of Spotify track id → tempo (BPM). Tracks ReccoBeats doesn't know are left out. */
export async function fetchTempos(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (let i = 0; i < ids.length; i += MAX_IDS) {
    const chunk = ids.slice(i, i + MAX_IDS);
    const json = await get(`${BASE}/audio-features?ids=${chunk.join(',')}`);
    for (const f of json?.content ?? []) {
      const id = spotifyIdFromHref(f?.href);
      if (id && typeof f.tempo === 'number' && f.tempo > 0) out.set(id, f.tempo);
    }
  }
  return out;
}

/** Songs similar to the seeds (up to 5 Spotify ids). BPM is filled in separately. */
export async function recommend(seedIds: string[], size = 40): Promise<Track[]> {
  if (!seedIds.length) return [];
  const json = await get(`${BASE}/track/recommendation?size=${size}&seeds=${seedIds.slice(0, 5).join(',')}`);
  const out: Track[] = [];
  for (const t of json?.content ?? []) {
    const id = spotifyIdFromHref(t?.href);
    if (!id) continue;
    out.push({
      id,
      uri: `spotify:track:${id}`,
      name: t.trackTitle ?? 'Unknown',
      artists: (t.artists ?? []).map((a: { name: string }) => a.name).join(', '),
      durationMs: t.durationMs ?? 0,
      bpm: null,
    });
  }
  return out;
}
