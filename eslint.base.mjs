import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export function createBaseTsConfig(tsconfigRootDir) {
  return tseslint.config(
    {
      ignores: ['dist/**', '.next/**', 'node_modules/**'],
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      languageOptions: {
        parserOptions: {
          tsconfigRootDir,
        },
      },
      rules: {
        '@typescript-eslint/no-unused-vars': [
          'warn',
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
        ],
      },
    }
  );
}
