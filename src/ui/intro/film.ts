import { CONFIG } from '../../config';
import type { ExerciseId } from '../../counter/types';
import { openBlocks } from '../../game/city';
import { projectNeeds, snapshot, tempoFactor } from '../../game/game';
import { MACHINE_IDS, newGame } from '../../game/state';
import type { BuildingId, GameState } from '../../game/state';
import { LM } from '../../pose/types';
import { CityScene } from '../city/cityScene';
import type { Caller } from '../city/cityScene';
import { COLOR, box, disc, gear, line } from '../scene/canvas';
import type { Ctx } from '../scene/canvas';
import { Hall, drawWall } from '../scene/hall';
import { MATERIAL_TEXT, exerciseName, machineName } from '../texts';
import { drawWorker, fitWorker, idleFigure } from '../scene/worker';
import type { Figure } from '../scene/worker';
import type { ChapterId } from './chapters';
import { poseOf } from './poses';

const FONT = 'system-ui, Roboto, sans-serif';
const NOON = 13;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
/** Weicher Übergang von 0 auf 1 zwischen zwei Zeitpunkten. */
const ease = (t: number, from: number, to: number): number => {
  const k = clamp((t - from) / (to - from));
  return k * k * (3 - 2 * k);
};
/** Auf und ab einer Wiederholung. */
const wave = (t: number, period: number): number => (1 - Math.cos((t / period) * Math.PI * 2)) / 2;

const BONES = [
  [LM.leftShoulder, LM.rightShoulder], [LM.leftHip, LM.rightHip],
  ...([[LM.leftShoulder, LM.leftElbow, LM.leftWrist, LM.leftHip, LM.leftKnee, LM.leftAnkle], [LM.rightShoulder, LM.rightElbow, LM.rightWrist, LM.rightHip, LM.rightKnee, LM.rightAnkle]] as const)
    .flatMap(([s, e, w, h, k, a]) => [[s, e], [e, w], [s, h], [h, k], [k, a]] as const),
] as const;

/** Bauablauf in der Stadtszene: Zeitpunkt, Block in der Reihenfolge der Erschließung, Platz im Block. */
const TOWN: ReadonlyArray<readonly [at: number, block: number, corner: number, type: BuildingId, level: number]> = [
  [0.8, 0, 0, 'house', 1], [1.4, 0, 1, 'house', 1], [2, 0, 3, 'park', 2], [2.6, 0, 2, 'cafe', 1],
  [3.3, 1, 0, 'house', 2], [3.7, 1, 1, 'house', 1], [4.1, 1, 3, 'farm', 2], [4.5, 2, 1, 'tower', 2],
  [4.9, 2, 0, 'house', 3], [5.3, 2, 3, 'market', 2], [5.7, 3, 0, 'tower', 1], [6.1, 3, 2, 'house', 2],
  [6.5, 3, 3, 'park', 3], [6.9, 4, 0, 'house', 2], [7.2, 4, 1, 'tower', 3], [7.5, 5, 0, 'house', 3], [7.8, 5, 2, 'house', 1],
];

/** Die ersten Häuser in der Szene zur Geschichte. */
const FIRST: typeof TOWN = [
  [8.4, 0, 0, 'house', 1], [8.9, 0, 1, 'house', 1], [9.4, 0, 3, 'park', 2], [9.8, 0, 2, 'cafe', 1], [10.2, 1, 0, 'house', 2],
  [10.5, 1, 1, 'house', 1], [10.8, 2, 0, 'house', 3], [11.1, 2, 1, 'house', 1], [11.4, 1, 3, 'park', 1],
];

/** Zeichnet die Szenen des Einstiegsfilms mit den echten Maschinen und der echten Stadt. */
export class Film {
  private readonly hall = new Hall(() => {});
  private city = new CityScene();
  private chapter: ChapterId = 'motor';
  private t = 0;
  private state: GameState = newGame();
  private reps = 0;
  private built = 0;
  private finished = false;
  private cheered = false;

