import tsParser from '@typescript-eslint/parser';
import tailwind from 'eslint-plugin-better-tailwindcss';
import perfectionist from 'eslint-plugin-perfectionist';
import solid from 'eslint-plugin-solid/configs/v2-strict';
import sonarjs from 'eslint-plugin-sonarjs';

// Oxlint (.oxlintrc.json) and Oxfmt (.oxfmtrc.json) own everything they can express natively.
// ESLint keeps only what needs JS plugins, which are slower in oxlint than ESLint with its cache:
// sonarjs, solid, perfectionist/sort-exports, better-tailwindcss,
// padding-line-between-statements and no-restricted-syntax. Unlisted dependencies are caught by knip.

// model/ is plain code: Tauri calls go to api/ (the same text lives in .oxlintrc.json).
const tauriInModelMessage =
  'model/ is plain code: call Tauri from api/ (or from the component or primitive that needs it).';

// shared/format takes the language as an argument, so that what is on the screen follows it.
const localeFormattingMessage =
  'Format dates, numbers and durations through @/shared/format, passing locale() from useTranslation.';

const localeFormattingSyntax = [
  {
    selector: "MemberExpression[object.name='Intl']",
    message: localeFormattingMessage,
  },
  {
    selector: 'MemberExpression[property.name=/^toLocale(Date|Time)?String$/]',
    message: localeFormattingMessage,
  },
];

const cnConditionSyntax = {
  selector:
    "CallExpression[callee.name='cn'] > :matches(LogicalExpression, ConditionalExpression)",
  message:
    "Write a condition in cn() as an object, { 'class': condition }, not with && or a ternary.",
};

// no-restricted-syntax is replaced, not merged, by a later block: each block takes all of these.
const restrictedSyntax = [...localeFormattingSyntax, cnConditionSyntax];

/** @type {import('eslint').Linter.Config[]} */
export default [
  { files: ['**/*.{js,jsx,ts,tsx}'] },
  {
    ignores: [
      '*.cjs',
      'eslint.config.js',
      'dist',
      'storybook-static',
      'src/platform/bindings/**/*',
    ],
  },
  {
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    plugins: { perfectionist },
    rules: { 'perfectionist/sort-exports': ['error'] },
  },
  sonarjs.configs.recommended,
  {
    rules: {
      'sonarjs/aws-restricted-ip-admin-access': 'off',
      'sonarjs/no-unused-vars': 'off',
      'sonarjs/todo-tag': 'off',
      'sonarjs/no-skipped-tests': 'off',
      'sonarjs/no-redundant-optional': 'off',
    },
  },
  tailwind.configs['stylistic-warn'],
  {
    settings: {
      'better-tailwindcss': {
        // app.css without what makes the first lint slow
        entryPoint: './eslint.tailwind.css',
        detectComponentClasses: true,
      },
    },
    rules: {
      'better-tailwindcss/enforce-consistent-class-order': 'off',
      'better-tailwindcss/enforce-consistent-line-wrapping': 'off',
    },
  },
  solid,
  {
    rules: {
      'padding-line-between-statements': [
        'error',
        // Empty line before and after multiline blocks (if, switch, for)
        { blankLine: 'always', prev: '*', next: 'multiline-block-like' },
        { blankLine: 'always', prev: 'multiline-block-like', next: '*' },
      ],
    },
  },
  {
    // Here and not in .oxlintrc.json: oxlint replaces no-restricted-imports per override block
    // instead of merging it, so this rule would have to be repeated in each of them.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/query/**', 'src/shared/format/**', '**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['dayjs', 'dayjs/*'], message: localeFormattingMessage },
          ],
          paths: [
            {
              name: '@tanstack/solid-query',
              importNames: [
                'useQuery',
                'useQueries',
                'useInfiniteQuery',
                'QueryObserver',
                'QueriesObserver',
                'InfiniteQueryObserver',
              ],
              message:
                'Read queries through @/shared/query, where the doc comments say when a read suspends or throws: useQuery under a QueryBoundary, useAnsweredQuery for a status with no boundary of its own. A new kind of query gets its hook there first.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/format/**', '**/__tests__/**'],
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntax],
    },
  },
  {
    // Oxlint's no-restricted-imports sees only static imports and import('literal');
    // the template-literal form of a dynamic import is checked here.
    files: ['src/features/*/model/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        // This block replaces the one above for model/ files, so its selectors come along.
        ...restrictedSyntax,
        {
          selector:
            'ImportExpression[source.quasis.0.value.raw=/^@tauri-apps/]',
          message: tauriInModelMessage,
        },
      ],
    },
  },
];
