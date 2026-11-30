/** Thin typed wrapper over the Spotify Web API. */
import { getAccessToken } from './auth';

const BASE = 'https://api.spotify.com/v1';

export class SpotifyError extends Error {
  constructor(
    public status: number,
    public reason: string,
    message: string,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function spotify<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown; query?: Record<string, string | number | undefined> } = {},
  attempt = 0,
): Promise<T> {
  const token = await getAccessToken(attempt > 0);
  if (!token) throw new SpotifyError(401, 'NOT_CONNECTED', 'Connect Spotify first');

  const url = new URL(path.startsWith('http') ? path : BASE + path);
  for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));

  const res = await fetch(url.toString(), {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  if (res.status === 401 && attempt === 0) return spotify<T>(path, init, 1);
  if (res.status === 429 && attempt < 3) {
    const wait = Number(res.headers.get('Retry-After') ?? '2');
    await sleep(Math.min(30, wait) * 1000);
    return spotify<T>(path, init, attempt + 1);
  }
  if (res.status === 204 || res.status === 202) return undefined as T;

  const text = await res.text();
  const json = text ? safeJson(text) : undefined;
  if (!res.ok) {
    const err = (json as { error?: { message?: string; reason?: string } } | undefined)?.error;
    throw new SpotifyError(res.status, err?.reason ?? String(res.status), err?.message ?? `Spotify error ${res.status}`);
  }
  return json as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Follow `next` links, collecting items, up to `max`. */
export async function paged<T>(firstPath: string, query: Record<string, string | number>, max = 500): Promise<T[]> {
  const out: T[] = [];
  let page = await spotify<{ items: T[]; next: string | null }>(firstPath, { query });
  out.push(...(page.items ?? []));
  while (page.next && out.length < max) {
    page = await spotify<{ items: T[]; next: string | null }>(page.next);
    out.push(...(page.items ?? []));
  }
  return out.slice(0, max);
}
