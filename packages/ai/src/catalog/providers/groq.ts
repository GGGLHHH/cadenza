import { defineByokProvider } from '@tanstack/ai/byok'

import type { Provider } from '../types'

// sourceVersion: @tanstack/ai-groq 1.0.2 (model-meta.ts) — 升级 adapter 时 diff 这张表
// 1.0.2 的适配器删了 llama-3.3-70b-versatile、llama-3.1-8b-instant、qwen/qwen3-32b、moonshotai/kimi-k2-instruct-0905,
// 新增 qwen/qwen3.8-27b;剩下的 prompt-guard / safeguard 是内容审核模型,不进对话目录。
// maxOutputTokens = meta `max_completion_tokens`；reasoning = features 含 'reasoning'
export const groq: Provider = {
  id: 'groq',
  label: 'Groq',
  byok: defineByokProvider({ id: 'groq', label: 'Groq', env: 'GROQ_API_KEY' }),
  keyRequired: true,
  runtime: 'node',
  models: [
    {
      id: 'openai/gpt-oss-120b',
      name: 'GPT-OSS 120B',
      provider: 'groq',
      input: ['text'],
      reasoning: true,
      contextWindow: 131_072,
      maxOutputTokens: 65_536,
      cost: { input: 0.15, output: 0.6, cacheRead: 0.075 },
    },
    {
      id: 'openai/gpt-oss-20b',
      name: 'GPT-OSS 20B',
      provider: 'groq',
      input: ['text'],
      reasoning: true,
      contextWindow: 131_072,
      maxOutputTokens: 65_536,
      cost: { input: 0.075, output: 0.3, cacheRead: 0.037 },
    },
    {
      id: 'qwen/qwen3.8-27b',
      name: 'Qwen3.8 27B',
      provider: 'groq',
      input: ['text', 'image'],
      reasoning: true,
      contextWindow: 131_072,
      maxOutputTokens: 16_384,
      cost: { input: 0.8, output: 4 },
    },
  ],
}
