import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { dayKey } from '../src/game/calendar';
import { passDays } from '../src/game/care';
import { openBlocks } from '../src/game/city';
import { addRep } from '../src/game/game';
import { newGame, noCounts } from '../src/game/state';
import type { GameState } from '../src/game/state';
import { reminderPlan } from '../src/reminders/plan';
import type { ReminderPlan } from '../src/reminders/plan';

const DAY = 86_400_000;
const MONDAY = new Date(2027, 0, 4, 18).getTime();
const day = (offset: number) => dayKey(MONDAY, offset);
const town = (houses: number): GameState => {
  const s = { ...newGame(), projectsDone: 6 };
  const lots = openBlocks(6).flatMap((b) => [0, 1, 2, 3].map((i) => b * 4 + i));
  for (const lot of lots.slice(0, houses)) s.city[lot] = { type: 'house', level: 1 };
  passDays(s, MONDAY);
  return s;
};
const reachGoal = (s: GameState, t: number) => { for (let i = 0; i < 50; i++) addRep(s, 'squat', t); };
const titles = (plan: ReminderPlan) => Object.fromEntries(plan.entries.map((e) => [e.day, e.title]));

describe('Plan der Erinnerungen', () => {
  it('lässt Trainingstag und Ruhetag frei', () => {
    const s = town(0);
    reachGoal(s, MONDAY);
    const plan = reminderPlan(s, MONDAY);
    expect(plan.entries[0]).toMatchObject({ day: day(2), title: 'Zeit für ein Training?', text: 'Noch 2 Tagesziele bis zum Stern dieser Woche.' });
  });
  it('nach dem Wochenziel ist bis Montag Ruhe', () => {
    const s = town(8);
    for (const d of [0, 2, 4]) s.days[day(d)] = { ...noCounts(), squat: 60 };
    expect(reminderPlan(s, MONDAY + 4 * DAY).entries[0]!.day).toBe(day(7));
    delete s.days[day(4)];
    s.care.power = s.care.food = 1e6;
    s.care.damages = [];
    expect(titles(reminderPlan({ ...s, city: {} }, MONDAY + 4 * DAY))[day(4)]).toBe('Noch ein Tagesziel bis zum Wochenziel');
  });
  it('warnt, bevor Strom und Nahrung ausgehen, und verändert den Spielstand nicht', () => {
    const s = town(8);
    const before = JSON.stringify(s);
    const plan = titles(reminderPlan(s, MONDAY));
    expect(JSON.stringify(s)).toBe(before);
    expect(plan[day(2)]).toBe('Der Strom reicht nur noch bis morgen');
    expect(plan[day(3)]).toBe('Deine Stadt sitzt im Dunkeln');
    s.care.power = 1e6;
    expect(titles(reminderPlan(s, MONDAY))[day(6)]).toBe('Die Nahrung reicht nur noch bis morgen');
    expect(titles(reminderPlan(s, MONDAY))[day(7)]).toBe('Deine Bewohner haben Hunger');
  });
  it('endet nach zwei Wochen und wird vorher seltener', () => {
    const { entries } = reminderPlan(town(8), MONDAY);
    expect(entries).toHaveLength(CONFIG.reminders.days);
    expect(entries.map((e) => e.gap)).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 4]);
  });
});

/** Führt den echten Service Worker mit nachgebautem Browser aus. */
function worker(plan: ReminderPlan | null) {
  const files = new Map<string, string>();
  const scope = 'https://example.test/spiel/';
  const shown: Array<{ title: string; body: string }> = [];
  const windows: Array<{ url: string; visibilityState: string; focus: () => void }> = [];
  const opened: string[] = [];
  const handlers: Record<string, (event: object) => void> = {};
  let now = 0;
  if (plan) files.set(`${scope}erinnerung-plan.json`, JSON.stringify(plan));
  const self = {
    registration: { scope, showNotification: async (title: string, { body }: { body: string }) => void shown.push({ title, body }) },
    clients: { matchAll: async () => windows, openWindow: async (url: string) => void opened.push(url) },
    addEventListener: (type: string, handler: (event: object) => void) => { handlers[type] = handler; },
  };
  class Clock extends Date {
    constructor() { super(now); }
  }
  const caches = { open: async () => ({
    match: async (key: string) => (files.has(key) ? { json: async () => JSON.parse(files.get(key)!) as unknown } : undefined),
    put: async (key: string, value: { text: string }) => void files.set(key, value.text),
  }) };
  runInNewContext(readFileSync('public/reminder-sw.js', 'utf8'), { self, caches, URL, Date: Clock, Response: class { constructor(readonly text: string) {} } });
  const fire = async (type: string, event: object) => {
    let work: Promise<unknown> | undefined;
    handlers[type]!({ ...event, waitUntil: (p: Promise<unknown>) => { work = p; } });
    await work;
  };
  return {
    shown, windows, opened, files,
    wake: (t: number, tag = 'training') => { now = t; return fire('periodicsync', { tag }); },
    click: () => fire('notificationclick', { notification: { close: () => {} } }),
  };
}

describe('Hintergrunddienst', () => {
  const plan = reminderPlan(town(8), MONDAY);
  it('zeigt die Nachricht des Tages, aber nur einmal', async () => {
    const w = worker(plan);
    await w.wake(MONDAY + 3 * DAY);
    await w.wake(MONDAY + 3 * DAY + 3_600_000);
    expect(w.shown).toEqual([{ title: 'Deine Stadt sitzt im Dunkeln', body: 'Ein paar Übungen, und das Licht geht wieder an.' }]);
  });
  it('schweigt nachts und bei offenem Spiel, merkt sich aber das Wecken', async () => {
    const w = worker(plan);
    await w.wake(MONDAY + 9 * 3_600_000); // 3 Uhr
    await w.wake(MONDAY + 3 * 3_600_000); // 21 Uhr
    w.windows.push({ url: 'https://example.test/spiel/', visibilityState: 'visible', focus: () => {} });
    await w.wake(MONDAY);
    expect(w.shown).toEqual([]);
    expect([...w.files.values()].at(-1)).toContain(`"wokenAt":${MONDAY}`);
  });
  it('meldet sich bei langer Abwesenheit seltener und irgendwann gar nicht mehr', async () => {
    const w = worker(plan);
    const days: number[] = [];
    for (let d = 0; d < 30; d++) {
      const before = w.shown.length;
      await w.wake(MONDAY + d * DAY);
      if (w.shown.length > before) days.push(d);
    }
    expect(days).toEqual([0, 1, 2, 3, 5, 7, 11]);
  });
  it('tut ohne Plan oder mit fremder Kennung nichts', async () => {
    const w = worker(null);
    await w.wake(MONDAY);
    const v = worker(plan);
    await v.wake(MONDAY, 'anderes');
    expect([...w.shown, ...v.shown]).toEqual([]);
  });
  it('ein Tipp holt das offene Spiel nach vorn oder öffnet es', async () => {
    const w = worker(plan);
    await w.click();
    expect(w.opened).toEqual(['https://example.test/spiel/']);
    let focused = 0;
    w.windows.push({ url: 'https://example.test/spiel/#intro', visibilityState: 'hidden', focus: () => { focused += 1; } });
    await w.click();
    expect([focused, w.opened.length]).toEqual([1, 1]);
  });
});
