import { isVisible } from '../counter/legs';
import { SKELETON } from '../pose/types';
import type { PoseFrame } from '../pose/types';

export function drawSkeleton(canvas: HTMLCanvasElement, video: HTMLVideoElement, frame: PoseFrame): void {
  const { videoWidth: w, videoHeight: h } = video;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  const points = frame.image;
  if (!points) return;

  const size = Math.max(w, h) / 160;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  for (const [a, b] of SKELETON) {
    const p = points[a]!;
    const q = points[b]!;
    // Schlecht sichtbare Körperteile erscheinen rot und gestrichelt.
    const ok = isVisible(p) && isVisible(q);
    ctx.strokeStyle = ok ? '#4fe3a1' : '#ff8a7a';
    ctx.setLineDash(ok ? [] : [size * 2, size * 2]);
    ctx.beginPath();
    ctx.moveTo(p.x * w, p.y * h);
    ctx.lineTo(q.x * w, q.y * h);
    ctx.stroke();
  }
}
