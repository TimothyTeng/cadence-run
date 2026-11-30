/**
 * Optional fallback: GetSongBPM search by title + artist.
 * Needs a free key in EXPO_PUBLIC_GETSONGBPM_KEY; skipped when not set.
 * Their API terms ask for a visible backlink — Settings shows one.
 */
const KEY = process.env.EXPO_PUBLIC_GETSONGBPM_KEY ?? '';

export const getSongBpmEnabled = () => !!KEY;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]| - .*$/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export async function lookupBpm(title: string, artist: string): Promise<number | null> {
  if (!KEY) return null;
  const lookup = `song:${norm(title)} artist:${norm(artist.split(',')[0])}`;
  const url = `https://api.getsong.co/search/?api_key=${encodeURIComponent(KEY)}&type=both&lookup=${encodeURIComponent(lookup)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const hit = Array.isArray(json?.search) ? json.search[0] : null;
    const bpm = Number(hit?.tempo);
    return bpm > 0 ? bpm : null;
  } catch {
    return null;
  }
}
