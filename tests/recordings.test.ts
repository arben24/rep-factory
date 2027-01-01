import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ExerciseTracker } from '../src/counter/tracker';
import { EXERCISE_IDS } from '../src/counter/types';
import { noCounts } from '../src/game/state';
import type { Counts } from '../src/game/state';
import { PoseRecorder, readRecording } from '../src/pose/recording';
import type { PoseRecording } from '../src/pose/recording';
import { bodyFrame } from './helpers/synthetic';

const fixture = (name: string): PoseRecording =>
  JSON.parse(gunzipSync(readFileSync(new URL(`./fixtures/${name}.json.gz`, import.meta.url))).toString());

/** Lässt alle Zähler laufen wie im Spiel und nutzt dabei nur jedes n-te Bild. */
function count(recording: PoseRecording, every = 1): Counts {
  const tracker = new ExerciseTracker();
  tracker.calibration.done = true;
  tracker.kneePushups = false;
  readRecording(recording).forEach((frame, i) => {
    if (i % every === 0) tracker.update(frame);
  });
  return tracker.counts;
}

describe('Aufnahmen echter Personen', () => {
  it.each([1, 2, 3])('zählt alle Kniebeugen, auch nur mit jedem %i. Bild', (every) => {
    const recording = fixture('squat');
    expect(count(recording, every)).toEqual({ ...noCounts(), squat: recording.expectedReps });
  });

  it.each([
    ['jumping-jack', 1], ['jumping-jack', 2],
    ['jumping-jack-outdoor', 1], ['jumping-jack-outdoor', 2],
  ])('zählt alle Hampelmänner: %s, jedes %i. Bild', (name, every) => {
    const recording = fixture(name);
    expect(count(recording, every)).toEqual({ ...noCounts(), jumpingJack: recording.expectedReps });
  });

  // Die Person steht erst, geht in den Stütz, macht 6 Liegestütze mit langen Haltepausen und steht wieder auf.
  it.each([1, 2])('zählt Liegestütze und gehaltene Stützpausen, jedes %i. Bild', (every) => {
    const recording = fixture('pushup');
    const counts = count(recording, every);
    expect(counts).toMatchObject({ squat: 0, jumpingJack: 0, kneePushup: 0, pushup: recording.expectedReps });
    expect(counts.plank).toBeGreaterThanOrEqual(15);
    expect(counts.plank).toBeLessThanOrEqual(35);
  });
});

describe('Live-Antrieb der Maschinen', () => {
  const run = (name: string) => {
    const tracker = new ExerciseTracker();
    tracker.calibration.done = true;
    tracker.kneePushups = false;
    /** Vor jeder gezählten Wiederholung: aktive Übung und größter Ausschlag seit der letzten. */
    const reps: Array<{ exercise: string; active: string; peak: number }> = [];
    let peak = 0;
    for (const frame of readRecording(fixture(name))) {
      const event = tracker.update(frame);
      peak = Math.max(peak, tracker.live.drive);
      if (event?.type !== 'rep') continue;
      reps.push({ exercise: event.exercise, active: tracker.live.exercise, peak });
      peak = 0;
    }
    return reps;
  };
  // Jede gezählte Wiederholung hat vorher sichtbar die richtige Maschine ganz durchbewegt.
  it.each(['squat', 'jumping-jack', 'jumping-jack-outdoor', 'pushup'])('%s', (name) => {
    const reps = run(name);
    expect(reps.length).toBeGreaterThan(0);
    for (const rep of reps) expect(rep).toEqual({ exercise: rep.exercise, active: rep.exercise, peak: 1 });
  });
  it('zeigt im geführten Training schon vorher die passende Maschine', () => {
    const tracker = new ExerciseTracker();
    tracker.expect('plank');
    expect(tracker.live).toEqual({ exercise: 'plank', drive: 0 });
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
    for (const id of EXERCISE_IDS.filter((e) => e !== 'plank')) {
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
