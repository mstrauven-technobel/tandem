// Turns texts into vectors on this machine: no course material leaves it to be indexed.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import { MODEL_DTYPE, MODEL_FILES, MODEL_ID, MODELS_DIR } from './model.js';

export interface LocalEmbedder {
  /** Texts to index (course material sections, teaching method cards). */
  embedPassages(texts: readonly string[]): Promise<number[][]>;
  /** A question to search with. */
  embedQuery(text: string): Promise<number[]>;
  /**
   * Tokens of the text exactly as `embedPassages` would read it (prefix and special tokens
   * included). Above `MAX_TOKENS`, the model would silently truncate it.
   */
  countPassageTokens(text: string): number;
}

/** The model reads at most 512 tokens (`model_max_length` in tokenizer_config.json). */
export const MAX_TOKENS = 512;

/**
 * Passages the model reads at once. The memory of one call grows with the number of texts times
 * their length: an imported PDF can give thousands of chunks, so they go 32 by 32. A setting, not
 * a rule: big enough to keep the model busy, small enough to stay a few tens of MB.
 */
export const EMBEDDING_BATCH_SIZE = 32;

/**
 * Loads the model once (a few seconds): create one embedder at startup and reuse it.
 *
 * Never downloads anything: the model must already be in `modelsDir`
 * (`npm run models:download -w packages/embeddings`). At run time and in tests, a missing model is
 * an error, not a silent network call.
 *
 * Configures Transformers.js globally (its `env` object): one models folder per process.
 */
export async function createLocalEmbedder(modelsDir = MODELS_DIR): Promise<LocalEmbedder> {
  // Only "run the download" when a file is actually missing; any other failure (native ONNX
  // binary, corrupted file) gets a neutral message, so the dev does not download again for nothing.
  const missing = MODEL_FILES.filter(({ path }) => !existsSync(join(modelsDir, MODEL_ID, path)));
  if (missing.length > 0) {
    throw new Error(
      `The embedding model is not in ${modelsDir}: run npm run models:download -w packages/embeddings`,
    );
  }

  // Local folder only (`modelsDir/Xenova/multilingual-e5-small/`), never the Hugging Face Hub.
  env.localModelPath = modelsDir;
  env.allowLocalModels = true;
  env.allowRemoteModels = false;

  let extractor: FeatureExtractionPipeline;
  try {
    extractor = await pipeline('feature-extraction', MODEL_ID, { dtype: MODEL_DTYPE });
  } catch (error) {
    throw new Error(`Could not load the embedding model from ${modelsDir}`, { cause: error });
  }

  // e5 models expect a prefix on every text ("passage: " or "query: "), then mean pooling and
  // normalization (model card). Normalized vectors: cosine similarity is then a plain dot product.
  const embed = async (texts: string[]): Promise<number[][]> => {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
      const batch = texts.slice(start, start + EMBEDDING_BATCH_SIZE);
      const output = await extractor(batch, { pooling: 'mean', normalize: true });
      vectors.push(...(output.tolist() as number[][]));
    }
    return vectors;
  };

  return {
    embedPassages: (texts) => embed(texts.map((text) => `passage: ${text}`)),
    // The pipeline's own tokenizer: the count is the one the model will see.
    countPassageTokens: (text) => extractor.tokenizer.encode(`passage: ${text}`).length,
    embedQuery: async (text) => {
      const [vector] = await embed([`query: ${text}`]);
      if (!vector) throw new Error('The model returned no vector');
      return vector;
    },
  };
}
