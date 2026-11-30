/**
 * Lock-screen controls: an ongoing notification with Slower / Faster /
 * Next song / Pause buttons, refreshed during the run.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const ID = 'cadence-run';
const CATEGORY = 'run-controls';
const CHANNEL = 'run';

export type LockAction = 'slower' | 'faster' | 'skip' | 'pause';

let ready = false;

export async function setupLockScreen(): Promise<boolean> {
  if (ready) return true;
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return false;

  Notifications.setNotificationHandler({
    // While the app is open, the run screen shows everything already.
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Run controls',
      // eslint-disable-next-line import/namespace -- exported via NotificationChannelManager.types
      importance: Notifications.AndroidImportance.LOW,
      sound: null,
      vibrationPattern: null,
      enableVibrate: false,
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY, [
    { identifier: 'slower', buttonTitle: 'Slower', options: { opensAppToForeground: false } },
    { identifier: 'faster', buttonTitle: 'Faster', options: { opensAppToForeground: false } },
    { identifier: 'skip', buttonTitle: 'Next song', options: { opensAppToForeground: false } },
    { identifier: 'pause', buttonTitle: 'Pause', options: { opensAppToForeground: false } },
  ]);
  ready = true;
  return true;
}

let lastBody = '';

export async function showRunNotification(title: string, body: string) {
  if (!ready || body === lastBody) return;
  lastBody = body;
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title,
      body,
      categoryIdentifier: CATEGORY,
      sticky: true,
      autoDismiss: false,
      sound: false,
      interruptionLevel: 'passive',
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  }).catch(() => undefined);
}

export async function clearRunNotification() {
  lastBody = '';
  await Notifications.dismissNotificationAsync(ID).catch(() => undefined);
}

export function onLockAction(cb: (a: LockAction) => void) {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const a = r.actionIdentifier as LockAction;
    if (a === 'slower' || a === 'faster' || a === 'skip' || a === 'pause') cb(a);
  });
  return () => sub.remove();
}
