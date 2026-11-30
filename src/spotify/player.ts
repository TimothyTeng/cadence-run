/**
 * Playback through the Spotify app on the phone (Web API player endpoints, Premium only).
 */
import { Linking } from 'react-native';

import { spotify, SpotifyError } from './api';

type Device = { id: string | null; is_active: boolean; name: string; type: string };

export type NowPlaying = {
  trackId: string | null;
  name: string;
  artists: string;
  progressMs: number;
  durationMs: number;
  isPlaying: boolean;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getDevices(): Promise<Device[]> {
  const r = await spotify<{ devices: Device[] }>('/me/player/devices');
  return r.devices ?? [];
}

let deviceId: string | null = null;

/**
 * Make sure Spotify is ready to play on this phone: use the active device,
 * else move playback to the phone, else open the Spotify app and wait for it.
 */
export async function ensureActiveDevice(): Promise<string | null> {
  const pick = (ds: Device[]) =>
    ds.find((d) => d.is_active && d.id) ?? ds.find((d) => d.type === 'Smartphone' && d.id) ?? null;

  let d = pick(await getDevices());
  if (!d) {
    await Linking.openURL('spotify:').catch(() => undefined);
    for (let i = 0; i < 10 && !d; i++) {
      await sleep(1000);
      d = pick(await getDevices());
    }
  }
  if (!d?.id) {
    throw new SpotifyError(404, 'NO_ACTIVE_DEVICE', 'Open Spotify on your phone, then try again.');
  }
  if (!d.is_active) {
    await spotify('/me/player', { method: 'PUT', body: { device_ids: [d.id], play: false } });
  }
  deviceId = d.id;
  return d.id;
}

async function withDevice<T>(fn: (id: string | undefined) => Promise<T>): Promise<T> {
  try {
    return await fn(deviceId ?? undefined);
  } catch (e) {
    if (e instanceof SpotifyError && e.status === 404) {
      await ensureActiveDevice();
      return fn(deviceId ?? undefined);
    }
    throw e;
  }
}

/** Play this song right now (used for the first song and for skips). */
export function playTrack(uri: string, positionMs = 0) {
  return withDevice((id) =>
    spotify('/me/player/play', { method: 'PUT', query: { device_id: id }, body: { uris: [uri], position_ms: positionMs } }),
  );
}

/** Add a song to play after the current one ends. */
export function queueTrack(uri: string) {
  return withDevice((id) => spotify('/me/player/queue', { method: 'POST', query: { uri, device_id: id } }));
}

export function pause() {
  return withDevice((id) => spotify('/me/player/pause', { method: 'PUT', query: { device_id: id } }));
}

export function resume() {
  return withDevice((id) => spotify('/me/player/play', { method: 'PUT', query: { device_id: id } }));
}

export async function currentlyPlaying(): Promise<NowPlaying | null> {
  const r = await spotify<{
    is_playing: boolean;
    progress_ms: number | null;
    item: { id: string; name: string; duration_ms: number; artists: { name: string }[] } | null;
  } | undefined>('/me/player/currently-playing');
  if (!r || !r.item) return null;
  return {
    trackId: r.item.id,
    name: r.item.name,
    artists: r.item.artists.map((a) => a.name).join(', '),
    progressMs: r.progress_ms ?? 0,
    durationMs: r.item.duration_ms,
    isPlaying: r.is_playing,
  };
}
