import type { ExerciseId } from '../counter/types';

/** Kurze, gut unterscheidbare Töne. Muss nach einem Tippen gestartet werden. */
export class Sounds {
  private context: AudioContext | null = null;

  async unlock(): Promise<void> {
    this.context ??= new AudioContext();
    await this.context.resume();
  }

  /** Kniebeuge und Hampelmann klingen verschieden, jede zehnte Wiederholung länger. */
  rep(exercise: ExerciseId, count: number): void {
    if (count % 10 === 0) this.play([[660, 0.1], [880, 0.1], [1320, 0.25]]);
    else if (exercise === 'squat') this.play([[880, 0.07], [1175, 0.13]]);
    else this.play([[1319, 0.11]]);
  }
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
