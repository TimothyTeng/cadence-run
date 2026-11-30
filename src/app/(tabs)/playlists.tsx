/**
 * Playlists — find music for your cadence (design: Playlists.dc.html).
 *
 * Spotify only lets apps read the songs of playlists you own (plus Liked
 * Songs), so other people's playlists can be searched and saved but not
 * BPM-filtered. "Discover" fills that gap: songs similar to yours at your
 * BPM, added to your own "Cadence Mix" playlist.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconChevronRight, IconHeart, IconMusic, IconSearch, IconSparkle } from '../../components/Icons';
import { Banner, Card, Chip, PillButton, T } from '../../components/ui';
import { resolveBpms } from '../../bpm/cache';
import { useLibrary } from '../../bpm/library';
import { effectiveBpm, type Track } from '../../bpm/match';
import { recommend } from '../../bpm/reccobeats';
import { strideFn, useSettings } from '../../db/settings';
import { cadenceFor } from '../../run/cadence';
import { useSpotifyAuth, useSpotifyLogin, redirectUri } from '../../spotify/auth';
import {
  addToPlaylist,
  ensureCadenceMix,
  getLikedCount,
  getMyPlaylists,
  isSaved,
  savePlaylist,
  searchPlaylists,
  unsavePlaylist,
  type Playlist,
} from '../../spotify/library';
import { C, F, R } from '../../theme/theme';

type Range = { id: string; label: string; lo: number; hi: number };

export default function Playlists() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const connected = useSpotifyAuth((s) => s.connected);
  const login = useSpotifyLogin();
  const { settings, calibration } = useSettings();
  const { source, tracks, mixId, setMixId, select } = useLibrary();

  const myBpm = Math.round(cadenceFor(strideFn(calibration, settings.heightCm)(settings.simplePaceSec), settings.simplePaceSec));
  const ranges: Range[] = [
    { id: 'mine', label: `Your pace · ${myBpm}`, lo: myBpm - settings.tolerance, hi: myBpm + settings.tolerance },
    { id: 'a', label: '150–160', lo: 150, hi: 160 },
    { id: 'b', label: '160–170', lo: 160, hi: 170 },
    { id: 'c', label: '170–180', lo: 170, hi: 180 },
    { id: 'd', label: '180+', lo: 180, hi: 200 },
  ];
  const [rangeId, setRangeId] = useState('mine');
  const range = ranges.find((r) => r.id === rangeId) ?? ranges[0];
  const inRange = useCallback(
    (bpm: number | null) => {
      if (bpm == null) return false;
      const mid = (range.lo + range.hi) / 2;
      const eff = effectiveBpm(bpm, mid, settings.allowHalfDouble);
      return eff >= range.lo && eff <= range.hi;
    },
    [range.lo, range.hi, settings.allowHalfDouble],
  );

  // --- your playlists ---
  const [mine, setMine] = useState<Playlist[]>([]);
  const [likedCount, setLikedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!connected) return;
      getMyPlaylists()
        .then(setMine)
        .catch((e) => setError(String(e?.message ?? e)));
      getLikedCount().then(setLikedCount).catch(() => undefined);
    }, [connected]),
  );

  // --- community search ---
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Playlist[]>([]);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [searching, setSearching] = useState(false);
  const runSearch = async (query: string) => {
    if (!connected) return;
    setSearching(true);
    try {
      const r = (await searchPlaylists(query || 'running')).filter((p) => !p.readable);
      setResults(r);
      const s = await isSaved(r.map((p) => p.uri));
      setSaved(Object.fromEntries(r.map((p, i) => [p.id, !!s[i]])));
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setSearching(false);
    }
  };
  useEffect(() => {
    if (!connected) return;
    const query = `running ${range.lo + Math.round((range.hi - range.lo) / 2)} bpm`;
    const id = setTimeout(() => runSearch(query), 0);
    return () => clearTimeout(id);
  }, [connected, rangeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSave = async (p: Playlist) => {
    const was = !!saved[p.id];
    setSaved({ ...saved, [p.id]: !was });
    try {
      if (was) await unsavePlaylist(p.uri);
      else await savePlaylist(p.uri);
    } catch (e) {
      setSaved({ ...saved, [p.id]: was });
      setError(String((e as Error)?.message ?? e));
    }
  };

  // --- discover ---
  const [disc, setDisc] = useState<Track[]>([]);
  const [discLoading, setDiscLoading] = useState(false);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const discover = async () => {
    const withBpm = tracks.filter((t) => t.bpm != null);
    const seeds = (withBpm.filter((t) => inRange(t.bpm)).length ? withBpm.filter((t) => inRange(t.bpm)) : withBpm)
      .sort(() => Math.random() - 0.5)
      .slice(0, 5)
      .map((t) => t.id);
    if (!seeds.length) return setError('Pick one of your playlists first — Discover finds songs like the ones you already run to.');
    setDiscLoading(true);
    try {
      const recs = await recommend(seeds, 60);
      const have = new Set(tracks.map((t) => t.id));
      const withTempo = await resolveBpms(recs.filter((t) => !have.has(t.id)));
      setDisc(withTempo.filter((t) => inRange(t.bpm)).slice(0, 12));
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setDiscLoading(false);
    }
  };
  const addToMix = async (t: Track) => {
    try {
      const id = await ensureCadenceMix(mixId);
      if (id !== mixId) setMixId(id);
      await addToPlaylist(id, [t.uri]);
      setAdded({ ...added, [t.id]: true });
      if (source?.id === id) useLibrary.getState().reload();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  };

  const fitsInSource = useMemo(() => tracks.filter((t) => inRange(t.bpm)).length, [tracks, inRange]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingHorizontal: 20, paddingBottom: 24, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={T.h1}>Playlists</Text>
        {connected ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accentSurface, borderColor: C.accentBorder, borderWidth: 1, borderRadius: R.pill, paddingVertical: 6, paddingHorizontal: 10 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent }} />
            <Text style={{ fontFamily: F.semibold, fontSize: 12, color: C.accent }}>Spotify connected</Text>
          </View>
        ) : null}
      </View>

      {!connected ? (
        <Card style={{ gap: 12, padding: 18, borderRadius: 20 }}>
          <Text style={T.h2}>Connect Spotify</Text>
          <Text style={[T.small, { color: C.muted2 }]}>
            Cadence reads your playlists, finds each song&apos;s BPM and plays the ones that match your steps. Spotify Premium is needed for playback.
          </Text>
          {login.missingClientId ? (
            <Text style={[T.caption, { color: C.muted2 }]}>
              Setup needed: add your Spotify Client ID as EXPO_PUBLIC_SPOTIFY_CLIENT_ID in .env and register the redirect URI {redirectUri} in the Spotify dashboard. See README.
            </Text>
          ) : null}
          <PillButton title="Connect Spotify" onPress={login.login} disabled={!login.canLogin} />
          {login.error ? <Text style={[T.caption, { color: C.chip }]}>{login.error}</Text> : null}
        </Card>
      ) : null}

      {error ? <Banner text={error} action="Dismiss" onAction={() => setError(null)} /> : null}

      {connected ? (
        <>
          <View>
            <View style={{ position: 'absolute', left: 14, top: 13, zIndex: 1 }}>
              <IconSearch />
            </View>
            <TextInput
              accessibilityLabel="Search community playlists"
              placeholder="Search playlists, genres, runners"
              placeholderTextColor={C.muted}
              value={q}
              onChangeText={setQ}
              onSubmitEditing={() => runSearch(q)}
              returnKeyType="search"
              style={{ height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface, color: C.text, fontFamily: F.body, fontSize: 15, paddingLeft: 42, paddingRight: 14 }}
            />
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {ranges.map((r) => (
              <Chip key={r.id} label={r.label} on={r.id === rangeId} onPress={() => setRangeId(r.id)} />
            ))}
          </ScrollView>

          {/* Discover (replaces the design's "Featured" card with something Spotify allows) */}
          <Card accent style={{ padding: 16, gap: 12, borderRadius: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <IconSparkle size={16} />
              <Text style={[T.overline, { color: C.accent }]}>Discover at {range.lo}–{range.hi} BPM</Text>
            </View>
            <Text style={[T.small, { color: C.muted2 }]}>
              Songs like the ones in {source?.name ?? 'your playlist'}, at your running tempo. Add the ones you like to your Cadence Mix playlist.
            </Text>
            {disc.map((t) => (
              <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[T.bodySemi, { fontSize: 14 }]} numberOfLines={1}>
                    {t.name}
                  </Text>
                  <Text style={T.caption} numberOfLines={1}>
                    {t.artists} · {t.bpm != null ? Math.round(t.bpm) : '–'} BPM
                  </Text>
                </View>
                <FollowButton on={!!added[t.id]} onLabel="Added" offLabel="Add" onPress={() => !added[t.id] && addToMix(t)} />
              </View>
            ))}
            <PillButton
              title={discLoading ? 'Finding songs…' : disc.length ? 'Find more' : 'Find songs at this BPM'}
              variant="light"
              height={44}
              onPress={discover}
              disabled={discLoading}
            />
            {mixId ? (
              <Pressable accessibilityRole="button" onPress={() => select({ kind: 'playlist', id: mixId, name: 'Cadence Mix' })}>
                <Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.accent, textAlign: 'center' }}>
                  {source?.id === mixId ? 'Running from Cadence Mix' : 'Run with Cadence Mix'}
                </Text>
              </Pressable>
            ) : null}
          </Card>

          <Text style={[T.h2, { marginTop: 4 }]}>From your Spotify</Text>
          <Text style={[T.small, { marginTop: -8 }]}>Songs are BPM-tagged so Cadence can pull the ones that fit your stride.</Text>

          <MyRow
            icon={<IconHeart />}
            name="Liked Songs"
            meta={`${likedCount ?? '…'} songs${source?.kind === 'liked' ? ` · ${fitsInSource} fit ${range.lo}–${range.hi} BPM` : ''}`}
            selected={source?.kind === 'liked'}
            onPress={() => router.push({ pathname: '/playlist/[id]', params: { id: 'liked', name: 'Liked Songs' } })}
          />
          {mine
            .filter((p) => p.readable)
            .map((p) => (
              <MyRow
                key={p.id}
                image={p.image}
                name={p.name}
                meta={`${p.total} songs${source?.id === p.id ? ` · ${fitsInSource} fit ${range.lo}–${range.hi} BPM` : ''}`}
                selected={source?.id === p.id}
                onPress={() => router.push({ pathname: '/playlist/[id]', params: { id: p.id, name: p.name } })}
              />
            ))}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
            <Text style={T.h2}>Community</Text>
            <Text style={T.small}>{searching ? 'Searching…' : `${results.length} playlists`}</Text>
          </View>
          <Text style={[T.caption, { marginTop: -8 }]}>
            Spotify only lets apps read playlists you own. Save one here, then add songs you like to your own playlist — or use Discover.
          </Text>
          {searching && !results.length ? <ActivityIndicator color={C.accent} /> : null}
          {results.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }}>
              <Pressable accessibilityRole="link" accessibilityLabel={`Open ${p.name} in Spotify`} onPress={() => Linking.openURL(p.uri)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                <Cover image={p.image} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={T.bodySemi} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={T.caption} numberOfLines={1}>
                    by {p.owner} · {p.total} songs
                  </Text>
                </View>
              </Pressable>
              <FollowButton on={!!saved[p.id]} onLabel="Saved" offLabel="Save" onPress={() => toggleSave(p)} />
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function Cover({ image, icon }: { image?: string | null; icon?: React.ReactNode }) {
  return (
    <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {image ? <Image source={{ uri: image }} style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors /> : (icon ?? <IconMusic size={22} />)}
    </View>
  );
}

function MyRow({ name, meta, image, icon, selected, onPress }: { name: string; meta: string; image?: string | null; icon?: React.ReactNode; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: selected ? C.accentSurface : C.surface, borderWidth: selected ? 1.5 : 1, borderColor: selected ? C.accent : C.border }}
    >
      <Cover image={image} icon={icon} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={T.bodySemi} numberOfLines={1}>
          {name}
        </Text>
        <Text style={T.caption} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <IconChevronRight />
    </Pressable>
  );
}

function FollowButton({ on, onLabel, offLabel, onPress }: { on: boolean; onLabel: string; offLabel: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{
        height: 36,
        minWidth: 80,
        paddingHorizontal: 14,
        borderRadius: R.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? 'transparent' : C.accent,
        borderWidth: 1,
        borderColor: on ? C.accentBorder : C.accent,
      }}
    >
      <Text style={{ fontFamily: F.semibold, fontSize: 13, color: on ? C.accent : C.onAccent }}>{on ? onLabel : offLabel}</Text>
    </Pressable>
  );
}
