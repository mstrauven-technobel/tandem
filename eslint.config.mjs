// @ts-check
import eslint from '@eslint/js';
import angular from 'angular-eslint';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '**/.angular/',
      '**/coverage/',
      '**/generated/',
      'docs/',
      '.claude/',
    ],
  },
  eslint.configs.recommended,
  // Type-aware rules catch unhandled promises, common in NestJS and LLM calls.
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  // The Angular front: its TypeScript rules, and its templates (inline ones included).
  {
    files: ['apps/web/**/*.ts'],
    extends: [angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
    },
  },
  {
    files: ['apps/web/**/*.html'],
    // A template is not TypeScript: the type-aware rules above cannot run on it.
    extends: [
      tseslint.configs.disableTypeChecked,
      angular.configs.templateRecommended,
      angular.configs.templateAccessibility,
    ],
  },
  // Last: turns off the rules that Prettier already handles.
  prettier,
);
