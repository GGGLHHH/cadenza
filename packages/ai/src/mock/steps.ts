/**
 * Step DSL for the scripted transport — pure data, no runtime behaviour.
 * `run.ts` translates a list of steps into AG-UI events.
 */
/**
 * The half of `TokenUsage` that has no AG-UI spec field, carried the way the
 * real transport carries it — `toSpecTokenUsage` puts these in `leftover`, the
 * server hangs them on `metadata.tanstack.usage`, and `fromSpecTokenUsage`
 * rebuilds them on the client. A script that wants to show cache writes or the
 * modality breakdown has to travel the same road, or it is proving nothing.
 */
export interface UsageLeftover {
  promptTokensDetails?: Record<string, number>
  completionTokensDetails?: Record<string, number>
  cost?: number
}

export type Step =
  | { kind: 'text'; content: string; chunk?: 'word' | 'char' | number; pace?: number }
  | {
      kind: 'reasoning'
      content: string
      chunk?: 'word' | 'char' | number
      pace?: number
      signature?: string
    }
  | {
      kind: 'tool'
      name: string
      input: unknown
      output?: unknown
      error?: string
      argsChunk?: number
      approval?: boolean
      client?: boolean
      providerExecuted?: boolean
      metadata?: Record<string, unknown>
      toolCallId?: string
    }
  | { kind: 'tool-result'; toolCallId: string; output: unknown; error?: boolean }
  | { kind: 'custom'; name: string; value: unknown }
  | { kind: 'structured'; object: unknown; chunk?: number }
  | {
      kind: 'usage'
      usage: {
        inputTokens: number
        outputTokens: number
        reasoningTokens?: number
        cachedInputTokens?: number
      }
      details?: UsageLeftover
    }
  | { kind: 'error'; message: string; code?: string }
  | { kind: 'sleep'; ms: number }
  | { kind: 'finish'; finishReason?: 'stop' | 'length' | 'content_filter' | 'tool_calls' }

/** Assistant text. Several `text` steps in one run share a single assistant message. */
export function text(
  content: string,
  o: Omit<Extract<Step, { kind: 'text' }>, 'kind' | 'content'> = {},
): Step {
  return { kind: 'text', content, ...o }
}
/** A thinking block; `signature` follows it as a `REASONING_ENCRYPTED_VALUE` event, the way the adapters send it. */
export function reasoning(
  content: string,
  o: Omit<Extract<Step, { kind: 'reasoning' }>, 'kind' | 'content'> = {},
): Step {
  return { kind: 'reasoning', content, ...o }
}
/**
 * A tool call. Without `approval` / `client` the result follows immediately;
 * with either, the run finishes on an interrupt and `tool.result` continues it next turn.
 */
export const tool = Object.assign(
  (
    name: string,
    input: unknown,
    o: Omit<Extract<Step, { kind: 'tool' }>, 'kind' | 'name' | 'input'> = {},
  ): Step => ({ kind: 'tool', name, input, ...o }),
  {
    result: (toolCallId: string, output: unknown, o: { error?: boolean } = {}): Step => ({
      kind: 'tool-result',
      toolCallId,
      output,
      ...o,
    }),
  },
)
export const custom = (name: string, value: unknown): Step => ({ kind: 'custom', name, value })
export function structured(object: unknown, o: { chunk?: number } = {}): Step {
  return {
    kind: 'structured',
    object,
    ...o,
  }
}
/** Token usage for the run. `details` carries the fields with no spec slot, through the same leftover channel the real transport uses. */
export function usage(u: Extract<Step, { kind: 'usage' }>['usage'], details?: UsageLeftover): Step {
  return { kind: 'usage', usage: u, ...(details ? { details } : {}) }
}
export const error = (message: string, code?: string): Step => ({ kind: 'error', message, code })
export const sleep = (ms: number): Step => ({ kind: 'sleep', ms })
export function finish(
  o: { finishReason?: Extract<Step, { kind: 'finish' }>['finishReason'] } = {},
): Step {
  return { kind: 'finish', ...o }
}
