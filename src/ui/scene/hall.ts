import { LM } from '../../pose/types';
import { CONFIG } from '../../config';
import type { ExerciseId } from '../../counter/types';
import { projectAt, tempoFactor } from '../../game/game';
import type { GameSnapshot } from '../../game/game';
import { MACHINE_IDS, machineOf, noMaterials } from '../../game/state';
import type { MachineId, Materials } from '../../game/state';
import { MATERIAL_TEXT } from '../texts';
import { COLOR, MATERIAL_COLOR, box, disc, gear, line, tierColor } from './canvas';
import type { Ctx } from './canvas';
import { anchors, atRest, drawMachine, drawPart, outlet } from './machines';
import type { Motion } from './machines';
import { complete, drawProject } from './projects';
import { drawWorker, fitWorker } from './worker';
import type { Figure } from './worker';

/** Rückwand mit Fenstern. Der Himmel folgt der echten Tageszeit. */
export function drawWall(ctx: Ctx, w: number, h: number, hour: number, windowArea = h): void {
  box(ctx, 0, 0, w, h, COLOR.wall);
  const day = hour >= 7 && hour < 18;
  const dusk = (hour >= 5 && hour < 7) || (hour >= 18 && hour < 21);
  const sky = day ? '#7fb8dc' : dusk ? '#c9785a' : '#16213a';
  const size = Math.min(w * 0.17, windowArea * 0.34);
  for (let i = 0; i < 4; i++) {
    const x = w * (0.14 + i * 0.24) - size / 2;
    const y = windowArea * 0.12;
    box(ctx, x - 4, y - 4, size + 8, size + 8, COLOR.wallDark, 4);
    ctx.globalAlpha = 0.55;
    box(ctx, x, y, size, size, sky, 2);
    ctx.globalAlpha = 1;
    box(ctx, x + size / 2 - 1.5, y, 3, size, COLOR.wallDark);
    box(ctx, x, y + size / 2 - 1.5, size, 3, COLOR.wallDark);
  }
}

/** Verbaute Anteile je Werkstoff, 0 bis 1. */
export function projectProgress(s: GameSnapshot): Materials {
  const progress = noMaterials();
  for (const id of MACHINE_IDS) progress[id] = Math.min(1, s.project.built[id] / s.project.needs[id]);
  return progress;
}

/** Was der Spieler in diesem Moment tut. */
export interface Live {
  exercise: ExerciseId;
  drive: number;
  momentum: number;
  /** Länge der laufenden Serie, beim Plank in Sekunden. */
  set: number;
  figure: Figure | null;
  strength: number;
  hour: number;
}

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string; gravity: number }
interface Float { text: string; age: number; big: boolean }
interface Flying { id: MachineId; from: readonly [number, number]; age: number; spin: number }

const CONFETTI = ['#ffb224', '#6ff0c2', '#5aa2f5', '#ff7a8a', '#f4f5f7'];
const FLIGHT_S = 0.6;
const SHOW_DONE_S = 3.2;
const LEAVE_S = 1.4;
const FONT = 'system-ui, Roboto, sans-serif';

/** Trainingshalle: Der Körper treibt die Maschine an, ihre Teile fliegen ins Bauprojekt. */
export class Hall {
  private readonly motion: Motion = atRest();
  private machine: MachineId | null = null;
  /** Einfahrt einer neuen Maschine, 0 bis 1. */
  private arrival = 1;
  private pressed = false;
  private sparks: Spark[] = [];
  private floats: Float[] = [];
  private flying: Flying[] = [];
  private shown: Materials | null = null;
  /** Fertiges Projekt, das noch gezeigt wird und dann losfährt. */
  private done: { index: number; age: number } | null = null;
  private landed = 0;
  private size = { w: 0, h: 0 };
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** onStamp meldet den Moment, in dem die Presse unten aufsetzt. */
  constructor(private readonly onStamp: () => void) {}

  rep(exercise: ExerciseId, text: string, strong: boolean): void {
    const id = machineOf(exercise);
    this.floats.push({ text, age: 0, big: strong });
    if (id !== 'squat') this.motion.strike = 1;
    const from = this.toScreen(outlet(id, this.motion));
    this.flying.push({ id, from, age: 0, spin: Math.random() * 3 - 1.5 });
    if (id !== 'plank') this.burst(strong ? 26 : 12, from[0], from[1], [MATERIAL_COLOR[id], '#fff2c9'], 240, 0.6);
  }

