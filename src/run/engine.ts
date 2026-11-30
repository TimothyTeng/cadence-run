/**
 * The live run: GPS + step counter in, stage tracking, voice cues, stride
 * calibration and the DJ out. UI reads the `useRun` store; screens call the
 * exported actions.
 */
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { AppState, type AppStateStatus } from 'react-native';
import { create } from 'zustand';

import { useLibrary } from '../bpm/library';
import { matches, type Ranked, type Track } from '../bpm/match';
import { saveRun, type RunRecord, type SegmentResult } from '../db/runs';
import { matchOf, strideFn, useSettings } from '../db/settings';
import { acceptFix, downsample, type Fix } from '../sensors/geo';
import { requestLocationPermissions, setLocationListener, startTracking, stopTracking } from '../sensors/location';
import { requestStepPermission, stepsBetween, watchSteps } from '../sensors/pedometer';
import * as player from '../spotify/player';
import { uid, type PlannedSegment } from '../training/workout';
import { CalibrationWindow } from './calibration';
import { cadenceFor, clampPace, formatPace, PACE_STEP_SEC, paceFrom } from './cadence';
import { finishCue, kmCue, say, stageCue } from './cues';
import { cadenceForSegment, pickSong, shouldQueue, switchOnSegmentChange, type DjContext } from './dj';
import { clearRunNotification, onLockAction, setupLockScreen, showRunNotification } from './lockscreen';
import {
  adjustPace as adjustSegPace,
  extendSegment as extendSeg,
  initTracker,
  segmentProgress,
  skipSegment as skipSeg,
  step,
  type TrackerState,
} from './segmentTracker';

export type NowPlaying = {
  trackId: string | null;
  name: string;
  artists: string;
  bpm: number | null;
  progressMs: number;
  durationMs: number;
  isPlaying: boolean;
};

type RunState = {
  status: 'idle' | 'starting' | 'running' | 'paused' | 'finished';
  error: string | null;
  musicError: string | null;
  planName: string | null;
  segs: PlannedSegment[];
  tracker: TrackerState;
  startedAt: number;
  elapsedSec: number;
  meters: number;
  steps: number;
  route: { lat: number; lon: number }[];
  gpsGood: boolean;
  paceNowSec: number | null;
  cadenceNow: number | null;
  elevationGain: number;
  kmSplits: number[];
  nowPlaying: NowPlaying | null;
  upNext: Ranked[];
  planComplete: boolean;
  lastRunId: string | null;
};

const initial: RunState = {
  status: 'idle',
  error: null,
  musicError: null,
  planName: null,
  segs: [],
  tracker: initTracker(),
  startedAt: 0,
  elapsedSec: 0,
  meters: 0,
  steps: 0,
  route: [],
  gpsGood: false,
  paceNowSec: null,
  cadenceNow: null,
  elevationGain: 0,
  kmSplits: [],
  nowPlaying: null,
  upNext: [],
  planComplete: false,
  lastRunId: null,
};

export const useRun = create<RunState>(() => ({ ...initial }));
const set = (p: Partial<RunState>) => useRun.setState(p);
const get = () => useRun.getState();

// ---------- engine internals (not rendered) ----------
let tickTimer: ReturnType<typeof setInterval> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let stopSteps: (() => void) | null = null;
let stopLock: (() => void) | null = null;
let appStateSub: { remove: () => void } | null = null;

let lastFix: Fix | null = null;
let lastTickAt = 0;
let pedTotal = 0; // pedometer total since subscription
let pedSeen = 0; // pedometer total already counted
let metersAtLastTick = 0;
let appState: AppStateStatus = 'active';
let backgroundedAt: Date | null = null;
let estimatedStepsInBackground = 0;
let altSmooth: number | null = null;
let paceWindow: { t: number; m: number }[] = [];
let stepWindow: { t: number; s: number }[] = [];
let calWindow = new CalibrationWindow(15);
let segResults: SegmentResult[] = [];
let queuedForTrackId: string | null = null;
let recentIds: string[] = [];
let songsPlayed = new Set<string>();
let pollBusy = false;
let lastNotifyAt = 0;

