import type { ExerciseId } from '../counter/types';

/** Pentatonik: klingt in jeder Reihenfolge gut. */
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];

/** Kurze, gut unterscheidbare Töne. Muss nach einem Tippen gestartet werden. */
export class Sounds {
  private context: AudioContext | null = null;

  async start(): Promise<void> {
    this.context ??= new AudioContext();
    await this.context.resume();
  }

  /** Die Tonhöhe steigt mit der Serie, jede zehnte Wiederholung klingt länger. */
  rep(exercise: ExerciseId, set: number, deep = false): void {
    const note = SCALE[Math.min(SCALE.length - 1, (set - 1) % 10)]! * (set > 10 ? 1.122 : 1);
    if (exercise === 'plank') {
      if (set % 10 === 0) this.play([[784, 0.1], [1047, 0.2]]);
      else this.play([[392, 0.05]]);
    } else if (set % 10 === 0) this.play([[note * 0.75, 0.08], [note, 0.08], [note * 1.5, 0.3]]);
    else if (exercise === 'jumpingJack') this.play([[note * 1.2, 0.11]]);
    else if (deep) this.play([[note, 0.07], [note * 1.335, 0.07], [note * 2, 0.22]]);
    else this.play([[note, 0.07], [note * 1.335, 0.15]]);
  }
  /** Die Presse setzt auf: Du bist tief genug. */
  stamp(): void { this.play([[130, 0.05], [75, 0.12]]); }
  /** Tief genug für die anderthalbfache Wertung, noch bevor es wieder hochgeht. */
  deep(): void { this.play([[247, 0.07], [370, 0.16]]); }
  record(): void { this.play([[784, 0.09], [988, 0.09], [1319, 0.3]]); }
  unlock(): void { this.play([[392, 0.14], [523, 0.14], [659, 0.14], [784, 0.14], [1047, 0.5]]); }
  /** Signal an einem Haltepunkt. */
  whistle(): void { this.play([[740, 0.14], [880, 0.34]]); }
  tick(): void { this.play([[660, 0.08]]); }
  buy(): void { this.play([[330, 0.05], [494, 0.09]]); }
  goal(): void { this.play([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.4]]); }
  ready(): void { this.play([[523, 0.12], [659, 0.12], [784, 0.2]]); }
  rejected(): void { this.play([[260, 0.16]]); }
  lost(): void { this.play([[330, 0.15], [220, 0.25]]); }

  private play(notes: ReadonlyArray<readonly [frequency: number, seconds: number]>): void {
    const ctx = this.context;
    if (!ctx) return;
    let at = ctx.currentTime;
    for (const [frequency, seconds] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.9, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + seconds);
      at += seconds;
    }
  }
}