  start(chapter: ChapterId): void {
    this.chapter = chapter;
    this.t = this.reps = this.built = 0;
    this.finished = this.cheered = false;
    this.state = newGame();
    this.hall.reset();
    this.city = new CityScene();
    if (chapter === 'city') this.state.projectsDone = 2;
    if (chapter === 'quests' || chapter === 'care') {
      this.state.projectsDone = 2;
      for (const [, block, corner, type, level] of TOWN) if (block > 0 || corner !== 3) this.place(block, corner, type, level);
    }
  }

  draw(ctx: Ctx, w: number, h: number, dt: number): void {
    this.t += dt;
    const { t } = this;
    switch (this.chapter) {
      case 'story': return this.story(ctx, w, h, dt);
      case 'motor': return this.workout(ctx, w, h, dt, 'squat', 2.6, 0.4);
      case 'camera': return this.camera(ctx, w, h, t);
      case 'exercises': {
        const order = ['squat', 'jumpingJack', 'pushup', 'plank'] as const;
        const index = Math.min(3, Math.floor(t / 3.4));
        const exercise = order[index]!;
        this.workout(ctx, w, h, dt, exercise, exercise === 'jumpingJack' ? 1.13 : 1.7, 0.5);
        const name = exercise === 'plank' ? 'Plank' : exerciseName(exercise);
        return tag(ctx, `${name}: ${MATERIAL_TEXT[exercise].name}`, w / 2, h * 0.1, w, h);
      }
      case 'tempo': return this.tempo(ctx, w, h, t);
      case 'projects': {
        const needs = projectNeeds(0);
        // Ein Material nach dem anderen füllt sich, dann ist das Fahrzeug fertig.
        MACHINE_IDS.forEach((id, i) => {
          this.state.built[id] = this.finished ? 0 : needs[id] * ease(t, 0.3 + i * 1.1, 2.2 + i * 1.1);
        });
        this.workout(ctx, w, h, dt, t < 2 ? 'squat' : t < 3.4 ? 'jumpingJack' : t < 4.5 ? 'pushup' : 'plank', 1, 0.8);
        if (t > 5.9 && !this.finished) {
          this.finished = true;
          this.state.projectsDone = 1;
          this.hall.projectDone(0);
        }
        if (t > 5.9 && t < 9) tag(ctx, 'Traktor fertig!', w / 2, h * 0.1, w, h);
        return;
      }
      case 'upgrades': {
        this.state.levels.squat = t < 2.2 ? 0 : t < 2.8 ? 5 : t < 3.4 ? 10 : 15;
        this.state.records.squat = t < 5.6 ? 9 : CONFIG.game.machines.squat.tiers[0];
        if (t >= 5.6 && !this.cheered) {
          this.cheered = true;
          this.hall.confetti();
        }
        this.workout(ctx, w, h, dt, 'squat', 1.4, 0.7);
        if (t > 1.9 && t < 4.3) tag(ctx, 'Ausbau: mehr Teile', w / 2, h * 0.1, w, h);
        if (t >= 5.6) tag(ctx, `Umbau: ${machineName('squat', 1)}!`, w / 2, h * 0.1, w, h);
        return;
      }
      case 'city': return this.town(ctx, w, h, dt);
      case 'care': return this.care(ctx, w, h, dt);
      case 'quests': return this.quests(ctx, w, h, dt);
      case 'rest': return this.week(ctx, w, h, t);
    }
  }

  // --- In der Halle

  /** Zeigt die Trainingshalle. Der obere Rand, wo im Spiel die Zahlen stehen, fällt weg. */
  private workout(ctx: Ctx, w: number, h: number, dt: number, exercise: ExerciseId, period: number, momentum: number): void {
    const plank = exercise === 'plank';
    const drive = plank ? 1 : wave(this.t, period);
    const reps = Math.floor(this.t / period);
    const high = h / 0.86;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.translate(0, h - high);
    this.hall.draw(ctx, w, high, dt, snapshot(this.state, 0), {
      exercise, drive, momentum: momentum * ease(this.t, 0, 3), set: plank ? 1 + Math.floor(this.t * 2) : reps,
      figure: poseOf(exercise, drive), strength: 0.25, hour: NOON,
    });
    ctx.restore();
    if (reps > this.reps) {
      const { name } = MATERIAL_TEXT[exercise === 'kneePushup' ? 'pushup' : exercise];
      this.hall.rep(exercise, `+${name}`, false);
    }
    this.reps = reps;
  }

