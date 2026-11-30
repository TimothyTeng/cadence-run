/**
 * Playlists and songs. Note (Spotify, Feb 2026): apps can only read the songs
 * of playlists you own or collaborate on, plus your Liked Songs. Other people's
 * playlists can be found and saved, but not read.
 */
import type { Track } from '../bpm/match';
import { paged, spotify } from './api';

type SpImage = { url: string };
type SpTrack = {
  id: string | null;
  uri: string;
  name: string;
  duration_ms: number;
  is_local?: boolean;
  type?: string;
  artists: { name: string }[];
  album?: { images?: SpImage[] };
};
type SpPlaylist = {
  id: string;
  uri: string;
  name: string;
  description?: string;
  collaborative: boolean;
  owner: { id: string; display_name: string | null };
  images: SpImage[] | null;
  items?: { total: number };
  tracks?: { total: number };
};

export type Playlist = {
  id: string;
  uri: string;
  name: string;
  owner: string;
  ownerId: string;
  image: string | null;
  total: number;
  /** Spotify lets us read the songs (yours or collaborative). */
  readable: boolean;
};

export type Me = { id: string; displayName: string; product: string | null };

let me: Me | null = null;

export async function getMe(): Promise<Me> {
  if (me) return me;
  const r = await spotify<{ id: string; display_name: string | null; product?: string }>('/me');
  me = { id: r.id, displayName: r.display_name ?? r.id, product: r.product ?? null };
  return me;
}

export function clearMe() {
  me = null;
}

function toPlaylist(p: SpPlaylist, myId: string | null): Playlist {
  return {
    id: p.id,
    uri: p.uri,
    name: p.name,
    owner: p.owner?.display_name ?? p.owner?.id ?? '',
    ownerId: p.owner?.id ?? '',
    image: p.images?.[0]?.url ?? null,
    total: p.items?.total ?? p.tracks?.total ?? 0,
    readable: p.owner?.id === myId || p.collaborative,
  };
}

export function toTrack(t: SpTrack): Track | null {
  if (!t || !t.id || t.is_local || (t.type && t.type !== 'track')) return null;
  return {
    id: t.id,
    uri: t.uri,
    name: t.name,
    artists: t.artists.map((a) => a.name).join(', '),
    durationMs: t.duration_ms,
    bpm: null,
  };
}

export async function getMyPlaylists(): Promise<Playlist[]> {
  const myId = (await getMe()).id;
  const items = await paged<SpPlaylist | null>('/me/playlists', { limit: 50 }, 300);
  return items.filter((p): p is SpPlaylist => !!p).map((p) => toPlaylist(p, myId));
}

export async function getPlaylistTracks(id: string, max = 500): Promise<Track[]> {
  const items = await paged<{ item?: SpTrack | null; track?: SpTrack | null }>(
    `/playlists/${id}/items`,
    { limit: 50, additional_types: 'track' },
    max,
  );
  return items.map((i) => toTrack((i.item ?? i.track) as SpTrack)).filter((t): t is Track => !!t);
}

export async function getLikedTracks(max = 500): Promise<Track[]> {
  const items = await paged<{ track: SpTrack | null }>('/me/tracks', { limit: 50 }, max);
  return items.map((i) => toTrack(i.track as SpTrack)).filter((t): t is Track => !!t);
}

export async function getLikedCount(): Promise<number> {
  const r = await spotify<{ total: number }>('/me/tracks', { query: { limit: 1 } });
  return r.total;
}

export async function searchPlaylists(q: string, offset = 0): Promise<Playlist[]> {
  const myId = me?.id ?? null;
  const r = await spotify<{ playlists: { items: (SpPlaylist | null)[] } }>('/search', {
    query: { q, type: 'playlist', limit: 10, offset },
  });
  return (r.playlists?.items ?? []).filter((p): p is SpPlaylist => !!p).map((p) => toPlaylist(p, myId));
}

/** Save someone else's playlist to your Spotify library ("Follow"). */
export async function savePlaylist(uri: string) {
  await spotify('/me/library', { method: 'PUT', body: { uris: [uri] } });
}

export async function unsavePlaylist(uri: string) {
  await spotify('/me/library', { method: 'DELETE', body: { uris: [uri] } });
}

export async function isSaved(uris: string[]): Promise<boolean[]> {
  if (!uris.length) return [];
  try {
    return await spotify<boolean[]>('/me/library/contains', { query: { uris: uris.join(',') } });
  } catch {
    return uris.map(() => false);
  }
}

/** Your own "Cadence Mix" playlist that Discover adds songs to (created on first use). */
export async function ensureCadenceMix(existingId: string | null): Promise<string> {
  if (existingId) return existingId;
  const p = await spotify<{ id: string }>('/me/playlists', {
    method: 'POST',
    body: { name: 'Cadence Mix', public: false, description: 'Running songs matched to my cadence' },
  });
  return p.id;
}

export async function addToPlaylist(playlistId: string, uris: string[]) {
  for (let i = 0; i < uris.length; i += 100) {
    await spotify(`/playlists/${playlistId}/items`, { method: 'POST', body: { uris: uris.slice(i, i + 100) } });
  }
}
