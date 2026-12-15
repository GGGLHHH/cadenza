import { readFileSync } from 'node:fs'

import { defineConfig } from 'tsdown'

const RE_USE_CLIENT = /^\s*(['"])use client\1/

// Unbundled, the same shape as @gedatou/cadenza-icons: one file in dist per source module, with
// index.mjs only re-exporting.
//
// Why not a single file any more: a bundler splits by module, so one file cannot be split. The
// old 438 kB dist/index.mjs could only land whole in the static closure of the consumer's entry
// chunk, even with route-level code splitting — every page downloaded every component. As
// modules, and with `sideEffects: false` in package.json, the consumer's bundler skips the index
// and sends each component module to the route chunk that actually uses it. Measured numbers are
// in the root README.
//
// 'use client' still has to travel with the output: everything here is an interactive Base UI
// component, and without the directive a Next.js server component cannot render `<Button>` at
// all — it fails with "you're importing a module that depends on useState". Upstream shadcn
// does not have this problem because its model copies source into the consumer's app; we ship
// build output, so the directive has to ride on every module, and many primitives (button, card,
// input, ...) do not carry one themselves. Rolldown puts a banner above the imports, which is
// where the directive has to be.
//
// Three kinds of file get no banner:
// - index.mjs: it only re-exports. Give it the directive and it becomes the client boundary — a
//   server component importing one Button pulls the whole library into the client (measured on
//   Next 16: 1.89 MB of page JS with it, 0.76 MB without). Each export's own module carries the
//   directive, so every export is still a client reference.
// - modules whose source already starts with 'use client': unbundled, Rolldown keeps a module's
//   own directive, so adding another would duplicate it.
// - .d.mts: type output goes through this callback too.
export default defineConfig([
  {
    entry: ['src/index.ts'],
    unbundle: true,
    dts: true,
    publint: true,
    outputOptions: {
      banner: ({ fileName, isEntry, facadeModuleId }) => {
        if (isEntry || facadeModuleId === null || !fileName.endsWith('.mjs')) return ''
        return RE_USE_CLIENT.test(readFileSync(facadeModuleId, 'utf8')) ? '' : "'use client'"
      },
    },
    hooks: {
      // A missing directive causes no build error anywhere — it only blows up inside a consumer's
      // server component. If a tsdown / rolldown upgrade changes how banners behave, fail here.
      'build:done': ({ chunks }) => {
        const bare = chunks
          .filter(
            chunk =>
              chunk.type === 'chunk' &&
              !chunk.isEntry &&
              chunk.fileName.endsWith('.mjs') &&
              !RE_USE_CLIENT.test(chunk.code),
          )
          .map(chunk => chunk.fileName)
        if (bare.length > 0) {
          throw new Error(`dist modules missing 'use client': ${bare.join(', ')}`)
        }
      },
    },
  },
])
