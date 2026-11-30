/** Spoken cues and vibration over the music. */
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';

import { formatDuration } from './cadence';

/** "5 30" reads naturally as "five thirty". */
export function spokenPace(paceSec: number): string {
  const s = Math.round(paceSec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 ? `${m} minutes` : `${m} ${String(r).padStart(2, '0')}`;
}

export function say(text: string) {
  Speech.stop().catch(() => undefined);
  Speech.speak(text, { rate: 1.0, pitch: 1.0 });
}

export function buzz() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

export function stageCue(label: string, paceSec: number, prevPaceSec: number | null) {
  const dir = prevPaceSec == null ? 'Run at' : paceSec < prevPaceSec - 2 ? 'Speed up to' : paceSec > prevPaceSec + 2 ? 'Ease off to' : 'Hold';
  buzz();
  say(`${label}. ${dir} ${spokenPace(paceSec)} per kilometre.`);
}

export function kmCue(km: number, splitSec: number, avgPaceSec: number) {
  say(`Kilometre ${km}. Split ${spokenPace(splitSec)}. Average pace ${spokenPace(avgPaceSec)}.`);
}

export function finishCue(meters: number, seconds: number) {
  buzz();
  say(`Run complete. ${(meters / 1000).toFixed(2)} kilometres in ${formatDuration(seconds).replace(':', ' ')}.`);
}
