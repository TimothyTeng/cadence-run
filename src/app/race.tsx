/** Your paces from a recent race (Daniels VDOT). */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { IconClose } from '../components/Icons';
import { Card, Chip, PillButton, RoundButton, T } from '../components/ui';
import { useSettings, vdotOf } from '../db/settings';
import { formatDuration, formatPace } from '../run/cadence';
import { COMMON_DISTANCES, raceTimeForVdot, vdotFromRace, ZONE_LABEL, ZONES, zonePaces } from '../training/paces';
import { C, F } from '../theme/theme';

function parseTime(s: string): number | null {
  const parts = s.trim().split(':').map((x) => Number(x));
  if (!parts.length || parts.some((n) => !isFinite(n) || n < 0)) return null;
  const sec = parts.reduce((acc, n) => acc * 60 + n, 0);
  return sec > 0 ? sec : null;
}

const ZONE_HELP: Record<string, string> = {
  easy: 'Most of your running, recovery jogs',
  long: 'Long runs',
  steady: 'Marathon effort, progression finishes',
  tempo: 'Comfortably hard, 20–40 min',
  interval: '3–5 min reps',
  rep: 'Short fast reps, 200–400 m',
  race: 'Goal race pace',
};

export default function Race() {
  const router = useRouter();
  const { settings, update } = useSettings();
  const [meters, setMeters] = useState(settings.race?.meters ?? 5000);
  const [time, setTime] = useState(settings.race ? formatDuration(settings.race.seconds) : '');
  const [goal, setGoal] = useState(settings.goalMeters);
  const secs = parseTime(time);
  const vdot = secs ? vdotFromRace(meters, secs) : vdotOf(settings);
  const valid = secs != null && vdot > 15 && vdot < 90;
  const z = zonePaces(vdot, goal);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: C.text }}>Your paces</Text>
        <RoundButton label="Close" onPress={() => router.back()}>
          <IconClose />
        </RoundButton>
      </View>
      <Text style={[T.small, { color: C.muted2 }]}>
        Enter a recent race or time-trial. Cadence works out your fitness (VDOT) and the right pace for each kind of run.
      </Text>

      <Text style={T.overline}>Race distance</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {COMMON_DISTANCES.map((d) => (
          <Chip key={d.label} label={d.label} on={Math.abs(d.meters - meters) < 1} onPress={() => setMeters(d.meters)} />
        ))}
      </View>

      <Text style={T.overline}>Finish time</Text>
      <TextInput
        accessibilityLabel="Finish time, minutes and seconds, or hours, minutes and seconds"
        value={time}
        onChangeText={setTime}
        placeholder="25:00 or 1:52:30"
        placeholderTextColor={C.muted}
        keyboardType="numbers-and-punctuation"
        style={{ height: 52, borderRadius: 12, borderWidth: 1, borderColor: C.accentBorder, backgroundColor: C.surface, color: C.text, fontFamily: F.displaySemi, fontSize: 22, paddingHorizontal: 16 }}
      />

      <Card accent style={{ gap: 4 }}>
        <Text style={T.bodySemi}>Fitness score (VDOT) {vdot.toFixed(1)}</Text>
        <Text style={[T.caption, { color: C.muted2 }]}>
          {valid ? 'From your race time.' : settings.race ? 'From your saved race.' : 'A starting estimate — enter a race for paces that fit you.'} Predicted 5K{' '}
          {formatDuration(raceTimeForVdot(vdot, 5000))} · 10K {formatDuration(raceTimeForVdot(vdot, 10000))} · Half{' '}
          {formatDuration(raceTimeForVdot(vdot, 21097.5))}
        </Text>
      </Card>

      <Text style={T.overline}>Race pace is for</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {COMMON_DISTANCES.map((d) => (
          <Chip key={d.label} label={d.label} on={Math.abs(d.meters - goal) < 1} onPress={() => setGoal(d.meters)} />
        ))}
      </View>

      <View style={{ gap: 8 }}>
        {ZONES.map((k) => (
          <Card key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={T.bodySemi}>{ZONE_LABEL[k]}</Text>
              <Text style={T.caption}>{ZONE_HELP[k]}</Text>
            </View>
            <Text>
              <Text style={{ fontFamily: F.display, fontSize: 22, color: C.text }}>{formatPace(z[k])}</Text>
              <Text style={T.caption}> /km</Text>
            </Text>
          </Card>
        ))}
      </View>

      <PillButton
        title={valid ? 'Save my paces' : 'Save'}
        disabled={!valid && !settings.race}
        onPress={() => {
          update(valid ? { race: { meters, seconds: secs! }, goalMeters: goal } : { goalMeters: goal });
          router.back();
        }}
      />
    </ScrollView>
  );
}
