// @ts-check
import base, { plugin, TEST_FILES } from './oxlint.js'

// The shared rules plus what only makes sense in an application: TanStack Query and Router, imports
// through `@/`, and colours from the theme.

const RAW_PALETTE =
  '^(.*:)?(text|bg|border|ring|ring-offset|fill|stroke|from|to|via|divide|outline|decoration|shadow|accent|caret)-(zinc|gray|slate|neutral|stone|blue|green|red)-'
const RAW_BLACK_WHITE =
  '^(.*:)?(text|bg|border|ring|fill|stroke|from|to|via|divide|outline|decoration|shadow|accent|caret)-(black|white)\\b'

/** @type {import('oxlint').OxlintConfig} */
const config = {
  ...base,
  jsPlugins: [
    ...(base.jsPlugins ?? []),
    plugin('tanstack-query', '@tanstack/eslint-plugin-query'),
    plugin('tanstack-router', '@tanstack/eslint-plugin-router'),
  ],
  rules: {
    ...base.rules,
    // Navigating with TanStack Router is `throw redirect()` / `throw notFound()`.
    'typescript/only-throw-error': [
      'error',
      {
        allow: [
          {
            from: 'package',
            package: '@tanstack/router-core',
            name: ['Redirect', 'NotFoundError'],
          },
        ],
      },
    ],
    // Across directories always through `@/`.
    'import/no-relative-parent-imports': 'error',
    'react/only-export-components': ['error', { allowConstantExport: true }],
    'tanstack-query/exhaustive-deps': 'error',
    'tanstack-query/infinite-query-property-order': 'error',
    'tanstack-query/mutation-property-order': 'error',
    'tanstack-query/no-rest-destructuring': 'error',
    'tanstack-query/no-unstable-deps': 'error',
    'tanstack-query/stable-query-client': 'error',
    'tanstack-router/create-route-property-order': 'error',
    // Colours come from the theme variables only.
    'better-tailwindcss/no-restricted-classes': [
      'error',
      {
        restrict: [
          {
            pattern: RAW_PALETTE,
            message:
              'Use a theme token (foreground/muted/info/success/destructive/border ...) instead of a raw Tailwind palette color.',
          },
          {
            pattern: RAW_BLACK_WHITE,
            message: 'Use a theme token (foreground/background ...) instead of raw black/white.',
          },
        ],
      },
    ],
  },
  overrides: [
    ...(base.overrides ?? []),
    {
      files: TEST_FILES,
      // In a test `as` is an assertion: when it does not hold, the test goes red by itself.
      rules: { 'typescript/no-unsafe-type-assertion': 'off' },
    },
  ],
}

export default config
