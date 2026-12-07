import type { ClassValue } from 'clsx'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

// docs 自己的 cn:不从 @gedatou/cadenza-ui 拿 —— 那个包的每个模块都以 'use client' 开头
// (见 packages/ui/tsdown.config.ts),RSC(layout / mdx-components)import 到的只是 client reference,
// 不能在服务端直接调用
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
