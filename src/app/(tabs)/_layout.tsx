/** Bottom bar from the design: Home · (Run) · Playlists, with the raised Run button. */
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconHome, IconMusic, IconPlay } from '../../components/Icons';
import { C, F } from '../../theme/theme';

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const active = state.routes[state.index]?.name;
  const go = (name: string) => {
    const key = state.routes.find((r) => r.name === name)?.key;
    if (key) navigateToTab(key);
  };

  const side = (name: string, label: string, icon: (c: string) => React.ReactNode) => {
    const on = active === name;
    const color = on ? C.accent : C.muted;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        onPress={() => go(name)}
        style={{ alignItems: 'center', gap: 4, paddingVertical: 6, flex: 1 }}
      >
        {icon(color)}
        <Text style={{ fontFamily: on ? F.semibold : F.medium, fontSize: 11, color }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View
      style={{
        height: 76 + insets.bottom,
        paddingBottom: insets.bottom + 8,
        paddingHorizontal: 12,
        borderTopWidth: 1,
        borderTopColor: C.border,
        backgroundColor: C.bg,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {side('index', 'Home', (c) => <IconHome color={c} />)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel="Run"
          accessibilityState={{ selected: active === 'setup' }}
          onPress={() => go('setup')}
          style={{
            width: 64,
            height: 64,
            marginTop: -24,
            borderRadius: 32,
            backgroundColor: C.accent,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 6,
            borderColor: C.bg,
          }}
        >
          <IconPlay size={20} />
          <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.onAccent }}>Run</Text>
        </Pressable>
      </View>
      {side('playlists', 'Playlists', (c) => <IconMusic size={22} color={c} />)}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="setup" options={{ title: 'Run' }} />
      <Tabs.Screen name="playlists" options={{ title: 'Playlists' }} />
    </Tabs>
  );
}
