'use client'

import type { ReactElement, ReactNode } from 'react'
import { ScrollArea } from '@gedatou/cadenza-ui'

/**
 * ComponentSource(RSC)用的滚动区。cadenza-ui 的每个组件模块自带 'use client'(见
 * packages/ui/tsdown.config.ts),这里再包一层只是把滚动区的参数收在一处。
 * fade 两轴渐隐;滚动条是视口的兄弟节点,不被 mask 压暗。
 */
export function CodeScrollArea({ children }: { children: ReactNode }): ReactElement {
  return (
    <ScrollArea
      fade
      orientation="both"
      viewportClassName="max-block-96"
    >
      {children}
    </ScrollArea>
  )
}
