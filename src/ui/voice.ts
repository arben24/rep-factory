const KEY = 'repfactory-ansagen';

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
    const synth = window.speechSynthesis;
    if (!synth || !this.enabled) return;
    const german = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('de') && v.localService);
    if (!german) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = german;
    utterance.lang = german.lang;
    synth.cancel();
    synth.speak(utterance);
  },
};
// Chrome lädt die Stimmenliste erst nach dem ersten Abruf.
window.speechSynthesis?.getVoices();
