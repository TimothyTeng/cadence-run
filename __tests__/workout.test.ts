import type { Track } from '../src/bpm/match';
import { pickSong, switchOnSegmentChange } from '../src/run/dj';
import { adjustPace, extendSegment, initTracker, predictSegmentAt, skipSegment, step } from '../src/run/segmentTracker';
import { zonePaces } from '../src/training/paces';
import { makeTemplate } from '../src/training/templates';
import { expandWorkout, freeRun, totals, type PlannedSegment } from '../src/training/workout';

const paces = zonePaces(45);

describe('workouts', () => {
  it('expands 6 × (400 m + 90 s) into 12 stages between warm-up and cool-down', () => {
    const segs = expandWorkout(makeTemplate('intervals', { reps: 6, repMeters: 400, recoverySec: 90 }), paces);
    expect(segs).toHaveLength(14);
    expect(segs[0].label).toBe('Warm-up');
    expect(segs[1].label).toBe('Rep 1/6');
    expect(segs[2].label).toBe('Recovery 1/6');
    expect(segs[11].label).toBe('Rep 6/6');
    expect(segs[13].label).toBe('Cool-down');
    expect(segs[1].paceSec).toBe(paces.interval);
    expect(segs[2].paceSec).toBe(paces.easy);
  });
  it('negative split runs the second half faster', () => {
    const segs = expandWorkout(makeTemplate('race', { raceKm: 10, negativeSplit: true }), paces);
    expect(segs[1].paceSec).toBeLessThan(segs[0].paceSec);
  });
  it('totals a tempo run', () => {
    const t = totals(expandWorkout(makeTemplate('tempo'), paces));
    expect(t.seconds).toBe(40 * 60);
  });
});

const plan: PlannedSegment[] = [
  { index: 0, label: 'Easy', zone: 'easy', paceSec: 360, length: { kind: 'time', seconds: 180 }, estSec: 180, estMeters: 500 },
  { index: 1, label: 'Fast', zone: 'interval', paceSec: 240, length: { kind: 'distance', meters: 500 }, estSec: 120, estMeters: 500 },
  { index: 2, label: 'Easy', zone: 'easy', paceSec: 360, length: { kind: 'time', seconds: 180 }, estSec: 180, estMeters: 500 },
];

describe('segment tracker', () => {
  it('advances on time, then on distance, then finishes', () => {
    let st = initTracker();
    let r = step(plan, st, 400, 179);
    expect(r.changed).toBe(false);
    r = step(plan, st, 500, 180);
    expect(r.changed).toBe(true);
    st = r.state;
    expect(st).toMatchObject({ index: 1, startMeters: 500, startSec: 180 });
    r = step(plan, st, 999, 290);
    expect(r.state.index).toBe(1);
    r = step(plan, st, 1000, 300);
    st = r.state;
    expect(st.index).toBe(2);
    r = step(plan, st, 1500, 480);
    expect(r.state.finished).toBe(true);
  });
  it('skips and extends stages', () => {
    expect(skipSegment(plan, initTracker(), 100, 60).index).toBe(1);
    const longer = extendSegment(plan, 1);
    expect(longer[1].length).toEqual({ kind: 'distance', meters: 700 });
    expect(longer[1].estSec).toBeCloseTo(168);
  });
  it('adjusts pace for one stage or all later stages in the zone', () => {
    expect(adjustPace(plan, 0, -5).map((s) => s.paceSec)).toEqual([355, 240, 360]);
    expect(adjustPace(plan, 0, -5, true).map((s) => s.paceSec)).toEqual([355, 240, 355]);
  });
  it('predicts which stage a song will end in', () => {
    // 60 s into the 180 s easy stage; a song with 200 s left ends 80 s into the fast stage.
    const p = predictSegmentAt(plan, initTracker(), 170, 60, 200, 360);
    expect(p.index).toBe(1);
    expect(p.secLeftThen).toBeCloseTo(40);
    expect(predictSegmentAt(plan, initTracker(), 170, 60, 60, 360).index).toBe(0);
  });
});

describe('DJ look-ahead', () => {
  const tr = (id: string, bpm: number, sec = 180): Track => ({
    id,
    uri: `spotify:track:${id}`,
    name: id,
    artists: 'x',
    durationMs: sec * 1000,
    bpm,
  });
  const spk = () => 900; // 900 steps/km: 6:00 → 150 spm, 4:00 → 225 spm
  const tracks = [tr('easy150', 150), tr('fast225', 225), tr('half112', 112.5)];

  it('picks for the stage you will be in when the current song ends', () => {
    const ctx = { tracks, segs: plan, tracker: initTracker(), meters: 170, sec: 60, currentPaceSec: 360, stepsPerKmAt: spk, match: { tolerance: 3, allowHalfDouble: true }, recentIds: [] };
    const later = pickSong(ctx, 200);
    expect(later.segmentIndex).toBe(1);
    expect(Math.round(later.cadence)).toBe(225);
    expect(later.pick?.track.id).toBe('fast225');
    const now = pickSong(ctx, 0);
    expect(now.pick?.track.id).toBe('easy150');
  });
  it('lets the song finish on stage change by default', () => {
    expect(switchOnSegmentChange(plan[1], false, false)).toBe(false);
    expect(switchOnSegmentChange(plan[1], false, true)).toBe(true);
    expect(switchOnSegmentChange(plan[1], true, true)).toBe(false);
  });
  it('free run has a single open stage', () => {
    const f = freeRun(330);
    expect(predictSegmentAt(f, initTracker(), 100, 30, 9999, 330).index).toBe(0);
  });
});
