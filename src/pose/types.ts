/** Ein Körperpunkt. Bildkoordinaten: 0..1. Weltkoordinaten: Meter, Ursprung zwischen den Hüften. */
export interface Point {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

/** Ergebnis eines Kamerabildes, unabhängig vom verwendeten Modell. */
export interface PoseFrame {
  /** Zeitstempel in ms, streng steigend. */
  t: number;
  /** Seitenverhältnis des Bildes (Breite / Höhe). */
  aspect: number;
  /** Punkte im Bild, oder null, wenn niemand erkannt wurde. */
  image: Point[] | null;
  /** Dieselben Punkte in 3D. */
  world: Point[] | null;
}

export type ModelVariant = 'full' | 'lite';

/** Austauschbare Schnittstelle, z. B. später für MoveNet. */
export interface PoseDetector {
  readonly label: string;
  detect(video: HTMLVideoElement, t: number): PoseFrame;
  close(): void;
}

/** Indizes nach dem BlazePose-Schema mit 33 Punkten. */
export const LM = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFoot: 31,
  rightFoot: 32,
} as const;

export const LANDMARK_COUNT = 33;

/** Linien für das gezeichnete Skelett. */
export const SKELETON: ReadonlyArray<readonly [number, number]> = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
];
