// @ts-check

// Layout belongs to oxfmt alone; no lint rule is about spacing or line breaks. Spread this into the
// project's config and add `sortTailwindcss` and `ignorePatterns`, both of which hold paths.

/** @satisfies {import('oxfmt').OxfmtConfig} */
const config = {
  // Same width as rustfmt's max_width in the Rust repositories.
  printWidth: 100,
  semi: false,
  singleQuote: true,
  arrowParens: 'avoid',
  sortImports: true,
  // package.json files keep their hand-written field order.
  sortPackageJson: false,
}

export default config
