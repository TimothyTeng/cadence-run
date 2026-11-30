/** Stroke icons from the design, as react-native-svg components. */
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { C } from '../theme/theme';

type P = { size?: number; color?: string; strokeWidth?: number };

const S = ({ size = 22, children }: { size?: number; children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    {children}
  </Svg>
);

export const IconSliders = ({ size, color = C.text, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    <Circle cx={15} cy={7} r={2} stroke={color} strokeWidth={strokeWidth} />
    <Circle cx={9} cy={17} r={2} stroke={color} strokeWidth={strokeWidth} />
  </S>
);

export const IconPulse = ({ size, color = C.onAccent, strokeWidth = 2.2 }: P) => (
  <S size={size}>
    <Path d="M3 12h4l3-8 4 16 3-8h4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </S>
);

export const IconChevronRight = ({ size = 18, color = C.muted, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M9 6l6 6-6 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconChevronLeft = ({ size = 22, color = C.text, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M15 6l-6 6 6 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconMusic = ({ size = 14, color = C.accent, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M9 18V5l11-2v13" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx={6} cy={18} r={3} stroke={color} strokeWidth={strokeWidth} />
    <Circle cx={17} cy={16} r={3} stroke={color} strokeWidth={strokeWidth} />
  </S>
);

export const IconHeart = ({ size = 22, color = C.accent, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path
      d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </S>
);

export const IconHome = ({ size = 22, color = C.muted, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
  </S>
);

export const IconPlay = ({ size = 20, color = C.onAccent }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M7 4l13 8-13 8z" fill={color} />
  </Svg>
);

export const IconPause = ({ size = 30, color = C.onAccent }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x={6} y={4} width={4} height={16} rx={1} fill={color} />
    <Rect x={14} y={4} width={4} height={16} rx={1} fill={color} />
  </Svg>
);

export const IconNext = ({ size = 22, color = C.text, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M5 5l10 7-10 7z" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M19 5v14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconMinus = ({ size = 22, color = C.text, strokeWidth = 2.4 }: P) => (
  <S size={size}>
    <Path d="M5 12h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconPlus = ({ size = 22, color = C.text, strokeWidth = 2.4 }: P) => (
  <S size={size}>
    <Path d="M5 12h14M12 5v14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconClose = ({ size = 20, color = C.text, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconSearch = ({ size = 18, color = C.muted, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={strokeWidth} />
    <Path d="M20 20l-4-4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconEq = ({ size = 20, color = C.accent }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x={3} y={10} width={3} height={8} rx={1} fill={color} />
    <Rect x={8.5} y={6} width={3} height={12} rx={1} fill={color} />
    <Rect x={14} y={8} width={3} height={10} rx={1} fill={color} />
    <Rect x={19.5} y={4} width={3} height={14} rx={1} fill={color} />
  </Svg>
);

export const IconRecenter = ({ size = 20, color = C.text, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Circle cx={12} cy={12} r={4} stroke={color} strokeWidth={strokeWidth} />
    <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </S>
);

export const IconSparkle = ({ size = 22, color = C.accent, strokeWidth = 2 }: P) => (
  <S size={size}>
    <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
  </S>
);
