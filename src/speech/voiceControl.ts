import { CONFIG } from '../config';
import { voice } from '../ui/voice';
import { ANSWER_PHRASES, LISTEN_PHRASES, VoiceCommands } from './commands';
import type { VoiceEvent } from './commands';
import { Recognizer } from './recognizer';

const S = CONFIG.speech;
const KEY = 'repfactory-sprachsteuerung';

/** Sprachsteuerung im Training. Anfangs aus, das Mikrofon ist nur während eines Trainings offen. */
export const voiceControl = {
  get enabled(): boolean {
    return localStorage.getItem(KEY) === 'an';
  },
  set enabled(on: boolean) {
    localStorage.setItem(KEY, on ? 'an' : 'aus');
  },
};

/** Hört während eines Trainings zu und meldet, was zu tun ist. */
export class VoiceSession {
  private readonly commands = new VoiceCommands();
  private recognizer: Recognizer | null = null;
  private quietUntil = 0;
  private wasMuted = false;
  private stopped = false;

  constructor(private readonly onEvent: (event: VoiceEvent) => void) {}

  get asking(): boolean {
    return this.commands.asking;
  }
  get listening(): boolean {
    return this.recognizer !== null;
  }

  async start(): Promise<void> {
    const recognizer = await Recognizer.start((heard) => {
      // Was noch aus der Zeit vor der eigenen Ansage kommt, zählt nicht.
      if (!this.stopped && !this.wasMuted) this.emit(this.commands.hear(heard, performance.now()));
    }, () => this.muted());
    if (this.stopped) recognizer.stop();
    else {
      this.recognizer = recognizer;
      this.listen();
    }
  }

  stop(): void {
    this.stopped = true;
    this.recognizer?.stop();
    this.recognizer = null;
  }

  /** Regelmäßig aufrufen: bricht die Nachfrage ab, wenn niemand antwortet. */
  tick(t: number): void {
    this.emit(this.commands.tick(t));
  }

  answer(yes: boolean): void {
    if (this.asking) this.emit(this.commands.close(yes ? 'end' : 'cancel'));
  }

  private emit(event: VoiceEvent | null): void {
    if (!event) return;
    this.listen();
    this.onEvent(event);
  }

  private listen(): void {
    this.recognizer?.listen(this.asking ? ANSWER_PHRASES : LISTEN_PHRASES);
  }

  /** Das Spiel hört nicht auf seine eigenen Ansagen. */
  private muted(): boolean {
    const t = performance.now();
    if (voice.busy) this.quietUntil = t + S.echoMs;
    const muted = t < this.quietUntil;
    if (muted) this.commands.hold(t);
    else if (this.wasMuted) this.listen();
    this.wasMuted = muted;
    return muted;
  }
}
