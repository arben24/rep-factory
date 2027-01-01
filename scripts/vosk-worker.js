// Eigener Ablauf um den Vosk-Kern, wird von fetch-assets.mjs hinter den Kern gesetzt.
// Wortschatz, Programm und Ton kommen nur per Nachricht herein, der Worker lädt selbst nichts.
/* global LoadVosk */
let vosk = null;
let model = null;
let recognizer = null;
let buffer = 0;
let bufferLength = 0;
/** Kennung der Hörphase, damit die Seite Ergebnisse von vorher verwerfen kann. */
let phase = 0;

/** Entpackt ein Zip-Archiv. Liefert Name und Inhalt jeder Datei. */
async function* unzip(data) {
  const view = new DataView(data);
  let end = data.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Kein Zip-Archiv');
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(data, at + 46, nameLength));
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (name.endsWith('/')) continue;
    const raw = new Uint8Array(data, start, size);
    const content = method === 0 ? raw
      : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    yield { name, content };
  }
}

async function load({ wasm, archive }) {
  vosk = await LoadVosk({ wasmBinary: wasm });
  vosk.SetLogLevel(-1);
  const files = [];
  for await (const { name, content } of unzip(archive)) {
    const path = `/modell/${name.slice(name.indexOf('/') + 1)}`;
    vosk.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
    vosk.FS.writeFile(path, content);
    files.push(path);
  }
  model = new vosk.Model('/modell');
  // Das Modell liegt jetzt im Speicher des Kerns, die Dateien braucht niemand mehr.
  for (const path of files) vosk.FS.unlink(path);
}

/** Hört ab jetzt nur noch auf diese Wendungen. */
function listen({ phrases, sampleRate, id }) {
  phase = id;
  recognizer?.delete();
  recognizer = new vosk.Recognizer(model, sampleRate, JSON.stringify(phrases));
  recognizer.SetWords(true);
}

function hear({ samples }) {
  if (!recognizer) return;
  if (bufferLength !== samples.length) {
    if (buffer) vosk._free(buffer);
    buffer = vosk._malloc(samples.length * 4);
    bufferLength = samples.length;
  }
  // Der Kern erwartet den Wertebereich von 16-Bit-Ton.
  const target = vosk.HEAPF32.subarray(buffer / 4, buffer / 4 + samples.length);
  for (let i = 0; i < samples.length; i++) target[i] = samples[i] * 32768;
  const done = recognizer.AcceptWaveform(buffer, samples.length);
  const result = JSON.parse(done ? recognizer.Result() : recognizer.PartialResult());
  const text = (done ? result.text : result.partial) ?? '';
  if (!text) return;
  self.postMessage({ type: 'heard', phase, final: done, text, words: (result.result ?? []).map(({ word, conf }) => ({ word, conf })) });
}

self.addEventListener('message', async ({ data }) => {
  try {
    if (data.type === 'load') {
      await load(data);
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'listen') listen(data);
    else if (data.type === 'audio') hear(data);
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error?.message ?? error) });
  }
});