function djContext(): DjContext {
  const s = useSettings.getState();
  const r = get();
  return {
    tracks: useLibrary.getState().tracks,
    segs: r.segs,
    tracker: r.tracker,
    meters: r.meters,
    sec: r.elapsedSec,
    currentPaceSec: r.paceNowSec,
    stepsPerKmAt: strideFn(s.calibration, s.settings.heightCm),
    match: matchOf(s.settings),
    recentIds,
    currentTrackId: r.nowPlaying?.trackId ?? null,
  };
}

/** Target pace and cadence for the stage you're in now. */
export function currentTarget() {
  const r = get();
  const seg = r.segs[r.tracker.index];
  if (!seg) return null;
  const s = useSettings.getState();
  const cadence = cadenceForSegment(seg, strideFn(s.calibration, s.settings.heightCm));
  return { seg, paceSec: seg.paceSec, cadence };
}

function trackById(id: string | null): Track | undefined {
  return id ? useLibrary.getState().tracks.find((t) => t.id === id) : undefined;
}

// ---------- start / stop ----------

export async function startRun(segs: PlannedSegment[], planName: string | null) {
  if (get().status === 'running' || get().status === 'starting') return;
  useRun.setState({ ...initial, status: 'starting', segs, planName });

  const perms = await requestLocationPermissions();
  if (!perms.foreground) {
    set({ status: 'idle', error: 'Cadence needs location access to measure distance and pace.' });
    return;
  }
  await requestStepPermission();
  await setupLockScreen().catch(() => false);

  // reset internals
  lastFix = null;
  pedTotal = pedSeen = 0;
  metersAtLastTick = 0;
  estimatedStepsInBackground = 0;
  altSmooth = null;
  paceWindow = [];
  stepWindow = [];
  calWindow = new CalibrationWindow(15);
  segResults = segs.map((g) => ({
    label: g.label,
    targetPaceSec: g.paceSec,
    targetCadence: 0,
    meters: 0,
    seconds: 0,
    steps: 0,
  }));
  queuedForTrackId = null;
  recentIds = [];
  songsPlayed = new Set();
  lastTickAt = Date.now();

  setLocationListener(onFixes);
  await startTracking(perms.background);
  stopSteps = watchSteps((total) => {
    pedTotal = total;
  });
  stopLock = onLockAction((a) => {
    if (a === 'slower') adjustPace(PACE_STEP_SEC);
    if (a === 'faster') adjustPace(-PACE_STEP_SEC);
    if (a === 'skip') nextSong();
    if (a === 'pause') {
      if (get().status === 'paused') resumeRun();
      else pauseRun();
    }
  });
  appStateSub = AppState.addEventListener('change', onAppState);
  activateKeepAwakeAsync('run').catch(() => undefined);

  set({ status: 'running', startedAt: Date.now() });
  tickTimer = setInterval(tick, 1000);
  pollTimer = setInterval(pollPlayer, 3000);

  const t = currentTarget();
  if (t && useSettings.getState().settings.stageCues) {
    stageCue(segs.length > 1 ? t.seg.label : 'Run started', t.paceSec, null);
  }
  startMusic();
}

async function startMusic() {
  try {
    await player.ensureActiveDevice();
    const pick = pickSong(djContext(), 0).pick;
    if (!pick) {
      set({ musicError: 'No songs in your playlist match this cadence yet. Try another playlist or allow half-time songs.' });
      return;
    }
    await player.playTrack(pick.track.uri);
    noteNowPlaying(pick.track);
  } catch (e) {
    set({ musicError: e instanceof Error ? e.message : String(e) });
  }
}

function noteNowPlaying(t: Track) {
  recentIds = [t.id, ...recentIds.filter((id) => id !== t.id)].slice(0, 30);
  songsPlayed.add(t.id);
  queuedForTrackId = null;
  set({
    nowPlaying: { trackId: t.id, name: t.name, artists: t.artists, bpm: t.bpm, progressMs: 0, durationMs: t.durationMs, isPlaying: true },
    musicError: null,
  });
}

