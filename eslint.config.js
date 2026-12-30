import js from '@eslint/js'
import security from 'eslint-plugin-security'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'dist-local', 'dist-site', 'dist-android', 'dist-demonstracao', 'android/build']),
  {
    files: ['servidor/src/**/*.js', 'src/sw.js', 'scripts/*.mjs'],
    extends: [js.configs.recommended, security.configs.recommended],
    languageOptions: { globals: globals.worker },
    rules: {
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['src/sw.js'],
    languageOptions: { globals: { __ARQUIVOS__: 'readonly' } },
  },
  {
    files: ['scripts/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'react-refresh/only-export-components': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
])
