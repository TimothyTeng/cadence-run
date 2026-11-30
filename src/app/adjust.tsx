/** Popup — adjust pace & song during a run (design: RunAdjust.dc.html). */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { IconClose, IconNext, IconPlay } from '../components/Icons';
import { BpmBadge, PaceStepper, PillButton, RoundButton, T, Tag, Toggle } from '../components/ui';
import { bpmLabel } from '../bpm/match';
import { pacesOf, useSettings } from '../db/settings';
import { formatPace, PACE_STEP_SEC } from '../run/cadence';
import { adjustPace, currentTarget, extendStage, nextSong, playSong, setPace, skipStage, useRun } from '../run/engine';
import { C, F, R } from '../theme/theme';

export default function Adjust() {
  const router = useRouter();
  const r = useRun();
  const settings = useSettings((s) => s.settings);
  const paces = pacesOf(settings);
  const t = currentTarget();
  const [startPace] = useState(() => t?.paceSec ?? 0);
  const [applyAll, setApplyAll] = useState(false);
  const multi = r.segs.length > 1;

  if (!t) {
    return (
      <View style={{ flex: 1, padding: 20, gap: 12, backgroundColor: C.surface }}>
        <Text style={T.h2}>No run in progress</Text>
        <PillButton title="Close" onPress={() => router.back()} />
      </View>
    );
  }

  const bpm = Math.round(t.cadence);
  const diff = t.paceSec - startPace;
  const delta =
    diff < 0
      ? `Faster by ${-diff} s/km · next song steps up to ${bpm} BPM`
      : diff > 0
        ? `Slower by ${diff} s/km · next song eases down to ${bpm} BPM`
        : 'Same as when you opened this';
  const presets = [
    { name: 'Easy', s: paces.easy },
    { name: 'Steady', s: paces.steady },
    { name: 'Tempo', s: paces.tempo },
    { name: 'Race', s: paces.race },
  ];
  const np = r.nowPlaying;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.surface }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ gap: 2 }}>
          <Text style={{ fontFamily: F.display, fontSize: 22, color: C.text }}>Adjust run</Text>
          {multi ? <Text style={T.caption}>{t.seg.label}</Text> : null}
        </View>
        <RoundButton label="Close" onPress={() => router.back()}>
          <IconClose />
        </RoundButton>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={T.overline}>Target pace</Text>
        <PaceStepper
          paceText={formatPace(t.paceSec)}
          size={52}
          fontSize={44}
          onSlower={() => adjustPace(PACE_STEP_SEC, applyAll)}
          onFaster={() => adjustPace(-PACE_STEP_SEC, applyAll)}
          sub={<Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.accent }}>{bpm} steps/min · songs at {bpm} BPM</Text>}
        />
        <Text style={[T.caption, { color: C.muted2, textAlign: 'center' }]}>{delta}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Pace presets">
        {presets.map((p) => {
          const on = p.s === t.paceSec;
          return (
            <Pressable
              key={p.name}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => setPace(p.s)}
              style={{ flex: 1, minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? C.chip : C.surface2, borderWidth: 1, borderColor: on ? C.chip : C.border }}
            >
              <Text style={{ fontFamily: F.semibold, fontSize: 12, color: on ? C.onAccent : C.text }}>{p.name}</Text>
              <Text style={{ fontFamily: F.displaySemi, fontSize: 15, color: on ? C.onAccent : C.text }}>{formatPace(p.s)}</Text>
            </Pressable>
          );
        })}
      </View>

      {multi ? (
        <View style={{ gap: 8 }}>
          <View style={{ backgroundColor: C.surface2, borderRadius: 14, overflow: 'hidden' }}>
            <Toggle title="Apply to later stages" subtitle={`Also change the rest of this run's ${t.seg.zone} stages`} value={applyAll} onChange={setApplyAll} last />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <PillButton title="Skip stage" variant="outline" height={44} onPress={skipStage} style={{ flex: 1 }} />
            <PillButton title={t.seg.length.kind === 'distance' ? 'Extend +200 m' : 'Extend +1 min'} variant="outline" height={44} onPress={extendStage} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}

      <View style={{ height: 1, backgroundColor: C.border }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <BpmBadge bpm={np?.bpm ?? null} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={T.overline}>Now playing</Text>
          <Text style={T.bodySemi} numberOfLines={1}>
            {np?.name ?? '—'}
          </Text>
          <Text style={T.caption} numberOfLines={1}>
            {np?.artists ?? ''}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => nextSong()}
          style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.chip, flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <IconNext size={16} color={C.onAccent} strokeWidth={2.2} />
          <Text style={{ fontFamily: F.semibold, fontSize: 14, color: C.onAccent }}>Skip</Text>
        </Pressable>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={T.overline}>Up next at {bpm} BPM</Text>
        {r.upNext.length === 0 ? <Text style={T.caption}>Songs appear here once Spotify is playing.</Text> : null}
        {r.upNext.slice(0, 3).map((s) => (
          <Pressable
            key={s.track.id}
            accessibilityRole="button"
            accessibilityLabel={`Play ${s.track.name} now`}
            onPress={() => playSong(s.track)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[T.bodySemi, { fontSize: 14 }]} numberOfLines={1}>
                {s.track.name}
              </Text>
              <Text style={T.caption} numberOfLines={1}>
                {s.track.artists} · {s.track.bpm != null ? bpmLabel(s.track.bpm, bpm, settings.allowHalfDouble) : ''}
              </Text>
            </View>
            <Tag text={s.match ? 'Match' : `±${Math.round(s.offset)}`} on={s.match} />
            <IconPlay size={18} color={C.accent} />
          </Pressable>
        ))}
      </View>

      <PillButton title={`Apply · ${formatPace(t.paceSec)} /km at ${bpm} BPM`} onPress={() => router.back()} style={{ borderRadius: R.pill }} />
    </ScrollView>
  );
}
