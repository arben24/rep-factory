// Legt WASM und Modelle unter public/ ab, damit die App nichts von Dritten nachlädt.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { voskCore } from './vosk-core.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const MODELS = {
  'models/pose_landmarker_full.task': {
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
    sha256: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1',
  },
  'models/pose_landmarker_lite.task': {
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    sha256: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
  },
  // Deutsches Sprachmodell, Apache 2.0. Lädt auf dem Handy erst, wenn jemand die Sprachsteuerung einschaltet.
  'vosk/modell-de-0.15.zip': {
    url: 'https://alphacephei.com/vosk/models/vosk-model-small-de-0.15.zip',
    sha256: 'b7e53c90b1f0a38456f4cd62b366ecd58803cd97cd42b06438e2c131713d5e43',
  },
};
const hash = (data) => createHash('sha256').update(data).digest('hex');

await mkdir(`${root}/public/mediapipe`, { recursive: true });
await mkdir(`${root}/public/models`, { recursive: true });
await mkdir(`${root}/public/vosk`, { recursive: true });

for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await copyFile(`${root}/node_modules/@mediapipe/tasks-vision/wasm/${file}`, `${root}/public/mediapipe/${file}`);
}

const core = voskCore(await readFile(`${root}/node_modules/vosk-browser/dist/vosk.js`, 'utf8'));
const worker = await readFile(`${root}/scripts/vosk-worker.js`, 'utf8');
await writeFile(`${root}/public/vosk/worker.js`, `/* Enthält Vosk (vosk-browser 0.0.8), Apache License 2.0 */\n${core.code}\n${worker}`);
await writeFile(`${root}/public/vosk/vosk.wasm`, core.wasm);

for (const [name, { url, sha256 }] of Object.entries(MODELS)) {
  const target = `${root}/public/${name}`;
  const existing = await readFile(target).catch(() => null);
  if (existing && hash(existing) === sha256) continue;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (hash(data) !== sha256) throw new Error(`${name}: Prüfsumme stimmt nicht (${hash(data)})`);
  await writeFile(target, data);
  console.log(`${name} geladen (${(data.length / 1e6).toFixed(1)} MB)`);
}
