import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { CONFIG } from '../config';
import type { ModelVariant, Point, PoseDetector, PoseFrame } from './types';

const asset = (path: string) => new URL(path, document.baseURI).href;

const toPoint = (l: NormalizedLandmark): Point => ({
  x: l.x,
  y: l.y,
  z: l.z,
  visibility: l.visibility ?? 0,
});

async function create(variant: ModelVariant, delegate: 'GPU' | 'CPU') {
  const fileset = await FilesetResolver.forVisionTasks(asset('mediapipe'));
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: asset(`models/pose_landmarker_${variant}.task`), delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: CONFIG.pose.minDetectionConfidence,
    minPosePresenceConfidence: CONFIG.pose.minPresenceConfidence,
    minTrackingConfidence: CONFIG.pose.minTrackingConfidence,
  });
}

/** Startet MediaPipe auf der GPU und weicht auf die CPU aus, falls das nicht geht. */
export async function createMediaPipeDetector(variant: ModelVariant): Promise<PoseDetector> {
  let delegate: 'GPU' | 'CPU' = 'GPU';
  let landmarker: PoseLandmarker;
  try {
    landmarker = await create(variant, 'GPU');
  } catch (error) {
    console.warn('GPU nicht nutzbar, weiche auf CPU aus', error);
    delegate = 'CPU';
    landmarker = await create(variant, 'CPU');
  }
  return {
    label: `${variant} · ${delegate}`,
    detect(video, t): PoseFrame {
      const result = landmarker.detectForVideo(video, t);
      return {
        t,
        aspect: video.videoWidth / video.videoHeight,
        image: result.landmarks[0]?.map(toPoint) ?? null,
        world: result.worldLandmarks[0]?.map(toPoint) ?? null,
      };
    },
    close: () => landmarker.close(),
  };
}
