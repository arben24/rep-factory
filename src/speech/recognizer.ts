import { CONFIG } from '../config';
import type { Heard } from './commands';

const S = CONFIG.speech;
const MODEL = 'vosk/modell-de-0.15.zip';
const CACHE = 'repfactory-sprache';
/** Adresse neben der Seite, auch in einem Unterordner. */
const local = (path: string): string => new URL(path, document.baseURI).href;

export const modelInstalled = async (): Promise<boolean> => (await caches.match(local(MODEL), { cacheName: CACHE })) !== undefined;

/** Lädt das Sprachmodell einmalig auf das Gerät. */
export async function installModel(progress: (share: number) => void): Promise<void> {
  if (await modelInstalled()) return;
  const response = await fetch(local(MODEL));
  if (!response.ok || !response.body) throw new Error('Das Sprachmodell konnte nicht geladen werden. Prüfe die Internetverbindung.');
  const total = Number(response.headers.get('Content-Length')) || S.modelBytes;
  let loaded = 0;
  const counted = response.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, controller) {
      loaded += chunk.length;
      progress(Math.min(1, loaded / total));
      controller.enqueue(chunk);
    },
  }));
  const cache = await caches.open(CACHE);
  // Bricht das Laden ab, legt der Browser nichts ab. Halbe Modelle gibt es also nicht.
  await cache.put(local(MODEL), new Response(counted, { headers: { 'Content-Type': 'application/zip' } }));
}

export async function openMicrophone(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      // Mit Filtern schaltet Android in den Telefonmodus: Musik klingt dumpf, Bluetooth-Boxen wechseln das Profil.
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    throw new Error(name === 'NotAllowedError'
      ? 'Mikrofon nicht erlaubt. Tippe in Chrome links neben der Adresse auf das Symbol und erlaube das Mikrofon.'
      : 'Das Mikrofon konnte nicht geöffnet werden.');
  }
}

/** Spracherkennung auf dem Gerät. Der Ton geht vom Mikrofon in einen Worker, der keinen Netzzugriff hat. */
export class Recognizer {
  private phase = 0;
  private constructor(private readonly worker: Worker, private readonly context: AudioContext, private readonly stream: MediaStream) {}

  /** muted wird bei jedem Tonstück gefragt, bei true wird es verworfen. */
  static async start(onHeard: (heard: Heard) => void, muted: () => boolean): Promise<Recognizer> {
    const model = await caches.match(local(MODEL), { cacheName: CACHE });
    if (!model) throw new Error('Das Sprachmodell fehlt. Schalte die Sprachsteuerung in den Einstellungen neu ein.');
    const stream = await openMicrophone();
    let worker: Worker | null = null;
    let context: AudioContext | null = null;
    try {
      const [code, wasm, archive] = await Promise.all([
        fetch(local('vosk/worker.js')).then((r) => r.blob()), fetch(local('vosk/vosk.wasm')).then((r) => r.arrayBuffer()), model.arrayBuffer(),
      ]);
      // Als Blob erbt der Worker die Content-Security-Policy der Seite und kann nichts nach außen senden.
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const created = (worker = new Worker(url));
      await new Promise<void>((resolve, reject) => {
        created.onmessage = ({ data }) => (data.type === 'ready' ? resolve() : reject(new Error(data.message)));
        created.onerror = (event) => reject(new Error(event.message));
        created.postMessage({ type: 'load', wasm, archive }, [wasm, archive]);
      });
      URL.revokeObjectURL(url);
      context = new AudioContext({ sampleRate: S.sampleRate });
      await context.audioWorklet.addModule(local('mic-worklet.js'));
      const node = new AudioWorkletNode(context, 'microphone', { numberOfOutputs: 0, processorOptions: { size: S.chunkSamples } });
      node.port.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
        if (!muted()) created.postMessage({ type: 'audio', samples: data }, [data.buffer]);
      };
      context.createMediaStreamSource(stream).connect(node);
      await context.resume();
      const recognizer = new Recognizer(created, context, stream);
      created.onmessage = ({ data }) => {
        if (data.type === 'error') console.error(data.message);
        // Was noch aus der vorigen Hörphase unterwegs war, zählt nicht mehr.
        else if (data.phase === recognizer.phase) onHeard(data);
      };
      return recognizer;
    } catch (error) {
      worker?.terminate();
      void context?.close();
      for (const track of stream.getTracks()) track.stop();
      throw error;
    }
  }

  /** Hört ab jetzt auf diese Wendungen und vergisst halb Gehörtes. */
  listen(phrases: readonly string[]): void {
    this.worker.postMessage({ type: 'listen', phrases, sampleRate: S.sampleRate, id: ++this.phase });
  }

  stop(): void {
    for (const track of this.stream.getTracks()) track.stop();
    void this.context.close();
    this.worker.terminate();
  }
}
