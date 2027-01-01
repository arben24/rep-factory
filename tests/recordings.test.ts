import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SquatCounter } from '../src/counter/squat';
import { PoseRecorder, readRecording } from '../src/pose/recording';
import type { PoseRecording } from '../src/pose/recording';
import { bodyFrame } from './helpers/synthetic';

const fixture = (name: string): PoseRecording =>
  JSON.parse(gunzipSync(readFileSync(new URL(`./fixtures/${name}.json.gz`, import.meta.url))).toString());

/** Zählt die Kniebeugen und nutzt dabei nur jedes n-te Bild. */
function countSquats(recording: PoseRecording, every = 1): number {
  const counter = new SquatCounter();
  readRecording(recording).forEach((frame, i) => {
    if (i % every === 0) counter.update(frame);
  });
  return counter.status.count;
}

describe('Aufnahmen echter Personen', () => {
  it.each([1, 2, 3])('zählt alle Kniebeugen, auch nur mit jedem %i. Bild', (every) => {
    const recording = fixture('squat');
    expect(countSquats(recording, every)).toBe(recording.expectedReps);
  });

  it('zählt bei Hampelmännern keine Kniebeugen', () => {
    expect(countSquats(fixture('jumping-jack'))).toBe(0);
  });
});

const own = new URL('../recordings/', import.meta.url);
const files = existsSync(own) ? readdirSync(own).filter((f) => f.endsWith('.json')) : [];
describe.skipIf(files.length === 0)('Eigene Aufnahmen', () => {
  it.each(files)('%s', (file) => {
    const recording: PoseRecording = JSON.parse(readFileSync(new URL(file, own), 'utf8'));
    expect(recording.expectedReps, 'expectedReps fehlt').not.toBeNull();
    // Abnahmekriterium: höchstens 1 von 20 daneben, ohne Kniebeugen exakt 0.
    const allowed = Math.floor(recording.expectedReps! / 20);
    expect(Math.abs(countSquats(recording) - recording.expectedReps!)).toBeLessThanOrEqual(allowed);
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
