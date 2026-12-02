/**
 * Camera + on-device pose model.
 *
 * Pipeline per frame (on the camera thread, as a worklet):
 *   VisionCamera frame → GPU resizer (192×192 RGB uint8, upright, un-mirrored)
 *   → MoveNet Lightning (react-native-fast-tflite) → 17 × [y, x, score]
 *   → scheduleOnRN(onPose) back on the React Native thread.
 *
 * This is the only file that touches the camera libraries; everything it
 * reports is plain numbers, so the rest of the app doesn't depend on them.
 */
import { requireNativeModule } from 'expo-modules-core';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View, type ViewStyle } from 'react-native';
import { type TfliteModel, loadTensorflowModel } from 'react-native-fast-tflite';
import { Camera, useCameraDevice, useFrameOutput } from 'react-native-vision-camera';
import { useResizer } from 'react-native-vision-camera-resizer';
import { scheduleOnRN } from 'react-native-worklets';

import { C, themed } from '../theme';
import { Text } from '../components/Text';

// Download instructions: assets/models/README.md
const MODEL = require('../../assets/models/movenet_lightning_int8.tflite');
const INPUT_SIZE = 192;
const ExpoAsset = requireNativeModule<{ downloadAsync: (uri: string, md5Hash: string | null, type: string) => Promise<string> }>('ExpoAsset');

export type Facing = 'front' | 'back';

/** Raw MoveNet output (51 numbers) plus the upright frame size it was measured on. */
export type PoseFrame = { keypoints: number[]; frameWidth: number; frameHeight: number };

type Props = {
  facing: Facing;
  isActive: boolean;
  onPose: (frame: PoseFrame) => void;
  style?: ViewStyle;
};

type ModelState =
  | { state: 'loading' }
  | { state: 'loaded'; model: TfliteModel }
  | { state: 'error'; error: unknown };

