import { describe, expect, it } from 'vitest';
import { SquatCounter } from '../src/counter/squat';
import type { CounterEvent } from '../src/counter/types';
import type { PoseFrame } from '../src/pose/types';
import { bodyFrame, seeded, squatAngle } from './helpers/synthetic';
import type { Body } from './helpers/synthetic';

interface Scene { seconds: number; fps?: number; turn?: number; noise?: number; seed?: number; body: (s: number) => Body | null }

function play(counter: SquatCounter, scene: Scene, startMs = 0): CounterEvent[] {
  const { seconds, fps = 20, turn, noise = 0.01, seed = 1, body } = scene;
  const random = seeded(seed);
  const events: CounterEvent[] = [];
  for (let i = 0; i <= seconds * fps; i++) {
    const t = startMs + (i * 1000) / fps;
    const b = body(i / fps);
    const frame: PoseFrame = b
      ? bodyFrame(t, b, { noise, random, ...(turn === undefined ? {} : { turn }) })
      : { t, aspect: 0.75, image: null, world: null };
    const event = counter.update(frame);
    if (event) events.push(event);
  }
  return events;
}
const both = (angle: number, extra: Partial<Body> = {}): Body => ({ left: angle, right: angle, ...extra });
const reasons = (events: CounterEvent[]) => events.flatMap((e) => (e.type === 'rejected' ? [e.reason] : []));

describe('Kniebeugen zählen', () => {
  for (const fps of [15, 20, 30]) {
    for (const period of [1.2, 2.5, 5]) {
      it(`zählt 20 von 20 bei ${fps} FPS und ${period} s pro Wiederholung`, () => {
        const counter = new SquatCounter();
        play(counter, { seconds: 20 * period + 0.5, fps, body: (s) => both(s < 20 * period ? squatAngle(s / period, 88) : 172) });
        expect(counter.status.count).toBe(20);
      });
    }
  }

  it.each([0, 30, 45, 90])('zählt bei %i° Drehung zur Kamera', (turn) => {
    const counter = new SquatCounter();
    play(counter, { seconds: 25.5, turn, noise: 0.02, body: (s) => both(s < 25 ? squatAngle(s / 2.5, 92) : 172) });
    expect(counter.status.count).toBe(10);
  });

  it('zählt nicht doppelt, wenn das Knie an der unteren Schwelle zittert', () => {
    const counter = new SquatCounter();
    play(counter, {
      seconds: 6,
      noise: 0.02,
      body: (s) => both(s < 1 ? 172 : s < 4 ? 110 + 8 * Math.sin(s * 25) : 172),
    });
    expect(counter.status.count).toBe(1);
  });

  it('zählt nicht doppelt, wenn das Knie an der oberen Schwelle zittert', () => {
    const counter = new SquatCounter();
    play(counter, {
      seconds: 6,
      noise: 0.02,
      body: (s) => both(s < 1 ? 172 : s < 2 ? 90 : 150 + 8 * Math.sin(s * 20)),
    });
    expect(counter.status.count).toBe(1);
  });
});

describe('Nicht zählen', () => {
  it('meldet zu flache Kniebeugen', () => {
    const counter = new SquatCounter();
    const events = play(counter, { seconds: 10, body: (s) => both(squatAngle(s / 2.5, 122)) });
    expect(counter.status.count).toBe(0);
    expect(reasons(events)).toContain('shallow');
  });

  it.each([1, 2, 3, 4, 5])('ignoriert Umherlaufen (Variante %i)', (seed) => {
    const counter = new SquatCounter();
    const swing = (phase: number) => 172 - 65 * Math.max(0, Math.sin(phase)) ** 2;
    play(counter, {
      seconds: 60,
      seed,
      turn: seed * 20,
      noise: 0.03,
      body: (s) => ({
        left: swing(s * Math.PI * 1.9),
        right: swing(s * Math.PI * 1.9 + Math.PI),
        x: 0.7 * Math.sin(s * 1.2),
      }),
    });
    expect(counter.status.count).toBe(0);
  });

  it('ignoriert eine Beugung, bei der sich die Füße fortbewegen', () => {
    const counter = new SquatCounter();
    const events = play(counter, { seconds: 2.5, body: (s) => both(squatAngle(s / 2.5, 90), { x: s * 0.3 - 0.3 }) });
    expect(counter.status.count).toBe(0);
    expect(reasons(events)).toContain('moved');
  });

  it('ignoriert das Anheben eines Knies', () => {
    const counter = new SquatCounter();
    play(counter, { seconds: 10, body: (s) => ({ left: squatAngle(s / 2, 40), right: 172 }) });
    expect(counter.status.count).toBe(0);
  });

  it('ignoriert langes Sitzen', () => {
    const counter = new SquatCounter();
    const events = play(counter, { seconds: 15, body: (s) => both(s < 1 || s > 12 ? 172 : 90) });
    expect(counter.status.count).toBe(0);
    expect(reasons(events)).toEqual(['too-slow']);
  });
});

describe('Schlechte Sicht', () => {
  it('zählt nicht und meldet verdeckte Beine', () => {
    const counter = new SquatCounter();
    play(counter, { seconds: 5, body: (s) => both(squatAngle(s / 2.5, 88), { visibility: 0.3 }) });
    expect(counter.status).toMatchObject({ count: 0, problem: 'legs-hidden', angle: null });
  });

  it('meldet, wenn niemand zu sehen ist', () => {
    const counter = new SquatCounter();
    play(counter, { seconds: 1, body: () => null });
    expect(counter.status.problem).toBe('no-person');
  });

  it('überbrückt kurze Aussetzer', () => {
    const counter = new SquatCounter();
    play(counter, { seconds: 3, body: (s) => (s > 1.1 && s < 1.4 ? null : both(s < 2.5 ? squatAngle(s / 2.5, 88) : 172)) });
    expect(counter.status.count).toBe(1);
  });

  it('verwirft die Wiederholung nach einem langen Aussetzer', () => {
    const counter = new SquatCounter();
    play(counter, { seconds: 4, body: (s) => (s > 1 && s < 2.2 ? null : both(s < 2.5 ? squatAngle(s / 2.5, 88) : 172)) });
    expect(counter.status.count).toBe(0);
  });

  it('beginnt nach reset() wieder bei null', () => {
    const counter = new SquatCounter();
    play(counter, { seconds: 3, body: (s) => both(s < 2.5 ? squatAngle(s / 2.5, 88) : 172) });
    counter.reset();
    expect(counter.status).toEqual({ count: 0, phase: 'unknown', angle: null, progress: 0, problem: null });
  });
});