  /** Kurzer Hinweis nach den Teilen, zum Beispiel ein neuer Baustein. */
  note(text: string): void {
    this.floats.push({ text, age: -0.75, big: true });
  }

  projectDone(index: number): void {
    this.done = { index, age: 0 };
    this.confetti();
  }

  confetti(): void {
    for (const side of [0.15, 0.85]) this.burst(45, this.size.w * side, this.size.h * 0.35, CONFETTI, 380, 2.2);
  }

  reset(): void {
    Object.assign(this.motion, atRest());
    this.machine = this.shown = this.done = null;
    this.sparks = [];
    this.floats = [];
    this.flying = [];
  }

  private get layout() {
    const { w, h } = this.size;
    const machine = Math.min(h * 0.23, w * 0.42);
    return { shelf: h * 0.52, floor: h * 0.92, centre: w * 0.36, machine };
  }

  private toScreen([x, y]: readonly [number, number]): readonly [number, number] {
    const { shelf, centre, machine } = this.layout;
    return [centre + (x * machine) / 100, shelf + (y * machine) / 100];
  }

  draw(ctx: Ctx, w: number, h: number, dt: number, s: GameSnapshot, live: Live): void {
    this.size = { w, h };
    const { shelf, floor, centre, machine } = this.layout;
    const id = machineOf(live.exercise);
    this.move(id, live, dt);
    const m = this.motion;

    drawWall(ctx, w, h, live.hour, h * 0.75);
    box(ctx, 0, floor, w, h - floor, COLOR.slab);
    box(ctx, 0, floor, w, h * 0.008, COLOR.metalDark);

    // Die Figur zuerst einpassen, damit die Gestänge genau an Schultern und Händen sitzen.
    const figureSize = h * 0.34;
    const fit = live.figure && fitWorker(live.figure, figureSize, 4, w * 0.74);
    const body = (landmark: number): [number, number] => {
      const [x, y] = live.figure!.at(landmark);
      return [fit!.x + x * fit!.size, floor + h * 0.02 - y * fit!.size];
    };
    const middle = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (fit && id === 'pushup') m.side = middle(body(LM.leftShoulder), body(LM.rightShoulder))[0] < centre ? -1 : 1;

    const slide = (1 - this.arrival) ** 2 * -w * 0.7;
    const state = s.machines.find((x) => x.id === id)!;
    box(ctx, 0, shelf, w, h * 0.014, COLOR.slab);
    drawMachine(ctx, id, centre + slide, shelf, machine, state.tier, state.level, m);
    this.drawProjectArea(ctx, s, id, dt);
    this.drawFlywheel(ctx, live, tierColor(state.tier));

    if (fit) {
      if (this.arrival > 0.95) this.drawLinks(ctx, id, body, middle, fit.size);
      drawWorker(ctx, live.figure!, fit.x, floor + h * 0.02, fit.size, live.strength);
      if (id === 'squat') {
        // Joch auf den Schultern
        const [x, y] = middle(body(LM.leftShoulder), body(LM.rightShoulder));
        const half = (machine * 32) / 100;
        line(ctx, [[x - half, y - 4], [x + half, y - 4]], Math.max(5, fit.size * 0.03), COLOR.metal);
      }
    }
    this.drawEffects(ctx, w, h, dt);
  }

  private move(id: MachineId, live: Live, dt: number): void {
    const m = this.motion;
    if (this.machine !== id) {
      this.arrival = this.machine === null || this.calm ? 1 : 0;
      this.machine = id;
      this.pressed = false;
      m.strike = m.drive = 0;
    }
    this.arrival = Math.min(1, this.arrival + dt / 0.35);
    m.time += dt;
    m.drive += (live.drive - m.drive) * (1 - Math.exp(-dt / 0.03));
    m.momentum += (live.momentum - m.momentum) * (1 - Math.exp(-dt / 0.25));
    m.strike *= Math.exp(-dt / 0.16);
    const holding = id === 'plank' && live.drive >= 1 ? 2.5 : 0;
    m.wheel += dt * (m.momentum * 7 + holding);
    m.charge = id === 'plank' && live.set > 0 && live.drive >= 1 ? ((live.set - 1) % 5 + 1) / 5 : 0;
    // Unten angekommen: Die Presse stanzt genau dann, wenn die Kniebeuge tief genug ist.
    if (id === 'squat') {
      if (!this.pressed && live.drive >= 1) {
        this.pressed = true;
        m.strike = 1;
        const [x, y] = this.toScreen([0, -24]);
        this.burst(8, x, y, ['#fff2c9', MATERIAL_COLOR.squat], 180, 0.4);
        this.onStamp();
      } else if (live.drive < 0.5) this.pressed = false;
    }
    if (this.done) {
      this.done.age += dt;
      if (this.done.age > SHOW_DONE_S + LEAVE_S) this.done = null;
    }
  }

