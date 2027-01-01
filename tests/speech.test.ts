import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { ANSWER_PHRASES, LISTEN_PHRASES, VoiceCommands } from '../src/speech/commands';
import { ExerciseTracker } from '../src/counter/tracker';
import { noCounts } from '../src/game/state';
import { RideRun } from '../src/game/ride';
import { WORKOUTS, WorkoutRun, planSteps } from '../src/game/workout';
import { remainingText } from '../src/ui/progressText';
import { voskCore } from '../scripts/vosk-core.mjs';

const S = CONFIG.speech;
const final = (text: string) => ({ text, final: true });
const part = (text: string) => ({ text, final: false });
const asked = () => {
  const c = new VoiceCommands();
  expect(c.hear(final('training beenden'), 0)).toBe('ask');
  return c;
};

describe('Sprachsteuerung', () => {
  it('fragt nach und beendet erst nach einem Ja', () => {
    const c = asked();
    expect(c.asking).toBe(true);
    expect(c.hear(final('ja'), 1000)).toBe('end');
    expect(c.asking).toBe(false);
  });
  it('Nein und Schweigen lassen das Training weiterlaufen', () => {
    expect(asked().hear(final('nein'), 1000)).toBe('cancel');
    const c = asked();
    expect(c.tick(S.answerMs)).toBeNull();
    expect(c.tick(S.answerMs + 1)).toBe('cancel');
    expect(c.tick(S.answerMs + 2)).toBeNull();
  });
  it('der wiederholte Befehl gilt als Ja, Gerede nicht', () => {
    expect(asked().hear(final('training beenden'), 1000)).toBe('end');
    for (const text of ['ja nein', 'ja das ist noch', 'training', '[unk]']) expect(asked().hear(final(text), 1000), text).toBeNull();
  });
  it('ohne Frage bewirkt Ja nichts', () => {
    expect(new VoiceCommands().hear(final('ja'), 0)).toBeNull();
  });
  it('ohne Sprechpause zählt erst, was stabil bleibt', () => {
    const c = new VoiceCommands();
    for (let i = 1; i < S.stableChunks; i++) expect(c.hear(part('training beenden'), i)).toBeNull();
    expect(c.hear(part('training beenden'), 9)).toBe('ask');
    const d = new VoiceCommands();
    for (let i = 0; i < 9; i++) expect(d.hear(part(i % 2 ? 'training beenden' : 'training'), i)).toBeNull();
  });
  it('eine allein stehende Hälfte reicht für die Nachfrage, im Satz nicht', () => {
    expect(new VoiceCommands().hear(final('[unk] beenden'), 0)).toBe('ask');
    for (const text of ['dem training noch', 'spiel beenden', 'training macht']) expect(new VoiceCommands().hear(final(text), 0), text).toBeNull();
    for (let i = 0, c = new VoiceCommands(); i < 9; i++) expect(c.hear(part('training'), i)).toBeNull();
  });
  it('während der eigenen Ansage läuft die Antwortzeit nicht', () => {
    const c = asked();
    c.hold(5000);
    expect(c.tick(5000 + S.answerMs)).toBeNull();
    expect(c.tick(5001 + S.answerMs)).toBe('cancel');
  });
  it('Pause, Weiter und die Frage nach dem Rest wirken sofort', () => {
    const hear = (text: string) => new VoiceCommands().hear(final(text), 0);
    for (const text of ['pause', '[unk] pause', 'pause bitte']) expect(hear(text), text).toBe('pause');
    expect(hear('weiter')).toBe('resume');
    for (const text of ['wie viele noch', 'wie lange noch bitte', 'wie viel']) expect(hear(text), text).toBe('count');
    for (const text of ['der pause', 'pause geht weiter', 'und so weiter', 'weiter so', 'bitte', 'noch', 'ich nicht wie viele wir noch', 'das ist ich nicht wie viele noch']) expect(hear(text), text).toBeNull();
  });
  it('kurze Befehle brauchen ohne Sprechpause länger', () => {
    const c = new VoiceCommands();
    for (let i = 1; i < S.shortStableChunks; i++) expect(c.hear(part('pause'), i)).toBeNull();
    expect(c.hear(part('pause'), 9)).toBe('pause');
  });
  it('bei der Nachfrage zählen nur Ja und Nein', () => {
    for (const text of ['pause', 'weiter', 'wie viele noch']) expect(asked().hear(final(text), 1000), text).toBeNull();
  });
  it('die Erkennung kennt alle Befehle', () => {
    expect(LISTEN_PHRASES).toEqual(expect.arrayContaining(['pause', 'weiter', 'wie viele noch', 'wie viel noch', 'wie lange noch']));
  });
  it('die Erkennung kennt Befehl und Antworten', () => {
    for (const list of [LISTEN_PHRASES, ANSWER_PHRASES]) expect(list).toEqual(expect.arrayContaining(['training beenden', 'ja', 'nein', '[unk]']));
  });
  it('der ausgelieferte Kern braucht kein eval', () => {
    const { code, wasm } = voskCore(readFileSync('node_modules/vosk-browser/dist/vosk.js', 'utf8'));
    expect(code).not.toMatch(/new Function|\beval\(/);
    expect([...wasm.subarray(0, 4)]).toEqual([0, 97, 115, 109]);
  });
});

describe('Pause und Restmenge', () => {
  const day = (points: number) => ({ points, dailyGoal: 100 });
  const run = () => new WorkoutRun(WORKOUTS[0]!, planSteps(WORKOUTS[0]!, noCounts(), true));
  it('nennt im freien Training den Rest bis zum Tagesziel in der laufenden Übung', () => {
    expect(remainingText(day(26), 'squat', null, null, 0)).toEqual({ title: 'Noch 37 Kniebeugen', text: 'Bis zum Tagesziel' });
    expect(remainingText(day(99.5), 'plank', null, null, 0).title).toBe('Noch 1 Sekunde Plank');
    expect(remainingText(day(100), 'squat', null, null, 0).title).toBe('Tagesziel geschafft!');
  });
  it('nennt im geführten Training Übung oder Pause', () => {
    const w = run();
    const { exercise, amount } = w.step!;
    w.add(exercise, 3, 0);
    expect(remainingText(day(0), 'squat', w, null, 0).title).toBe(`Noch ${amount - 3} Hampelmänner`);
    w.add(exercise, amount - 3, 1000);
    expect(remainingText(day(0), 'squat', w, null, 1000 + 8_000).title).toBe('Noch 12 Sekunden Pause');
  });
  it('nennt auf einer Fahrt den Weg bis ans Ziel', () => {
    const ride = new RideRun('tractor', 'squat', 12);
    ride.add('squat', 3, 0);
    expect(remainingText(day(0), 'plank', null, ride, 0)).toEqual({ title: 'Noch 9 Kniebeugen', text: 'Bis ans Ziel' });
    ride.add('squat', 9, 0);
    expect(remainingText(day(0), 'squat', null, ride, 0).title).toBe('Am Ziel!');
  });
  it('die Uhr zwischen zwei Übungen bleibt in der Pause stehen', () => {
    const w = run();
    w.add(w.step!.exercise, w.step!.amount, 0);
    w.delay(60_000);
    expect(w.tick(20_001)).toBe(false);
    expect(w.tick(80_001)).toBe(true);
  });
  it('eine Unterbrechung behält, was schon gezählt ist', () => {
    const tracker = new ExerciseTracker();
    tracker.counts.squat = 7;
    tracker.interrupt();
    expect(tracker.counts.squat).toBe(7);
  });
});
