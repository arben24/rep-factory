import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { JumpingJackCounter } from '../src/counter/jumpingJack';
import { SquatCounter } from '../src/counter/squat';
import { PoseRecorder, readRecording } from '../src/pose/recording';
import type { PoseRecording } from '../src/pose/recording';
import { bodyFrame } from './helpers/synthetic';

const fixture = (name: string): PoseRecording =>
  JSON.parse(gunzipSync(readFileSync(new URL(`./fixtures/${name}.json.gz`, import.meta.url))).toString());

/** Zählt beide Übungen und nutzt dabei nur jedes n-te Bild. */
function count(recording: PoseRecording, every = 1): { squat: number; jumpingJack: number } {
  const squat = new SquatCounter();
  const jack = new JumpingJackCounter();
  readRecording(recording).forEach((frame, i) => {
    if (i % every !== 0) return;
    squat.update(frame);
    jack.update(frame);
  });
  return { squat: squat.status.count, jumpingJack: jack.status.count };
}

describe('Aufnahmen echter Personen', () => {
  it.each([1, 2, 3])('zählt alle Kniebeugen, auch nur mit jedem %i. Bild', (every) => {
    const recording = fixture('squat');
    expect(count(recording, every)).toEqual({ squat: recording.expectedReps, jumpingJack: 0 });
  });

  it.each([
    ['jumping-jack', 1], ['jumping-jack', 2],
    ['jumping-jack-outdoor', 1], ['jumping-jack-outdoor', 2],
  ])('zählt alle Hampelmänner: %s, jedes %i. Bild', (name, every) => {
    const recording = fixture(name);
    expect(count(recording, every)).toEqual({ squat: 0, jumpingJack: recording.expectedReps });
  });
});

const own = new URL('../recordings/', import.meta.url);
const files = existsSync(own) ? readdirSync(own).filter((f) => f.endsWith('.json')) : [];
describe.skipIf(files.length === 0)('Eigene Aufnahmen', () => {
  it.each(files)('%s', (file) => {
    const recording: PoseRecording = JSON.parse(readFileSync(new URL(file, own), 'utf8'));
    expect(recording.expectedReps, 'expectedReps fehlt').not.toBeNull();
    // Abnahmekriterium: höchstens 1 von 20 daneben, ohne Kniebeugen exakt 0.
    const expected = recording.expectedReps!;
    const counted = count(recording);
    for (const id of ['squat', 'jumpingJack'] as const) {
      const target = recording.exercise === id ? expected : 0;
      expect(Math.abs(counted[id] - target), id).toBeLessThanOrEqual(Math.floor(target / 20));
    }
  });
});

it('Aufnahme lässt sich speichern und wieder einlesen', () => {
  const recorder = new PoseRecorder();
  recorder.add(bodyFrame(1000, { left: 172, right: 172 }));
  recorder.add({ t: 1050, aspect: 0.75, image: null, world: null });
  const saved = JSON.parse(JSON.stringify(recorder.finish({ source: 'Test', model: 'x', exercise: 'squat', expectedReps: 0 })));
  const frames = readRecording(saved);
  expect(frames.map((f) => f.t)).toEqual([0, 50]);
  expect(frames[0]!.image).toHaveLength(33);
  expect(frames[1]!.image).toBeNull();
});
