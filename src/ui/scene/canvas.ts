import type { MachineId } from '../../game/state';

/** Passt die Auflösung an die angezeigte Größe an und liefert einen Kontext in CSS-Pixeln. */
export function prepare(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w === 0 || h === 0) return null;
  // Höchstens doppelte Auflösung: schärfer sieht man kaum, kostet aber viel Leistung.
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(w * ratio);
  const ph = Math.round(h * ratio);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

export type Ctx = CanvasRenderingContext2D;

export function box(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, radius = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

export function disc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function line(ctx: Ctx, points: ReadonlyArray<readonly [number, number]>, width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
}

/** Zahnrad mit Speichen. */
export function gear(ctx: Ctx, x: number, y: number, r: number, teeth: number, angle: number, color: string, hole: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  const tooth = (Math.PI * r) / teeth;
  for (let i = 0; i < teeth; i++) {
    ctx.rotate((Math.PI * 2) / teeth);
    ctx.fillRect(-tooth / 2, -r * 1.14, tooth, r * 0.3);
  }
  disc(ctx, 0, 0, r, color);
  disc(ctx, 0, 0, r * 0.72, hole);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.fillRect(-r * 0.09, -r * 0.8, r * 0.18, r * 1.6);
  }
  disc(ctx, 0, 0, r * 0.24, color);
  ctx.restore();
}

export const COLOR = {
  wall: '#26303c',
  wallDark: '#1d252f',
  slab: '#46515f',
  metal: '#93a1b1',
  metalDark: '#5d6a79',
  metalDeep: '#3a4552',
  amber: '#ffb224',
  amberDark: '#c47f0a',
  glow: '#ff7a3c',
  energy: '#6ff0c2',
  crate: '#b98250',
  crateDark: '#8a5d36',
} as const;

/** Farbe je Umbau: Stahl, Kupfer, Gold, Türkis, Violett. */
const TIERS = ['#93a1b1', '#d98a55', '#f2c14b', '#4fc7c0', '#a78bf0'];
export const tierColor = (tier: number): string => TIERS[Math.min(TIERS.length - 1, tier)]!;

export function polygon(ctx: Ctx, points: ReadonlyArray<readonly [number, number]>, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** Farbe je Werkstoff, überall gleich: Bleche, Stahl, Träger, Strom. */
export const MATERIAL_COLOR: Record<MachineId, string> = {
  squat: '#5aa2f5', jumpingJack: '#ff8a4c', pushup: '#ffb224', plank: '#6ff0c2',
};
