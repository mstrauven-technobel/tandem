import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalEmbedder, MAX_TOKENS } from '@tandem/embeddings';
import { teachingMethodText, textToEmbed } from '@tandem/vector-store';
import { afterAll, describe, expect, it } from 'vitest';
import { toIndexedSections } from './index-course-material.js';
import {
  COURSE_MATERIALS_DIR,
  loadCourseMaterials,
  loadTeachingMethods,
  TEACHING_METHODS_FILE,
} from './load-data.js';

const tempDir = mkdtempSync(join(tmpdir(), 'tandem-materials-'));

afterAll(() => rmSync(tempDir, { recursive: true, force: true }));

describe('data/', () => {
  it('validates every hand-written material and teaching method', () => {
    expect(loadCourseMaterials(COURSE_MATERIALS_DIR).map((material) => material.id)).toEqual([
      'dev-angular-components',
      'dev-angular-di',
      'dev-angular-directives',
      'dev-angular-forms',
      'dev-angular-http',
      'dev-angular-routing',
      'dev-angular-signals',
      'dev-angular-ssr',
      'dev-angular-templates',
      'dev-angular-testing',
      'dev-loops',
      'net-vlan',
    ]);
    expect(loadTeachingMethods(TEACHING_METHODS_FILE)).toHaveLength(5);
  });

  it('keeps every text of data/ within the model limit (real tokenizer)', async () => {
    const embedder = await createLocalEmbedder();
    const materials = loadCourseMaterials(COURSE_MATERIALS_DIR);
    const texts = [
      ...materials.flatMap(toIndexedSections).map(textToEmbed),
      // The solution is not embedded but goes to the LLM: checked against the same limit.
      ...materials
        .flatMap((material) => material.sections)
        .flatMap((section) => (section.kind === 'EXERCISE' ? [section.solution] : [])),
      ...loadTeachingMethods(TEACHING_METHODS_FILE).map(teachingMethodText),
    ];

    for (const text of texts) {
      expect(embedder.countPassageTokens(text)).toBeLessThanOrEqual(MAX_TOKENS);
    }
  }, 60_000);

  it('names the invalid file in the error', () => {
    const dir = mkdtempSync(join(tempDir, 'invalid-'));
    cpSync(COURSE_MATERIALS_DIR, dir, { recursive: true });
    writeFileSync(join(dir, 'dev-loops.json'), JSON.stringify({ id: 'dev-loops' }));

    expect(() => loadCourseMaterials(dir)).toThrow(/dev-loops\.json is invalid/);
  });
});
