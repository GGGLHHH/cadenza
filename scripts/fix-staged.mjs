// What the pre-commit hook runs, through nano-staged (nano-staged.mjs): lint fixes, then formatting,
// for the staged files.
//
// A script rather than commands in the nano-staged config, for two reasons. nano-staged runs the commands
// of one pattern in parallel, and two tools rewriting the same file overwrite each other. And it puts
// every file name on one command line, which Windows cuts off at a few hundred files.
import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import process from 'node:process'

const root = join(import.meta.dirname, '..')
// Windows allows 32,767 characters; the rest is room for the paths in front.
const MAX_CHARS = 20_000

const staged = execFileSync(
  'git',
  ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
  {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  },
)
  .split('\0')
  .filter(Boolean)

const batches = []
let length = Infinity
for (const file of staged) {
  if (length + file.length > MAX_CHARS) {
    batches.push([])
    length = 0
  }
  batches.at(-1).push(file)
  length += file.length + 3
}

function run(tool, args) {
  const bin = join(root, 'node_modules', tool, 'bin', tool)
  const { error, status } = spawnSync(process.execPath, [bin, ...args], {
    cwd: root,
    stdio: 'inherit',
  })
  if (error) throw error
  return status === 0
}

let ok = true
for (const files of batches) {
  ok = run('oxlint', ['--fix', '--no-error-on-unmatched-pattern', ...files]) && ok
  ok = run('oxfmt', ['--no-error-on-unmatched-pattern', ...files]) && ok
}
process.exitCode = ok ? 0 : 1
