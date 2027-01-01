import { prepare } from '../scene/canvas';
import { voice } from '../voice';
import { CHAPTERS } from './chapters';
import { Film } from './film';
import { Playback } from './playback';

const KEY = 'repfactory-einfuehrung';

/** Merkt sich, ob der Film noch gezeigt werden muss. Wer schon spielt, bekommt ihn nicht ungefragt. */
export const introPending = {
  /** hasSave: Gab es beim Öffnen schon einen Spielstand? */
  check(store: Pick<Storage, 'getItem' | 'setItem'>, hasSave: boolean): boolean {
    const seen = store.getItem(KEY);
    if (seen === null) store.setItem(KEY, hasSave ? 'gesehen' : 'offen');
    return (seen ?? (hasSave ? 'gesehen' : 'offen')) === 'offen';
  },
  done(store: Pick<Storage, 'setItem'>): void {
    store.setItem(KEY, 'gesehen');
  },
};

/** Einstiegsfilm mit Steuerung und danach die Themen zum Antippen. */
export class IntroView {
  private readonly film = new Film();
  private readonly playback = new Playback(CHAPTERS.map((c) => c.seconds));
  private readonly canvas: HTMLCanvasElement;
  private readonly parts = new Map<string, HTMLElement>();
  private readonly segments: HTMLButtonElement[];
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private speaking = false;
  private lastDraw = 0;
  private screen: 'player' | 'topics' = 'player';
  private painted = false;

