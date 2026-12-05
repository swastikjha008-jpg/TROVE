import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/generated/**', '**/node_modules/**', '**/out/**', '**/cache/**', 'apps/web/**', '**/*.cjs'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
