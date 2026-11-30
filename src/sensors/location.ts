/**
 * GPS during a run. Uses a background location task (with an Android
 * foreground-service notification) so distance keeps counting with the screen
 * locked; falls back to foreground-only tracking if "Always" isn't granted.
 *
 * This module defines the TaskManager task at import time, so it is imported
 * at the top of the root layout.
 */
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import type { Fix } from './geo';

export const LOCATION_TASK = 'cadence-run-location';

type Listener = (fixes: Fix[]) => void;
let listener: Listener | null = null;
let foregroundSub: Location.LocationSubscription | null = null;

const toFix = (l: Location.LocationObject): Fix => ({
  lat: l.coords.latitude,
  lon: l.coords.longitude,
  accuracy: l.coords.accuracy ?? null,
  altitude: l.coords.altitude ?? null,
  t: l.timestamp,
});

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  listener?.(data.locations.map(toFix));
});

export function setLocationListener(l: Listener | null) {
  listener = l;
}

export async function requestLocationPermissions(): Promise<{ foreground: boolean; background: boolean }> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return { foreground: false, background: false };
  let background = false;
  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    background = bg.status === 'granted';
  } catch {
    background = false;
  }
  return { foreground: true, background };
}

export async function startTracking(background: boolean) {
  await stopTracking();
  if (background) {
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000,
      distanceInterval: 0,
      activityType: Location.ActivityType.Fitness,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Cadence is tracking your run',
        notificationBody: 'GPS distance and pace',
        notificationColor: '#86BAAF',
      },
    });
    return;
  }
  foregroundSub = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
    (l) => listener?.([toFix(l)]),
  );
}

export async function stopTracking() {
  foregroundSub?.remove();
  foregroundSub = null;
  try {
    if (await TaskManager.isTaskRegisteredAsync(LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
  } catch {
    // not running
  }
}
