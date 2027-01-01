// Legt WASM und Modelle unter public/ ab, damit die App nichts von Dritten nachlädt.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const MODELS = {
  'pose_landmarker_full.task': {
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
    sha256: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1',
  },
  'pose_landmarker_lite.task': {
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    sha256: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a',
  },
};
const hash = (data) => createHash('sha256').update(data).digest('hex');

await mkdir(`${root}/public/mediapipe`, { recursive: true });
await mkdir(`${root}/public/models`, { recursive: true });

for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await copyFile(`${root}/node_modules/@mediapipe/tasks-vision/wasm/${file}`, `${root}/public/mediapipe/${file}`);
}

for (const [name, { url, sha256 }] of Object.entries(MODELS)) {
  const target = `${root}/public/models/${name}`;
  const existing = await readFile(target).catch(() => null);
  if (existing && hash(existing) === sha256) continue;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (hash(data) !== sha256) throw new Error(`${name}: Prüfsumme stimmt nicht (${hash(data)})`);
  await writeFile(target, data);
  console.log(`${name} geladen (${(data.length / 1e6).toFixed(1)} MB)`);
}
