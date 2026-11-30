/** Shared building blocks matching the design canvas. */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { C, F, R } from '../theme/theme';
import { IconMinus, IconPlus } from './Icons';

export const T = StyleSheet.create({
  h1: { fontFamily: F.display, fontSize: 32, color: C.text, letterSpacing: -0.6 },
  h2: { fontFamily: F.displaySemi, fontSize: 20, color: C.text },
  h3: { fontFamily: F.displaySemi, fontSize: 17, color: C.text },
  body: { fontFamily: F.body, fontSize: 15, color: C.text },
  bodySemi: { fontFamily: F.semibold, fontSize: 15, color: C.text },
  small: { fontFamily: F.body, fontSize: 13, color: C.muted },
  caption: { fontFamily: F.body, fontSize: 12, color: C.muted },
  tiny: { fontFamily: F.body, fontSize: 11, color: C.muted },
  overline: { fontFamily: F.semibold, fontSize: 12, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.7 },
  num: { fontFamily: F.displaySemi, color: C.text },
});

export function Card({
  children,
  style,
  accent,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accent?: boolean;
}) {
  return (
    <View
      style={[
        {
          backgroundColor: accent ? C.accentSurface : C.surface,
          borderColor: accent ? C.accentBorder : C.border,
          borderWidth: 1,
          borderRadius: R.card,
          padding: 14,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Big number with a small unit, e.g. "5:30 /km". */
export function Stat({
  value,
  unit,
  size = 20,
  style,
}: {
  value: string | number;
  unit?: string;
  size?: number;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text style={[T.num, { fontSize: size }, style]}>
      {value}
      {unit ? <Text style={{ fontFamily: F.body, fontSize: Math.max(11, size * 0.4), color: C.muted }}> {unit}</Text> : null}
    </Text>
  );
}

export function LabeledStat({ label, value, unit, size = 20 }: { label: string; value: string | number; unit?: string; size?: number }) {
  return (
    <View style={{ gap: 2, flex: 1 }}>
      <Text style={T.caption}>{label}</Text>
      <Stat value={value} unit={unit} size={size} />
    </View>
  );
}

export function RoundButton({
  onPress,
  label,
  size = 44,
  children,
  variant = 'dark',
  disabled,
}: {
  onPress?: () => void;
  label: string;
  size?: number;
  children: ReactNode;
  variant?: 'dark' | 'surface' | 'accent' | 'light';
  disabled?: boolean;
}) {
  const bg = { dark: C.surface2, surface: C.surface, accent: C.accent, light: C.chip }[variant];
  const border = variant === 'accent' || variant === 'light' ? 'transparent' : C.accentBorder;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        borderColor: border,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

export function PillButton({
  title,
  onPress,
  variant = 'accent',
  icon,
  height = 52,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'accent' | 'light' | 'outline' | 'dashed';
  icon?: ReactNode;
  height?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const v = {
    accent: { bg: C.accent, fg: C.onAccent, border: C.accent, dash: false },
    light: { bg: C.chip, fg: C.onAccent, border: C.chip, dash: false },
    outline: { bg: 'transparent', fg: C.accent, border: C.accentBorder, dash: false },
    dashed: { bg: 'transparent', fg: C.accent, border: C.accentBorder, dash: true },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        {
          height,
          borderRadius: variant === 'dashed' ? 12 : height / 2,
          backgroundColor: v.bg,
          borderColor: v.border,
          borderWidth: 1,
          borderStyle: v.dash ? 'dashed' : 'solid',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          paddingHorizontal: 16,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon}
      <Text style={{ fontFamily: F.bold, fontSize: variant === 'dashed' ? 14 : 16, color: v.fg }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{
        height: 36,
        minWidth: 56,
        paddingHorizontal: 14,
        borderRadius: R.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? C.chip : C.surface,
        borderColor: on ? C.chip : C.border,
        borderWidth: 1,
      }}
    >
      <Text style={{ fontFamily: F.semibold, fontSize: 13, color: on ? C.onAccent : C.muted2 }}>{label}</Text>
    </Pressable>
  );
}

/** Two-way segmented control ("Simple | Advanced plan"). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 4,
        padding: 4,
        backgroundColor: C.surface,
        borderColor: C.border,
        borderWidth: 1,
        borderRadius: 14,
      }}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              minHeight: 40,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? C.accent : 'transparent',
            }}
          >
            <Text style={{ fontFamily: F.semibold, fontSize: 14, color: on ? C.onAccent : C.muted2 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({
  title,
  subtitle,
  value,
  onChange,
  last,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 56,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderBottomColor: C.border,
        borderBottomWidth: last ? 0 : 1,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: F.semibold, fontSize: 14, color: C.text }}>{title}</Text>
        {subtitle ? <Text style={T.caption}>{subtitle}</Text> : null}
      </View>
      <View style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: value ? C.accent : C.border }}>
        <View
          style={{
            position: 'absolute',
            top: 3,
            left: value ? 21 : 3,
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: value ? C.onAccent : C.muted,
          }}
        />
      </View>
    </Pressable>
  );
}

/** "− 5:30 /km +" control. Minus = slower (more seconds), plus = faster. */
export function PaceStepper({
  paceText,
  onSlower,
  onFaster,
  size = 56,
  fontSize = 60,
  sub,
}: {
  paceText: string;
  onSlower: () => void;
  onFaster: () => void;
  size?: number;
  fontSize?: number;
  sub?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
      <RoundButton label="Slower pace, add 5 seconds per km" size={size} onPress={onSlower}>
        <IconMinus size={size > 48 ? 22 : 18} />
      </RoundButton>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text style={{ fontFamily: F.display, fontSize, color: C.text, letterSpacing: -1 }}>
          {paceText}
          <Text style={{ fontFamily: F.body, fontSize: 16, color: C.muted }}> /km</Text>
        </Text>
        {sub}
      </View>
      <RoundButton label="Faster pace, remove 5 seconds per km" size={size} onPress={onFaster}>
        <IconPlus size={size > 48 ? 22 : 18} />
      </RoundButton>
    </View>
  );
}

export function BpmBadge({ bpm, size = 44 }: { bpm: number | null; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        backgroundColor: C.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: F.display, fontSize: size > 46 ? 16 : 15, color: C.onAccent, lineHeight: size > 46 ? 18 : 17 }}>
        {bpm != null ? Math.round(bpm) : '–'}
      </Text>
      <Text style={{ fontFamily: F.bold, fontSize: 8, color: C.onAccent }}>BPM</Text>
    </View>
  );
}

export function Tag({ text, on }: { text: string; on?: boolean }) {
  return (
    <View
      style={{
        borderRadius: R.pill,
        paddingHorizontal: 8,
        paddingVertical: 3,
        backgroundColor: on ? C.accentSurface : C.surface2,
      }}
    >
      <Text style={{ fontFamily: F.semibold, fontSize: 11, color: on ? C.accent : C.muted }}>{text}</Text>
    </View>
  );
}

export function Banner({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <Card accent style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={[T.caption, { color: C.muted2, flex: 1 }]}>{text}</Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10}>
          <Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.accent }}>{action}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}
