// Erinnerungen, vom Service Worker eingebunden. Chrome weckt ihn ab und zu, er liest nur den Plan,
// den das Spiel auf dem Gerät abgelegt hat (src/reminders). Nichts davon geht ins Netz.
(() => {
  const CACHE = 'repfactory-erinnerung';
  const TAG = 'training';
  const url = (name) => new URL(name, self.registration.scope).href;
  const read = async (name) => {
    const entry = await (await caches.open(CACHE)).match(url(name));
    return entry ? entry.json() : null;
  };
  const write = async (name, value) => (await caches.open(CACHE)).put(url(name), new Response(JSON.stringify(value)));
  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

  async function remind(now) {
    const plan = await read('erinnerung-plan.json');
    if (!plan) return;
    const status = (await read('erinnerung-status.json')) ?? { shown: null };
    status.wokenAt = now.getTime();
    await write('erinnerung-status.json', status);

    const today = dayKey(now);
    const entry = plan.entries.find((e) => e.day === today);
    if (!entry || now.getHours() < plan.from || now.getHours() >= plan.to) return;
    if (status.shown && daysBetween(status.shown, today) < entry.gap) return;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some((w) => w.visibilityState === 'visible')) return;
    await self.registration.showNotification(entry.title, { body: entry.text, tag: TAG, icon: url('icon-192.png'), lang: 'de' });
    await write('erinnerung-status.json', { ...status, shown: today });
  }

  self.addEventListener('periodicsync', (event) => {
    if (event.tag === TAG) event.waitUntil(remind(new Date()));
  });
  self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil((async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      await (open ? open.focus() : self.clients.openWindow(self.registration.scope));
    })());
  });
})();
