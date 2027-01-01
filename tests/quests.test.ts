import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { bricks, build, demolish, extend, giftsLeft, openBlocks } from '../src/game/city';
import { addRep, snapshot } from '../src/game/game';
import { QUEST_SLOTS, questBricks, refreshQuests, swapQuest } from '../src/game/quests';
import { parseSave, serialize } from '../src/game/save';
import { newGame } from '../src/game/state';
import type { GameState, Quest } from '../src/game/state';

const DAY = 24 * 3_600_000;
const MONDAY = new Date(2027, 0, 4, 18).getTime();
const quest = (q: Partial<Quest>): Quest => ({ serial: 0, exercise: 'squat', kind: 'total', goal: 10, done: 0, gift: null, finishedOn: null, ...q });
const withQuests = (...quests: Quest[]): GameState => ({ ...newGame(), quests });

describe('Aufträge bekommen', () => {
  it('drei Stück mit verschiedenen Übungen, einer davon für ein Geschenk', () => {
    const s = newGame();
    expect(refreshQuests(s, MONDAY)).toBe(true);
    expect(s.quests).toHaveLength(QUEST_SLOTS);
    expect(new Set(s.quests.map((q) => q.exercise)).size).toBe(3);
    expect(s.quests.map((q) => q.gift)).toEqual(['playground', null, null]);
    expect(refreshQuests(s, MONDAY)).toBe(false);
  });
  it('offene Aufträge laufen nie ab', () => {
    const s = newGame();
    refreshQuests(s, MONDAY);
    const before = structuredClone(s);
    expect(refreshQuests(s, MONDAY + 90 * DAY)).toBe(false);
    expect(s).toEqual(before);
  });
  it('nach einem erledigten kommt der nächste erst am Folgetag', () => {
    const s = withQuests(quest({ goal: 1, gift: 'playground' }), quest({ exercise: 'plank' }), quest({ exercise: 'pushup' }));
    addRep(s, 'squat', MONDAY);
    expect(refreshQuests(s, MONDAY + 3_600_000)).toBe(false);
    expect(refreshQuests(s, MONDAY + DAY)).toBe(true);
    expect(s.quests[0]).toMatchObject({ gift: 'fountain', done: 0, finishedOn: null });
    expect(new Set(s.quests.map((q) => q.exercise)).size).toBe(3);
  });
  it('der Umfang passt zum Rekord und bleibt begrenzt', () => {
    const goals = (record: number, gifts: number) => {
      const s = newGame();
      for (const id of ['squat', 'jumpingJack', 'kneePushup', 'plank'] as const) s.records[id] = record;
      s.gifts.playground = gifts;
      const seen: Quest[] = [];
      for (let i = 0; i < 40; i++) {
        s.quests = [];
        refreshQuests(s, MONDAY);
        seen.push(...s.quests);
      }
      return seen;
    };
    const { base, set, giftFactorMax } = CONFIG.game.quests;
    for (const q of [...goals(0, 0), ...goals(9999, 99)]) {
      const limit = q.kind === 'set' ? set[q.exercise][1] : base[q.exercise][1] * giftFactorMax;
      expect(q.goal).toBeGreaterThan(0);
      expect(q.goal).toBeLessThan(limit + 5); // aufgerundet auf volle Fünfer
    }
    expect(new Set(goals(0, 0).map((q) => q.kind)).size).toBe(3);
    expect(new Set(goals(0, 0).map((q) => q.exercise)).size).toBe(4);
  });
  it('tauschen bringt immer eine andere Übung', () => {
    const s = newGame();
    refreshQuests(s, MONDAY);
    for (let i = 0; i < 20; i++) {
      const slot = i % 3;
      const old = s.quests[slot]!;
      expect(swapQuest(s, slot)).toBe(true);
      expect(s.quests[slot]!.exercise).not.toBe(old.exercise);
      expect(s.quests[slot]!.gift).toBe(old.gift);
      expect(new Set(s.quests.map((q) => q.exercise)).size).toBe(3);
    }
    s.quests[0]!.finishedOn = '2027-01-04';
    expect(swapQuest(s, 0)).toBe(false);
  });
});

