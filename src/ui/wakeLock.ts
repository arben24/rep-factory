/** Hält den Bildschirm an. Der Browser gibt die Sperre beim Verlassen der Seite frei, daher neu anfordern. */
export function keepScreenAwake(): void {
  if (!('wakeLock' in navigator)) return;
  const request = async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      await navigator.wakeLock.request('screen');
    } catch (error) {
      console.warn('Wake Lock nicht möglich', error);
    }
  };
  document.addEventListener('visibilitychange', request);
  void request();
}