export function PoseCamera({ facing, isActive, onPose, style }: Props) {
  const device = useCameraDevice(facing);
  const [modelState, setModelState] = useState<ModelState>({ state: 'loading' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resolved = Image.resolveAssetSource(MODEL);
        const localUri = await ExpoAsset.downloadAsync(resolved.uri, null, 'tflite');
        const loaded = await loadTensorflowModel({ url: localUri }, []);
        if (!cancelled) setModelState({ state: 'loaded', model: loaded });
      } catch (error) {
        if (!cancelled) setModelState({ state: 'error', error });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (modelState.state === 'error') {
    return <Notice style={style} text={`The pose model could not load. Check assets/models/README.md.\n\n${String(modelState.error)}`} />;
  }
  if (modelState.state !== 'loaded' || !device) {
    return <Notice style={style} text={device ? 'Loading pose model…' : 'Looking for a camera…'} busy />;
  }
  return <ResizerGate style={style} device={device} model={modelState.model} isActive={isActive} onPose={onPose} />;
}

/** Waits until the GPU resizer is ready so the frame callback never sees it missing. */
function ResizerGate(props: { device: any; model: any; isActive: boolean; onPose: (f: PoseFrame) => void; style?: ViewStyle }) {
  const r: any = useResizer({
    width: INPUT_SIZE,
    height: INPUT_SIZE,
    channelOrder: 'rgb',
    dataType: 'uint8',
    pixelLayout: 'interleaved',
    scaleMode: 'contain',
  });
  if (r?.error) {
    return <Notice style={props.style} text={`This phone can't run the camera resizer.\n\n${String(r.error)}`} />;
  }
  if (!r?.resizer) return <Notice style={props.style} text="Starting camera…" busy />;
  return <TrackingCamera {...props} resizer={r.resizer} />;
}

function TrackingCamera({
  device,
  model,
  resizer,
  isActive,
  onPose,
  style,
}: {
  device: any;
  model: any;
  resizer: any;
  isActive: boolean;
  onPose: (f: PoseFrame) => void;
  style?: ViewStyle;
}) {
  // Keep a stable function for the worklet to call, but always forward to the latest onPose.
  const latest = useRef(onPose);
  useEffect(() => {
    latest.current = onPose;
  }, [onPose]);
  // Frames from the camera thread queue up on the JS thread. If JS is busy, processing every
  // queued frame makes the app fall further and further behind (the "lag"). Instead keep only
  // the newest frame and process it once per screen refresh; older ones are simply dropped.
  const pending = useRef<PoseFrame | null>(null);
  const scheduled = useRef(false);
  const deliver = useCallback((keypoints: number[], w: number, h: number) => {
    // The app is portrait-only, so the upright frame is the tall orientation.
    pending.current = { keypoints, frameWidth: Math.min(w, h), frameHeight: Math.max(w, h) };
    if (scheduled.current) return;
    scheduled.current = true;
    requestAnimationFrame(() => {
      scheduled.current = false;
      const f = pending.current;
      pending.current = null;
      if (f) latest.current(f);
    });
  }, []);
  const failed = useRef(false);
  const report = useCallback((msg: string) => {
    if (!failed.current) console.warn('[PoseCamera]', msg);
    failed.current = true;
  }, []);

  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    onFrame(frame: any) {
      'worklet';
      try {
        const w = frame.width as number;
        const h = frame.height as number;
        const ori = frame.orientation as string;
        const resized = resizer.resize(frame);
        let inputBytes: Uint8Array;
        try {
          // Copy out of GPU-mapped memory before rotating/releasing.
          inputBytes = new Uint8Array(new Uint8Array(resized.getPixelBuffer()));
        } finally {
          resized.dispose();
        }

        // VisionCamera Android maps CameraOrientation LEFT/RIGHT -> 270/90 while
        // Resizer.comp applies inverseRotation = 360 - deg, leaving portrait frames
        // rotated 180 degrees. Flip 180 deg in-place so MoveNet sees upright humans.
        if (ori === 'left' || ori === 'right') {
          const totalPixels = INPUT_SIZE * INPUT_SIZE;
          const half = totalPixels >> 1;
          for (let i = 0; i < half; i++) {
            const a = i * 3;
            const b = (totalPixels - 1 - i) * 3;
            const t0 = inputBytes[a];
            const t1 = inputBytes[a + 1];
            const t2 = inputBytes[a + 2];
            inputBytes[a] = inputBytes[b];
            inputBytes[a + 1] = inputBytes[b + 1];
            inputBytes[a + 2] = inputBytes[b + 2];
            inputBytes[b] = t0;
            inputBytes[b + 1] = t1;
            inputBytes[b + 2] = t2;
          }
        }

        const outputs = model.runSync([inputBytes.buffer]);
        const out = outputs[0];
        const values = ArrayBuffer.isView(out) ? (out as unknown as Float32Array) : new Float32Array(out);

        // Undo 'contain' letterboxing back into [0..1] of the upright frame.
        const fw = Math.min(w, h);
        const fh = Math.max(w, h);
        const fitScale = Math.min(1 / fw, 1 / fh);
        const spanX = fw * fitScale;
        const spanY = fh * fitScale;
        const padX = (1 - spanX) * 0.5;
        const padY = (1 - spanY) * 0.5;

        const keypoints: number[] = [];
        for (let i = 0; i < 17; i++) {
          const yModel = values[i * 3];
          const xModel = values[i * 3 + 1];
          const score = values[i * 3 + 2];
          keypoints.push((yModel - padY) / spanY, (xModel - padX) / spanX, score);
        }
        scheduleOnRN(deliver, keypoints, w, h);
      } catch (e) {
        scheduleOnRN(report, String(e));
      } finally {
        frame.dispose();
      }
    },
  });

  return <Camera style={style ?? StyleSheet.absoluteFill} resizeMode="cover" device={device} isActive={isActive} outputs={[frameOutput]} />;
}

function Notice({ text, busy, style }: { text: string; busy?: boolean; style?: ViewStyle }) {
  return (
    <View style={[styles.notice, style]}>
      {busy && <ActivityIndicator color={C.link} size="large" />}
      <Text style={styles.noticeText}>{text}</Text>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  notice: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16, backgroundColor: C.ink },
  noticeText: { color: C.onDark, textAlign: 'center', lineHeight: 21 },
}));
