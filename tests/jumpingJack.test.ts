import { describe, expect, it } from 'vitest';
import { ExerciseTracker } from '../src/counter/tracker';
import type { TrackerEvent } from '../src/counter/tracker';
import { LM } from '../src/pose/types';
import { bodyFrame, seeded, squatAngle } from './helpers/synthetic';

/** Hampelmann von vorn: open 0 = geschlossen, 1 = offen. */
function jackFrame(t: number, open: number, random: () => number, armMax = 170, feetMax = 0.45) {
  const f = bodyFrame(t, { left: 172, right: 172 }, { turn: 0, noise: 0.01, random });
  const image = f.image!;
  const scale = 1 / 2.5;
  const arm = ((12 + (armMax - 12) * open) * Math.PI) / 180;
  for (const [shoulder, wrist, ankle, side] of [
    [LM.leftShoulder, LM.leftWrist, LM.leftAnkle, -1],
    [LM.rightShoulder, LM.rightWrist, LM.rightAnkle, 1],
  ] as const) {
    image[wrist] = {
      ...image[shoulder]!,
      x: image[shoulder]!.x + (side * 0.55 * Math.sin(arm) * scale) / f.aspect,
      y: image[shoulder]!.y + 0.55 * Math.cos(arm) * scale,
    };
    image[ankle]!.x += (side * feetMax * open * scale * 0.84) / f.aspect / 1;
  }
  return f;
}
const wave = (phase: number) => 0.5 * (1 - Math.cos(2 * Math.PI * phase));

function run(seconds: number, fps: number, frameAt: (t: number, s: number, random: () => number) => ReturnType<typeof bodyFrame>) {
  const tracker = new ExerciseTracker();
  const random = seeded(3);
  const events: TrackerEvent[] = [];
  for (let i = 0; i <= (seconds + 2) * fps; i++) {
    const s = i / fps - 2; // zwei Sekunden Stillstand zur Kalibrierung
    const event = tracker.update(frameAt((i * 1000) / fps, Math.max(0, s), random));
    if (event) events.push(event);
  }
  return { tracker, events };
}

describe('Hampelmänner und automatische Erkennung', () => {
  for (const fps of [15, 30]) {
    for (const period of [0.8, 1.2, 2.5]) {
      it(`zählt 20 Hampelmänner bei ${fps} FPS und ${period} s`, () => {
        const { tracker } = run(20 * period + 0.5, fps, (t, s, r) => jackFrame(t, s < 20 * period ? wave(s / period) : 0, r));
        expect(tracker.counts).toMatchObject({ squat: 0, jumpingJack: 20 });
      });
    }
  }

  it('weist auf zu niedrige Arme hin', () => {
    const { tracker, events } = run(6, 20, (t, s, r) => jackFrame(t, wave(s / 1.5), r, 95));
    expect(tracker.counts.jumpingJack).toBe(0);
    expect(events).toContainEqual({ type: 'rejected', reason: 'arms-low', exercise: 'jumpingJack' });
  });

  it('zählt nicht, wenn nur die Arme gehoben werden', () => {
    const { tracker } = run(6, 20, (t, s, r) => jackFrame(t, wave(s / 1.5), r, 170, 0));
    expect(tracker.counts).toMatchObject({ squat: 0, jumpingJack: 0 });
  });

  it('ordnet Kniebeugen richtig zu', () => {
    const { tracker, events } = run(25.5, 20, (t, s, random) => {
      const a = s < 25 ? squatAngle(s / 2.5, 88) : 172;
      const f = bodyFrame(t, { left: a, right: a }, { noise: 0.01, random });
      // Hängende Arme ergänzen
      for (const [sh, wr] of [[LM.leftShoulder, LM.leftWrist], [LM.rightShoulder, LM.rightWrist]] as const)
        f.image![wr] = { ...f.image![sh]!, y: f.image![sh]!.y + 0.2 };
      return f;
    });
    expect(events[0]).toEqual({ type: 'ready' });
    expect(tracker.counts).toMatchObject({ squat: 10, jumpingJack: 0, pushup: 0, kneePushup: 0, plank: 0 });
  });
});