export async function pauseRun() {
  if (get().status !== 'running') return;
  set({ status: 'paused' });
  player.pause().catch(() => undefined);
}

export async function resumeRun() {
  if (get().status !== 'paused') return;
  pedSeen = pedTotal; // ignore steps taken while paused
  lastTickAt = Date.now();
  set({ status: 'running' });
  player.resume().catch(() => undefined);
}

export async function finishRun(): Promise<string | null> {
  const r = get();
  if (r.status !== 'running' && r.status !== 'paused') return null;
  teardown();
  player.pause().catch(() => undefined);
  useSettings.getState().finishCalibrationRun();

  const s = useSettings.getState();
  const stride = strideFn(s.calibration, s.settings.heightCm);
  const lib = useLibrary.getState();
  const bpms = [...songsPlayed].map((id) => trackById(id)?.bpm).filter((b): b is number => b != null);
  const rec: RunRecord = {
    id: uid('run'),
    startedAt: r.startedAt,
    name: r.planName ?? defaultRunName(r.startedAt),
    meters: r.meters,
    seconds: r.elapsedSec,
    steps: Math.round(r.steps),
    avgCadence: r.elapsedSec > 0 ? Math.round(r.steps / (r.elapsedSec / 60)) : 0,
    elevationGain: Math.round(r.elevationGain),
    route: downsample(r.route, 150),
    kmSplits: r.kmSplits,
    segments: segResults
      .map((g, i) => ({ ...g, targetCadence: Math.round(cadenceFor(stride(g.targetPaceSec), g.targetPaceSec)), label: r.segs[i]?.label ?? g.label }))
      .filter((g) => g.seconds > 0),
    music: {
      playlistName: lib.source?.name ?? 'Spotify',
      songs: songsPlayed.size,
      avgBpm: bpms.length ? Math.round(bpms.reduce((a, b) => a + b, 0) / bpms.length) : null,
    },
    planName: r.planName,
  };
  if (rec.meters > 50) saveRun(rec);
  finishCue(r.meters, r.elapsedSec);
  set({ status: 'finished', lastRunId: rec.meters > 50 ? rec.id : null });
  return rec.meters > 50 ? rec.id : null;
}

export function resetRun() {
  if (get().status === 'running' || get().status === 'paused') return;
  useRun.setState({ ...initial });
}

function teardown() {
  if (tickTimer) clearInterval(tickTimer);
  if (pollTimer) clearInterval(pollTimer);
  tickTimer = pollTimer = null;
  stopSteps?.();
  stopLock?.();
  appStateSub?.remove();
  stopSteps = stopLock = null;
  appStateSub = null;
  setLocationListener(null);
  stopTracking().catch(() => undefined);
  clearRunNotification().catch(() => undefined);
  deactivateKeepAwake('run').catch(() => undefined);
}

function defaultRunName(t: number) {
  const h = new Date(t).getHours();
  return h < 11 ? 'Morning run' : h < 14 ? 'Lunch run' : h < 18 ? 'Afternoon run' : 'Evening run';
}

// ---------- sensors ----------

function onFixes(fixes: Fix[]) {
  for (const f of fixes) {
    const { accept, meters } = acceptFix(lastFix, f);
    const good = f.accuracy != null && f.accuracy <= 20;
    if (!accept) {
      if (f.accuracy == null || f.accuracy > 20) set({ gpsGood: false });
      continue;
    }
    lastFix = f;
    if (get().status !== 'running') continue; // paused: move the anchor, don't count distance
    const r = get();
    let gain = r.elevationGain;
    if (f.altitude != null && good) {
      if (altSmooth == null) altSmooth = f.altitude;
      else {
        const next = altSmooth * 0.8 + f.altitude * 0.2;
        if (next > altSmooth) gain += next - altSmooth;
        altSmooth = next;
      }
    }
    set({
      meters: r.meters + meters,
      route: meters > 0 || r.route.length === 0 ? [...r.route, { lat: f.lat, lon: f.lon }] : r.route,
      elevationGain: gain,
      gpsGood: good,
    });
  }
}

