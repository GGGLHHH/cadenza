// Size budget: measure the raw / gzip size of the JS in every published package's dist, compare
// it with the committed size-budget.json, and exit non-zero if anything is over. No
// dependencies; CI runs it right after "Build packages", locally it is `pnpm size`.
//
// What is measured is .mjs — the part that reaches the consumer's browser; .d.mts is printed but
// has no budget. gzip is summed per file: unbundled packages (ui / icons) are consumed module by
// module, so compressing them as one concatenated file would look better than any real case.
//
// Budget = measured x 1.05, rounded up to 100 bytes. When growth is intended (a component was
// added), run `pnpm size --update` to rewrite the budget and commit the size-budget.json diff
// with the change — that is how a size change gets reviewed.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { gzipSync } from 'node:zlib'

const root = join(import.meta.dirname, '..')
const budgetPath = join(root, 'scripts', 'size-budget.json')
const HEADROOM = 1.05

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  )
}

function measure(dist) {
  const size = { files: 0, raw: 0, gzip: 0, types: 0 }
  for (const path of walk(dist)) {
    const bytes = readFileSync(path)
    if (path.endsWith('.d.mts')) {
      size.types += bytes.length
    } else if (path.endsWith('.mjs')) {
      size.files += 1
      size.raw += bytes.length
      size.gzip += gzipSync(bytes, { level: 9 }).length
    }
  }
  return size
}

const withHeadroom = bytes => Math.ceil((bytes * HEADROOM) / 100) * 100
const format = bytes => bytes.toLocaleString('en-US')

const errors = []
const sizes = {}
for (const entry of readdirSync(join(root, 'packages'), { withFileTypes: true })) {
  const dir = join(root, 'packages', entry.name)
  if (!entry.isDirectory() || !existsSync(join(dir, 'package.json'))) continue
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  // No build script: the package is published as it is (packages/oxc) and never reaches a browser.
  if (pkg.private || !pkg.scripts?.build) continue
  if (!existsSync(join(dir, 'dist'))) {
    errors.push(`${pkg.name}: no dist — run \`pnpm --filter "@gedatou/*" run build\` first`)
  } else sizes[pkg.name] = measure(join(dir, 'dist'))
}

if (process.argv.includes('--update')) {
  if (errors.length > 0) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
  const next = Object.fromEntries(
    Object.keys(sizes)
      .sort()
      .map(name => [
        name,
        { raw: withHeadroom(sizes[name].raw), gzip: withHeadroom(sizes[name].gzip) },
      ]),
  )
  writeFileSync(budgetPath, `${JSON.stringify(next, null, 2)}\n`)
  console.log('wrote scripts/size-budget.json')
  process.exit(0)
}

const budget = JSON.parse(readFileSync(budgetPath, 'utf8'))
const rows = [['package', 'modules', 'raw', 'budget', 'gzip', 'budget', 'types']]
for (const name of Object.keys(sizes).sort()) {
  const size = sizes[name]
  const limit = budget[name]
  if (!limit) {
    errors.push(`${name}: no entry in scripts/size-budget.json — run \`pnpm size --update\``)
    continue
  }
  for (const key of ['raw', 'gzip']) {
    if (size[key] > limit[key]) {
      errors.push(
        `${name}: ${key} ${format(size[key])} B is over the ${format(limit[key])} B budget by ${format(size[key] - limit[key])} B`,
      )
    }
  }
  rows.push([
    name,
    String(size.files),
    format(size.raw),
    format(limit.raw),
    format(size.gzip),
    format(limit.gzip),
    format(size.types),
  ])
}
// A budget entry for a package that no longer exists is a rule that can never fire
for (const name of Object.keys(budget)) {
  if (!(name in sizes) && !errors.some(error => error.startsWith(`${name}:`))) {
    errors.push(`${name}: in scripts/size-budget.json but not a published package`)
  }
}

const widths = rows[0].map((_, column) => Math.max(...rows.map(row => row[column].length)))
for (const row of rows) {
  console.log(
    row
      .map((cell, column) =>
        column === 0 ? cell.padEnd(widths[column]) : cell.padStart(widths[column]),
      )
      .join('  '),
  )
}

if (errors.length > 0) {
  console.error(`\nsize budget failed:\n${errors.map(error => `  ${error}`).join('\n')}`)
  process.exit(1)
}
