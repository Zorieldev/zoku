// ESLint flat config (v9) para Zoku — JS puro + React 19 + CSS Modules.
// División del trabajo: ESLint detecta problemas de código (variables sin
// usar, hooks, accesibilidad); Prettier (ver .prettierrc) se ocupa del
// formato. eslint-config-prettier al final apaga las reglas de estilo que
// pisan al formateador.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';

export default [
  {
    ignores: ['node_modules/', 'dist/', 'src-tauri/target/', 'src-tauri/gen/', 'TEST/'],
  },

  // Configs de herramientas en la raíz (vite/vitest): corren en Node.
  {
    files: ['vite.config.js', 'vitest.config.js', 'eslint.config.js'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },

  // Código de la app y reglas base (las globales de Vitest se habilitan abajo
  // para los archivos de test).
  {
    files: ['src/**/*.{js,jsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: { ...globals.browser },
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...js.configs.recommended.rules,
      ...react.configs.flat.recommended.rules,
      // react-hooks: SOLO las reglas clásicas (rules-of-hooks + exhaustive-deps).
      // flat.recommended de la v7 incluye las reglas del React Compiler
      // (purity, set-state-in-effect, preserve-manual-memoization...) que
      // marcan patrones intencionales de este codebase (reloj nowMs con
      // setNowMs en efecto, resets en efectos de sincronización, memos
      // manuales sobre datos derivados del store).
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      ...jsxA11y.flatConfigs.recommended.rules,

      // React 19: el transform JSX automático no requiere importar React.
      'react/react-in-jsx-scope': 'off',
      // Proyecto JS puro, sin PropTypes.
      'react/prop-types': 'off',
      // Los componentes importados cuentan como usados gracias a
      // react/jsx-uses-vars (incluida en flat.recommended, requiere el
      // plugin `react` registrado arriba).
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // Prohíbe estilos inline en JSX (.agents/rules/no-inline-styles.md).
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXAttribute[name.name="style"]',
          message:
            'Estilo inline prohibido en JSX: mueve el estilo al archivo .css o .module.css correspondiente.',
        },
      ],
    },
  },

  // Tests (vitest corre con globals: true, ver vitest.config.js): los
  // describe/it/expect/vi/afterEach son globales, no imports.
  {
    files: ['src/**/*.test.{js,jsx}', 'src/**/__tests__/**/*.{js,jsx}'],
    languageOptions: {
      globals: { ...globals.vitest },
    },
  },

  prettier,
];