describe('Aufträge erledigen', () => {
  it('zählt insgesamt über mehrere Tage und gibt Bausteine dazu', () => {
    const s = withQuests(quest({ goal: 3 }));
    addRep(s, 'squat', MONDAY);
    addRep(s, 'jumpingJack', MONDAY); // andere Übung
    addRep(s, 'squat', MONDAY + 2 * DAY);
    expect(s.quests[0]!.done).toBe(2);
    const r = addRep(s, 'squat', MONDAY + 2 * DAY);
    expect(r.quests).toMatchObject([{ goal: 3, done: 3, finishedOn: '2027-01-06' }]);
    expect(r.bricks).toBe(1);
    expect(bricks(s)).toBe(1);
    expect(r.achievements.map((a) => a.id)).toContain('quest-1');
    expect(addRep(s, 'squat', MONDAY + 2 * DAY).quests).toEqual([]); // nur einmal
  });
  it('am Stück zählt nur die längste Serie', () => {
    const s = withQuests(quest({ kind: 'set', goal: 5 }));
    for (const set of [1, 2, 3, 4, 1, 2]) addRep(s, 'squat', MONDAY, 1, set);
    expect(s.quests[0]!.done).toBe(4);
    expect(addRep(s, 'squat', MONDAY, 1, 5).quests).toHaveLength(1);
    expect(s.questBricks).toBe(questBricks({ kind: 'set', gift: null }));
  });
  it('Volldampf zählt nur mit vollem Schwung', () => {
    const s = withQuests(quest({ kind: 'steam', goal: 2 }));
    addRep(s, 'squat', MONDAY, 1, 1, 0.5);
    expect(s.quests[0]!.done).toBe(0);
    addRep(s, 'squat', MONDAY, 1, 2, 0.9);
    expect(addRep(s, 'squat', MONDAY, 1, 3, 0.9).quests).toHaveLength(1);
  });
  it('Liegestütze auf den Knien zählen mit', () => {
    const s = withQuests(quest({ exercise: 'pushup', goal: 1 }));
    expect(addRep(s, 'kneePushup', MONDAY).quests).toHaveLength(1);
  });
});

describe('Geschenke', () => {
  const LOT = openBlocks(0)[0]! * 4;
  it('kosten keine Bausteine und lassen sich umstellen', () => {
    const s = withQuests(quest({ goal: 1, gift: 'playground' }));
    expect(build(s, LOT, 'playground')).toBe(false);
    addRep(s, 'squat', MONDAY);
    expect(bricks(s)).toBe(0);
    expect(build(s, LOT, 'playground')).toBe(true);
    expect(giftsLeft(s).playground).toBe(0);
    expect(build(s, LOT + 1, 'playground')).toBe(false); // nur eins erhalten
    s.questBricks = 9;
    expect(extend(s, LOT)).toBe(false);
    demolish(s, LOT);
    expect(bricks(s)).toBe(9);
    expect(build(s, LOT + 1, 'playground')).toBe(true);
  });
});

describe('Spielstand mit Aufträgen', () => {
  const played = () => {
    const s = newGame();
    refreshQuests(s, MONDAY);
    s.quests[0] = quest({ goal: 1, gift: 'playground' });
    addRep(s, 'squat', MONDAY);
    build(s, openBlocks(0)[0]! * 4, 'playground');
    return s;
  };
  it('bleibt beim Speichern erhalten', () => expect(parseSave(serialize(played()))).toEqual(played()));
  it('ein älterer Stand bekommt einfach neue Aufträge', () => {
    const { quests: _q, questSerial: _n, questsDone: _d, questBricks: _b, gifts: _g, ...old } = newGame();
    const s = parseSave(JSON.stringify({ app: 'RepFactory', ...old }));
    expect(s).toEqual(newGame());
    expect(refreshQuests(s, MONDAY)).toBe(true);
  });
  it.each([
    ['Ziel null', quest({ goal: 0 })],
    ['falsche Art', quest({ kind: 'x' as 'set' })],
    ['falsches Geschenk', quest({ gift: 'burg' as 'pool' })],
  ])('lehnt falsche Aufträge ab: %s', (_name, q) => expect(() => parseSave(serialize(withQuests(q)))).toThrow('Ungültiger Spielstand'));
  it('Ansehen ändert nichts', () => {
    const s = played();
    const before = structuredClone(s);
    snapshot(s, MONDAY + 5 * DAY);
    expect(s).toEqual(before);
  });
});