  constructor(root: HTMLElement, private readonly onLeave: (train: boolean) => void) {
    for (const part of root.querySelectorAll<HTMLElement>('[data-i]')) this.parts.set(part.dataset.i!, part);
    this.canvas = root.querySelector('#intro-canvas')!;
    this.segments = CHAPTERS.map((chapter, i) => {
      const segment = document.createElement('button');
      segment.type = 'button';
      segment.setAttribute('aria-label', `Szene ${i + 1}: ${chapter.title}`);
      segment.innerHTML = '<i></i>';
      segment.addEventListener('click', () => this.show(i, 'film'));
      return segment;
    });
    this.part('segments').append(...this.segments);
    this.part('topics').append(...CHAPTERS.map((chapter, i) => this.topicCard(chapter.title, i)));
    const click = (name: string, action: () => void) => this.part(name).addEventListener('click', action);
    click('skip', () => (this.playback.mode === 'topic' ? this.overview() : this.onLeave(false)));
    click('back', () => this.show(this.playback.index - 1, this.playback.mode));
    click('next', () => this.next());
    click('pause', () => this.toggle());
    click('voice', () => this.toggleVoice());
    click('replay', () => this.show(0, 'film'));
    click('play', () => this.onLeave(false));
    click('train', () => this.onLeave(true));
    this.canvas.addEventListener('click', () => this.toggle());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.playback.playing) this.toggle();
    });
  }

  private part(name: string): HTMLElement {
    return this.parts.get(name)!;
  }

  open(): void {
    this.lastDraw = 0;
    // Wer Bewegung reduziert haben möchte, bekommt gleich die Themen statt eines Films.
    if (this.calm) this.overview();
    else this.show(0, 'film');
  }

  close(): void {
    this.playback.playing = false;
    this.speaking = false;
    voice.stop();
  }

  draw(now: number): void {
    if (now - this.lastDraw < 30) return;
    const dt = this.lastDraw === 0 ? 0 : Math.min(0.1, (now - this.lastDraw) / 1000);
    this.lastDraw = now;
    if (this.screen === 'topics') {
      if (!this.painted) this.paintTopics();
      return;
    }
    const { playback } = this;
    const result = playback.tick(dt, this.speaking && voice.speaking);
    if (result === 'end') return this.overview();
    if (result === 'changed') this.begin(playback.mode === 'topic');
    const view = prepare(this.canvas);
    if (view) this.film.draw(view.ctx, view.w, view.h, playback.playing ? dt : 0);
    this.segments.forEach((segment, i) => {
      (segment.firstElementChild as HTMLElement).style.width = `${playback.filled(i) * 100}%`;
    });
  }

  // --- Ansichten

  private show(index: number, mode: Playback['mode']): void {
    this.playback.jump(index, mode);
    this.screen = 'player';
    this.begin();
  }

  /** Beginnt die Szene, auf der der Ablauf gerade steht. again: nur die Schleife eines Themas läuft weiter. */
  private begin(again = false): void {
    const { index, mode } = this.playback;
    const chapter = CHAPTERS[index]!;
    this.film.start(chapter.id);
    if (again) return;
    this.part('player').hidden = false;
    this.part('overview').hidden = true;
    const topic = mode === 'topic';
    this.part('segments').hidden = topic;
    this.part('title').textContent = chapter.title;
    this.part('caption').textContent = chapter.caption;
    this.part('caption').hidden = topic;
    this.part('details').hidden = !topic;
    this.part('details').replaceChildren(...(topic ? chapter.details : []).map((line) => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    }));
    this.part('skip').textContent = topic ? 'Alle Themen' : 'Überspringen';
    this.part('step').textContent = topic ? `Thema ${index + 1} von ${CHAPTERS.length}` : 'So geht RepFactory';
    (this.part('back') as HTMLButtonElement).disabled = index === 0;
    this.part('next').textContent = index === CHAPTERS.length - 1 ? 'Übersicht' : 'Weiter';
    this.part('voice').hidden = !voice.available;
    this.renderButtons();
    if (this.speaking) voice.narrate(`${chapter.title}. ${topic ? chapter.details.join(' ') : chapter.caption}`);
  }

  private overview(): void {
    voice.stop();
    this.playback.playing = false;
    this.playback.mode = 'film';
    this.screen = 'topics';
    this.part('player').hidden = true;
    this.part('overview').hidden = false;
    this.part('overview').scrollTop = 0;
  }

  private next(): void {
    const { index, mode } = this.playback;
    if (index === CHAPTERS.length - 1) this.overview();
    else this.show(index + 1, mode);
  }

  private toggle(): void {
    this.playback.playing = !this.playback.playing;
    if (this.playback.playing) voice.resume();
    else voice.pause();
    this.renderButtons();
  }

  private toggleVoice(): void {
    this.speaking = !this.speaking;
    // Zum Vorlesen beginnt die Szene von vorn, damit Bild und Satz zusammenpassen.
    if (this.speaking) this.show(this.playback.index, this.playback.mode);
    else voice.stop();
    this.renderButtons();
  }

  private renderButtons(): void {
    this.part('pause').textContent = this.playback.playing ? 'Pause' : 'Abspielen';
    this.part('voice').textContent = this.speaking ? 'Stumm' : 'Vorlesen';
  }

  // --- Themenübersicht

  private topicCard(title: string, index: number): HTMLElement {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = '<canvas aria-hidden="true"></canvas><b></b>';
    button.querySelector('b')!.textContent = title;
    button.addEventListener('click', () => this.show(index, 'topic'));
    item.append(button);
    return item;
  }

  /** Vorschaubilder: jede Szene einmal bis zu einer typischen Stelle vorspulen. */
  private paintTopics(): void {
    this.painted = true;
    const film = new Film();
    const canvases = [...this.part('topics').querySelectorAll('canvas')];
    const paint = (i: number): void => {
      const canvas = canvases[i];
      if (!canvas) return;
      const view = prepare(canvas);
      if (view) {
        film.start(CHAPTERS[i]!.id);
        const step = (CHAPTERS[i]!.seconds * 0.62) / 40;
        for (let n = 0; n < 40; n++) {
          view.ctx.clearRect(0, 0, view.w, view.h);
          film.draw(view.ctx, view.w, view.h, step);
        }
      } else this.painted = false;
      requestAnimationFrame(() => paint(i + 1));
    };
    paint(0);
  }
}