async function onAppState(next: AppStateStatus) {
  const prev = appState;
  appState = next;
  if (next !== 'active' && prev === 'active') {
    backgroundedAt = new Date();
    estimatedStepsInBackground = 0;
  }
  if (next === 'active' && prev !== 'active' && backgroundedAt) {
    // iOS: swap the GPS-based estimate for the real step count.
    const real = await stepsBetween(backgroundedAt, new Date());
    if (real != null && get().status === 'running') {
      set({ steps: get().steps - estimatedStepsInBackground + real });
    }
    pedSeen = pedTotal;
    backgroundedAt = null;
    estimatedStepsInBackground = 0;
  }
}

// ---------- every second ----------

function tick() {
  const now = Date.now();
  const dt = (now - lastTickAt) / 1000;
  lastTickAt = now;
  const r = get();
  if (r.status !== 'running') return;

  const settings = useSettings.getState();
  const stride = strideFn(settings.calibration, settings.settings.heightCm);

  // steps: pedometer when it's live; estimate from GPS in the background
  const dMeters = r.meters - metersAtLastTick;
  metersAtLastTick = r.meters;
  let dSteps = Math.max(0, pedTotal - pedSeen);
  pedSeen = pedTotal;
  let realSteps = true;
  if (appState !== 'active' && dSteps === 0 && dMeters > 0) {
    dSteps = (dMeters / 1000) * stride(r.paceNowSec ?? r.segs[r.tracker.index]?.paceSec ?? 330);
    estimatedStepsInBackground += dSteps;
    realSteps = false;
  }
  const steps = r.steps + dSteps;
  const elapsedSec = r.elapsedSec + dt;

  // rolling pace (last 30 s) and cadence (last 10 s)
  paceWindow.push({ t: elapsedSec, m: r.meters });
  while (paceWindow.length > 2 && elapsedSec - paceWindow[0].t > 30) paceWindow.shift();
  const pw0 = paceWindow[0];
  const paceNowSec = pw0 ? paceFrom(r.meters - pw0.m, elapsedSec - pw0.t) : null;
  stepWindow.push({ t: elapsedSec, s: steps });
  while (stepWindow.length > 2 && elapsedSec - stepWindow[0].t > 10) stepWindow.shift();
  const sw0 = stepWindow[0];
  const cadenceNow = sw0 && elapsedSec - sw0.t >= 5 ? ((steps - sw0.s) / (elapsedSec - sw0.t)) * 60 : null;

  // stride calibration
  const sample = calWindow.push(dSteps, dMeters, dt, r.gpsGood && realSteps);
  if (sample) settings.addCalibration(sample.paceSec, sample.steps, sample.meters);

  // per-stage results
  const sr = segResults[r.tracker.index];
  if (sr) {
    sr.meters += dMeters;
    sr.seconds += dt;
    sr.steps += dSteps;
  }

  // km splits + cue
  let kmSplits = r.kmSplits;
  const fullKm = Math.floor(r.meters / 1000);
  if (fullKm > kmSplits.length) {
    const prevTotal = kmSplits.reduce((a, b) => a + b, 0);
    const split = elapsedSec - prevTotal;
    kmSplits = [...kmSplits, split];
    if (settings.settings.kmCues) kmCue(fullKm, split, elapsedSec / (r.meters / 1000));
  }

  // stages
  const prevSeg = r.segs[r.tracker.index];
  const { state: tracker, changed } = step(r.segs, r.tracker, r.meters, elapsedSec);
  let planComplete = r.planComplete;
  if (tracker.finished && !r.planComplete && r.segs.length > 1) {
    planComplete = true;
    say('Plan complete. Keep going, or end the run when you are ready.');
  }

  set({ elapsedSec, steps, paceNowSec, cadenceNow, kmSplits, tracker, planComplete });

  if (changed) onStageChange(prevSeg);

  if (now - lastNotifyAt > 5000) {
    lastNotifyAt = now;
    updateLockScreen();
  }
}

