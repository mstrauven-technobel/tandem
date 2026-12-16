// `npm run models:download -w packages/embeddings`: the only place that downloads the model.
// Run once (network needed); everything else works offline from `models/`. Run again, it skips the
// files already there and verified: the demo's init service calls it on every start (ADR-0018).
//
// The files are fetched at the pinned commit (an immutable URL), not through Transformers.js:
// its offline mode does not find a model cached under a pinned revision (version 4.3.2).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MODEL_FILES, MODEL_ID, MODEL_REVISION, MODELS_DIR } from './model.js';

const modelDir = join(MODELS_DIR, MODEL_ID);

function sha256Of(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

for (const { path, sha256 } of MODEL_FILES) {
  const target = join(modelDir, path);
  // Checked, not only found: a file changed or damaged since is downloaded again.
  if (existsSync(target) && sha256Of(readFileSync(target)) === sha256) {
    console.log(`${path} already downloaded and verified`);
    continue;
  }

  const url = `https://huggingface.co/${MODEL_ID}/resolve/${MODEL_REVISION}/${path}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Download failed (${response.status}): ${url}`);
  }
  const content = Buffer.from(await response.arrayBuffer());

  // HTTPS alone does not prove the content: a TLS-intercepting proxy or a compromised CDN could
  // serve another model, which would silently skew every search. A truncated download fails too.
  const actual = sha256Of(content);
  if (actual !== sha256) {
    throw new Error(`Unexpected SHA-256 for ${path}: ${actual} (expected ${sha256})`);
  }

  // Written under a temporary name, then renamed: an interrupted run never leaves a partial file
  // under the name Transformers.js reads.
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(`${target}.part`, content);
  renameSync(`${target}.part`, target);
  console.log(`${path} downloaded and verified`);
}
console.log(`${MODEL_ID} (revision ${MODEL_REVISION}) is in ${modelDir}`);
