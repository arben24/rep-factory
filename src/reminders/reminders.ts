import { CONFIG } from '../config';
import type { GameState } from '../game/state';
import { reminderPlan } from './plan';

/** Gleiche Namen wie in public/reminder-sw.js. */
const CACHE = 'repfactory-erinnerung';
const TAG = 'training';
const PLAN = 'erinnerung-plan.json';
const STATUS = 'erinnerung-status.json';
const KEY = 'repfactory-erinnerungen';
const BLOCKED = 'Benachrichtigungen sind gesperrt. Erlaube sie in Android in den App-Infos von RepFactory.';

interface PeriodicSync {
  register(tag: string, options: { minInterval: number }): Promise<void>;
  unregister(tag: string): Promise<void>;
}
type Registration = ServiceWorkerRegistration & { periodicSync?: PeriodicSync };

const local = (path: string): string => new URL(path, document.baseURI).href;
const registration = async (): Promise<Registration | undefined> => navigator.serviceWorker?.getRegistration();
let lastPlan = '';

/** Erinnerungen ohne Server: Chrome weckt die installierte App ab und zu, sie schaut in den vorbereiteten Plan. */
export const reminders = {
  get enabled(): boolean {
    return localStorage.getItem(KEY) === 'an';
  },

  /** Muss aus einem Fingertipp heraus aufgerufen werden, sonst fragt Chrome nicht nach der Erlaubnis. */
  async enable(state: GameState): Promise<void> {
    if (!('Notification' in window) || !(await registration())) throw new Error('Dieser Browser kann keine Erinnerungen zeigen.');
    if ((await Notification.requestPermission()) !== 'granted') throw new Error(BLOCKED);
    const worker: Registration = await navigator.serviceWorker.ready;
    await schedule(worker);
    localStorage.setItem(KEY, 'an');
    lastPlan = '';
    await this.update(state);
    await worker.showNotification('Erinnerungen sind an', {
      body: 'So meldet sich deine Stadt, wenn sie dich braucht.', tag: TAG, icon: local('icon-192.png'), lang: 'de',
    });
  },

  async disable(): Promise<void> {
    localStorage.setItem(KEY, 'aus');
    await (await registration())?.periodicSync?.unregister(TAG);
    await caches.delete(CACHE);
  },

  /** Schreibt den Plan neu, wenn sich etwas geändert hat. */
  async update(state: GameState): Promise<void> {
    if (!this.enabled) return;
    const plan = JSON.stringify(reminderPlan(state, Date.now()));
    if (plan === lastPlan) return;
    lastPlan = plan;
    await (await caches.open(CACHE)).put(local(PLAN), new Response(plan));
  },

  /** Beim Öffnen der App: Erinnerung wegräumen und das Wecken neu anmelden, falls Chrome es vergessen hat. */
  async opened(): Promise<void> {
    if (!this.enabled) return;
    const worker = await registration();
    for (const old of (await worker?.getNotifications({ tag: TAG })) ?? []) old.close();
    if (worker?.active) await schedule(worker);
  },

  /** Ob es klappt, hängt von Chrome ab. Deshalb zeigen die Einstellungen, wann die App zuletzt geweckt wurde. */
  async status(): Promise<string> {
    if (Notification.permission !== 'granted') return BLOCKED;
    const entry = await caches.match(local(STATUS), { cacheName: CACHE });
    const { wokenAt } = entry ? ((await entry.json()) as { wokenAt?: number }) : {};
    return wokenAt === undefined
      ? 'Eingeschaltet. Chrome hat die App im Hintergrund noch nicht geweckt. Das kann ein paar Tage dauern.'
      : `Eingeschaltet. Zuletzt im Hintergrund geweckt: ${new Date(wokenAt).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} Uhr.`;
  },
};

async function schedule(worker: Registration): Promise<void> {
  try {
    if (!worker.periodicSync) throw new Error('periodicSync fehlt');
    await worker.periodicSync.register(TAG, { minInterval: CONFIG.reminders.minIntervalMs });
  } catch (error) {
    console.warn(error);
    throw new Error('Das geht nur in der installierten App. Öffne RepFactory über das Symbol auf dem Startbildschirm und versuche es dort noch einmal.');
  }
}
