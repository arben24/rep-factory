import { CONFIG } from '../config';

/** Entscheidet nach einer Messphase, ob "full" für dieses Gerät zu langsam ist. */
export class AutoModel {
  private start: number | null = null;
  private frames = 0;
  private inferenceSum = 0;
  private decided = false;

  /** Gibt true zurück, wenn jetzt auf "lite" gewechselt werden soll. */
  add(t: number, inferenceMs: number): boolean {
    const c = CONFIG.autoModel;
    if (this.decided) return false;
    this.start ??= t;
    const elapsed = t - this.start - c.warmupMs;
    if (elapsed < 0) return false;
    this.frames += 1;
    this.inferenceSum += inferenceMs;
    if (elapsed < c.windowMs) return false;
    this.decided = true;
    const fps = (this.frames / elapsed) * 1000;
    return fps < c.minFps && this.inferenceSum / this.frames >= c.minInferenceMs;
  }
}
