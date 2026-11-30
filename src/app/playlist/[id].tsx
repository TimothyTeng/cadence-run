/** One playlist's songs with BPM badges, matches highlighted, and tap-tempo overrides. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconChevronLeft } from '../../components/Icons';
import { BpmBadge, Card, PillButton, T, Tag } from '../../components/ui';
import { clearManualBpm, resolveBpms } from '../../bpm/cache';
import { useLibrary } from '../../bpm/library';
import { bpmLabel, countMatches, matches, type Track } from '../../bpm/match';
import { matchOf, strideFn, useSettings } from '../../db/settings';
import { cadenceFor, formatPace } from '../../run/cadence';
import { getLikedTracks, getPlaylistTracks } from '../../spotify/library';
import { C, F } from '../../theme/theme';

export default function PlaylistDetail() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings, calibration } = useSettings();
  const lib = useLibrary();
  const isCurrent = lib.source?.id === id;
  const [own, setOwn] = useState<Track[]>([]);
  const [loading, setLoading] = useState(!isCurrent);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tapFor, setTapFor] = useState<string | null>(null);

  useEffect(() => {
    if (isCurrent) return;
    (async () => {
      try {
        const raw = id === 'liked' ? await getLikedTracks() : await getPlaylistTracks(id);
        setOwn(await resolveBpms(raw, (done, total) => setProgress({ done, total })));
      } catch (e) {
        setError(String((e as Error)?.message ?? e));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isCurrent]);

  const tracks = isCurrent ? lib.tracks : own;
  const match = matchOf(settings);
  const pace = settings.simplePaceSec;
  const cadence = Math.round(cadenceFor(strideFn(calibration, settings.heightCm)(pace), pace));
  const n = useMemo(() => countMatches(tracks, cadence, match), [tracks, cadence, match]);
  const known = tracks.filter((t) => t.bpm != null).length;

  const setBpm = (trackId: string, bpm: number | null) => {
    if (isCurrent) lib.setTrackBpm(trackId, bpm);
    else {
      useLibrary.getState().setTrackBpm(trackId, bpm); // writes the cache
      setOwn(own.map((t) => (t.id === trackId ? { ...t, bpm } : t)));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: insets.top + 12, paddingHorizontal: 12, paddingBottom: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <IconChevronLeft />
        </Pressable>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: C.text, flex: 1 }} numberOfLines={1}>
          {name ?? 'Playlist'}
        </Text>
      </View>

      <FlatList
        data={tracks}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, gap: 8 }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 6 }}>
            <Card accent style={{ gap: 4 }}>
              <Text style={T.bodySemi}>
                {n} of {tracks.length} songs fit {cadence} BPM
              </Text>
              <Text style={[T.caption, { color: C.muted2 }]}>
                At your {formatPace(pace)} /km pace{settings.allowHalfDouble ? ', counting half-time songs' : ''}. {known} songs have a BPM. Tap a song to set its BPM by tapping along.
              </Text>
            </Card>
            {loading ? (
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <ActivityIndicator color={C.accent} />
                <Text style={T.small}>{progress ? `Finding BPMs… ${progress.done}/${progress.total}` : 'Loading songs…'}</Text>
              </View>
            ) : null}
            {error ? <Text style={[T.small, { color: C.chip }]}>{error}</Text> : null}
          </View>
        }
        renderItem={({ item: t }) => {
          const fit = matches(t.bpm, cadence, match);
          return (
            <View>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Set this song's BPM by tapping along"
                onPress={() => setTapFor(tapFor === t.id ? null : t.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: fit ? C.accentSurface : C.surface, borderWidth: 1, borderColor: fit ? C.accentBorder : C.border }}
              >
                <BpmBadge bpm={t.bpm} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[T.bodySemi, { fontSize: 14 }]} numberOfLines={1}>
                    {t.name}
                  </Text>
                  <Text style={T.caption} numberOfLines={1}>
                    {t.artists}
                    {t.bpm != null ? ` · ${bpmLabel(t.bpm, cadence, settings.allowHalfDouble)}` : ' · BPM unknown'}
                  </Text>
                </View>
                {fit ? <Tag text="Match" on /> : null}
              </Pressable>
              {tapFor === t.id ? (
                <TapTempo
                  initial={t.bpm}
                  onSave={(bpm) => {
                    setBpm(t.id, bpm);
                    setTapFor(null);
                  }}
                  onReset={() => {
                    clearManualBpm(t.id);
                    setTapFor(null);
                  }}
                />
              ) : null}
            </View>
          );
        }}
      />

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 16, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border }}>
        <PillButton
          title={isCurrent ? 'Running with this playlist' : 'Use for running'}
          variant={isCurrent ? 'outline' : 'accent'}
          onPress={async () => {
            if (isCurrent) return router.navigate('/setup');
            await lib.select({ kind: id === 'liked' ? 'liked' : 'playlist', id, name: name ?? 'Playlist' });
            router.navigate('/setup');
          }}
        />
      </View>
    </View>
  );
}

/** Tap along with the song; the average gap between taps gives the BPM. */
function TapTempo({ initial, onSave, onReset }: { initial: number | null; onSave: (bpm: number) => void; onReset: () => void }) {
  const taps = useRef<number[]>([]);
  const [bpm, setBpm] = useState<number | null>(null);
  const tap = () => {
    const now = Date.now();
    const t = taps.current;
    if (t.length && now - t[t.length - 1] > 2000) t.length = 0; // pause → start over
    t.push(now);
    if (t.length > 9) t.shift();
    if (t.length >= 3) {
      const avg = (t[t.length - 1] - t[0]) / (t.length - 1);
      setBpm(Math.round((60000 / avg) * 10) / 10);
    }
  };
  return (
    <Card style={{ marginTop: 6, gap: 10, alignItems: 'center' }}>
      <Text style={[T.caption, { color: C.muted2, textAlign: 'center' }]}>
        Play the song and tap the big button on every beat (or every step).{initial != null ? ` Current: ${Math.round(initial)} BPM.` : ''}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tap on the beat"
        onPressIn={tap}
        style={({ pressed }) => ({ width: 120, height: 120, borderRadius: 60, backgroundColor: pressed ? C.chip : C.accent, alignItems: 'center', justifyContent: 'center' })}
      >
        <Text style={{ fontFamily: F.display, fontSize: 32, color: C.onAccent }}>{bpm != null ? Math.round(bpm) : 'Tap'}</Text>
        {bpm != null ? <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.onAccent }}>BPM</Text> : null}
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
        <PillButton title="Reset" variant="outline" height={44} onPress={onReset} style={{ flex: 1 }} />
        <PillButton title="Save BPM" height={44} disabled={bpm == null} onPress={() => bpm != null && onSave(bpm)} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}
