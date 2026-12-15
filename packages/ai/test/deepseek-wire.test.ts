// @vitest-environment node
import { readFileSync } from 'node:fs'

import {
  chatParamsFromRequestBody,
  convertMessagesToModelMessages,
  toolDefinition,
  uiMessagesToWire,
} from '@tanstack/ai'
import { ChatClient } from '@tanstack/ai-client'
import { expect, it } from 'vitest'

import { reasoning, scripted, text, tool } from '../src/mock'
import { deepseek, deepseekWebSearch } from '../src/providers/deepseek'

/**
 * What DeepSeek is sent, byte for byte.
 *
 * The baseline was captured from this adapter on TanStack AI 0.51 — the build
 * whose request shapes were checked against the live API on 2026-08-30. The
 * adapter leans on the internals of TanStack's OpenAI Responses base, and those
 * moved under it once already (1.0 reordered a turn, started replaying
 * reasoning, and dropped provider-executed calls while keeping their outputs).
 * A difference here means the bytes on the wire changed. Updating the fixture
 * is only right after the new shape has been run against the real API.
 */
const BASELINE = JSON.parse(
  readFileSync(new URL('./fixtures/deepseek-wire.json', import.meta.url), 'utf8'),
) as Record<string, unknown>

const logger = new Proxy({}, { get: () => (): void => {} })
const MODEL = 'deepseek-v4-flash'

function settle(client: ChatClient): Promise<void> {
  return new Promise(resolve => {
    const tick = (): void => {
      if (client.getIsLoading()) setTimeout(tick, 5)
      else resolve()
    }
    tick()
  })
}

interface Adapter {
  client: unknown
  chatStream: (o: Record<string, unknown>) => AsyncIterable<unknown>
}

function recording(reply: unknown[], seen: unknown[]): Adapter {
  const adapter = deepseek.create(MODEL, 'sk-x') as unknown as Adapter
  adapter.client = {
    responses: {
      create: async (request: unknown) => {
        seen.push(request)
        return (async function* () {
          for (const event of reply) yield event
        })()
      },
    },
  }
  return adapter
}

const DONE = [
  { type: 'response.created', response: { model: MODEL } },
  {
    type: 'response.completed',
    response: {
      model: MODEL,
      output: [],
      usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
    },
  },
]

function searchTurn(): unknown[] {
  const search = {
    type: 'web_search_call',
    id: 'call_00_WS',
    action: { type: 'search', queries: ['shadcn select'] },
    status: 'completed',
  }
  const message = {
    type: 'message',
    id: 'm1',
    role: 'assistant',
    content: [{ type: 'output_text', text: 'Select 是下拉选择组件。' }],
  }
  return [
    { type: 'response.created', response: { model: MODEL } },
    {
      type: 'response.output_item.added',
      item: { type: 'reasoning', id: 'rs_1' },
      output_index: 0,
    },
    { type: 'response.reasoning_text.delta', delta: '先搜一下', item_id: 'rs_1' },
    {
      type: 'response.output_item.done',
      item: {
        type: 'reasoning',
        id: 'rs_1',
        content: [{ type: 'reasoning_text', text: '先搜一下' }],
      },
      output_index: 0,
    },
    { type: 'response.output_item.added', item: search, output_index: 1 },
    { type: 'response.output_item.done', item: search, output_index: 1 },
    {
      type: 'response.output_item.added',
      item: { type: 'message', id: 'm1', role: 'assistant', content: [] },
      output_index: 2,
    },
    {
      type: 'response.output_text.delta',
      delta: 'Select 是下拉选择组件。',
      item_id: 'm1',
      output_index: 2,
    },
    { type: 'response.output_item.done', item: message, output_index: 2 },
    {
      type: 'response.completed',
      response: {
        model: MODEL,
        output: [{ type: 'reasoning', id: 'rs_1' }, search, message],
        usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
      },
    },
  ]
}

async function toModel(ui: unknown[]): Promise<unknown[]> {
  const body = {
    threadId: 't',
    runId: 'r',
    state: {},
    tools: [],
    context: [],
    forwardedProps: {},
    messages: uiMessagesToWire(ui as never),
  }
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- what goes over the wire: undefined has to disappear
  const params = await chatParamsFromRequestBody(JSON.parse(JSON.stringify(body)) as never)
  return convertMessagesToModelMessages(params.messages)
}

