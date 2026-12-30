// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('../src', import.meta.url))

/** Every package a component's module pulls in, through whatever it imports from `src`. */
function packagesBehind(component: string): string[] {
  const packages = new Set<string>()
  const seen = new Set<string>()
  const visit = (file: string): void => {
    if (seen.has(file)) return
    seen.add(file)
    const source = readFileSync(file, 'utf8')
    for (const [, specifier] of source.matchAll(
      /^(?:import|export)\s(?!type\b)[^'"]*from '([^']+)'/gm,
    )) {
      const local = specifier!.startsWith('#')
        ? join(SRC, specifier!.slice(1))
        : specifier!.startsWith('.')
          ? join(dirname(file), specifier!)
          : undefined
      if (local === undefined) packages.add(specifier!)
      else visit([`${local}.ts`, `${local}.tsx`].find(path => existsSync(path))!)
    }
  }
  visit(join(SRC, 'components', component))
  return [...packages].sort()
}

/**
 * An app wraps its root in the TooltipProvider and shows a Spinner while the
 * first route loads, so both are in what every visitor downloads before
 * anything shows. A bundler splits by module: one import too many here puts
 * Motion and the popups (30–70 kB brotli) in front of the first screen.
 */
it('keeps what a first screen needs clear of Motion and the popups', () => {
  expect(packagesBehind('tooltip-provider.tsx')).toStrictEqual(['@base-ui/react/tooltip'])
  expect(packagesBehind('spinner.tsx')).toStrictEqual([
    // Two contexts and a media query of it: the rest is shaken off.
    '@animate-ui/react/utils/motion',
    'clsx',
    'react',
    'tailwind-merge',
  ])
})
