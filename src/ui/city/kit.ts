import { hash } from './iso';
import type { Iso } from './iso';

/** Zeichnet ein Gebäude auf dem Grundstück mit der Ecke (x, y). */
export type Draw = (g: Iso, level: number, x: number, y: number, seed: number, t: number) => void;

/** Fester Zufallsgriff in eine Liste. */
export const pick = <T>(list: readonly T[], seed: number): T => list[Math.floor(hash(seed) * list.length)]!;

const LEAVES = ['#4f9d4a', '#3f8a4c', '#6aad45', '#2f7d55'] as const;

export function tree(g: Iso, x: number, y: number, size: number, seed: number): void {
  const leaf = pick(LEAVES, seed);
  g.stroke([[x, y, 0], [x, y, size * 0.5]], size * 0.13, g.tone('#7a5230'));
  if (hash(seed + 9) < 0.35) {
    // Tanne
    for (let i = 0; i < 3; i++) {
      const z = size * (0.25 + i * 0.3);
      const r = size * (0.34 - i * 0.08);
      g.ctx.fillStyle = g.tone('#2f7350', 0.9 + i * 0.12);
      g.ctx.beginPath();
      g.ctx.moveTo(g.sx(x, y) - r * g.scale, g.sy(x, y, z));
      g.ctx.lineTo(g.sx(x, y) + r * g.scale, g.sy(x, y, z));
      g.ctx.lineTo(g.sx(x, y), g.sy(x, y, z + size * 0.5));
      g.ctx.fill();
    }
    return;
  }
  g.ball(x, y, size * 0.72, size * 0.36, leaf, 0.85);
  g.ball(x - 0.04 * size, y + 0.1 * size, size * 0.86, size * 0.25, leaf, 1.12);
}

/** Kleine Figur. bob lässt sie in die Knie gehen. */
export function person(g: Iso, x: number, y: number, color: string, bob = 0): void {
  g.stroke([[x, y, 0.02], [x, y, 0.15 - bob]], 0.07, g.tone(color));
  g.ball(x, y, 0.22 - bob, 0.045, '#f0c49a');
}

export const SHIRTS = ['#e0574b', '#5aa2f5', '#ffb224', '#f4f5f7', '#a78bf0'] as const;