async function requestFor(
  messages: unknown[],
  extra: Record<string, unknown> = {},
): Promise<unknown> {
  const seen: unknown[] = []
  for await (const _chunk of recording(DONE, seen).chatStream({
    model: MODEL,
    messages,
    threadId: 't',
    runId: 'r',
    tools: [],
    request: {},
    logger,
    ...extra,
  })) {
    /* drain */
  }
  return seen[0]
}

it('sends DeepSeek the requests it was verified with', async () => {
  const out: Record<string, unknown> = {}

  // 1. A turn that thought, called a tool and answered, then a follow-up.
  const first = scripted(
    () => [
      reasoning('想想', { signature: 'sig-1' }),
      tool(
        'get_time',
        { tz: 'Asia/Shanghai' },
        { output: { iso: '1:41 PM' }, toolCallId: 'call_00_REAL' },
      ),
      text('现在是下午 1:41(北京时间)。'),
    ],
    { pace: 'instant' },
  )
  const c1 = new ChatClient({ threadId: 'thread-1', fetcher: first as never })
  c1.attach()
  await c1.sendMessage('现在几点')
  await settle(c1)
  out.toolTurn = await requestFor(
    await toModel([
      ...c1.getMessages(),
      { id: 'u2', role: 'user', parts: [{ type: 'text', content: '联网搜索一下' }] },
    ]),
  )

  // 2. A turn where DeepSeek searched by itself (with thinking), then a follow-up.
  const chunks: unknown[] = []
  for await (const chunk of recording(searchTurn(), []).chatStream({
    model: MODEL,
    messages: [{ role: 'user', content: 'q' }],
    threadId: 't',
    runId: 'r',
    tools: [],
    request: {},
    logger,
  })) {
    chunks.push(chunk)
  }
  const c2 = new ChatClient({
    threadId: 'thread-1',
    fetcher: () =>
      (async function* () {
        for (const chunk of chunks) yield chunk
      })() as never,
  })
  c2.attach()
  await c2.sendMessage('联网搜索 shadcn select')
  await settle(c2)
  out.searchTurnParts = c2.getMessages().map(m => ({
    role: m.role,
    parts: m.parts.map(p => ({
      type: p.type,
      ...('name' in p ? { name: p.name } : {}),
      ...('content' in p && typeof p.content === 'string' ? { content: p.content } : {}),
    })),
  }))
  out.searchTurn = await requestFor(
    await toModel([
      ...c2.getMessages(),
      { id: 'u2', role: 'user', parts: [{ type: 'text', content: '再补充一句' }] },
    ]),
  )

  // 3. A whole request: system prompt, thinking options, a function tool and the built-in search.
  const getTime = toolDefinition({
    name: 'get_time',
    description: 'Current time',
    inputSchema: { type: 'object', properties: { tz: { type: 'string' } }, required: ['tz'] },
  })
  out.fullRequest = await requestFor([{ role: 'user', content: '你好' }], {
    systemPrompts: ['You are helpful.'],
    tools: [deepseekWebSearch(), getTime],
    modelOptions: { reasoning: { effort: 'high' } },
    temperature: 0.3,
    maxTokens: 512,
  })

  // 4. Several tool calls in one turn, with text between them.
  const multi = scripted(
    () => [
      text('先查时间。'),
      tool(
        'get_time',
        { tz: 'Asia/Shanghai' },
        { output: { iso: '1:41 PM' }, toolCallId: 'call_A' },
      ),
      text('再查天气。'),
      reasoning('想一下'),
      tool('get_weather', { city: '上海' }, { output: { temp: 21 }, toolCallId: 'call_B' }),
      text('结论:下午 1:41,21 度。'),
    ],
    { pace: 'instant' },
  )
  const c4 = new ChatClient({ threadId: 'thread-1', fetcher: multi as never })
  c4.attach()
  await c4.sendMessage('时间和天气')
  await settle(c4)
  out.multiStep = await requestFor(
    await toModel([
      ...c4.getMessages(),
      { id: 'u2', role: 'user', parts: [{ type: 'text', content: '谢谢' }] },
    ]),
  )

  // 5. Three search rounds inside one DeepSeek response (thinking, text, search, repeated).
  const rounds: unknown[] = [{ type: 'response.created', response: { model: MODEL } }]
  const items: unknown[] = []
  for (const [i, body] of ['A.', 'B.', 'C.'].entries()) {
    const n = i + 1
    rounds.push(
      {
        type: 'response.output_item.added',
        item: { type: 'reasoning', id: `rs_${n}` },
        output_index: i * 3,
      },
      { type: 'response.reasoning_text.delta', delta: `think${n}`, item_id: `rs_${n}` },
      {
        type: 'response.output_item.done',
        item: {
          type: 'reasoning',
          id: `rs_${n}`,
          content: [{ type: 'reasoning_text', text: `think${n}` }],
        },
        output_index: i * 3,
      },
    )
    const message = {
      type: 'message',
      id: `msg_${n}`,
      role: 'assistant',
      content: [{ type: 'output_text', text: body, annotations: [] }],
    }
    rounds.push(
      {
        type: 'response.output_item.added',
        item: { type: 'message', id: `msg_${n}`, role: 'assistant', content: [] },
        output_index: i * 3 + 1,
      },
      {
        type: 'response.output_text.delta',
        delta: body,
        item_id: `msg_${n}`,
        output_index: i * 3 + 1,
        content_index: 0,
      },
      { type: 'response.output_item.done', item: message, output_index: i * 3 + 1 },
    )
    items.push({ type: 'reasoning', id: `rs_${n}` }, message)
    if (n < 3) {
      const search = {
        type: 'web_search_call',
        id: `ws_${n}`,
        action: { type: 'search', query: `q${n}` },
        status: 'completed',
      }
      rounds.push(
        { type: 'response.output_item.added', item: search, output_index: i * 3 + 2 },
        { type: 'response.output_item.done', item: search, output_index: i * 3 + 2 },
      )
      items.push(search)
    }
  }
  rounds.push({
    type: 'response.completed',
    response: {
      model: MODEL,
      output: items,
      usage: { input_tokens: 1, output_tokens: 2, total_tokens: 3 },
    },
  })
  const chunks5: unknown[] = []
  for await (const chunk of recording(rounds, []).chatStream({
    model: MODEL,
    messages: [{ role: 'user', content: 'q' }],
    threadId: 't',
    runId: 'r',
    tools: [],
    request: {},
    logger,
  })) {
    chunks5.push(chunk)
  }
  const c5 = new ChatClient({
    threadId: 'thread-1',
    fetcher: () =>
      (async function* () {
        for (const chunk of chunks5) yield chunk
      })() as never,
  })
  c5.attach()
  await c5.sendMessage('连搜三轮')
  await settle(c5)
  out.threeRoundsParts = c5.getMessages().map(m => ({
    role: m.role,
    parts: m.parts.map(p => ({
      type: p.type,
      ...('name' in p ? { name: p.name } : {}),
      ...('content' in p && typeof p.content === 'string' ? { content: p.content } : {}),
    })),
  }))
  out.threeRounds = await requestFor(
    await toModel([
      ...c5.getMessages(),
      { id: 'u2', role: 'user', parts: [{ type: 'text', content: '继续' }] },
    ]),
  )

  // 6. A provider-executed tool that is not the search.
  out.foreignProviderTool = await requestFor(
    await toModel([
      { id: 'u1', role: 'user', parts: [{ type: 'text', content: 'q' }] },
      {
        id: 'a1',
        role: 'assistant',
        parts: [
          { type: 'text', content: 'A.' },
          {
            id: 'ci_1',
            type: 'tool-call',
            name: 'code_interpreter',
            arguments: '{"code":"1+1"}',
            state: 'complete',
            output: { result: 2 },
            metadata: { providerExecuted: true, itemId: 'ci_1' },
          },
        ],
      },
      { id: 'u2', role: 'user', parts: [{ type: 'text', content: '再问一句' }] },
    ]),
  )

  // 7. Two turns: the first used a tool, the second is text only.
  out.twoTurns = await requestFor(
    await toModel([
      ...c1.getMessages(),
      { id: 'u2', role: 'user', parts: [{ type: 'text', content: '谢谢' }] },
      { id: 'a2', role: 'assistant', parts: [{ type: 'text', content: '不客气。' }] },
      { id: 'u3', role: 'user', parts: [{ type: 'text', content: '再见' }] },
    ]),
  )

  // Through JSON, as the request goes: `undefined` fields never reach the wire.
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- what goes over the wire: undefined has to disappear
  expect(JSON.parse(JSON.stringify(out))).toStrictEqual(BASELINE)
})
