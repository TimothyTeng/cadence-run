/** Set your run — Simple pace or Advanced plan (design: Setup.dc.html). */
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconChevronLeft, IconMinus, IconMusic, IconPlay, IconPlus } from '../../components/Icons';
import { Card, Chip, PaceStepper, PillButton, RoundButton, Segmented, Stat, T, Tag, Toggle } from '../../components/ui';
import { useLibrary } from '../../bpm/library';
import { countMatches, rankTracks } from '../../bpm/match';
import { matchOf, pacesOf, strideFn, useSettings } from '../../db/settings';
import { cadenceFor, clampPace, formatDuration, formatPace, PACE_STEP_SEC } from '../../run/cadence';
import { startRun, useRun } from '../../run/engine';
import { ZONE_LABEL, type Zone } from '../../training/paces';
import { makeTemplate, TEMPLATE_INFO } from '../../training/templates';
import {
  expandWorkout,
  freeRun,
  resolvePace,
  totals,
  uid,
  type Block,
  type Segment,
  type SegmentLength,
  type Workout,
} from '../../training/workout';
import { C, F, R } from '../../theme/theme';

type Mode = 'simple' | 'advanced';

export default function Setup() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings, calibration, plan, update, setPlan } = useSettings();
  const { source, tracks, loading, progress } = useLibrary();
  const runStatus = useRun((s) => s.status);
  const [mode, setMode] = useState<Mode>(plan ? 'advanced' : 'simple');
  const [newKind, setNewKind] = useState<SegmentLength['kind']>('distance');

  const paces = pacesOf(settings);
  const match = matchOf(settings);
  const stride = strideFn(calibration, settings.heightCm);
  const cadenceAt = (p: number) => cadenceFor(stride(p), p);

  const workout: Workout = plan ?? makeTemplate('custom');
  useEffect(() => {
    if (!plan && mode === 'advanced') setPlan(workout);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const simplePace = settings.simplePaceSec;
  const simpleBpm = Math.round(cadenceAt(simplePace));
  const simpleMatches = countMatches(tracks, simpleBpm, match);

  const planned = useMemo(() => expandWorkout(workout, paces), [workout, paces]);
  const sum = totals(planned);

  // --- plan editing helpers ---
  const editBlocks = (fn: (b: Block[]) => Block[]) => setPlan({ ...workout, blocks: fn(workout.blocks) });
  const editSeg = (bi: number, si: number, patch: Partial<Segment>) =>
    editBlocks((bs) =>
      bs.map((b, i) => (i !== bi ? b : { ...b, segments: b.segments.map((s, j) => (j !== si ? s : { ...s, ...patch })) })),
    );
  const setRepeat = (bi: number, n: number) =>
    editBlocks((bs) => bs.map((b, i) => (i === bi ? { ...b, repeat: Math.max(1, Math.min(30, n)) } : b)));
  const addStage = () => {
    const lastBlock = workout.blocks[workout.blocks.length - 1];
    const lastSeg = lastBlock?.segments[lastBlock.segments.length - 1];
    const pace = lastSeg ? resolvePace(lastSeg, paces) : paces.steady;
    const length: SegmentLength = newKind === 'distance' ? { kind: 'distance', meters: 1000 } : { kind: 'time', seconds: 300 };
    editBlocks((bs) => [
      ...bs,
      { id: uid('b'), repeat: 1, segments: [{ id: uid(), label: `Stage ${planned.length + 1}`, zone: 'custom', paceSec: pace, length }] },
    ]);
  };
  const removeLast = () => {
    if (workout.blocks.length <= 1 && workout.blocks[0]?.segments.length <= 1) return;
    editBlocks((bs) => {
      const last = bs[bs.length - 1];
      if (last.segments.length > 1) return [...bs.slice(0, -1), { ...last, segments: last.segments.slice(0, -1) }];
      return bs.slice(0, -1);
    });
  };
  const applyTemplate = (kind: Workout['kind']) => {
    const apply = () => setPlan(makeTemplate(kind));
    if (plan && plan.kind === 'custom' && plan.blocks.length > 1) {
      Alert.alert('Replace your plan?', 'Your current stages will be replaced by the template.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: apply },
      ]);
    } else apply();
  };

  // --- start ---
  const running = runStatus === 'running' || runStatus === 'paused' || runStatus === 'starting';
  const start = async () => {
    if (running) return router.push('/run');
    const segs = mode === 'simple' ? freeRun(simplePace) : planned;
    router.push('/run');
    await startRun(segs, mode === 'simple' ? null : workout.name);
  };

  const startLabel = running
    ? 'Back to your run'
    : mode === 'simple'
      ? source
        ? `Start run · ${simpleMatches} songs ready`
        : 'Start run'
      : `Start planned run · ${planned.length} stages`;

  // song preview for a stage, avoiding repeats down the list
  const usedForPreview = new Set<string>();
  const previewFor = (cad: number, estSec: number) => {
    const r = rankTracks(tracks, cad, { ...match, targetDurationSec: estSec, excludeIds: [...usedForPreview] })[0];
    if (r) usedForPreview.add(r.track.id);
    return r;
  };

  // running stage number for each segment (for titles like "3. Tempo")
  const stageNos: number[][] = [];
  workout.blocks.reduce((n, b, bi) => {
    stageNos[bi] = b.segments.map((_, si) => n + si + 1);
    return n + b.segments.length;
  }, 0);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: insets.top + 12, paddingHorizontal: 12, paddingBottom: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to home" onPress={() => router.navigate('/')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <IconChevronLeft />
        </Pressable>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: C.text }}>Set your run</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 14 }}>
        <Segmented<Mode>
          options={[
            { key: 'simple', label: 'Simple' },
            { key: 'advanced', label: 'Advanced plan' },
          ]}
          value={mode}
          onChange={setMode}
        />

        {mode === 'simple' ? (
          <Card style={{ padding: 18, borderRadius: 20, alignItems: 'center', gap: 12 }}>
            <Text style={T.overline}>Target pace</Text>
            <PaceStepper
              paceText={formatPace(simplePace)}
              onSlower={() => update({ simplePaceSec: clampPace(simplePace + PACE_STEP_SEC) })}
              onFaster={() => update({ simplePaceSec: clampPace(simplePace - PACE_STEP_SEC) })}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.accent, borderRadius: R.pill, paddingVertical: 8, paddingHorizontal: 16 }}>
              <IconMusic size={16} color={C.onAccent} strokeWidth={2.2} />
              <Text style={{ fontFamily: F.display, fontSize: 20, color: C.onAccent }}>{simpleBpm} BPM</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
              {(['easy', 'steady', 'tempo', 'race'] as Zone[]).map((z) => (
                <Chip key={z} label={`${ZONE_LABEL[z]} ${formatPace(paces[z])}`} on={paces[z] === simplePace} onPress={() => update({ simplePaceSec: paces[z] })} />
              ))}
            </View>
            <Pressable accessibilityRole="link" onPress={() => router.push('/race')} hitSlop={8}>
              <Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.accent }}>
                {settings.race ? 'Paces from your race time · Edit' : 'Set your paces from a race time'}
              </Text>
            </Pressable>
          </Card>
        ) : (
          <View style={{ gap: 10 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {TEMPLATE_INFO.map((t) => (
                <Chip key={t.kind} label={t.name} on={workout.kind === t.kind} onPress={() => applyTemplate(t.kind)} />
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Pressable accessibilityRole="link" onPress={() => router.push('/race')} hitSlop={8}>
                <Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.accent }}>
                  {settings.race ? 'Your paces · Edit' : 'Set paces from a race'}
                </Text>
              </Pressable>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={[T.small, { color: C.muted2, marginRight: 4 }]}>New stages by</Text>
                <Chip label="Km" on={newKind === 'distance'} onPress={() => setNewKind('distance')} />
                <Chip label="Time" on={newKind === 'time'} onPress={() => setNewKind('time')} />
              </View>
            </View>

            <Card accent style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[T.tiny, { color: C.muted2 }]}>Distance</Text>
                <Stat value={`${(sum.meters / 1000).toFixed(2)} km`} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[T.tiny, { color: C.muted2 }]}>Time</Text>
                <Stat value={formatDuration(sum.seconds)} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[T.tiny, { color: C.muted2 }]}>Avg pace</Text>
                <Stat value={formatPace(sum.avgPaceSec)} size={18} />
              </View>
            </Card>

            {workout.blocks.map((b, bi) => (
              <View key={b.id} style={{ gap: 8 }}>
                {b.repeat > 1 || b.segments.length > 1 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                    <Text style={T.h3}>Repeat × {b.repeat}</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <RoundButton label="Fewer repeats" size={36} onPress={() => setRepeat(bi, b.repeat - 1)}>
                        <IconMinus size={16} />
                      </RoundButton>
                      <RoundButton label="More repeats" size={36} onPress={() => setRepeat(bi, b.repeat + 1)}>
                        <IconPlus size={16} />
                      </RoundButton>
                    </View>
                  </View>
                ) : null}
                {b.segments.map((s, si) => {
                  const pace = resolvePace(s, paces);
                  const cad = Math.round(cadenceAt(pace));
                  const est = s.length.kind === 'distance' ? (s.length.meters / 1000) * pace : s.length.seconds;
                  const song = previewFor(cad, est);
                  return (
                    <StageCard
                      key={s.id}
                      title={`${b.repeat > 1 ? '' : `${stageNos[bi][si]}. `}${s.label}`}
                      zoneTag={s.paceSec == null && s.zone !== 'custom' ? ZONE_LABEL[s.zone] : null}
                      length={s.length}
                      onLength={(length) => editSeg(bi, si, { length })}
                      paceText={formatPace(pace)}
                      onSlower={() => editSeg(bi, si, { paceSec: clampPace(pace + PACE_STEP_SEC - (s.paceOffsetSec ?? 0)) })}
                      onFaster={() => editSeg(bi, si, { paceSec: clampPace(pace - PACE_STEP_SEC - (s.paceOffsetSec ?? 0)) })}
                      bpm={cad}
                      song={song ? { name: song.track.name, artists: song.track.artists, bpm: song.track.bpm } : null}
                    />
                  );
                })}
              </View>
            ))}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PillButton title={newKind === 'distance' ? '+ Add a km stage' : '+ Add a time stage'} variant="dashed" height={48} onPress={addStage} style={{ flex: 1 }} />
              {planned.length > 1 ? (
                <PillButton title="Remove last" variant="outline" height={48} onPress={removeLast} style={{ flex: 1, borderRadius: 12 }} />
              ) : null}
            </View>
          </View>
        )}

        <Text style={[T.h3, { marginTop: 4 }]}>Music from</Text>
        <View style={{ gap: 8 }}>
          {source ? (
            <SourceRow
              on
              name={source.name}
              meta={
                loading
                  ? progress
                    ? `Finding BPMs… ${progress.done}/${progress.total}`
                    : 'Loading songs…'
                  : `Your Spotify · ${tracks.length} songs · ${tracks.filter((t) => t.bpm != null).length} with BPM`
              }
            />
          ) : null}
          <SourceRow
            on={false}
            name={source ? 'Choose another playlist' : 'Choose a playlist'}
            meta="Your playlists, Liked Songs or Discover"
            onPress={() => router.navigate('/playlists')}
          />
        </View>

        <View style={{ backgroundColor: C.surface, borderColor: C.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden' }}>
          <Toggle
            title="Include half-time songs"
            subtitle="Slower tracks, one step every half beat"
            value={settings.allowHalfDouble}
            onChange={(v) => update({ allowHalfDouble: v })}
          />
          <Toggle
            title="Voice cue every km"
            subtitle="Split time and pace, over the music"
            value={settings.kmCues}
            onChange={(v) => update({ kmCues: v })}
            last={mode === 'simple'}
          />
          {mode === 'advanced' ? (
            <Toggle
              title="Voice cue at each stage"
              subtitle="New target pace, with a vibration"
              value={settings.stageCues}
              onChange={(v) => update({ stageCues: v })}
              last
            />
          ) : null}
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg }}>
        <PillButton title={startLabel} height={56} icon={<IconPlay size={18} />} onPress={start} />
      </View>
    </View>
  );
}

