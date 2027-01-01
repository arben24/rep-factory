import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { ANSWER_PHRASES, LISTEN_PHRASES, VoiceCommands } from '../src/speech/commands';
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
  it('die Erkennung kennt Befehl und Antworten', () => {
    for (const list of [LISTEN_PHRASES, ANSWER_PHRASES]) expect(list).toEqual(expect.arrayContaining(['training beenden', 'ja', 'nein', '[unk]']));
  });
  it('der ausgelieferte Kern braucht kein eval', () => {
    const { code, wasm } = voskCore(readFileSync('node_modules/vosk-browser/dist/vosk.js', 'utf8'));
    expect(code).not.toMatch(/new Function|\beval\(/);
    expect([...wasm.subarray(0, 4)]).toEqual([0, 97, 115, 109]);
  });
});
