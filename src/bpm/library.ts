/**
 * The music the run draws from: one of your playlists or Liked Songs,
 * with BPMs filled in. Remembered between launches.
 */
import { create } from 'zustand';

import { kvGet, kvSet } from '../db/db';
import { getLikedTracks, getPlaylistTracks } from '../spotify/library';
import { resolveBpms, setBpm } from './cache';
import type { Track } from './match';

export type MusicSource = { kind: 'playlist' | 'liked'; id: string; name: string };

type State = {
  source: MusicSource | null;
  tracks: Track[];
  loading: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
  /** Your own "Cadence Mix" playlist id, once created. */
  mixId: string | null;
  init: () => void;
  select: (s: MusicSource) => Promise<void>;
  reload: () => Promise<void>;
  setTrackBpm: (trackId: string, bpm: number | null) => void;
  setMixId: (id: string) => void;
};

export const useLibrary = create<State>((set, get) => ({
  source: null,
  tracks: [],
  loading: false,
  progress: null,
  error: null,
  mixId: null,
  init: () => {
    set({ source: kvGet<MusicSource | null>('music_source', null), mixId: kvGet<string | null>('mix_id', null) });
  },
  select: async (source) => {
    kvSet('music_source', source);
    set({ source, tracks: [] });
    await get().reload();
  },
  reload: async () => {
    const source = get().source;
    if (!source) return;
    set({ loading: true, error: null, progress: null });
    try {
      const raw = source.kind === 'liked' ? await getLikedTracks() : await getPlaylistTracks(source.id);
      const tracks = await resolveBpms(raw, (done, total) => set({ progress: { done, total } }));
      if (get().source?.id === source.id) set({ tracks });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false, progress: null });
    }
  },
  setTrackBpm: (trackId, bpm) => {
    setBpm(trackId, bpm, 'manual', true);
    set({ tracks: get().tracks.map((t) => (t.id === trackId ? { ...t, bpm } : t)) });
  },
  setMixId: (id) => {
    kvSet('mix_id', id);
    set({ mixId: id });
  },
}));
