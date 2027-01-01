import type { Point } from '../pose/types';

export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** Winkel am Punkt b in Grad, in 3D. 180 = gestreckt. */
export function jointAngle(a: Point, b: Point, c: Point): number {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z] as const;
  const v = [c.x - b.x, c.y - b.y, c.z - b.z] as const;
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const length = Math.hypot(...u) * Math.hypot(...v);
  if (length === 0) return 180;
  return (Math.acos(Math.min(1, Math.max(-1, dot / length))) * 180) / Math.PI;
}

/** Median über drei Werte gegen einzelne Ausreißer, danach zeitabhängige Glättung. */
export class SmoothingFilter {
  private recent: number[] = [];
  private value: number | null = null;
  private lastT = 0;

  constructor(private readonly timeConstantMs: number) {}

  next(raw: number, t: number): number {
    this.recent.push(raw);
    if (this.recent.length > 3) this.recent.shift();
    const median = [...this.recent].sort((a, b) => a - b)[Math.floor(this.recent.length / 2)]!;
    if (this.value === null) {
      this.value = median;
    } else {
      const alpha = 1 - Math.exp(-(t - this.lastT) / this.timeConstantMs);
      this.value += alpha * (median - this.value);
    }
    this.lastT = t;
    return this.value;
  }

  reset(): void {
    this.recent = [];
    this.value = null;
  }
}
