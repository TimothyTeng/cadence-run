/** Live run (design: Run.dc.html). */
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconEq, IconMinus, IconNext, IconPause, IconPlay, IconPlus, IconSliders } from '../components/Icons';
import { RouteMap } from '../components/RouteMap';
import { BpmBadge, Card, PillButton, RoundButton, Stat, T } from '../components/ui';
import { useSettings } from '../db/settings';
import { formatDuration, formatPace, PACE_STEP_SEC } from '../run/cadence';
import { adjustPace, currentTarget, finishRun, nextSong, pauseRun, resumeRun, resetRun, useRun } from '../run/engine';
import { segmentProgress } from '../run/segmentTracker';
import { lengthLabel } from '../training/workout';
import { C, F, R } from '../theme/theme';

export default function RunScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const r = useRun();
  const weight = useSettings((s) => s.settings.weightKg);
  const t = currentTarget();

  useEffect(() => {
    if (r.status === 'finished') {
      const id = r.lastRunId;
      resetRun();
      if (id) router.replace(`/summary/${id}`);
      else router.replace('/');
    }
  }, [r.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const confirmFinish = () =>
    Alert.alert('Finish run?', 'Your run will be saved and your stride updated.', [
      { text: 'Keep running', style: 'cancel' },
      { text: 'Finish', style: 'destructive', onPress: () => finishRun() },
    ]);

  if (r.status === 'idle') {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 24, paddingTop: insets.top + 40, gap: 16 }}>
        <Text style={T.h2}>Run not started</Text>
        {r.error ? <Text style={[T.body, { color: C.muted2 }]}>{r.error}</Text> : null}
        <PillButton title="Back" onPress={() => router.back()} />
      </View>
    );
  }
  if (r.status === 'starting') {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <ActivityIndicator color={C.accent} size="large" />
        <Text style={T.small}>Getting GPS, steps and Spotify ready…</Text>
      </View>
    );
  }

  const paused = r.status === 'paused';
  const seg = t?.seg;
  const prog = seg ? segmentProgress(seg, r.tracker, r.meters, r.elapsedSec) : null;
  const diff = t && r.paceNowSec ? Math.round(t.paceSec - r.paceNowSec) : null; // + = faster than target
  const w = diff == null ? 0 : Math.min(50, Math.abs(diff) * 4);
  const avgPace = r.meters > 20 ? r.elapsedSec / (r.meters / 1000) : null;
  const nextKm = Math.floor(r.meters / 1000) + 1;
  const toNextKm = nextKm - r.meters / 1000;
  const np = r.nowPlaying;
  const songFrac = np && np.durationMs ? Math.min(1, np.progressMs / np.durationMs) : 0;
  const multi = r.segs.length > 1;

  const metrics = [
    { label: 'Avg pace', value: formatPace(avgPace), unit: '/km' },
    { label: 'Cadence', value: r.cadenceNow ? String(Math.round(r.cadenceNow)) : '–', unit: 'spm' },
    { label: 'Steps', value: String(Math.round(r.steps)), unit: '' },
    { label: 'Last km', value: r.kmSplits.length ? formatPace(r.kmSplits[r.kmSplits.length - 1]) : '–', unit: '' },
    { label: 'Elevation', value: `+${Math.round(r.elevationGain)}`, unit: 'm' },
    { label: 'Calories', value: String(Math.round(weight * (r.meters / 1000))), unit: 'kcal' },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 20, gap: 12 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderColor: C.border, borderWidth: 1, borderRadius: R.pill, paddingVertical: 6, paddingHorizontal: 10 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.gpsGood ? C.accent : C.chip }} />
          <Text style={{ fontFamily: F.semibold, fontSize: 12, color: C.muted2 }}>{r.gpsGood ? 'GPS strong · Steps synced' : 'Finding GPS…'}</Text>
        </View>
        <View
          style={{
            borderRadius: R.pill,
            paddingVertical: 6,
            paddingHorizontal: 10,
            backgroundColor: paused ? C.chip : 'transparent',
            borderWidth: paused ? 0 : 1,
            borderColor: C.accentBorder,
          }}
        >
          <Text style={{ fontFamily: F.semibold, fontSize: 12, color: paused ? C.onAccent : C.accent }}>{paused ? 'Paused · hold to finish' : 'Running'}</Text>
        </View>
      </View>

      <View>
        <RouteMap route={r.route} label={`Map of your route so far, ${(r.meters / 1000).toFixed(2)} km`} />
        <View style={{ position: 'absolute', left: 10, bottom: 10, backgroundColor: C.chip, borderRadius: R.pill, paddingVertical: 5, paddingHorizontal: 10 }}>
          <Text style={{ fontFamily: F.semibold, fontSize: 12, color: C.onAccent }}>
            Km {nextKm} in {toNextKm.toFixed(2)} km
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ gap: 2 }}>
          <Text style={T.caption}>Distance</Text>
          <Text>
            <Text style={{ fontFamily: F.display, fontSize: 56, color: C.text, letterSpacing: -1.6 }}>{(r.meters / 1000).toFixed(2)}</Text>
            <Text style={{ fontFamily: F.body, fontSize: 16, color: C.muted }}> km</Text>
          </Text>
        </View>
        <View style={{ gap: 2, alignItems: 'flex-end' }}>
          <Text style={T.caption}>Time</Text>
          <Text style={{ fontFamily: F.displaySemi, fontSize: 32, color: C.text }}>{formatDuration(r.elapsedSec)}</Text>
        </View>
      </View>

      {multi && seg && prog ? (
        <Card style={{ gap: 8, padding: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={T.bodySemi}>{r.planComplete ? 'Plan complete' : seg.label}</Text>
            <Text style={T.caption}>
              {prog.remainingSec != null
                ? `${formatDuration(prog.remainingSec)} left`
                : `${Math.round(prog.remainingMeters ?? 0)} m left`}
              {r.segs[r.tracker.index + 1] ? ` · then ${r.segs[r.tracker.index + 1].label} ${lengthLabel(r.segs[r.tracker.index + 1].length)}` : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={`Stage ${r.tracker.index + 1} of ${r.segs.length}`}>
            {r.segs.map((s, i) => {
              const f = i < r.tracker.index || r.tracker.finished ? 1 : i === r.tracker.index ? prog.fraction : 0;
              return (
                <View key={i} style={{ flex: Math.max(0.4, Math.min(3, s.estSec / 180)), height: 6, borderRadius: 3, backgroundColor: C.border, overflow: 'hidden' }}>
                  <View style={{ width: `${f * 100}%`, height: 6, backgroundColor: i === r.tracker.index ? C.accent : C.accentBorder }} />
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      <Card accent style={{ gap: 8, paddingVertical: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text>
            <Text style={{ fontFamily: F.display, fontSize: 22, color: C.text }}>{formatPace(r.paceNowSec)}</Text>
            <Text style={[T.small, { color: C.muted2 }]}> /km now</Text>
          </Text>
          <Text style={{ fontFamily: F.semibold, fontSize: 13, color: diff != null && diff < 0 ? C.chip : C.accent }}>
            {diff == null ? 'Finding pace…' : diff > 0 ? `${diff} s ahead` : diff < 0 ? `${-diff} s behind` : 'On pace'}
          </Text>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: C.border }}>
          <View style={{ position: 'absolute', left: '50%', top: -3, width: 2, height: 14, backgroundColor: C.chip }} />
          <View
            style={{
              position: 'absolute',
              height: 8,
              borderRadius: 4,
              width: `${w}%`,
              left: `${diff != null && diff >= 0 ? 50 : 50 - w}%`,
              backgroundColor: diff != null && diff < 0 ? C.chip : C.accent,
            }}
          />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <RoundButton label="Slower target, add 5 seconds per km" variant="surface" onPress={() => adjustPace(PACE_STEP_SEC)}>
            <IconMinus size={18} />
          </RoundButton>
          <View style={{ alignItems: 'center', gap: 1 }}>
            <Text style={[T.bodySemi]}>Target {formatPace(t?.paceSec)} /km</Text>
            <Text style={[T.caption, { color: C.muted2 }]}>music at {t ? Math.round(t.cadence) : '–'} BPM</Text>
          </View>
          <RoundButton label="Faster target, remove 5 seconds per km" variant="surface" onPress={() => adjustPace(-PACE_STEP_SEC)}>
            <IconPlus size={18} />
          </RoundButton>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {metrics.map((m) => (
          <Card key={m.label} style={{ width: '31.5%', padding: 8, paddingHorizontal: 10, borderRadius: 12, gap: 2 }}>
            <Text style={T.tiny}>{m.label}</Text>
            <Stat value={m.value} unit={m.unit || undefined} size={18} />
          </Card>
        ))}
      </View>

      <Card style={{ paddingVertical: 10, paddingHorizontal: 12, gap: 8 }}>
        {r.musicError ? (
          <Text style={[T.caption, { color: C.chip }]}>{r.musicError}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BpmBadge bpm={np?.bpm ?? null} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[T.bodySemi, { fontSize: 14 }]} numberOfLines={1}>
              {np?.name ?? 'Waiting for Spotify…'}
            </Text>
            <Text style={T.caption} numberOfLines={1}>
              {np ? `${np.artists}${r.cadenceNow ? ` · you're at ${Math.round(r.cadenceNow)} spm` : ''}` : 'Songs start once Spotify is ready'}
            </Text>
          </View>
          <IconEq />
        </View>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: C.border }}>
          <View style={{ width: `${songFrac * 100}%`, height: 4, borderRadius: 2, backgroundColor: C.accent }} />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/adjust')} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.accentBorder, alignItems: 'center', justifyContent: 'center' }}>
            <IconSliders />
          </View>
          <Text style={{ fontFamily: F.medium, fontSize: 12, color: C.text }}>Pace &amp; song</Text>
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={paused ? 'Resume run. Hold to finish.' : 'Pause run'}
            onPress={() => (paused ? resumeRun() : pauseRun())}
            onLongPress={paused ? confirmFinish : undefined}
            delayLongPress={600}
            style={({ pressed }) => ({ width: 80, height: 80, borderRadius: 40, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}
          >
            {paused ? <IconPlay size={30} /> : <IconPause size={30} />}
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" onPress={() => nextSong()} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.accentBorder, alignItems: 'center', justifyContent: 'center' }}>
            <IconNext />
          </View>
          <Text style={{ fontFamily: F.medium, fontSize: 12, color: C.text }}>Next song</Text>
        </Pressable>
      </View>
      {paused ? <PillButton title="Finish run" variant="outline" onPress={confirmFinish} /> : null}
    </ScrollView>
  );
}
