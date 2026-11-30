/** Settings: body, matching, cues, stride and Spotify. */
import { useRouter } from 'expo-router';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { IconClose, IconMinus, IconPlus } from '../components/Icons';
import { Card, PillButton, RoundButton, T, Toggle } from '../components/ui';
import { getSongBpmEnabled } from '../bpm/getsongbpm';
import { useSettings } from '../db/settings';
import { isCalibrated, stepsPerKm } from '../run/calibration';
import { useSpotifyAuth } from '../spotify/auth';
import { clearMe } from '../spotify/library';
import { C, F } from '../theme/theme';

function Stepper({ label, value, unit, onChange, step = 1, min, max }: { label: string; value: number; unit: string; onChange: (n: number) => void; step?: number; min: number; max: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: C.border }}>
      <Text style={{ fontFamily: F.semibold, fontSize: 14, color: C.text, flex: 1 }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <RoundButton label={`Decrease ${label}`} size={36} onPress={() => onChange(Math.max(min, value - step))}>
          <IconMinus size={16} />
        </RoundButton>
        <Text style={{ fontFamily: F.displaySemi, fontSize: 17, color: C.text, minWidth: 64, textAlign: 'center' }}>
          {value} {unit}
        </Text>
        <RoundButton label={`Increase ${label}`} size={36} onPress={() => onChange(Math.min(max, value + step))}>
          <IconPlus size={16} />
        </RoundButton>
      </View>
    </View>
  );
}

const group = { backgroundColor: C.surface, borderColor: C.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden' as const };

export default function Settings() {
  const router = useRouter();
  const { settings: s, update, calibration, resetCalibration } = useSettings();
  const { connected, signOut } = useSpotifyAuth();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontFamily: F.display, fontSize: 24, color: C.text }}>Settings</Text>
        <RoundButton label="Close" onPress={() => router.back()}>
          <IconClose />
        </RoundButton>
      </View>

      <Text style={T.overline}>You</Text>
      <View style={group}>
        <Stepper label="Height" value={s.heightCm} unit="cm" min={120} max={220} onChange={(heightCm) => update({ heightCm })} />
        <Stepper label="Weight" value={s.weightKg} unit="kg" min={30} max={200} onChange={(weightKg) => update({ weightKg })} />
      </View>
      <Text style={T.caption}>Height sets your starting stride before Cadence has learned it. Weight is for the calorie estimate.</Text>

      <Text style={T.overline}>Stride</Text>
      <Card style={{ gap: 6 }}>
        <Text style={T.bodySemi}>{Math.round(stepsPerKm(calibration, undefined, s.heightCm))} steps per km</Text>
        <Text style={T.caption}>
          {isCalibrated(calibration)
            ? `Learned from ${(calibration.total.meters / 1000).toFixed(1)} km of recent running over ${calibration.runs} runs, tracked separately for each pace.`
            : 'Not learned yet — using your height. Go for a run and it will update.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert('Reset stride?', 'Cadence will go back to the height-based estimate and learn again from your next runs.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Reset', style: 'destructive', onPress: resetCalibration },
            ])
          }
          hitSlop={8}
        >
          <Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.accent }}>Reset stride</Text>
        </Pressable>
      </Card>

      <Text style={T.overline}>Song matching</Text>
      <View style={group}>
        <Stepper label="BPM tolerance" value={s.tolerance} unit="± BPM" min={1} max={8} onChange={(tolerance) => update({ tolerance })} />
        <Toggle title="Include half-time songs" subtitle="85 BPM counts for 170 steps/min" value={s.allowHalfDouble} onChange={(v) => update({ allowHalfDouble: v })} last />
      </View>

      <Text style={T.overline}>During a run</Text>
      <View style={group}>
        <Toggle title="Voice cue every km" subtitle="Split time and average pace" value={s.kmCues} onChange={(v) => update({ kmCues: v })} />
        <Toggle title="Voice cue at each stage" subtitle="New target pace, with a vibration" value={s.stageCues} onChange={(v) => update({ stageCues: v })} />
        <Toggle
          title="Switch songs for short stages"
          subtitle="Off: the current song finishes before the music changes. On: stages under 3 min change song straight away."
          value={s.switchShortSegments}
          onChange={(v) => update({ switchShortSegments: v })}
          last
        />
      </View>

      <Text style={T.overline}>Spotify</Text>
      <Card style={{ gap: 10 }}>
        <Text style={T.body}>{connected ? 'Connected. Playback needs Spotify Premium and the Spotify app on this phone.' : 'Not connected.'}</Text>
        {connected ? (
          <PillButton
            title="Disconnect Spotify"
            variant="outline"
            height={44}
            onPress={() => {
              clearMe();
              signOut();
            }}
          />
        ) : (
          <PillButton title="Connect in Playlists" variant="outline" height={44} onPress={() => router.navigate('/playlists')} />
        )}
      </Card>

      <Text style={T.overline}>Song tempo data</Text>
      <Card style={{ gap: 6 }}>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://reccobeats.com')}>
          <Text style={[T.caption, { color: C.muted2 }]}>
            BPMs from <Text style={{ color: C.accent }}>ReccoBeats</Text>
            {getSongBpmEnabled() ? ' and ' : ''}
          </Text>
        </Pressable>
        {getSongBpmEnabled() ? (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://getsongbpm.com')}>
            <Text style={{ fontFamily: F.semibold, fontSize: 12, color: C.accent }}>GetSongBPM</Text>
          </Pressable>
        ) : null}
        <Text style={T.caption}>You can set any song&apos;s BPM yourself by tapping along in a playlist.</Text>
      </Card>
    </ScrollView>
  );
}
