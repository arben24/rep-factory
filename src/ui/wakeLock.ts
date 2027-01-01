/**
 * Hält den Bildschirm an, bis die zurückgegebene Funktion aufgerufen wird.
 * Der Browser gibt die Sperre beim Verlassen der Seite frei, daher wird sie danach neu angefordert.
 */
export function keepScreenAwake(): () => void {
  if (!('wakeLock' in navigator)) return () => {};
  let active = true;
  let lock: WakeLockSentinel | null = null;
  const request = async () => {
    if (!active || document.visibilityState !== 'visible') return;
    try {
      const granted = await navigator.wakeLock.request('screen');
      if (active) lock = granted;
      else await granted.release();
    } catch (error) {
      console.warn('Wake Lock nicht möglich', error);
    }
  };
  document.addEventListener('visibilitychange', request);
  void request();
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', request);
    void lock?.release();
  };
}