function onStageChange(prevSeg: PlannedSegment | undefined) {
  const t = currentTarget();
  if (!t) return;
  const settings = useSettings.getState().settings;
  if (settings.stageCues) stageCue(t.seg.label, t.paceSec, prevSeg?.paceSec ?? null);

  // Default: the current song finishes. Optional: switch now for short stages.
  const np = get().nowPlaying;
  const fits = np?.bpm != null && matches(np.bpm, t.cadence, matchOf(settings));
  if (switchOnSegmentChange(t.seg, fits, settings.switchShortSegments)) nextSong();
  else queuedForTrackId = null; // re-pick the queued song for the new stage if not queued yet
}

// ---------- DJ: watch Spotify, queue the next song near the end ----------

async function pollPlayer() {
  if (pollBusy || get().status !== 'running') return;
  pollBusy = true;
  try {
    const np = await player.currentlyPlaying();
    if (!np) return;
    const known = trackById(np.trackId);
    const prev = get().nowPlaying;
    if (np.trackId && np.trackId !== prev?.trackId) {
      recentIds = [np.trackId, ...recentIds.filter((id) => id !== np.trackId)].slice(0, 30);
      songsPlayed.add(np.trackId);
      queuedForTrackId = null;
    }
    set({ nowPlaying: { ...np, bpm: known?.bpm ?? null } });

    const remainingSec = (np.durationMs - np.progressMs) / 1000;
    const ctx = djContext();
    const lookahead = pickSong(ctx, Math.max(0, remainingSec));
    set({ upNext: lookahead.alternatives });

    if (np.trackId && shouldQueue(remainingSec, queuedForTrackId === np.trackId) && lookahead.pick) {
      queuedForTrackId = np.trackId;
      await player.queueTrack(lookahead.pick.track.uri);
    }
  } catch (e) {
    set({ musicError: e instanceof Error ? e.message : String(e) });
  } finally {
    pollBusy = false;
  }
}

function updateLockScreen() {
  const r = get();
  const t = currentTarget();
  if (!t) return;
  const km = (r.meters / 1000).toFixed(2);
  const mm = Math.floor(r.elapsedSec / 60);
  const ss = String(Math.floor(r.elapsedSec % 60)).padStart(2, '0');
  const stage = r.segs.length > 1 ? `${t.seg.label} · ` : '';
  showRunNotification(
    `Cadence · ${r.status === 'paused' ? 'Paused' : 'Running'} · ${km} km · ${mm}:${ss}`,
    `${stage}Target ${formatPace(t.paceSec)} /km · ${Math.round(t.cadence)} BPM${r.nowPlaying ? ` · ${r.nowPlaying.name}` : ''}`,
  );
}

// ---------- controls (popup, run screen, lock screen) ----------

/** Change the current stage's target pace by `deltaSec` (negative = faster). */
export function adjustPace(deltaSec: number, applyToRemainingSameZone = false) {
  const r = get();
  const segs = adjustSegPace(r.segs, r.tracker.index, deltaSec, applyToRemainingSameZone);
  set({ segs });
  queuedForTrackId = null; // next song follows the new cadence
  updateLockScreen();
}

/** Set the current stage's pace outright (presets in the popup). */
export function setPace(paceSec: number) {
  const r = get();
  const cur = r.segs[r.tracker.index];
  if (cur) adjustPace(clampPace(paceSec) - cur.paceSec);
}

export async function nextSong() {
  const pick = pickSong(djContext(), 0).pick;
  if (!pick) return;
  await playSong(pick.track);
}

export async function playSong(t: Track) {
  try {
    await player.playTrack(t.uri);
    noteNowPlaying(t);
  } catch (e) {
    set({ musicError: e instanceof Error ? e.message : String(e) });
  }
}

export function skipStage() {
  const r = get();
  const prev = r.segs[r.tracker.index];
  set({ tracker: skipSeg(r.segs, r.tracker, r.meters, r.elapsedSec) });
  if (get().tracker.index !== r.tracker.index) onStageChange(prev);
}

export function extendStage() {
  const r = get();
  set({ segs: extendSeg(r.segs, r.tracker.index) });
}

export function stageProgress() {
  const r = get();
  const seg = r.segs[r.tracker.index];
  return seg ? segmentProgress(seg, r.tracker, r.meters, r.elapsedSec) : null;
}
