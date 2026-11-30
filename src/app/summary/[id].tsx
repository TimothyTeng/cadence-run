/** Run summary: route, stats, km splits, and each stage's target vs actual. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconMusic } from '../../components/Icons';
import { RouteMap } from '../../components/RouteMap';
import { Card, LabeledStat, PillButton, T } from '../../components/ui';
import { deleteRun, getRun } from '../../db/runs';
import { useSettings } from '../../db/settings';
import { stepsPerKm } from '../../run/calibration';
import { formatDuration, formatPace } from '../../run/cadence';
import { C, F } from '../../theme/theme';

export default function Summary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cal = useSettings((s) => s.calibration);
  const height = useSettings((s) => s.settings.heightCm);
  const weight = useSettings((s) => s.settings.weightKg);
  const run = getRun(id);

  if (!run) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 20, paddingTop: insets.top + 40, gap: 12 }}>
        <Text style={T.h2}>Run not found</Text>
        <PillButton title="Home" onPress={() => router.replace('/')} />
      </View>
    );
  }

  const pace = run.meters > 0 ? run.seconds / (run.meters / 1000) : null;
  const fastest = run.kmSplits.length ? Math.min(...run.kmSplits) : null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: insets.bottom + 24, gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text style={T.small}>
          {new Date(run.startedAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} ·{' '}
          {new Date(run.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
        </Text>
        <Text style={T.h1}>{run.name}</Text>
      </View>

      <RouteMap route={run.route} height={200} label={`Route map, ${(run.meters / 1000).toFixed(2)} km`} />

      <Card style={{ gap: 14, padding: 16 }}>
        <View style={{ flexDirection: 'row' }}>
          <LabeledStat label="Distance" value={(run.meters / 1000).toFixed(2)} unit="km" size={24} />
          <LabeledStat label="Time" value={formatDuration(run.seconds)} size={24} />
          <LabeledStat label="Avg pace" value={formatPace(pace)} unit="/km" size={24} />
        </View>
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 }}>
          <LabeledStat label="Cadence" value={run.avgCadence} unit="spm" />
          <LabeledStat label="Elevation" value={`+${run.elevationGain}`} unit="m" />
          <LabeledStat label="Calories" value={Math.round(weight * (run.meters / 1000))} unit="kcal" />
        </View>
      </Card>

      <Card accent style={{ gap: 4 }}>
        <Text style={T.bodySemi}>Stride now {Math.round(stepsPerKm(cal, pace ?? undefined, height))} steps per km at this pace</Text>
        <Text style={[T.caption, { color: C.muted2 }]}>
          This run: {run.meters > 0 ? Math.round(run.steps / (run.meters / 1000)) : '–'} steps per km over {run.steps} steps. Cadence uses it to set the BPM for your next run.
        </Text>
      </Card>

      {run.segments.length > 1 ? (
        <>
          <Text style={T.h2}>Stages</Text>
          <Card style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
            {run.segments.map((g, i) => {
              const actualPace = g.meters > 0 ? g.seconds / (g.meters / 1000) : null;
              const actualCad = g.seconds > 0 ? Math.round(g.steps / (g.seconds / 60)) : null;
              const off = actualPace != null ? Math.round(actualPace - g.targetPaceSec) : null;
              return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.border }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[T.bodySemi, { fontSize: 14 }]}>{g.label}</Text>
                    <Text style={T.caption}>
                      Target {formatPace(g.targetPaceSec)} · {g.targetCadence} spm
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text style={{ fontFamily: F.displaySemi, fontSize: 16, color: C.text }}>{formatPace(actualPace)}</Text>
                    <Text style={[T.caption, { color: off != null && Math.abs(off) <= 5 ? C.accent : C.muted2 }]}>
                      {off == null ? '' : Math.abs(off) <= 5 ? 'on target' : off < 0 ? `${-off}s fast` : `${off}s slow`}
                      {actualCad ? ` · ${actualCad} spm` : ''}
                    </Text>
                  </View>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      {run.kmSplits.length ? (
        <>
          <Text style={T.h2}>Splits</Text>
          <Card style={{ gap: 8 }}>
            {run.kmSplits.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={[T.caption, { width: 36 }]}>Km {i + 1}</Text>
                <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: C.border }}>
                  <View style={{ width: `${fastest ? Math.min(100, (fastest / s) * 100) : 0}%`, height: 8, borderRadius: 4, backgroundColor: s === fastest ? C.accent : C.accentBorder }} />
                </View>
                <Text style={{ fontFamily: F.displaySemi, fontSize: 14, color: C.text, width: 44, textAlign: 'right' }}>{formatPace(s)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 }}>
        <IconMusic />
        <Text style={[T.caption, { color: C.muted2, flex: 1 }]}>
          {run.music.playlistName} · {run.music.songs} songs{run.music.avgBpm ? ` · avg ${run.music.avgBpm} BPM` : ''}
        </Text>
      </View>

      <PillButton title="Done" onPress={() => router.replace('/')} />
      <PillButton
        title="Delete run"
        variant="outline"
        height={44}
        onPress={() =>
          Alert.alert('Delete this run?', 'It will be removed from your history. Your learned stride is kept.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: () => {
                deleteRun(run.id);
                router.replace('/');
              },
            },
          ])
        }
      />
    </ScrollView>
  );
}
