/** Home — past runs & stats (design: Main.dc.html). */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconChevronRight, IconMusic, IconPulse, IconSliders } from '../../components/Icons';
import { RouteThumb } from '../../components/RouteMap';
import { Banner, Card, LabeledStat, RoundButton, Stat, T } from '../../components/ui';
import { bestEffort, listRuns, type RunRecord } from '../../db/runs';
import { useSettings } from '../../db/settings';
import { isCalibrated, stepsPerKm } from '../../run/calibration';
import { formatDuration, formatPace } from '../../run/cadence';
import { useSpotifyAuth } from '../../spotify/auth';
import { C, F } from '../../theme/theme';

const DAY = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function startOfWeek(d = new Date()) {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); // Monday
  return s;
}

const fmtDate = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const cal = useSettings((s) => s.calibration);
  const height = useSettings((s) => s.settings.heightCm);
  const connected = useSpotifyAuth((s) => s.connected);

  useFocusEffect(
    useCallback(() => {
      setRuns(listRuns(200));
    }, []),
  );

  const week = useMemo(() => {
    const start = startOfWeek().getTime();
    const end = start + 7 * 86400_000;
    const inWeek = runs.filter((r) => r.startedAt >= start && r.startedAt < end);
    const km = Array(7).fill(0) as number[];
    for (const r of inWeek) km[(new Date(r.startedAt).getDay() + 6) % 7] += r.meters / 1000;
    const meters = inWeek.reduce((a, r) => a + r.meters, 0);
    const secs = inWeek.reduce((a, r) => a + r.seconds, 0);
    const steps = inWeek.reduce((a, r) => a + r.steps, 0);
    const endLabel = new Date(end - 86400_000);
    return {
      km,
      total: meters / 1000,
      count: inWeek.length,
      pace: meters > 0 ? secs / (meters / 1000) : null,
      cadence: secs > 0 ? Math.round(steps / (secs / 60)) : null,
      range: `${new Date(start).getDate()} – ${endLabel.getDate()} ${endLabel.toLocaleDateString(undefined, { month: 'short' })}`,
    };
  }, [runs]);

  const maxDay = Math.max(1, ...week.km);
  const spk = Math.round(stepsPerKm(cal, undefined, height));
  const b5 = bestEffort(runs, 5000);
  const b10 = bestEffort(runs, 10000);
  const longest = runs.reduce((m, r) => Math.max(m, r.meters), 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingHorizontal: 20, paddingBottom: 24, gap: 18 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ gap: 4 }}>
          <Text style={T.small}>
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
          <Text style={T.h1}>Your runs</Text>
        </View>
        <RoundButton label="Settings" variant="surface" onPress={() => router.push('/settings')}>
          <IconSliders size={20} />
        </RoundButton>
      </View>

      {!connected ? (
        <Banner
          text="Connect Spotify to pick songs that match your cadence."
          action="Connect"
          onAction={() => router.push('/playlists')}
        />
      ) : null}

      <Card style={{ padding: 18, gap: 14, borderRadius: 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={T.overline}>This week</Text>
          <Text style={T.small}>{week.range}</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Stat value={week.total.toFixed(1)} unit="km" size={48} style={{ letterSpacing: -1.4, fontFamily: F.display }} />
          <View
            style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 64 }}
            accessibilityLabel={`Kilometres per day: ${week.km.map((k, i) => `${DAY[i]} ${k.toFixed(1)}`).join(', ')}`}
          >
            {week.km.map((k, i) => (
              <View key={i} style={{ alignItems: 'center', gap: 4 }}>
                <View
                  style={{
                    width: 10,
                    borderRadius: 5,
                    height: k ? Math.round(10 + (k / maxDay) * 34) : 4,
                    backgroundColor: k ? C.accent : C.border,
                  }}
                />
                <Text style={T.tiny}>{DAY[i]}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 14 }}>
          <LabeledStat label="Runs" value={week.count} />
          <LabeledStat label="Avg pace" value={formatPace(week.pace)} unit="/km" />
          <LabeledStat label="Avg cadence" value={week.cadence ?? '–'} unit="spm" />
        </View>
      </Card>

      <Card accent style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
          <IconPulse />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={T.bodySemi}>{spk} steps per km</Text>
          <Text style={[T.caption, { color: C.muted2 }]}>
            {isCalibrated(cal)
              ? `Your stride, from GPS + step counter over ${cal.runs} run${cal.runs === 1 ? '' : 's'}`
              : 'Estimated from your height — learned as you run'}
          </Text>
        </View>
        <Pressable accessibilityRole="link" onPress={() => router.push('/setup')} hitSlop={12}>
          <Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.accent }}>Use</Text>
        </Pressable>
      </Card>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
        <Text style={T.h2}>Recent runs</Text>
      </View>

      {runs.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
          <Text style={T.bodySemi}>No runs yet</Text>
          <Text style={[T.small, { textAlign: 'center' }]}>Tap Run to set a pace and start. Each run teaches Cadence your stride.</Text>
        </Card>
      ) : (
        runs.slice(0, 5).map((r) => (
          <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push(`/summary/${r.id}`)}>
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <RouteThumb route={r.route} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.bodySemi}>{r.name}</Text>
                  <Text style={T.caption}>
                    {fmtDate(r.startedAt)} · {fmtTime(r.startedAt)}
                  </Text>
                </View>
                <IconChevronRight />
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <LabeledStat label="Distance" value={`${(r.meters / 1000).toFixed(1)} km`} size={16} />
                <LabeledStat label="Time" value={formatDuration(r.seconds)} size={16} />
                <LabeledStat label="Pace" value={formatPace(r.seconds / (r.meters / 1000))} size={16} />
                <LabeledStat label="Cadence" value={r.avgCadence} size={16} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 }}>
                <IconMusic />
                <Text style={[T.caption, { color: C.muted2, flex: 1 }]} numberOfLines={1}>
                  {r.music.playlistName} · {r.music.songs} songs{r.music.avgBpm ? ` at ${r.music.avgBpm} BPM` : ''}
                </Text>
              </View>
            </Card>
          </Pressable>
        ))
      )}

      <Text style={[T.h2, { marginTop: 4 }]}>Personal bests</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[
          { label: '5K', value: b5 ? formatDuration(b5) : '–' },
          { label: '10K', value: b10 ? formatDuration(b10) : '–' },
          { label: 'Longest', value: longest ? `${(longest / 1000).toFixed(1)} km` : '–' },
        ].map((b) => (
          <Card key={b.label} style={{ flex: 1, padding: 12, borderRadius: 14, gap: 2 }}>
            <Text style={T.caption}>{b.label}</Text>
            <Stat value={b.value} />
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}
