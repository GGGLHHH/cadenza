// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// The plugins are dependencies of this package and the config that uses them lives somewhere else.
// The project linted here is a directory outside the repository with only Tailwind installed, which
// its plugin reads from the project: a plugin that is found only because the caller happens to have
// it fails this.

const { resolve } = createRequire(import.meta.url)
const packageRoot = (name: string): string => path.dirname(resolve(`${name}/package.json`))
const oxlint = path.join(packageRoot('oxlint'), 'bin/oxlint')
const SOURCE = `import { useQuery } from '@tanstack/react-query'

export const arrow = (value: number): number => {
  return value
}
export const pattern = /[aa]/
export function Part({ id }: { id: string }): unknown {
  useQuery({ queryKey: ['a'], queryFn: () => fetch(id) })
  return <div className="p-4 p-4" {...{}} key="a" />
}
`

let project = ''

function rulesReported(preset: string): string[] {
  const config = pathToFileURL(path.join(import.meta.dirname, '..', `${preset}.js`)).href
  writeFileSync(
    path.join(project, 'oxlint.config.mjs'),
    `import preset from '${config}'\nexport default { extends: [preset], options: { typeAware: false }, settings: { 'better-tailwindcss': { entryPoint: 'styles.css' } } }\n`,
  )
  let output = ''
  try {
    execFileSync(
      process.execPath,
      [oxlint, '-c', 'oxlint.config.mjs', '--format', 'json', 'source.tsx'],
      { cwd: project, encoding: 'utf8' },
    )
  } catch (error) {
    // Exits non-zero because it found something, which is the point.
    output = (error as { stdout: string }).stdout
  }
  const { diagnostics } = JSON.parse(output) as { diagnostics: { code: string }[] }
  return diagnostics.map(diagnostic => diagnostic.code)
}

describe('presets', () => {
  beforeAll(() => {
    project = mkdtempSync(path.join(tmpdir(), 'cadenza-oxc-'))
    writeFileSync(path.join(project, 'source.tsx'), SOURCE)
    writeFileSync(path.join(project, 'styles.css'), '@import "tailwindcss";\n')
    mkdirSync(path.join(project, 'node_modules'))
    symlinkSync(
      packageRoot('tailwindcss'),
      path.join(project, 'node_modules/tailwindcss'),
      'junction',
    )
  })
  afterAll(() => {
    rmSync(project, { recursive: true, force: true })
  })

  const shared = [
    'antfu(top-level-function)',
    'regexp(no-dupe-characters-character-class)',
    'react-extra(jsx-no-key-after-spread)',
    'better-tailwindcss(no-duplicate-classes)',
  ]

  it('loads the plugins of the shared rules', () => {
    expect(rulesReported('oxlint')).toStrictEqual(expect.arrayContaining(shared))
  })

  it('adds the plugins for an application', () => {
    expect(rulesReported('oxlint-app')).toStrictEqual(
      expect.arrayContaining([...shared, 'tanstack-query(exhaustive-deps)']),
    )
  })
})