  /** Sichtbare Verbindung zwischen Körper und Maschine. */
  private drawLinks(
    ctx: Ctx, id: MachineId, body: (landmark: number) => [number, number],
    middle: (a: [number, number], b: [number, number]) => [number, number], size: number,
  ): void {
    const points = anchors(id, this.motion).map((p) => this.toScreen(p));
    const shoulders = middle(body(LM.leftShoulder), body(LM.rightShoulder));
    const width = Math.max(4, size * 0.02);
    const link = (from: readonly [number, number], to: readonly [number, number], color: string, thick = width) => {
      line(ctx, [from, to], thick, color);
      disc(ctx, from[0], from[1], thick * 0.9, COLOR.metal);
      disc(ctx, to[0], to[1], thick * 0.9, COLOR.metal);
    };
    if (id === 'squat') {
      const half = (this.layout.machine * 32) / 100;
      link(points[0]!, [shoulders[0] - half, shoulders[1] - 4], COLOR.metal);
      link(points[1]!, [shoulders[0] + half, shoulders[1] - 4], COLOR.metal);
    } else if (id === 'jumpingJack') {
      const wrists = [body(LM.leftWrist), body(LM.rightWrist)].sort((a, b) => a[0] - b[0]);
      points.forEach((p, i) => link(p, wrists[i]!, COLOR.metal));
    } else if (id === 'pushup') link(points[0]!, shoulders, COLOR.amber);
    else {
      const hips = middle(body(LM.leftHip), body(LM.rightHip));
      const active = this.motion.drive > 0.95;
      // Nach der Seite sortiert, damit sich die Kabel nicht kreuzen.
      [shoulders, hips].sort((a, b) => a[0] - b[0]).forEach((from, i) => {
        const to = points[i]!;
        link(from, to, active ? '#3fae8b' : COLOR.metalDark);
        if (!active) return;
        for (let n = 0; n < 2; n++) {
          const k = (this.motion.time * 1.4 + n / 2) % 1;
          disc(ctx, from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, width * 1.1, COLOR.energy);
        }
      });
    }
  }

