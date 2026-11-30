# Cadence — run to the beat

A running app that plays Spotify songs whose BPM matches your step rate. The app learns your stride from GPS and the step counter, then turns your target pace into a cadence: one step per beat puts you on target pace.

```
cadence (steps/min) = steps per km ÷ pace (min/km)      e.g. 942 ÷ 5.5 ≈ 171 spm → songs at ~171 BPM (or ~86 half-time)
```

The screens follow the **Cadence Running App** design canvas: Home, Playlists, Run setup (Simple / Advanced plan), Live run, the Adjust popup and lock-screen controls.

## Features

- **Stride learning:** steps per km are learned from every run, separately for each 30 s/km pace band (your stride is longer when you run faster). Stretches with poor GPS, stops and anything that isn't running are left out.
- **Song matching:** BPMs come from ReccoBeats (free), with GetSongBPM as an optional fallback, and are cached on the phone. You can set any song's BPM by hand with tap-tempo. Half-time and double-time songs count as matches if you allow them.
- **Simple runs:** one target pace. The −/+ buttons change it 5 s/km at a time.
- **Advanced plans:** runs split into stages by distance or time. There are templates for intervals, tempo, long run (with an optional fast finish), race pace (with an optional negative split) and progression runs. Paces come from a recent race time, using the Daniels VDOT formulas, for Easy, Long, Steady, Tempo, Interval, Repetition and Race.
- **Music changes between stages:** the current song finishes first. The DJ looks ahead to which stage you'll be in when the song ends, then queues a song at that stage's cadence that also fits the time left in the stage. A voice cue and a vibration mark every stage change. A setting can switch songs straight away for stages under 3 minutes instead.
- **Live run screen:** route map drawn from GPS (no map key needed), pace against target, live cadence, km splits, elevation and calories.
- **Adjust popup:** change pace, pick a preset, apply the change to later stages, skip or extend a stage, skip the song, or choose from the up-next list.
- **Lock screen:** an ongoing notification with Slower, Faster, Next song and Pause buttons. GPS keeps recording with the screen locked.
- **Playlists:** your own playlists and Liked Songs, BPM-tagged. Community search lets you save other people's playlists. **Discover** finds songs like yours at a chosen BPM and adds them to your own "Cadence Mix" playlist.

## One-time setup

You need **Spotify Premium**, because only Premium accounts can control playback through the API.

1. Go to <https://developer.spotify.com/dashboard> and create an app. Choose **Web API**.
2. In the app's settings, add this **Redirect URI**: `cadencerun://callback`
3. Under **User Management**, add your Spotify account (name and email). In Development Mode, only listed users can sign in (up to 5).
4. Copy the **Client ID** into a new `.env` file. Start from `.env.example`:
   ```
   EXPO_PUBLIC_SPOTIFY_CLIENT_ID=your_client_id
   ```
   Optional: get a free GetSongBPM key at <https://getsongbpm.com/api> and set `EXPO_PUBLIC_GETSONGBPM_KEY`.

## Run it on your phone

The app uses native modules (step counter, background GPS, notifications), so it runs as a **development build**, not in Expo Go.

```bash
npm install
```

**Android** (phone connected over USB with developer mode on; needs Android Studio / SDK installed):

```bash
npx expo run:android
```

**iPhone from Windows:** build in the cloud with EAS (needs an Apple Developer account):

```bash
npx eas-cli@latest build --profile development --platform ios
```

After the build is installed, start the dev server and open the app:

```bash
npm start
```

## Using it

1. **Playlists → Connect Spotify.** Pick one of your playlists or Liked Songs and tap **Use for running**. BPMs are looked up once and cached.
2. **Run** (the centre button). In **Simple**, set a pace. In **Advanced plan**, pick a template or build stages. Tap **Your paces** to enter a recent race time.
3. Open the Spotify app once so it's an active device, then tap **Start**.
4. During the run, **Pace & song** opens the popup. The lock-screen notification has quick controls.
5. Your first runs teach Cadence your stride, and the BPMs get more accurate as it learns.

## Development

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npx eslint src __tests__
```

The unit tests cover the cadence math, BPM matching, stride calibration, VDOT paces, GPS filtering, workout expansion, the stage tracker and the DJ look-ahead.

```
src/
  app/            screens (Expo Router): (tabs)/index · setup · playlists, run, adjust, race, settings, playlist/[id], summary/[id]
  run/            cadence math, calibration, segment tracker, DJ, run engine, voice cues, lock-screen controls
  training/       VDOT paces, workout model, templates
  bpm/            matching, ReccoBeats/GetSongBPM lookup, cache, music-source store
  spotify/        PKCE auth, API wrapper, library, player
  sensors/        GPS (background task), pedometer, geo helpers
  db/             SQLite: settings, calibration, runs, BPM cache
  components/     design-system pieces (cards, steppers, route map, icons)
```

## Limits

- **Spotify can't give apps song tempo anymore.** It closed its audio-features endpoint to new apps in Nov 2024, so BPMs come from ReccoBeats, with GetSongBPM and tap-tempo as backups. Some songs will have no BPM.
- **Only your own playlists are readable.** Since Feb 2026, Spotify only lets apps read the songs of playlists you own or collaborate on, plus your Liked Songs. Other people's playlists can be found and saved, but not BPM-filtered. Discover and your Cadence Mix playlist fill that gap.
- **Music lags behind pace changes.** Songs change when the current one ends, as chosen. For very short intervals the voice cue and the on-screen target lead the change, and the music follows.
- **Background step counting:** the step counter pauses in the background on Android, so steps are estimated from GPS distance there, and those stretches are kept out of stride learning. On iOS the real count is recovered when you reopen the app.
- **Lock screen:** an iOS Live Activity widget isn't included. The notification buttons and Spotify's own lock-screen controls cover the same actions.
- **Heart rate** needs a chest strap or watch integration, which isn't included.
