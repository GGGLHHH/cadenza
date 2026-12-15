import type { ReactElement, ReactNode } from 'react'

import { DocsSidebar } from '@/components/docs-sidebar'
import { DocsThemeEditor } from '@/components/docs-theme-editor'
import { source } from '@/lib/source'

export default async function DocsLayout({
  params,
  children,
}: {
  params: Promise<{ lang: string }>
  children: ReactNode
}): Promise<ReactElement> {
  const { lang } = await params
  return (
    <div
      className="
        mx-auto flex flex-1 items-start px-4 inline-full max-inline-350
        lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-6 lg:px-8
      "
    >
      <DocsSidebar tree={source.getPageTree(lang)} />
      <div className="block-full inline-full">{children}</div>
      <DocsThemeEditor />
    </div>
  )
}