  private drawProjectArea(ctx: Ctx, s: GameSnapshot, active: MachineId, dt: number): void {
    const { w, h } = this.size;
    const { shelf, machine } = this.layout;
    const width = Math.min(w * 0.38, (machine * 0.95) / 0.6);
    const x = w * 0.985 - width;
    const target = projectProgress(s);
    this.shown ??= { ...target };
    for (const id of MACHINE_IDS) {
      // Nach einem fertigen Projekt beginnt das nächste wieder leer.
      if (target[id] < this.shown[id]) this.shown[id] = target[id];
      this.shown[id] += (target[id] - this.shown[id]) * (1 - Math.exp(-dt / 0.3));
    }
    this.landed *= Math.exp(-dt / 0.12);
    if (this.done) {
      const { id } = projectAt(this.done.index);
      const k = Math.max(0, (this.done.age - SHOW_DONE_S) / LEAVE_S) ** 2;
      const up = id === 'rocket' || id === 'plane';
      drawProject(ctx, id, x + (id === 'rocket' ? 0 : k * w * 0.6), shelf - (up ? k * h * 0.7 : 0), width, complete);
    } else drawProject(ctx, projectAt(s.project.index).id, x, shelf - this.landed * 3, width, this.shown);

    // Füllstand der vier Werkstoffe unter dem Projekt
    const row = Math.min(h * 0.03, 22);
    const left = w * 0.68;
    const size = Math.round(row * 0.62);
    MACHINE_IDS.forEach((id, i) => {
      const y = shelf + h * 0.03 + i * row;
      const on = id === active;
      ctx.globalAlpha = on ? 1 : 0.6;
      ctx.font = `${on ? 800 : 600} ${size}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f4f5f7';
      ctx.fillText(MATERIAL_TEXT[id].name, left, y + row * 0.62);
      const bar = left + size * 4.1;
      box(ctx, bar, y + row * 0.18, w * 0.97 - bar, row * 0.5, '#0f1318', row * 0.25);
      const filled = (w * 0.97 - bar) * (this.done ? 1 : this.shown![id]);
      if (filled > 1) box(ctx, bar, y + row * 0.18, filled, row * 0.5, MATERIAL_COLOR[id], row * 0.25);
      ctx.globalAlpha = 1;
    });
  }

  /** Das Schwungrad zeigt den Rhythmus: je schneller, desto mehr bringt jede Wiederholung. */
  private drawFlywheel(ctx: Ctx, live: Live, color: string): void {
    const { w, h } = this.size;
    const { floor } = this.layout;
    const r = Math.min(w * 0.085, h * 0.055);
    const x = w * 0.86;
    const y = floor - r * 1.3;
    const k = this.motion.momentum;
    gear(ctx, x, y, r, 12, this.motion.wheel, k > 0.05 ? color : COLOR.metalDeep, COLOR.wallDark);
    ctx.lineCap = 'round';
    for (const [share, tone] of [[1, COLOR.wallDark], [k, k >= CONFIG.tempo.fullSteam ? COLOR.energy : COLOR.amber]] as const) {
      if (share < 0.02) continue;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.38, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * share));
      ctx.lineWidth = r * 0.2;
      ctx.strokeStyle = tone;
      ctx.stroke();
    }
    const full = live.momentum >= CONFIG.tempo.fullSteam;
    const factor = `× ${tempoFactor(k).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
    this.label(ctx, factor, x, y - r * 1.85, Math.min(w * 0.075, h * 0.045), full ? COLOR.energy : '#f4f5f7');
    this.label(ctx, full ? 'Volldampf!' : 'Schwung', x, y - r * 1.85 - Math.min(w * 0.075, h * 0.045), Math.min(w * 0.04, h * 0.024), full ? COLOR.energy : '#c6cfda');
  }

  private label(ctx: Ctx, text: string, x: number, y: number, size: number, color: string): void {
    ctx.font = `800 ${Math.round(size)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.16);
    ctx.strokeStyle = COLOR.wallDark;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  private burst(count: number, x: number, y: number, colors: readonly string[], speed: number, life: number): void {
    if (this.calm) return;
    for (let i = 0; i < count && this.sparks.length < 160; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.sparks.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, age: 0,
        life: life * (0.6 + Math.random() * 0.4), size: 3 + Math.random() * 4, gravity: 520,
        color: colors[Math.floor(Math.random() * colors.length)]!,
      });
    }
  }

  private drawEffects(ctx: Ctx, w: number, h: number, dt: number): void {
    const { shelf, machine } = this.layout;
    this.flying = this.flying.filter((f) => {
      f.age += dt;
      if (f.age >= FLIGHT_S) this.landed = 1;
      return f.age < FLIGHT_S;
    });
    for (const f of this.flying) {
      const k = f.age / FLIGHT_S;
      const x = f.from[0] + (w * 0.8 - f.from[0]) * k;
      const y = f.from[1] + (shelf - machine * 0.3 - f.from[1]) * k - Math.sin(k * Math.PI) * h * 0.1;
      drawPart(ctx, f.id, x, y, Math.min(w, h) * 0.05, f.spin * k * 3);
    }
    this.sparks = this.sparks.filter((p) => (p.age += dt) < p.life);
    for (const p of this.sparks) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2);
      box(ctx, p.x, p.y, p.size, p.size, p.color, 1);
    }
    this.floats = this.floats.filter((f) => (f.age += dt) < 1.1);
    for (const f of this.floats) {
      if (f.age < 0) continue;
      const k = f.age / 1.1;
      ctx.globalAlpha = 1 - k * k;
      this.label(ctx, f.text, w * 0.36, shelf - machine * (0.62 + 0.45 * k), Math.min(w * 0.085, h * 0.055) * (f.big ? 1.2 : 1), f.big ? COLOR.amber : '#f4f5f7');
    }
    ctx.globalAlpha = 1;
  }
}
