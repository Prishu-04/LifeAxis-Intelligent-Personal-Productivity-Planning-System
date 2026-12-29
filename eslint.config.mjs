import { defineConfig, globalIgnores } from 'eslint/config';
import next from '@next/eslint-plugin-next';
import typescript from 'typescript-eslint';

export default defineConfig([
  ...typescript.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { '@next/next': next },
    rules: { ...next.configs.recommended.rules, ...next.configs['core-web-vitals'].rules },
  },
  globalIgnores(['.next/**', '.github/modernize/.runtime/**', 'next-env.d.ts', 'test-results/**', 'playwright-report/**', 'coverage/**']),
  { rules: { '@typescript-eslint/no-explicit-any': 'error' } },
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react', 'react/*', 'next', 'next/*', 'dexie', '@supabase/*', '@/lib/*'] }],
    },
  },
]);
