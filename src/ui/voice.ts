const KEY = 'repfactory-ansagen';

const germanVoice = (): SpeechSynthesisVoice | undefined =>
  window.speechSynthesis?.getVoices().find((v) => v.lang.toLowerCase().startsWith('de') && v.localService);

/** Gesprochene Ansagen, weil man bei vielen Übungen nicht hinsieht. Nutzt nur Stimmen auf dem Gerät. */
export const voice = {
  get enabled(): boolean {
    return localStorage.getItem(KEY) !== 'aus';
  },
  set enabled(on: boolean) {
    localStorage.setItem(KEY, on ? 'an' : 'aus');
    if (!on) window.speechSynthesis?.cancel();
  },
  say(text: string): void {
    if (this.enabled) this.narrate(text);
  },
  /** Gibt es auf diesem Gerät eine deutsche Stimme? */
  get available(): boolean {
    return germanVoice() !== undefined;
  },
  get speaking(): boolean {
    return window.speechSynthesis?.speaking ?? false;
  },
  /** Auch kurz bevor die Stimme zu hören ist. */
  get busy(): boolean {
    return this.speaking || (window.speechSynthesis?.pending ?? false);
  },
  stop(): void {
    window.speechSynthesis?.cancel();
  },
  pause(): void {
    window.speechSynthesis?.pause();
  },
  resume(): void {
    window.speechSynthesis?.resume();
  },
  /** Liest vor, auch wenn die Ansagen im Training ausgeschaltet sind. */
  narrate(text: string): void {
    const synth = window.speechSynthesis;
    const german = germanVoice();
    if (!synth || !german) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = german;
    utterance.lang = german.lang;
    synth.cancel();
    synth.resume();
    synth.speak(utterance);
  },
};
// Chrome lädt die Stimmenliste erst nach dem ersten Abruf.
window.speechSynthesis?.getVoices();
