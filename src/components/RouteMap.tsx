/**
 * The route drawn from GPS points (no map tiles, so no map API key).
 * Styled like the design's live-run map: route line, km markers, you-are-here dot.
 */
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';

import { haversine } from '../sensors/geo';
import { C, F } from '../theme/theme';

type Pt = { lat: number; lon: number };

function project(points: Pt[], w: number, h: number, pad: number) {
  const lat0 = points[0].lat;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xs = points.map((p) => p.lon * kx);
  const ys = points.map((p) => -p.lat);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1e-9;
  const spanY = Math.max(...ys) - minY || 1e-9;
  // never zoom in tighter than ~200 m across, so the first metres don't look huge
  const minSpan = 0.0018;
  const sx = Math.max(spanX, minSpan);
  const sy = Math.max(spanY, minSpan);
  const scale = Math.min((w - 2 * pad) / sx, (h - 2 * pad) / sy);
  const offX = (w - spanX * scale) / 2;
  const offY = (h - spanY * scale) / 2;
  return points.map((_, i) => ({ x: (xs[i] - minX) * scale + offX, y: (ys[i] - minY) * scale + offY }));
}

export function RouteMap({ route, height = 220, label }: { route: Pt[]; height?: number; label?: string }) {
  const [w, setW] = useState(350);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const xy = route.length >= 2 ? project(route, w, height, 24) : [];
  const d = xy.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  // km markers
  const markers: { x: number; y: number; n: number }[] = [];
  let acc = 0;
  for (let i = 1; i < route.length; i++) {
    acc += haversine(route[i - 1].lat, route[i - 1].lon, route[i].lat, route[i].lon);
    if (acc >= (markers.length + 1) * 1000) markers.push({ ...xy[i], n: markers.length + 1 });
  }
  const last = xy[xy.length - 1];

  return (
    <View
      onLayout={onLayout}
      style={{ height, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: C.border }}
      accessibilityRole="image"
      accessibilityLabel={label ?? `Map of your route so far with ${markers.length} kilometre markers`}
    >
      <Svg width={w} height={height}>
        <Rect width={w} height={height} fill={C.surface2} />
        {/* faint grid like the design's streets */}
        <Path
          d={`M0 ${height * 0.27} L${w} ${height * 0.14} M0 ${height * 0.6} L${w} ${height * 0.48} M${w * 0.17} 0 L${w * 0.27} ${height} M${w * 0.46} 0 L${w * 0.51} ${height} M${w * 0.74} 0 L${w * 0.86} ${height}`}
          stroke="#0F3742"
          strokeWidth={7}
          fill="none"
        />
        {d ? <Path d={d} stroke={C.accent} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
        {xy[0] ? <Rect x={xy[0].x - 6} y={xy[0].y - 6} width={12} height={12} rx={3} fill={C.chip} /> : null}
        {markers.map((m) => (
          <Circle key={`c${m.n}`} cx={m.x} cy={m.y} r={9} fill={C.bg} stroke={C.chip} strokeWidth={1.5} />
        ))}
        {markers.map((m) => (
          <SvgText key={`t${m.n}`} x={m.x} y={m.y + 4} textAnchor="middle" fontSize={10} fontWeight="700" fill={C.chip} fontFamily={F.bold}>
            {String(m.n)}
          </SvgText>
        ))}
        {last ? (
          <>
            <Circle cx={last.x} cy={last.y} r={16} fill={C.accent} opacity={0.25} />
            <Circle cx={last.x} cy={last.y} r={7} fill={C.chip} stroke={C.bg} strokeWidth={3} />
          </>
        ) : null}
      </Svg>
    </View>
  );
}

/** Small route thumbnail for run history cards. */
export function RouteThumb({ route, size = 40 }: { route: Pt[]; size?: number }) {
  const xy = route.length >= 2 ? project(route, size, size, 5) : [];
  const d = xy.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return (
    <Svg width={size} height={size}>
      {d ? <Path d={d} stroke={C.accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </Svg>
  );
}