  // --- Aufbau des Handys

  private camera(ctx: Ctx, w: number, h: number, t: number): void {
    const low = ease(t, 6.2, 7);
    drawWall(ctx, w, h, NOON, h * 0.62);
    const floor = h * 0.84;
    box(ctx, 0, floor, w, h - floor, COLOR.slab);
    const size = Math.min(h * 0.5, w * 0.52);
    const figure: Figure = low < 0.5 ? poseOf('squat', wave(t, 2.8)) : poseOf('pushup', wave(t, 2.2));
    const fit = fitWorker(figure, size, w * 0.42, w * 0.97);

    // Hocker, der sich für Liegestütze wegdreht: Das Handy wandert nach unten.
    const phone = { x: w * 0.15, y: floor - size * (0.56 - 0.44 * low), h: size * 0.3 };
    ctx.globalAlpha = 1 - low;
    box(ctx, phone.x - size * 0.16, phone.y + phone.h / 2, size * 0.32, size * 0.05, COLOR.crate, 3);
    for (const side of [-1, 1]) line(ctx, [[phone.x + side * size * 0.11, phone.y + phone.h / 2 + size * 0.05], [phone.x + side * size * 0.15, floor]], size * 0.03, COLOR.crateDark);
    ctx.globalAlpha = 1;
    // Blickfeld der Kamera
    ctx.fillStyle = 'rgba(111, 240, 194, 0.14)';
    ctx.beginPath();
    ctx.moveTo(phone.x + size * 0.07, phone.y - phone.h * 0.3);
    ctx.lineTo(w * 0.98, floor - size * 1.12);
    ctx.lineTo(w * 0.98, floor + 4);
    ctx.fill();
    drawWorker(ctx, figure, fit.x, floor + 3, fit.size, 0.25);
    // Erkannte Punkte
    const at = (i: number): [number, number] => {
      const [x, y] = figure.at(i);
      return [fit.x + x * fit.size, floor + 3 - y * fit.size];
    };
    const seen = ease(t, 1.2, 2.2);
    ctx.globalAlpha = seen;
    for (const [a, b] of BONES) line(ctx, [at(a), at(b)], Math.max(2, size * 0.014), COLOR.energy);
    for (const i of new Set(BONES.flat())) disc(ctx, ...at(i), size * 0.018, '#ffffff');
    ctx.globalAlpha = 1;
    // Handy von schräg hinten, mit Zähler
    box(ctx, phone.x - size * 0.085, phone.y - phone.h / 2, size * 0.17, phone.h, '#0c0f13', size * 0.025);
    box(ctx, phone.x - size * 0.07, phone.y - phone.h / 2 + size * 0.018, size * 0.14, phone.h - size * 0.036, '#2b6b58', size * 0.015);
    label(ctx, String(Math.floor(low < 0.5 ? t / 2.8 : Math.max(0, t - 6.6) / 2.2)), phone.x, phone.y + size * 0.035, size * 0.12, '#ffffff');

    // Abstand
    const y = floor + (h - floor) * 0.45;
    const [x0, x1] = [phone.x, fit.x];
    ctx.globalAlpha = ease(t, 0.3, 1);
    line(ctx, [[x0, y], [x1, y]], 3, COLOR.amber);
    for (const [x, d] of [[x0, 1], [x1, -1]] as const) line(ctx, [[x + d * 9, y - 6], [x, y], [x + d * 9, y + 6]], 3, COLOR.amber);
    ctx.globalAlpha = 1;
    label(ctx, 'etwa 2 m', (x0 + x1) / 2, y - 8, Math.min(w * 0.05, h * 0.05), '#ffffff');
    tag(ctx, low < 0.5 ? 'Kniebeugen, Hampelmänner' : 'Liegestütze, Plank: Handy tiefer', w / 2, h * 0.1, w, h);
  }

  // --- Schwungrad

