/**
 * The phone's step counter. Updates stop while the app is in the background;
 * on iOS the missed steps are recovered from the motion history, on Android
 * the run engine estimates them from GPS distance instead (and keeps those
 * stretches out of the stride calibration).
 */
import { Platform } from 'react-native';
import { Pedometer } from 'expo-sensors';

export async function requestStepPermission(): Promise<boolean> {
  try {
    if (!(await Pedometer.isAvailableAsync())) return false;
    const r = await Pedometer.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

/** Calls `onSteps(totalSinceStart)` as steps come in. */
export function watchSteps(onSteps: (total: number) => void) {
  const sub = Pedometer.watchStepCount((r) => onSteps(r.steps));
  return () => sub.remove();
}

/** iOS only: steps between two times from the motion coprocessor. */
export async function stepsBetween(start: Date, end: Date): Promise<number | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    return (await Pedometer.getStepCountAsync(start, end)).steps;
  } catch {
    return null;
  }
}
