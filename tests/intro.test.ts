import { describe, expect, it } from 'vitest';
import { EXERCISE_IDS } from '../src/counter/types';
import { LM } from '../src/pose/types';
import { CHAPTERS, FILM_SECONDS } from '../src/ui/intro/chapters';
import { Playback } from '../src/ui/intro/playback';
import { poseOf } from '../src/ui/intro/poses';

describe('Ablauf des Einstiegsfilms', () => {
  it('spielt alle Szenen nacheinander und hört am Ende auf', () => {
    const p = new Playback([1, 2]);
    expect(p.tick(0.5)).toBe('same');
    expect(p.filled(0)).toBe(0.5);
    expect(p.tick(0.6)).toBe('changed');
    expect([p.index, p.t, p.filled(0), p.filled(1)]).toEqual([1, 0, 1, 0]);
    expect(p.tick(2)).toBe('end');
    expect(p.playing).toBe(false);
    expect(p.tick(5)).toBe('same');
  });
  it('wartet, bis der Satz zu Ende gesprochen ist', () => {
    const p = new Playback([1, 1]);
    expect(p.tick(3, true)).toBe('same');
    expect(p.filled(0)).toBe(1);
    expect(p.tick(0.1)).toBe('changed');
  });
  it('ein Thema läuft in Schleife, Pause hält an', () => {
    const p = new Playback([1, 1]);
    p.jump(1, 'topic');
    expect(p.tick(1.1)).toBe('changed');
    expect(p.index).toBe(1);
    p.playing = false;
    expect(p.tick(9)).toBe('same');
    p.jump(-3);
    expect([p.index, p.playing]).toEqual([0, true]);
  });
});

describe('Inhalt', () => {
  it('ist kurz genug für einen Einstieg', () => expect(FILM_SECONDS).toBeLessThan(100));
  it.each(CHAPTERS.map((c) => [c.title, c] as const))('Untertitel bleibt lange genug stehen: %s', (_title, c) => {
    // Gemütliches Lesen: rund 17 Zeichen pro Sekunde.
    expect(c.caption.length / c.seconds).toBeLessThan(17);
    expect(c.details.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Gezeichnete Haltungen', () => {
  const far = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  it.each(EXERCISE_IDS)('Arme und Beine behalten ihre Länge: %s', (exercise) => {
    for (let k = 0; k <= 1; k += 0.1) {
      const { at } = poseOf(exercise, k);
      for (const [hip, knee, ankle] of [[LM.leftHip, LM.leftKnee, LM.leftAnkle], [LM.rightHip, LM.rightKnee, LM.rightAnkle]] as const) {
        const leg = far(at(hip), at(knee)) + far(at(knee), at(ankle));
        expect(leg).toBeGreaterThan(0.4);
        expect(leg).toBeLessThan(0.5);
      }
      for (const joint of Object.values(LM).filter((i) => i !== LM.leftHeel && i !== LM.rightHeel)) expect(at(joint)[1]).toBeGreaterThanOrEqual(0);
    }
  });
});
