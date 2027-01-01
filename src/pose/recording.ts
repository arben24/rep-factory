import type { Point, PoseFrame } from './types';

/**
 * Aufnahme von Körperpunkten, ohne Bilder. Je Punkt stehen x, y, z und Sichtbarkeit hintereinander.
 * Dient als Testmaterial für den Übungszähler.
 */
export interface PoseRecording {
  format: 'repfactory-pose';
  version: 1;
  source: string;
  model: string;
  exercise: string;
  /** Tatsächlich gemachte Wiederholungen, von Hand eingetragen. */
  expectedReps: number | null;
  frames: Array<{ t: number; aspect: number; image: number[] | null; world: number[] | null }>;
}

const round = (n: number) => Math.round(n * 1e4) / 1e4;
const pack = (points: Point[] | null) =>
  points?.flatMap((p) => [round(p.x), round(p.y), round(p.z), round(p.visibility)]) ?? null;

function unpack(values: number[] | null): Point[] | null {
  if (!values) return null;
  const points: Point[] = [];
  for (let i = 0; i + 3 < values.length; i += 4) {
    points.push({ x: values[i]!, y: values[i + 1]!, z: values[i + 2]!, visibility: values[i + 3]! });
  }
  return points;
}

export class PoseRecorder {
  private frames: PoseRecording['frames'] = [];
  private start: number | null = null;

  add(frame: PoseFrame): void {
    this.start ??= frame.t;
    this.frames.push({
      t: Math.round(frame.t - this.start),
      aspect: round(frame.aspect),
      image: pack(frame.image),
      world: pack(frame.world),
    });
  }

  get durationMs(): number {
    return this.frames.at(-1)?.t ?? 0;
  }

  finish(meta: Pick<PoseRecording, 'source' | 'model' | 'exercise' | 'expectedReps'>): PoseRecording {
    return { format: 'repfactory-pose', version: 1, ...meta, frames: this.frames };
  }
}

export function readRecording(recording: PoseRecording): PoseFrame[] {
  if (recording.format !== 'repfactory-pose' || recording.version !== 1) {
    throw new Error('Unbekanntes Aufnahmeformat');
  }
  return recording.frames.map((f) => ({
    t: f.t,
    aspect: f.aspect,
    image: unpack(f.image),
    world: unpack(f.world),
  }));
}
