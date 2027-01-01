import type { Ctx } from '../scene/canvas';

export type Point = readonly [x: number, y: number];

const NIGHT: readonly [number, number, number] = [22, 32, 66];
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Fester Zufallswert von 0 bis 1 je Zahl, damit ein Haus immer gleich aussieht. */
export const hash = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Zeichnet Körper in schräger Draufsicht. x zeigt nach rechts unten, y nach links unten, z nach oben.
 * Ein Feld ist auf dem Bildschirm 2 * scale breit und scale hoch.
 */
export class Iso {
  scale = 20;
  /** Bildschirmposition des Kartenpunkts (0, 0). */
  ox = 0;
  oy = 0;
  /** Streckt alle Höhen, zum Beispiel während ein Haus wächst. */
  rise = 1;
  /** false: Stromausfall, dann bleiben Fenster und Laternen dunkel. */
  power = true;
  private night = 0;
  private readonly tones = new Map<string, string>();

  constructor(public ctx: Ctx) {}

  /** 0 = Tag, 1 = Nacht. */
  setNight(night: number): void {
    if (night === this.night) return;
    this.night = night;
    this.tones.clear();
  }
  /** Ist es so dunkel, dass auch Autos mit Licht fahren? */
  get dark(): boolean {
    return this.night > 0.35;
  }
  get lightsOn(): boolean {
    return this.power && this.dark;
  }

  sx = (x: number, y: number): number => this.ox + (x - y) * this.scale;
  sy = (x: number, y: number, z = 0): number => this.oy + ((x + y) / 2 - z * this.rise) * this.scale;
  /** Kartenpunkt auf Bodenhöhe unter einer Bildschirmposition. */
  ground(px: number, py: number): Point {
    const across = (px - this.ox) / this.scale;
    const down = (2 * (py - this.oy)) / this.scale;
    return [(down + across) / 2, (down - across) / 2];
  }

  /** Farbe mit Helligkeit und Tageszeit. */
  tone(color: string, light = 1): string {
    const key = color + light;
    let tone = this.tones.get(key);
    if (!tone) {
      const n = parseInt(color.slice(1), 16);
      const rgb = [n >> 16, (n >> 8) & 255, n & 255].map((c, i) => {
        const lit = clamp(c * light, 0, 255);
        return Math.round(lit * (1 - 0.62 * this.night) + NIGHT[i]! * 0.5 * this.night);
      });
      tone = `rgb(${rgb.join(',')})`;
      this.tones.set(key, tone);
    }
    return tone;
  }

