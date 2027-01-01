import { CONFIG } from '../config';

const S = CONFIG.speech;

/** Was die Erkennung aus einem Stück Ton herausgehört hat. Endgültig ist es nach einer Sprechpause. */
export interface Heard { text: string; final: boolean }
export type VoiceEvent = 'ask' | 'end' | 'cancel' | 'pause' | 'resume' | 'count';

const COMMAND = 'training beenden';
const COUNT = ['wie viele noch', 'wie viel noch', 'wie lange noch'];
const COUNT_HALF = ['wie viele', 'wie viel', 'wie lange'];
// Die Erkennung hört nur auf diese Wendungen. Ohne Füllwörter hält sie jedes Gespräch für den Befehl,
// mehrfach genannte Wendungen gelten als wahrscheinlicher. Abgestimmt mit künstlichen Stimmen.
const FILLER = ['und', 'ich', 'nicht', 'das ist', 'wir', 'noch', 'heute', 'bitte', 'mal', 'spiel',
  'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'];
const times = (n: number, text: string): string[] => Array<string>(n).fill(text);
export const LISTEN_PHRASES: readonly string[] = [
  ...times(4, COMMAND), ...times(6, 'pause'), ...times(3, 'weiter'), ...COUNT.flatMap((text) => times(6, text)),
  // Ähnliches aus Gesprächen, damit es nicht als Befehl durchgeht.
  'die pause', 'der pause', 'eine pause', 'zu hause', 'machen', 'weiterhin', 'weiter so', 'und so weiter', 'viel weiter', 'geht',
  'wie viele', 'wie lange', 'viele',
  ...FILLER, 'ja', 'nein', 'training', 'beenden', 'das training', 'dem training', 'training macht',
  'training ist', 'woche beenden', 'spiel beenden', 'trainer', 'trainiert', '[unk]',
];
export const ANSWER_PHRASES: readonly string[] = [...times(3, 'ja'), ...times(3, 'nein'), ...times(2, COMMAND), ...FILLER, '[unk]'];

/**
 * Beenden geht in zwei Schritten: erst der Befehl, dann ein Ja. So beendet kein zufälliges Wort das Training.
 * Alles andere lässt sich leicht zurücknehmen und wirkt sofort.
 */
export class VoiceCommands {
  private askedAt: number | null = null;
  private last = '';
  private repeats = 0;

  get asking(): boolean {
    return this.askedAt !== null;
  }

  hear({ text, final }: Heard, t: number): VoiceEvent | null {
    const words = text.split(' ').filter((word) => word !== '[unk]' && word !== '');
    const said = words.join(' ');
    this.repeats = said === this.last ? this.repeats + 1 : 1;
    this.last = final ? '' : said;
    // Bei Musik kommt keine Sprechpause, dann zählt, was sich über mehrere Tonstücke nicht ändert.
    const sure = final || this.repeats >= S.stableChunks;
    if (!sure || said === '') return null;
    const only = (...allowed: string[]) => words.every((word) => allowed.includes(word));
    if (this.asking) {
      if (only('nein')) return this.close('cancel');
      return only('ja') || said.includes(COMMAND) ? this.close('end') : null;
    }
    const heard = (event: VoiceEvent): VoiceEvent => {
      this.forget();
      return event;
    };
    if (final || this.repeats >= S.shortStableChunks) {
      if (only('pause', 'bitte') && words.includes('pause')) return heard('pause');
      if (only('weiter', 'bitte') && words.includes('weiter')) return heard('resume');
    }
    if ((words.length <= 4 && COUNT.some((text) => said.includes(text))) || (final && COUNT_HALF.includes(said))) return heard('count');
    // Aus der Entfernung geht oft eine Hälfte unter. Steht die andere ganz allein, fragt das Spiel lieber nach.
    if (!said.includes(COMMAND) && !(final && only('training', 'beenden'))) return null;
    this.askedAt = t;
    this.forget();
    return 'ask';
  }

  /** Solange das Spiel selbst spricht, läuft die Zeit für die Antwort nicht. */
  hold(t: number): void {
    if (this.asking) this.askedAt = t;
    this.forget();
  }

  tick(t: number): VoiceEvent | null {
    return this.askedAt !== null && t - this.askedAt > S.answerMs ? this.close('cancel') : null;
  }

  /** Antwort per Fingertipp. */
  close(event: VoiceEvent): VoiceEvent {
    this.askedAt = null;
    this.forget();
    return event;
  }

  private forget(): void {
    this.last = '';
    this.repeats = 0;
  }
}
