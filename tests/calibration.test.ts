import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Calibration, checkFraming } from '../src/counter/calibration';
import { AutoModel } from '../src/pose/autoModel';
import { readRecording } from '../src/pose/recording';
import type { PoseRecording } from '../src/pose/recording';
import type { PoseFrame } from '../src/pose/types';
import { bodyFrame } from './helpers/synthetic';

const standing = (t = 0) => bodyFrame(t, { left: 172, right: 172 });
/** Skaliert die Person im Bild um den Bildmittelpunkt. */
const zoom = (f: PoseFrame, factor: number): PoseFrame => ({
  ...f,
  image: f.image!.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * factor, y: 0.5 + (p.y - 0.5) * factor })),
});

describe('Kalibrierung', () => {
  it('akzeptiert eine gute Aufstellung', () => expect(checkFraming(standing())).toBeNull());
  it('erkennt fehlende Person', () =>
    expect(checkFraming({ t: 0, aspect: 0.75, image: null, world: null })).toBe('no-person'));
  it('erkennt zu großen Abstand', () => expect(checkFraming(zoom(standing(), 0.5))).toBe('too-far'));
  it('erkennt Füße außerhalb des Bildes', () => expect(checkFraming(zoom(standing(), 2))).toBe('feet-hidden'));
  it('verlangt aufrechtes Stehen', () =>
    expect(checkFraming(bodyFrame(0, { left: 100, right: 100 }))).toBe('not-standing'));

  it('wird erst nach der Haltezeit fertig und meldet das einmal', () => {
    const c = new Calibration();
    expect(c.update(standing(0))).toBe(false);
    expect(c.update(standing(CONFIG.calibration.holdMs - 1))).toBe(false);
    expect(c.update(standing(CONFIG.calibration.holdMs))).toBe(true);
    expect(c.update(standing(CONFIG.calibration.holdMs + 50))).toBe(false);
    expect(c.done).toBe(true);
  });
});

it('akzeptiert den Beginn direkt in der Stützhaltung', () => {
  const recording: PoseRecording = JSON.parse(
    gunzipSync(readFileSync(new URL('./fixtures/pushup.json.gz', import.meta.url))).toString());
  const c = new Calibration();
  const frames = readRecording(recording).filter((f) => f.t > 7000);
  expect(frames.findIndex((f) => c.update(f))).toBeLessThan(45);
  expect(c.done).toBe(true);
});

describe('Automatische Modellwahl', () => {
  const run = (fps: number, inferenceMs: number) => {
    const auto = new AutoModel();
    let switches = 0;
    for (let t = 0; t < 20_000; t += 1000 / fps) if (auto.add(t, inferenceMs)) switches += 1;
    return switches;
  };
  it('bleibt bei full, wenn es schnell genug ist', () => expect(run(28, 25)).toBe(0));
  it('wechselt genau einmal, wenn die Erkennung bremst', () => expect(run(11, 85)).toBe(1));
  it('wechselt nicht, wenn nur die Kamera langsam ist', () => expect(run(12, 20)).toBe(0));
});