  /** Fläche aus Kartenpunkten [x, y, z]. */
  face(points: ReadonlyArray<readonly [number, number, number?]>, color: string, light = 1): void {
    const { ctx } = this;
    ctx.fillStyle = this.tone(color, light);
    ctx.beginPath();
    this.trace(points);
    ctx.fill();
  }
  private trace(points: ReadonlyArray<readonly [number, number, number?]>): void {
    points.forEach(([x, y, z = 0], i) => {
      if (i === 0) this.ctx.moveTo(this.sx(x, y), this.sy(x, y, z));
      else this.ctx.lineTo(this.sx(x, y), this.sy(x, y, z));
    });
    this.ctx.closePath();
  }
  flat(x0: number, y0: number, x1: number, y1: number, color: string, z = 0, light = 1): void {
    this.face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], color, light);
  }
  stroke(points: ReadonlyArray<readonly [number, number, number?]>, width: number, color: string): void {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.6, width * this.scale);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach(([x, y, z = 0], i) => (i === 0 ? ctx.moveTo(this.sx(x, y), this.sy(x, y, z)) : ctx.lineTo(this.sx(x, y), this.sy(x, y, z))));
    ctx.stroke();
  }

  /** Quader. Sichtbar sind die linke Wand, die rechte Wand und das Dach. */
  prism(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, color: string, roof = color): void {
    this.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], color, 0.92);
    this.face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], color, 0.7);
    this.flat(x0, y0, x1, y1, roof, z1, 1.1);
  }

  /** Satteldach, First entlang x. */
  gable(x0: number, y0: number, x1: number, y1: number, z: number, height: number, color: string, wall: string): void {
    const ym = (y0 + y1) / 2;
    const over = 0.04;
    this.face([[x0, y0 - over, z], [x1, y0 - over, z], [x1, ym, z + height], [x0, ym, z + height]], color, 0.72);
    this.face([[x1, y0, z], [x1, y1, z], [x1, ym, z + height]], wall, 0.7);
    this.face([[x0, y1 + over, z], [x1 + over, y1 + over, z], [x1 + over, ym, z + height], [x0, ym, z + height]], color, 1.05);
  }

  /** Fenster auf den beiden sichtbaren Wänden eines Quaders. Nachts leuchtet ein Teil davon. */
  windows(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, columns: number, rows: number, seed: number): void {
    const { ctx } = this;
    const dark: Array<ReadonlyArray<readonly [number, number, number]>> = [];
    const lit: typeof dark = [];
    // Aus der Ferne reichen Fensterbänder, einzelne Fenster sähe man nicht.
    const cols = this.scale < 11 ? 1 : columns;
    const gap = cols === 1 ? 0.12 : 0.28;
    const high = (z1 - z0) / rows;
    for (let row = 0; row < rows; row++) {
      const [a, b] = [z0 + high * (row + 0.28), z0 + high * (row + 0.78)];
      for (let col = 0; col < cols; col++) {
        const [l, r] = [(col + gap) / cols, (col + 1 - gap) / cols];
        const [xl, xr] = [x0 + (x1 - x0) * l, x0 + (x1 - x0) * r];
        const [yl, yr] = [y0 + (y1 - y0) * l, y0 + (y1 - y0) * r];
        const on = (side: number) => (this.lightsOn && hash(seed * 31 + row * 7 + col * 3 + side) < 0.62 ? lit : dark);
        on(0).push([[xl, y1, a], [xr, y1, a], [xr, y1, b], [xl, y1, b]]);
        on(1).push([[x1, yl, a], [x1, yr, a], [x1, yr, b], [x1, yl, b]]);
      }
    }
    for (const [group, color] of [[dark, this.tone('#5d7f9c')], [lit, '#ffd98a']] as const) {
      if (group.length === 0) continue;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const quad of group) this.trace(quad);
      ctx.fill();
    }
  }

  /** Liegende Ellipse: ein Kreis auf der Karte. */
  round(x: number, y: number, r: number, color: string, z = 0, light = 1): void {
    const { ctx } = this;
    const rx = r * Math.SQRT2 * this.scale;
    ctx.fillStyle = this.tone(color, light);
    ctx.beginPath();
    ctx.ellipse(this.sx(x, y), this.sy(x, y, z), rx, rx / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  cylinder(x: number, y: number, r: number, z0: number, z1: number, color: string, top = color): void {
    const { ctx } = this;
    const rx = r * Math.SQRT2 * this.scale;
    const [cx, low, high] = [this.sx(x, y), this.sy(x, y, z0), this.sy(x, y, z1)];
    const shade = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    shade.addColorStop(0, this.tone(color, 1));
    shade.addColorStop(1, this.tone(color, 0.62));
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(cx, low, rx, rx / 2, 0, 0, Math.PI);
    ctx.lineTo(cx - rx, high);
    ctx.ellipse(cx, high, rx, rx / 2, 0, Math.PI, 0, true);
    ctx.fill();
    this.round(x, y, r, top, z1, 1.1);
  }

  /** Kugel oder Punkt, Radius in Feldern. */
  ball(x: number, y: number, z: number, r: number, color: string, light = 1): void {
    this.ctx.fillStyle = this.tone(color, light);
    this.dot(x, y, z, r);
  }
  /** Leuchtet auch nachts in voller Farbe. */
  lamp(x: number, y: number, z: number, r: number, color: string): void {
    this.ctx.fillStyle = color;
    this.dot(x, y, z, r);
  }
  private dot(x: number, y: number, z: number, r: number): void {
    this.ctx.beginPath();
    this.ctx.arc(this.sx(x, y), this.sy(x, y, z), Math.max(0.5, r * this.scale), 0, Math.PI * 2);
    this.ctx.fill();
  }
}
