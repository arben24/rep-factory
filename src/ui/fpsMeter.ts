import { CONFIG } from '../config';

interface Sample { t: number; cameraFrames: number; inferenceMs: number }

/** Gleitende Messung von Erkennungs-FPS, Kamera-FPS und Rechenzeit. */
export class FpsMeter {
  private samples: Sample[] = [];

  constructor(private readonly windowMs: number = CONFIG.ui.fpsWindowMs) {}

  add(sample: Sample): void {
    this.samples.push(sample);
    while (this.samples.length > 2 && sample.t - this.samples[0]!.t > this.windowMs) this.samples.shift();
  }

  read(): { fps: number; cameraFps: number; inferenceMs: number } | null {
    const first = this.samples[0];
    const last = this.samples.at(-1);
    if (!first || !last || last.t <= first.t) return null;
    const seconds = (last.t - first.t) / 1000;
    return {
      fps: (this.samples.length - 1) / seconds,
      cameraFps: (last.cameraFrames - first.cameraFrames) / seconds,
      inferenceMs: this.samples.reduce((sum, s) => sum + s.inferenceMs, 0) / this.samples.length,
    };
  }

  reset(): void {
    this.samples = [];
  }
}
