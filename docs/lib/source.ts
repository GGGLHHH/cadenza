import { loader } from 'fumadocs-core/source'
import { defineDocs } from 'fumadocs-mdx/macro'

import { i18n } from '@/lib/i18n'

// The bundler plugin reads this call statically: a top-level const, options inline.
const docs = defineDocs({
  dir: 'content/docs',
})

export const source = loader({
  baseUrl: '/docs',
  i18n,
  source: docs.toFumadocsSource(),
})
