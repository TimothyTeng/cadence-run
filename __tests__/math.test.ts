import { bpmLabel, countMatches, effectiveBpm, matches, rankTracks, type Track } from '../src/bpm/match';
import { addSample, CalibrationWindow, defaultStepsPerKm, EMPTY_CALIBRATION, stepsPerKm } from '../src/run/calibration';
import { cadenceFor, formatDuration, formatPace, paceForCadence } from '../src/run/cadence';
import { acceptFix, haversine, routeToSvgPath } from '../src/sensors/geo';
import { paceAtIntensity, raceTimeForVdot, riegel, vdotFromRace, zonePaces } from '../src/training/paces';

describe('cadence', () => {
  it('900 steps/km at 5:30 /km needs ~164 spm', () => {
    expect(Math.round(cadenceFor(900, 330))).toBe(164);
  });
  it('942 steps/km at 5:30 /km gives the design example of 171 spm', () => {
    expect(Math.round(cadenceFor(942, 330))).toBe(171);
  });
  it('round-trips pace ↔ cadence', () => {
    expect(paceForCadence(900, cadenceFor(900, 300))).toBeCloseTo(300);
  });
  it('formats pace and duration', () => {
    expect(formatPace(330)).toBe('5:30');
    expect(formatPace(299.6)).toBe('5:00');
    expect(formatDuration(2462)).toBe('41:02');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});

describe('BPM matching', () => {
  const t = (id: string, bpm: number | null, durationMs = 200_000): Track => ({
    id,
    uri: `spotify:track:${id}`,
    name: id,
    artists: 'x',
    durationMs,
    bpm,
  });

  it('accepts songs within ±3 BPM', () => {
    expect(matches(171, 170)).toBe(true);
    expect(matches(174, 170)).toBe(false);
  });
  it('counts half-time and double-time when allowed', () => {
    expect(effectiveBpm(86, 171)).toBe(172);
    expect(matches(86, 171)).toBe(true);
    expect(matches(86, 171, { tolerance: 3, allowHalfDouble: false })).toBe(false);
    expect(bpmLabel(86, 171)).toBe('86 BPM half-time');
  });
  it('ignores tracks with unknown BPM', () => {
    expect(countMatches([t('a', null), t('b', 170)], 170)).toBe(1);
  });
  it('ranks matches first, then by segment fit, recent last', () => {
    const tracks = [t('far', 150), t('long', 170, 400_000), t('fits', 171, 230_000), t('recent', 170, 240_000)];
    const ranked = rankTracks(tracks, 170, {
      tolerance: 3,
      allowHalfDouble: true,
      targetDurationSec: 240,
      recentIds: ['recent'],
    });
    expect(ranked.map((r) => r.track.id)).toEqual(['fits', 'long', 'far', 'recent']);
  });
});

describe('calibration', () => {
  it('starts from a height-based default', () => {
    expect(Math.round(defaultStepsPerKm(175))).toBe(879);
    expect(stepsPerKm(EMPTY_CALIBRATION, 330, 175)).toBeCloseTo(defaultStepsPerKm(175));
  });
  it('learns the overall and per-band rate', () => {
    let cal = EMPTY_CALIBRATION;
    cal = addSample(cal, 330, 942 * 2, 2000); // 2 km at 5:30
    cal = addSample(cal, 270, 860 * 2, 2000); // 2 km at 4:30
    expect(stepsPerKm(cal, 335)).toBeCloseTo(942);
    expect(stepsPerKm(cal, 275)).toBeCloseTo(860);
    expect(stepsPerKm(cal)).toBeCloseTo(901);
    // 5:00 sits between the bands → interpolated
    const mid = stepsPerKm(cal, 300);
    expect(mid).toBeGreaterThan(860);
    expect(mid).toBeLessThan(942);
  });
  it('keeps a rolling window so new runs matter', () => {
    let cal = addSample(EMPTY_CALIBRATION, 330, 1000 * 30, 30_000);
    cal = addSample(cal, 330, 900 * 30, 30_000);
    expect(stepsPerKm(cal, 330)).toBeCloseTo(950);
  });
  it('windows drop stops and bad GPS', () => {
    const w = new CalibrationWindow(15);
    expect(w.push(40, 50, 15, false)).toBeNull(); // bad GPS
    expect(w.push(2, 1, 15, true)).toBeNull(); // standing still
    const ok = w.push(45, 46, 15, true);
    expect(ok?.paceSec).toBeCloseTo(326, 0);
  });
});

describe('training paces (Daniels VDOT)', () => {
  it('a 20:00 5K is VDOT ≈ 49.8', () => {
    expect(vdotFromRace(5000, 1200)).toBeCloseTo(49.8, 1);
  });
  it('zone paces land near the published VDOT 50 table', () => {
    const z = zonePaces(50);
    const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(4);
    near(z.tempo, 255); // 4:15
    near(z.interval, 235); // 3:55
    near(z.steady, 271); // 4:31
    near(z.rep, 220); // 3:40
    expect(z.easy).toBeGreaterThan(z.long);
    expect(z.long).toBeGreaterThan(z.steady);
  });
  it('race time for a VDOT inverts vdotFromRace', () => {
    expect(raceTimeForVdot(vdotFromRace(10000, 2700), 10000)).toBeCloseTo(2700, 0);
  });
  it('Riegel: 25:00 5K predicts ~52:07 10K', () => {
    expect(Math.round(riegel(1500, 5000, 10000))).toBe(3127);
  });
  it('higher intensity is a faster pace', () => {
    expect(paceAtIntensity(45, 0.9)).toBeLessThan(paceAtIntensity(45, 0.7));
  });
});

describe('geo', () => {
  it('haversine: 0.01° latitude ≈ 1112 m', () => {
    expect(haversine(1.3, 103.8, 1.31, 103.8)).toBeCloseTo(1112, -1);
  });
  it('rejects poor accuracy and GPS jumps', () => {
    const a = { lat: 1.3, lon: 103.8, accuracy: 5, altitude: null, t: 0 };
    expect(acceptFix(a, { ...a, lat: 1.30005, t: 2000 }).accept).toBe(true); // ~5.6 m in 2 s
    expect(acceptFix(a, { ...a, lat: 1.301, t: 2000 }).accept).toBe(false); // 111 m in 2 s
    expect(acceptFix(a, { ...a, lat: 1.30005, accuracy: 50, t: 2000 }).accept).toBe(false);
  });
  it('draws a route path', () => {
    const d = routeToSvgPath(
      [
        { lat: 0, lon: 0 },
        { lat: 0.001, lon: 0.001 },
      ],
      40,
      40,
    );
    expect(d.startsWith('M')).toBe(true);
    expect(d).toContain('L');
  });
});
