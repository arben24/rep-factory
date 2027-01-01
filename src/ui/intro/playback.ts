/** Ablauf des Einstiegsfilms. Kennt keine Uhr und keine Anzeige, damit er sich testen lässt. */
export class Playback {
  index = 0;
  /** Zeit in der laufenden Szene in Sekunden. */
  t = 0;
  playing = true;
  /** film: alle Szenen nacheinander. topic: eine Szene in Schleife. */
  mode: 'film' | 'topic' = 'film';

  constructor(private readonly seconds: readonly number[]) {}

  /** Anteil der Szene, der schon gelaufen ist, 0 bis 1. */
  filled(index: number): number {
    if (index !== this.index) return index < this.index ? 1 : 0;
    return Math.min(1, this.t / this.seconds[index]!);
  }

  jump(index: number, mode: Playback['mode'] = this.mode): void {
    this.index = Math.min(this.seconds.length - 1, Math.max(0, index));
    this.t = 0;
    this.playing = true;
    this.mode = mode;
  }

  /** hold: Die Szene noch stehen lassen, zum Beispiel bis der Satz zu Ende gesprochen ist. */
  tick(dt: number, hold = false): 'same' | 'changed' | 'end' {
    if (!this.playing) return 'same';
    this.t += dt;
    if (this.t < this.seconds[this.index]! || (hold && this.mode === 'film')) return 'same';
    if (this.mode === 'topic') {
      this.t = 0;
      return 'changed';
    }
    if (this.index === this.seconds.length - 1) {
      this.playing = false;
      return 'end';
    }
    this.jump(this.index + 1);
    return 'changed';
  }
}