function SourceRow({ on, name, meta, onPress }: { on: boolean; name: string; meta: string; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 60,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: on ? C.accentSurface : C.surface,
        borderWidth: on ? 1.5 : 1,
        borderColor: on ? C.accent : C.border,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={T.bodySemi}>{name}</Text>
        <Text style={T.caption}>{meta}</Text>
      </View>
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: on ? 6 : 2,
          borderColor: on ? C.accent : C.accentBorder,
          backgroundColor: on ? C.bg : 'transparent',
        }}
      />
    </Pressable>
  );
}

function StageCard(p: {
  title: string;
  zoneTag: string | null;
  length: SegmentLength;
  onLength: (l: SegmentLength) => void;
  paceText: string;
  onSlower: () => void;
  onFaster: () => void;
  bpm: number;
  song: { name: string; artists: string; bpm: number | null } | null;
}) {
  const isDist = p.length.kind === 'distance';
  const value = p.length.kind === 'distance' ? +(p.length.meters / 1000).toFixed(2) : +(p.length.seconds / 60).toFixed(1);
  // local text only while editing; otherwise show the stored value
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(value);
  const commit = () => {
    const n = parseFloat(text.replace(',', '.'));
    setDraft(null);
    if (!(n > 0)) return;
    p.onLength(isDist ? { kind: 'distance', meters: Math.round(n * 1000) } : { kind: 'time', seconds: Math.round(n * 60) });
  };

  return (
    <Card style={{ padding: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          <Text style={{ fontFamily: F.displaySemi, fontSize: 16, color: C.text }} numberOfLines={1}>
            {p.title}
          </Text>
          {p.zoneTag ? <Tag text={p.zoneTag} on /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[T.caption, { color: C.muted2 }]}>Length</Text>
          <TextInput
            accessibilityLabel={`Stage length in ${isDist ? 'kilometres' : 'minutes'}`}
            value={text}
            onChangeText={setDraft}
            onEndEditing={commit}
            onSubmitEditing={commit}
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={{
              width: 64,
              height: 44,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: C.accentBorder,
              backgroundColor: C.surface2,
              color: C.text,
              fontFamily: F.displaySemi,
              fontSize: 16,
              textAlign: 'center',
            }}
          />
          <Text style={[T.caption, { color: C.muted2, minWidth: 24 }]}>{isDist ? 'km' : 'min'}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <RoundButton label="Slower for this stage" onPress={p.onSlower}>
          <IconMinus size={18} />
        </RoundButton>
        <Text style={{ minWidth: 76, textAlign: 'center' }}>
          <Text style={{ fontFamily: F.display, fontSize: 24, color: C.text }}>{p.paceText}</Text>
          <Text style={T.caption}> /km</Text>
        </Text>
        <RoundButton label="Faster for this stage" onPress={p.onFaster}>
          <IconPlus size={18} />
        </RoundButton>
        <View style={{ marginLeft: 'auto', backgroundColor: C.accent, borderRadius: R.pill, paddingVertical: 6, paddingHorizontal: 10 }}>
          <Text style={{ fontFamily: F.display, fontSize: 15, color: C.onAccent }}>{p.bpm} BPM</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 }}>
        <IconMusic />
        {p.song ? (
          <>
            <Text style={[T.caption, { color: C.muted2, flex: 1 }]} numberOfLines={1}>
              <Text style={{ fontFamily: F.semibold, color: C.text }}>{p.song.name}</Text> · {p.song.artists}
            </Text>
            <Text style={[T.caption, { color: C.muted2 }]}>{p.song.bpm != null ? `${Math.round(p.song.bpm)} BPM` : ''}</Text>
          </>
        ) : (
          <Text style={[T.caption, { color: C.muted2, flex: 1 }]}>Pick a playlist to see matching songs</Text>
        )}
      </View>
    </Card>
  );
}
