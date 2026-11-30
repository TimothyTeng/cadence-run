// Defines the background location task — must load before anything else.
import '../sensors/location';

import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { DarkTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useLibrary } from '../bpm/library';
import { useSettings } from '../db/settings';
import { useSpotifyAuth } from '../spotify/auth';
import { C } from '../theme/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, text: C.text, border: C.border, primary: C.accent },
};

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const authReady = useSpotifyAuth((s) => s.ready);
  const settingsLoaded = useSettings((s) => s.loaded);

  useEffect(() => {
    useSettings.getState().load();
    useLibrary.getState().init();
    useSpotifyAuth.getState().init();
  }, []);

  const ready = fontsLoaded && authReady && settingsLoaded;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="run" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen
          name="adjust"
          options={{
            presentation: 'formSheet',
            sheetAllowedDetents: [0.88],
            sheetGrabberVisible: true,
            sheetCornerRadius: 28,
            contentStyle: { backgroundColor: C.surface },
          }}
        />
        <Stack.Screen name="race" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        <Stack.Screen name="playlist/[id]" />
        <Stack.Screen name="summary/[id]" />
      </Stack>
    </ThemeProvider>
  );
}
