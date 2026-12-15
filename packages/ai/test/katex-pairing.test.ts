// @vitest-environment node
import { readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

// styles.css imports katex/dist/katex.min.css from this package's own katex dependency. The
// formulas are rendered by a different copy: the one @streamdown/math depends on. A katex
// stylesheet only styles the class names its own renderer writes, and those changed between 0.x
// lines (by 0.18 about twenty had gained a katex- prefix: .base, .strut, .sizing, .overline …).
// Out of step, superscripts stay full size and overlines disappear, and nothing else here notices.
const fromThisPackage = createRequire(import.meta.url)
// Through the real path: starting from the symlink, Node walks up into this package's own
// node_modules and finds our katex again, not the one @streamdown/math resolves.
const fromStreamdownMath = createRequire(
  realpathSync(
    fileURLToPath(new URL('../node_modules/@streamdown/math/package.json', import.meta.url)),
  ),
)

/** The range a caret keeps a version in: the minor for 0.x, the major from 1.0 on. */
function compatibleLine(version: string) {
  const [major, minor] = version.split('.')
  return major === '0' ? `0.${minor}` : major
}

describe('katex pairing', () => {
  it('ships the stylesheet of the katex line that renders the formulas', () => {
    const stylesheet = readFileSync(fromThisPackage.resolve('katex/dist/katex.min.css'), 'utf8')
    const styled = /\.katex-version::?after\{content:"([^"]+)"/.exec(stylesheet)?.[1] ?? 'not found'
    const rendering = (fromStreamdownMath('katex/package.json') as { version: string }).version

    expect(compatibleLine(styled)).toBe(compatibleLine(rendering))
  })
})