  private tempo(ctx: Ctx, w: number, h: number, t: number): void {
    drawWall(ctx, w, h, NOON, h * 0.55);
    const floor = h * 0.88;
    box(ctx, 0, floor, w, h - floor, COLOR.slab);
    const momentum = ease(t, 0.5, 6.5) * 0.98;
    const period = 1.6;
    const size = Math.min(h * 0.62, w * 0.6);
    const figure = poseOf('squat', wave(t, period));
    const fit = fitWorker(figure, size, w * 0.04, w * 0.5);
    drawWorker(ctx, figure, fit.x, floor + 3, fit.size, 0.3);
    const r = Math.min(w * 0.17, h * 0.19);
    const [x, y] = [w * 0.74, h * 0.52];
    // Drehwinkel aus der Zeit, damit das Rad gleichmäßig beschleunigt.
    gear(ctx, x, y, r, 12, t * 0.3 + Math.max(0, t - 0.5) ** 2 * 0.55, momentum > 0.1 ? COLOR.metal : COLOR.metalDeep, COLOR.wallDark);
    const full = momentum >= CONFIG.tempo.fullSteam;
    ctx.lineCap = 'round';
    for (const [share, color] of [[1, COLOR.wallDark], [momentum, full ? COLOR.energy : COLOR.amber]] as const) {
      if (share < 0.02) continue;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.38, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * share));
      ctx.lineWidth = r * 0.2;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    const factor = tempoFactor(momentum).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    label(ctx, `× ${factor}`, x, y + r * 2, r * 0.75, full ? COLOR.energy : '#ffffff');
    // Taktpunkte
    for (let i = 0; i < 5; i++) {
      const on = Math.floor(t / period) % 5 === i;
      disc(ctx, w * (0.15 + i * 0.07), floor + (h - floor) * 0.5, on ? 8 : 5, on ? COLOR.amber : COLOR.metalDark);
    }
    tag(ctx, full ? 'Volldampf!' : 'Gleichmäßig bleiben', w / 2, h * 0.1, w, h);
  }

  // --- In der Stadt

  private place(block: number, corner: number, type: BuildingId, level: number): void {
    const lot = openBlocks(this.state.projectsDone)[block]! * 4 + corner;
    this.state.city[lot] = { type, level };
    this.city.grow(lot);
  }

  private drawCity(ctx: Ctx, w: number, h: number, dt: number, callers: Caller[], zoom: number, festive = false, hour = NOON): void {
    this.city.update(snapshot(this.state, 0).city, festive, callers);
    const camera = this.city.fit(w, h);
    camera.scale *= zoom;
    this.city.draw(ctx, w, h, dt, camera, hour);
  }

  /** Baut alles, was laut Plan bis jetzt stehen soll. */
  private construct(plan: typeof TOWN): void {
    while (this.built < plan.length && plan[this.built]![0] <= this.t) {
      const [, block, corner, type, level] = plan[this.built]!;
      this.place(block, corner, type, level);
      this.built += 1;
    }
  }

  private setPower(on: boolean): void {
    this.state.care.day = '2027-01-01';
    this.state.care.power = on ? 999 : 0;
  }

  /** Dunkle Insel, der erste Schritt in die Fabrik, dann geht über der neuen Stadt die Sonne auf. */
  private story(ctx: Ctx, w: number, h: number, dt: number): void {
    const { t } = this;
    const [inside, outside] = [4, 7.8];
    if (t >= inside && t < outside) {
      this.workout(ctx, w, h, dt, 'squat', 2, 0.3);
      // Mit jeder Bewegung wird es in der Halle heller.
      ctx.fillStyle = `rgba(8, 12, 26, ${0.82 * (1 - ease(t, 5, 7))})`;
      ctx.fillRect(0, 0, w, h);
    } else {
      this.construct(FIRST);
      // Kurz vor Sonnenaufgang bis zum Morgen.
      this.drawCity(ctx, w, h, dt, [], t < inside ? 0.85 + t * 0.06 : 1.35, false, t < inside ? 0 : 5 + 2.5 * ease(t, outside, 10.5));
    }
    const cut = Math.min(Math.abs(t - inside), Math.abs(t - outside), t);
    if (cut < 0.4) {
      ctx.fillStyle = `rgba(8, 12, 26, ${1 - cut / 0.4})`;
      ctx.fillRect(0, 0, w, h);
    }
    tag(ctx, t < inside ? 'Die Insel liegt im Dunkeln' : t < outside ? 'Du bringst die Fabrik in Gang' : 'Eine neue Stadt entsteht', w / 2, h * 0.1, w, h);
  }

  /** Erst geht das Licht aus und durch Training wieder an, dann wird ein Haus repariert. */
  private care(ctx: Ctx, w: number, h: number, dt: number): void {
    const { t } = this;
    const [out, back, broken, fixed] = [1.6, 4.4, 6.2, 10.2];
    const goal = 8;
    this.setPower(t < out || t >= back);
    const done = Math.min(goal, Math.max(0, Math.floor((t - broken - 0.6) / 0.4)));
    const lot = openBlocks(this.state.projectsDone)[0]! * 4 + 1;
    const damaged = t >= broken && t < fixed;
    this.state.care.damages = damaged ? [{ lot, exercise: 'squat', goal, done }] : [];
    this.drawCity(ctx, w, h, dt, [], 1.25, t >= fixed, (22 + 9 * ease(t, back + 0.4, broken)) % 24);
    // Wer trainiert, steht unten in der Ecke.
    const working = (t > out + 0.8 && t < back + 0.6) || damaged;
    const r = Math.min(w * 0.19, h * 0.24);
    const [x, y] = [r * 1.15, h - r * 1.15];
    disc(ctx, x, y, r, COLOR.amber);
    disc(ctx, x, y, r * 0.94, COLOR.wallDark);
    drawWorker(ctx, working ? poseOf('squat', wave(t, 0.8)) : idleFigure(t, false), x, y + r * 0.72, r * 1.45, 0.3);
    const level = t < out ? 0.25 * (1 - t / out) : ease(t, out + 1, back + 1.4);
    this.battery(ctx, w - r * 1.5, h - r * 0.95, r * 0.9, level, t >= out && t < back);
    tag(ctx, t < out ? 'Die Batterie wird leer' : t < back ? 'Stromausfall!' : t < broken ? 'Training macht das Licht an' : damaged ? `Reparatur: ${done} / ${goal} Kniebeugen` : 'Repariert!', w / 2, h * 0.1, w, h);
  }

  private battery(ctx: Ctx, x: number, y: number, size: number, level: number, out: boolean): void {
    const high = size * 0.5;
    box(ctx, x - size * 0.06, y - high * 0.12, size * 1.28, high * 1.24, 'rgba(20, 23, 28, 0.88)', high * 0.25);
    box(ctx, x + size, y + high * 0.28, size * 0.1, high * 0.44, '#c6cfda', 2);
    box(ctx, x, y, size, high, out ? '#ff8a7a' : '#c6cfda', high * 0.16);
    box(ctx, x + size * 0.04, y + size * 0.04, size * 0.92, high - size * 0.08, COLOR.wallDark, high * 0.1);
    if (level > 0.02) box(ctx, x + size * 0.07, y + size * 0.07, size * 0.86 * level, high - size * 0.14, level > 0.4 ? COLOR.energy : COLOR.amber, high * 0.06);
  }

  private town(ctx: Ctx, w: number, h: number, dt: number): void {
    const { t } = this;
    this.construct(TOWN);
    // Erst nah dran, zum Schluss der Blick auf die ganze Insel mit Zug und Feldern.
    this.drawCity(ctx, w, h, dt, [], 1.5 - 0.95 * ease(t, 5, 10.5));
    tag(ctx, t < 5 ? '1 Baustein = 1 neues Haus' : 'Deine Stadt wächst', w / 2, h * 0.1, w, h);
  }

  private quests(ctx: Ctx, w: number, h: number, dt: number): void {
    const { t } = this;
    const done = t > 5.4;
    if (done && this.built === 0) {
      this.built = 1;
      this.place(0, 3, 'playground', 1);
    }
    const callers: Caller[] = [{ slot: 0, exercise: 'squat' }, { slot: 1, exercise: 'plank' }, { slot: 2, exercise: 'jumpingJack' }];
    this.drawCity(ctx, w, h, dt, done ? callers.slice(1) : callers, 1.25, done);
    const amount = Math.min(20, Math.max(0, Math.floor((t - 1.8) * 6)));
    tag(ctx, done ? 'Geschafft: ein Spielplatz!' : `Auftrag: ${amount} / 20 Kniebeugen`, w / 2, h * 0.1, w, h);
  }

  // --- Trainingswoche

  private week(ctx: Ctx, w: number, h: number, t: number): void {
    box(ctx, 0, 0, w, h, COLOR.wall);
    const floor = h * 0.88;
    box(ctx, 0, floor, w, h - floor, COLOR.slab);
    const gap = Math.min(w * 0.02, 10);
    const cell = Math.min((w * 0.92 - gap * 6) / 7, h * 0.2);
    const left = (w - cell * 7 - gap * 6) / 2;
    const top = h * 0.22;
    ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach((day, i) => {
      const x = left + i * (cell + gap);
      const shown = ease(t, 0.6 + i * 0.7, 1 + i * 0.7);
      const training = i === 0 || i === 2 || i === 4;
      label(ctx, day, x + cell / 2, top - 8, cell * 0.34, '#c6cfda');
      box(ctx, x, top, cell, cell, COLOR.wallDark, cell * 0.16);
      if (shown <= 0) return;
      ctx.globalAlpha = shown;
      if (training) {
        box(ctx, x, top, cell, cell, COLOR.amber, cell * 0.16);
        line(ctx, [[x + cell * 0.26, top + cell * 0.52], [x + cell * 0.44, top + cell * 0.7], [x + cell * 0.76, top + cell * 0.32]], cell * 0.11, '#1b1400');
      } else {
        disc(ctx, x + cell * 0.48, top + cell * 0.5, cell * 0.26, '#8fa6c4');
        disc(ctx, x + cell * 0.6, top + cell * 0.42, cell * 0.22, COLOR.wallDark);
      }
      ctx.globalAlpha = 1;
    });
    // Stern nach dem dritten Tagesziel
    const star = ease(t, 4.1, 4.7);
    if (star > 0) {
      const r = Math.min(w, h) * 0.11 * (star + Math.sin(star * Math.PI) * 0.35);
      const [x, y] = [w * 0.78, h * 0.62];
      ctx.fillStyle = COLOR.amber;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5 + Math.sin(t * 1.5) * 0.08;
        const far = i % 2 ? r * 0.45 : r;
        ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
      }
      ctx.fill();
    }
    const resting = t > 4.7 || Math.floor((t - 0.6) / 0.7) % 2 === 1;
    const size = Math.min(h * 0.44, w * 0.5);
    const figure = resting ? idleFigure(t, true) : poseOf('squat', wave(t, 0.7));
    drawWorker(ctx, figure, w * 0.34, floor + 3, size, 0.3);
    if (t > 4.7)
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.35 + i / 3) % 1;
        ctx.globalAlpha = Math.sin(k * Math.PI);
        label(ctx, 'Z', w * 0.24 - k * 16, floor - size * 0.6 - k * size * 0.4, 14 + k * 14, '#ffffff');
      }
    ctx.globalAlpha = 1;
  }
}

function label(ctx: Ctx, text: string, x: number, y: number, size: number, color: string): void {
  ctx.font = `800 ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.16);
  ctx.strokeStyle = COLOR.wallDark;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Schild am oberen Rand, das sagt, worauf man gerade achten soll. */
function tag(ctx: Ctx, text: string, x: number, y: number, w: number, h: number): void {
  let size = Math.round(Math.min(w * 0.06, h * 0.07, 30));
  ctx.font = `800 ${size}px ${FONT}`;
  const wide = ctx.measureText(text).width;
  // Auf schmalen Bildern muss das Schild trotzdem ganz passen.
  size = Math.round(size * Math.min(1, (w * 0.86) / wide));
  ctx.font = `800 ${size}px ${FONT}`;
  const width = ctx.measureText(text).width + size * 1.4;
  box(ctx, x - width / 2, y - size * 0.95, width, size * 1.9, 'rgba(20, 23, 28, 0.88)', size * 0.5);
  ctx.fillStyle = COLOR.amber;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + size * 0.05);
  ctx.textBaseline = 'alphabetic';
}
