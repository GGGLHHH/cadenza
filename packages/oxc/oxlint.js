// @ts-check
import { fileURLToPath } from 'node:url'

import regexp from 'eslint-plugin-regexp'

// The rules every frontend shares. Everything that can be on is on, and always as an error: nobody
// reads warnings. Whatever is off says why. Layout belongs to oxfmt (./oxfmt.js), so no rule here is
// about spacing or line breaks.
//
// What a project adds itself: `ignorePatterns` (oxlint does not take them from an extended config),
// the Tailwind entry point under `settings`, and the rules it has its own reasons to change.
//
// This file is published as it is: the configs of this repository import it before anything is built.

/**
 * The plugins are dependencies of this package, not of the project that extends it, and a bare name
 * would be looked up from the project's config file.
 *
 * @param {string} name What the rules are prefixed with.
 * @param {string} specifier The package to load.
 */
export function plugin(name, specifier) {
  return { name, specifier: fileURLToPath(import.meta.resolve(specifier)) }
}

/** Tests and what only tests import. */
export const TEST_FILES = [
  '**/*.test.{ts,tsx}',
  '**/test/**',
  '**/testing/**',
  '**/test-setup.ts',
  '**/vitest.setup.ts',
]

/** @type {import('oxlint').OxlintConfig} */
const config = {
  plugins: [
    'eslint',
    'typescript',
    'unicorn',
    'oxc',
    'react',
    'jsx-a11y',
    'import',
    'promise',
    'node',
    'jsdoc',
  ],
  // ESLint plugins for what oxlint has no rule of its own for. They get no type information.
  jsPlugins: [
    plugin('better-tailwindcss', 'eslint-plugin-better-tailwindcss'),
    plugin('regexp', 'eslint-plugin-regexp'),
    plugin('antfu', 'eslint-plugin-antfu'),
    plugin('react-extra', '@eslint-react/eslint-plugin'),
  ],
  categories: {
    correctness: 'error',
    suspicious: 'error',
    perf: 'error',
    pedantic: 'error',
  },
  options: {
    // Rules that need types, run by oxlint-tsgolint (TypeScript 7). Type errors as such are still
    // reported by tsc.
    typeAware: true,
    reportUnusedDisableDirectives: 'error',
    denyWarnings: true,
  },
  rules: {
    // ── Off, or loosened ─────────────────────────────────────────
    // The new JSX transform does not need React in scope.
    'react/react-in-jsx-scope': 'off',
    // Wants every parameter deeply readonly; React props and DOM types never are.
    'typescript/prefer-readonly-parameter-types': 'off',
    // Length counters. What decides a split is responsibility, not lines.
    'max-lines': 'off',
    'max-lines-per-function': 'off',
    'max-classes-per-file': 'off',
    'import/max-dependencies': 'off',
    'no-inline-comments': 'off',
    // Which branch of `if (!x) … else …` comes first is a matter of meaning.
    'no-negated-condition': 'off',
    'unicorn/no-negated-condition': 'off',
    // typescript/require-await covers it and knows about functions that return a promise.
    'require-await': 'off',
    // eslint-plugin-regexp covers regular expressions.
    'require-unicode-regexp': 'off',
    // Mistakes BroadcastChannel / Worker postMessage for window.postMessage.
    'unicorn/require-post-message-target-origin': 'off',
    // Types live in TypeScript; JSDoc is for when there is something to say.
    'jsdoc/require-param': 'off',
    'jsdoc/require-returns': 'off',
    // toSorted / toReversed need ES2023 in the browser.
    'unicorn/no-array-sort': 'off',
    'unicorn/no-array-reverse': 'off',
    // TypeScript already checks what a callback passed to map / filter receives.
    'unicorn/no-array-callback-reference': 'off',
    // on* on an object we both create and close has exactly one owner.
    'unicorn/prefer-add-event-listener': 'off',
    // noImplicitReturns in tsconfig finds missing returns; an effect that either returns a cleanup
    // or returns early is ordinary code.
    'typescript/consistent-return': 'off',
    // Split strings with Array.from(s): typescript/no-misused-spread bans the spread. Only one of the
    // two rules can stay.
    'unicorn/prefer-spread': 'off',
    // Base UI's `render={<button />}`: the text comes from the outer part, where the rule cannot see.
    'jsx-a11y/control-has-associated-label': 'off',
    'import/no-named-as-default-member': 'off',
    // React 19's ReactNode includes Promise, so the autofix turns sync render callbacks into async
    // ones, which then suspend on every render.
    'typescript/promise-function-async': 'off',
    // Keeps `== null` for "null or undefined".
    eqeqeq: ['error', 'smart'],
    'typescript/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    'typescript/restrict-template-expressions': ['error', { allowNumber: true }],
    // An optional boolean prop may be used as a condition; strings, numbers and objects may not.
    'typescript/strict-boolean-expressions': ['error', { allowNullableBoolean: true }],
    // `a || b` between booleans means "or"; ?? would be wrong there.
    'typescript/prefer-nullish-coalescing': [
      'error',
      { ignoreBooleanCoercion: true, ignorePrimitives: { boolean: true } },
    ],
    // `fn(undefined)` is often what the type asks for.
    'unicorn/no-useless-undefined': ['error', { checkArguments: false }],
    'promise/always-return': ['error', { ignoreLastCallback: true }],

    // ── typescript-eslint strict / stylistic outside the four categories ──
    'typescript/adjacent-overload-signatures': 'error',
    'typescript/array-type': 'error',
    'typescript/class-literal-property-style': 'error',
    'typescript/consistent-generic-constructors': 'error',
    'typescript/consistent-indexed-object-style': 'error',
    'typescript/consistent-type-assertions': 'error',
    'typescript/consistent-type-definitions': 'error',
    'typescript/consistent-type-exports': 'error',
    'typescript/consistent-type-imports': [
      'error',
      { disallowTypeAnnotations: false, fixStyle: 'separate-type-imports' },
    ],
    'typescript/dot-notation': ['error', { allowIndexSignaturePropertyAccess: true }],
    'typescript/method-signature-style': 'error',
    'typescript/no-dynamic-delete': 'error',
    'typescript/no-empty-object-type': ['error', { allowInterfaces: 'with-single-extends' }],
    'typescript/no-explicit-any': 'error',
    'typescript/no-import-type-side-effects': 'error',
    'typescript/no-inferrable-types': 'error',
    'typescript/no-invalid-void-type': 'error',
    'typescript/no-namespace': 'error',
    'typescript/no-non-null-assertion': 'error',
    'typescript/no-require-imports': 'error',
    'typescript/no-unnecessary-qualifier': 'error',
    'typescript/non-nullable-type-assertion-style': 'error',
    'typescript/parameter-properties': 'error',
    'typescript/prefer-find': 'error',
    'typescript/prefer-for-of': 'error',
    'typescript/prefer-function-type': 'error',
    'typescript/prefer-literal-enum-member': 'error',
    'typescript/prefer-readonly': 'error',
    'typescript/prefer-reduce-type-parameter': 'error',
    'typescript/prefer-regexp-exec': 'error',
    'typescript/prefer-return-this-type': 'error',
    'typescript/prefer-string-starts-ends-with': 'error',
    'typescript/unified-signatures': 'error',
    'typescript/use-unknown-in-catch-callback-variable': 'error',

    // ── Language ────────────────────────────────────────────────────
    curly: ['error', 'multi-line'],
    'default-case-last': 'error',
    'default-param-last': 'error',
    'grouped-accessor-pairs': 'error',
    'guard-for-in': 'error',
    'logical-assignment-operators': 'error',
    'new-cap': ['error', { capIsNew: false }],
    'no-alert': 'error',
    'no-bitwise': 'error',
    'no-console': ['error', { allow: ['warn', 'error'] }],
    'no-empty': ['error', { allowEmptyCatch: true }],
    'no-empty-function': 'error',
    'no-implicit-coercion': 'error',
    'no-labels': 'error',
    'no-lone-blocks': 'error',
    'no-multi-assign': 'error',
    'no-multi-str': 'error',
    'no-new-func': 'error',
    'no-param-reassign': 'error',
    'no-proto': 'error',
    'no-restricted-globals': [
      'error',
      { name: 'global', message: 'Use globalThis.' },
      { name: 'self', message: 'Use globalThis.' },
    ],
    'no-return-assign': 'error',
    'no-script-url': 'error',
    'no-sequences': 'error',
    'no-template-curly-in-string': 'error',
    'no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
    'no-use-before-define': ['error', { classes: false, functions: false }],
    'no-useless-computed-key': 'error',
    'no-var': 'error',
    'object-shorthand': ['error', 'always', { avoidQuotes: true }],
    'one-var': ['error', { initialized: 'never' }],
    'operator-assignment': 'error',
    'prefer-arrow-callback': 'error',
    'prefer-const': ['error', { destructuring: 'all' }],
    'prefer-exponentiation-operator': 'error',
    'prefer-object-has-own': 'error',
    'prefer-object-spread': 'error',
    'prefer-regex-literals': ['error', { disallowRedundantWrapping: true }],
    'prefer-rest-params': 'error',
    'prefer-spread': 'error',
    'prefer-template': 'error',
    yoda: 'error',

    // ── Modules ────────────────────────────────────────────────────
    'import/consistent-type-specifier-style': ['error', 'prefer-top-level'],
    'import/first': 'error',
    'import/no-cycle': 'error',
    'import/no-duplicates': 'error',
    'import/no-mutable-exports': 'error',
    'import/no-named-default': 'error',
    'unicorn/prefer-node-protocol': 'error',

    // ── unicorn ─────────────────────────────────────────────────
    'unicorn/catch-error-name': 'error',
    'unicorn/consistent-date-clone': 'error',
    'unicorn/consistent-existence-index-check': 'error',
    'unicorn/error-message': 'error',
    'unicorn/no-abusive-eslint-disable': 'error',
    'unicorn/no-array-for-each': 'error',
    'unicorn/no-array-reduce': 'error',
    'unicorn/no-await-expression-member': 'error',
    'unicorn/no-length-as-slice-end': 'error',
    'unicorn/no-process-exit': 'error',
    'unicorn/no-unreadable-array-destructuring': 'error',
    'unicorn/prefer-array-index-of': 'error',
    'unicorn/prefer-dom-node-text-content': 'error',
    'unicorn/prefer-export-from': 'error',
    'unicorn/prefer-includes': 'error',
    'unicorn/prefer-keyboard-event-key': 'error',
    'unicorn/prefer-logical-operator-over-ternary': 'error',
    'unicorn/prefer-modern-dom-apis': 'error',
    'unicorn/prefer-modern-math-apis': 'error',
    'unicorn/prefer-negative-index': 'error',
    'unicorn/prefer-number-properties': 'error',
    'unicorn/prefer-object-from-entries': 'error',
    'unicorn/prefer-optional-catch-binding': 'error',
    'unicorn/prefer-string-trim-start-end': 'error',
    'unicorn/prefer-structured-clone': 'error',
    'unicorn/throw-new-error': 'error',

    // ── React ───────────────────────────────────────────────────
    'react/button-has-type': 'error',
    'react/hook-use-state': 'error',
    'react/jsx-boolean-value': 'error',
    'react/jsx-curly-brace-presence': 'error',
    'react/jsx-fragments': 'error',
    'react/jsx-pascal-case': 'error',
    'react/no-clone-element': 'error',
    // A render callback passed as a prop is not a component.
    'react/no-unstable-nested-components': ['error', { allowAsProps: true }],
    'react/no-danger': 'error',
    'react/no-unknown-property': 'error',
    'react/self-closing-comp': 'error',
    'react/unsupported-syntax': 'error',
    'react-extra/dom-no-flush-sync': 'error',
    'react-extra/dom-no-hydrate': 'error',
    'react-extra/dom-no-render': 'error',
    'react-extra/dom-no-unsafe-iframe-sandbox': 'error',
    'react-extra/dom-no-use-form-state': 'error',
    'react-extra/jsx-no-key-after-spread': 'error',
    'react-extra/jsx-no-leaked-dollar': 'error',
    'react-extra/jsx-no-leaked-semicolon': 'error',
    'react-extra/naming-convention-context-name': 'error',
    'react-extra/naming-convention-id-name': 'error',
    'react-extra/naming-convention-ref-name': 'error',
    'react-extra/no-children-count': 'error',
    'react-extra/no-children-for-each': 'error',
    'react-extra/no-children-map': 'error',
    'react-extra/no-children-only': 'error',
    'react-extra/no-children-to-array': 'error',
    'react-extra/no-context-provider': 'error',
    'react-extra/no-create-ref': 'error',
    'react-extra/no-forward-ref': 'error',
    'react-extra/no-nested-lazy-component-declarations': 'error',
    'react-extra/no-unnecessary-use-prefix': 'error',
    'react-extra/no-use-context': 'error',
    'react-extra/web-api-no-leaked-event-listener': 'error',
    'react-extra/web-api-no-leaked-fetch': 'error',
    'react-extra/web-api-no-leaked-intersection-observer': 'error',
    'react-extra/web-api-no-leaked-interval': 'error',
    'react-extra/web-api-no-leaked-resize-observer': 'error',
    'react-extra/web-api-no-leaked-timeout': 'error',

    // ── Tailwind ────────────────────────────────────────────────
    // Class order and stray spaces belong to oxfmt's sortTailwindcss.
    'better-tailwindcss/enforce-canonical-classes': 'error',
    'better-tailwindcss/enforce-consistent-important-position': 'error',
    'better-tailwindcss/enforce-consistent-variable-syntax': 'error',
    'better-tailwindcss/enforce-consistent-variant-order': 'error',
    'better-tailwindcss/enforce-shorthand-classes': 'error',
    'better-tailwindcss/no-duplicate-classes': 'error',
    // No autofix: these catch classes that silently produce no CSS.
    'better-tailwindcss/no-conflicting-classes': 'error',
    'better-tailwindcss/no-deprecated-classes': 'error',
    'better-tailwindcss/no-unknown-classes': 'error',

    // ── Other ────────────────────────────────────────────────────
    ...regexp.configs['flat/recommended'].rules,
    'antfu/top-level-function': 'error',
  },
  overrides: [
    {
      files: TEST_FILES,
      plugins: ['vitest'],
      rules: {
        // The type of a `vi.fn()` is inferred where it is assigned.
        'vitest/require-mock-type-parameters': 'off',
        // In a test an empty function is "a callback that does nothing".
        'no-empty-function': 'off',
        // In a test ! and `as` are assertions: when they do not hold, the test goes red by itself.
        'typescript/no-non-null-assertion': 'off',
        // Fakes are async only to return a promise, and branch on what they were called with.
        'typescript/require-await': 'off',
        'vitest/no-conditional-in-test': 'off',
        // vi.fn() handed to a prop that wants a void callback.
        'typescript/strict-void-return': 'off',
        // A component or helper used by one case reads better inside that case.
        'unicorn/consistent-function-scoping': 'off',
        'vitest/consistent-test-it': ['error', { fn: 'it', withinDescribe: 'it' }],
        'vitest/no-duplicate-hooks': 'error',
        'vitest/no-identical-title': 'error',
        'vitest/no-import-node-test': 'error',
        'vitest/prefer-hooks-in-order': 'error',
        'vitest/prefer-hooks-on-top': 'error',
        'vitest/prefer-lowercase-title': ['error', { ignore: ['describe'] }],
        'vitest/prefer-strict-equal': 'error',
        'vitest/prefer-to-be': 'error',
        'vitest/prefer-to-contain': 'error',
        'vitest/prefer-to-have-length': 'error',
      },
    },
  ],
}

export default config
