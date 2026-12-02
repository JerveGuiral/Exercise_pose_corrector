# Pip Coach: Posture & Form (React Native)

A React Native app (Expo, TypeScript) for Android and iOS. It uses the phone camera and an on-device pose model to track 17 body points, counts reps, scores each rep's form, and speaks corrections while you train.

## Features

- **8 exercises**
  - Rep counters: squat, push-up, lunge, bicep curl, shoulder press, jumping jack
  - Plank: a timed hold where the timer only runs while your body is straight
  - Posture check: a desk monitor that warns you when you slouch, push your head forward or tilt your shoulders
- **Live form feedback.** The skeleton is drawn over the camera, and joints involved in a fault turn red. Joint angles are shown next to the joints. A range-of-motion bar shows how deep you're going.
- **Rep scoring.** Every rep is scored out of 100. Reps that don't reach full depth are flagged as "partial" and not counted.
- **Voice coaching and vibration.** The app counts reps out loud, speaks corrections, and buzzes differently for clean and faulty reps.
- **Sets and rest.** A 3-2-1 countdown before you start, target reps per set, and a rest timer between sets with a skip button.
- **Session summary.** Your form score, a chart of every rep's score, and your top faults with a specific tip for each.
- **History.** A form score trend per exercise, weekly stats and total reps, all stored on the phone.
- **Posture calibration.** Sit up straight, tap calibrate, and slouching is judged against your own good posture.
- **Privacy.** Everything runs on the device. No video is uploaded or saved.

## How it works

```
VisionCamera frame ─▶ GPU resizer (192×192 RGB) ─▶ MoveNet Lightning (TFLite)
      (camera thread, worklet)                          │ 17 × [y, x, score]
                                                        ▼
       SkeletonOverlay ◀── WorkoutEngine ◀── decodeMoveNet   (React Native thread)
       banner / voice      reps, scores, sets, faults
```

- `src/camera/PoseCamera.tsx` is the only file that uses the camera libraries.
- `src/core/` (pose math, exercise rules, workout engine) is plain TypeScript with no React Native imports. That's why it can be unit tested in Node.

## Setup

You need Node 20+, plus Android Studio (with an Android SDK) or Xcode 16+ on a Mac. The app uses native modules, so it **won't run in Expo Go**. You build a development app once with `expo run`.

```bash
cd posture-corrector-rn

# 1. Install Expo and dev tools, then the native libraries at versions that match your Expo SDK
npm install
npm run setup

# 2. Add the pose model (one-time download, see assets/models/README.md)
#    → assets/models/movenet_lightning_int8.tflite

# 3. Check the logic
npm test

# 4. Build and run on a phone connected by USB (USB debugging on for Android)
npx expo run:android      # or: npx expo run:ios --device
```

After the first build, `npm start` starts the dev server and the installed app reloads as you edit.

Use a **real phone**. Emulators don't have a real camera, and the GPU resizer needs Vulkan on Android or Metal on iOS.

### If something goes wrong

| Problem | Fix |
|---|---|
| `Unable to resolve module ../../assets/models/movenet_lightning_int8.tflite` | The model file is missing or misnamed. See `assets/models/README.md`. |
| "The pose model could not load" on screen | Wrong model file. You need the **Lightning int8 TFLite** variant. |
| "This phone can't run the camera resizer" | The Android phone lacks Vulkan support. Try another device. |
| Skeleton is offset or mirrored the wrong way | In `WorkoutScreen.tsx`, change `mirrored={facing === 'front'}` to `mirrored={facing === 'back'}`. |
| Build errors about `react-native-worklets` | Make sure `npm run setup` finished, then run `npx expo prebuild --clean` and build again. |

### Online features (optional)

Accounts, cloud backup, and friend challenges use [Supabase](https://supabase.com). The app works fully offline without them. The project URL and publishable key are in `src/config.ts`. The publishable key is meant to ship in the app. Database access rules protect the data.

One-time setup in the Supabase dashboard:

1. **Create the tables.** Open **SQL Editor**, then **New query**. Paste all of `supabase/schema.sql` and click **Run**.
2. **Send a 6-digit code instead of a link.** Open **Authentication**, then **Emails**, then **Magic Link**. Add `{{ .Token }}` to the email body, for example: `Your Pip Coach code is {{ .Token }}`.
3. **Optional, before real users:** Supabase's built-in email sender only allows a few emails per hour. Add your own email provider under **Authentication**, then **SMTP**.

Only session summaries are uploaded: scores, rep counts and fault counts. Video and body keypoints never leave the phone. Rep replays stay on the device.

## How to film yourself

| Exercise | Camera position |
|---|---|
| Squat, lunge | Side-on, whole body in frame, 2–3 m away |
| Push-up, plank | Side-on at floor level, head to feet visible |
| Curl | Side-on or facing, upper body visible |
| Shoulder press, jumping jack | Facing the camera, whole body visible |
| Posture | Front camera at your desk, or side-on |

## Project layout

```
App.tsx                      root: settings + screen router
index.ts                     Expo entry
src/
  core/                      ← pure TypeScript, unit tested
    landmarks.ts             keypoint indices, angles, MoveNet decoding
    exercises.ts             the 8 exercises: thresholds, form checks, cues
    engine.ts                rep state machine, scoring, sets/rest, plank & posture timers
    models.ts                settings + saved session types
    tips.ts                  advice for each fault
  camera/
    PoseCamera.tsx           VisionCamera + resizer + TFLite model
    SkeletonOverlay.tsx      skeleton, highlights and angle labels (react-native-svg)
  screens/                   Home, Workout, Summary, History, Settings
  components/ui.tsx          buttons, stat tiles, charts, session rows
  services/                  voice/haptics (expo-speech, expo-haptics), storage (AsyncStorage)
  navigation.tsx             small stack navigator + Android back button
tests/engine.test.ts         17 tests: rep counting, partial reps, faults, sets, plank, posture
assets/models/               put the MoveNet .tflite here
```

## Tuning or adding an exercise

Each exercise in `src/core/exercises.ts` has:

- **`read()`**: returns the main angle (`metric`) and the form faults for one frame.
- **`isRest` / `isActive`**: the angle thresholds for the start position and the fully worked position. A rep counts when you go from rest to active and back.
- **`progress`**: maps the angle to 0–1 for the range-of-motion bar.

For example, if squats count too easily, change `isActive: (v) => v < 100` to `v < 90`. Add a test in `tests/engine.test.ts` and run `npm test`. A new exercise added to the `EXERCISES` list appears on the home screen automatically.

## Libraries

[VisionCamera v5](https://visioncamera.margelo.com/docs) with its frame output, worklets and resizer; [react-native-fast-tflite](https://github.com/mrousavy/react-native-fast-tflite); [MoveNet](https://www.kaggle.com/models/google/movenet) by Google; Expo (speech, haptics, keep-awake); react-native-svg; AsyncStorage.
