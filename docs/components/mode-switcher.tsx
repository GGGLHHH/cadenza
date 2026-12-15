'use client'

import { ThemeToggler } from '@animate-ui/react/primitives/effects/theme-toggler'
import { AnimateIcon, MoonIcon, SunIcon } from '@gedatou/cadenza-icons'
import { useTheme } from 'next-themes'
import { useParams } from 'next/navigation'
import type { ReactElement } from 'react'
import { useSyncExternalStore } from 'react'

import { getDictionary } from '@/lib/dictionary'

// 空订阅:服务端快照恒 false、客户端快照恒 true,水合完成后自动翻转一次。
function emptySubscribe(): () => void {
  return () => {
    // 没有订阅,也就没有要取消的。
  }
}

export function ModeSwitcher(): ReactElement | null {
  const { lang } = useParams<{ lang: string }>()
  const { forcedTheme, resolvedTheme, setTheme } = useTheme()
  // 主题只在客户端可知,首帧渲染占位避免水合不一致
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )

  // 主题被这一页锁死时(首页就是),setTheme 改不动落到 DOM 上的主题 ——
  // 留个按得动却不生效的开关比没有开关更糟。判断条件是「被强制了」而不是
  // 「这是首页」:哪一页要锁死是 theme-provider 的事,这里不必知道
  if (forcedTheme !== undefined) return null

  // 站点只在 light / dark 之间切换(theme-provider 没开 system),
  // 把 next-themes 可能给的 undefined 规整成两者之一
  const resolved = resolvedTheme === 'light' ? 'light' : 'dark'

  // animate-ui 的 ThemeToggler:用 View Transition 把新主题从左往右擦过来;
  // 减少动态效果时直接切换
  return (
    <ThemeToggler resolvedTheme={resolved} setTheme={setTheme} theme={resolved}>
      {({ resolved: shown, toggleTheme }) => (
        <AnimateIcon animateOnHover asChild>
          <button
            type="button"
            className="
              inline-flex items-center justify-center rounded-md text-foreground transition-colors
              block-8 inline-8
              hover:bg-muted
              [&_svg]:block-4.5 [&_svg]:inline-4.5
            "
            onClick={() => toggleTheme(shown === 'dark' ? 'light' : 'dark')}
          >
            <span className="sr-only">{getDictionary(lang).themeToggle}</span>
            {mounted && (shown === 'dark' ? <MoonIcon /> : <SunIcon />)}
          </button>
        </AnimateIcon>
      )}
    </ThemeToggler>
  )
}
