import type { BoundInterrupts, UIMessage } from '@tanstack/ai-client'
import { toolDefinition } from '@tanstack/ai/client'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { PartRenderersProvider } from '../src/runtime/renderers'
import type { TranscriptProviderProps } from '../src/view/transcript'
import {
  Transcript,
  TranscriptActions,
  TranscriptError,
  TranscriptMessage,
  TranscriptParts,
  TranscriptProvider,
} from '../src/view/transcript'

const user = { id: 'u1', role: 'user', parts: [{ type: 'text', content: 'Hi' }] } as UIMessage
const assistant = {
  id: 'a1',
  role: 'assistant',
  parts: [
    { type: 'thinking', content: 'hmm' },
    {
      type: 'tool-call',
      id: 'c1',
      name: 'get_weather',
      arguments: '{}',
      state: 'complete',
      output: { c: 1 },
    },
    { type: 'text', content: '**Bold**' },
  ],
} as UIMessage

// Type-level: what useChat({ tools: [move] }).interrupts holds must flow into the provider untouched.
const _move = toolDefinition({
  name: 'move',
  description: 'Move a work',
  inputSchema: { type: 'object', additionalProperties: true },
  needsApproval: true,
})
const typed = [] as unknown as BoundInterrupts<[typeof _move]>
typed satisfies TranscriptProviderProps['interrupts']

describe('transcript', () => {
  it('throws the branded error outside a provider', () => {
    expect(() =>
      render(
        <Transcript>
          <div />
        </Transcript>,
      ),
    ).toThrow(/cadenza-ai: TranscriptContext is missing/)
  })

  it('renders rows with role attributes, dispatches parts, and hides actions while streaming', () => {
    const { container, rerender } = render(
      <TranscriptProvider status="ready">
        <Transcript>
          <TranscriptMessage message={user} />
          <TranscriptMessage message={assistant}>
            <TranscriptParts message={assistant} />
            <TranscriptActions>
              <button type="button">Copy</button>
            </TranscriptActions>
          </TranscriptMessage>
        </Transcript>
      </TranscriptProvider>,
    )
    const rows = container.querySelectorAll('[data-slot=transcript-message]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.getAttribute('data-role')).toBe('user')
    expect(rows[0]!.querySelector('[data-slot=bubble]')?.getAttribute('data-variant')).toBe('muted')
    expect(rows[1]!.querySelector('[data-slot=bubble]')?.getAttribute('data-variant')).toBe('ghost')
    expect(container.querySelector('[data-slot=reasoning]')).not.toBeNull()
    expect(container.querySelector('[data-slot=tool-call-card]')).not.toBeNull()
    expect(container.querySelector('[data-slot=markdown]')).not.toBeNull()
    // the toolbar is lifted out of the bubble into the message footer
    expect(rows[1]!.querySelector('[data-slot=bubble] [data-slot=transcript-actions]')).toBeNull()
    expect(
      container.querySelector('[data-slot=transcript-actions]')?.hasAttribute('data-hidden'),
    ).toBe(false)
    rerender(
      <TranscriptProvider status="streaming">
        <Transcript>
          <TranscriptMessage message={assistant} streaming>
            <TranscriptActions>
              <button type="button">Copy</button>
            </TranscriptActions>
          </TranscriptMessage>
        </Transcript>
      </TranscriptProvider>,
    )
    expect(
      container.querySelector('[data-slot=transcript-actions]')?.hasAttribute('data-hidden'),
    ).toBe(true)
    expect(
      container.querySelector('[data-slot=transcript-message]')?.hasAttribute('data-streaming'),
    ).toBe(true)
  })

  it('lays a call with its own renderer out flat, and folds only the built-in cards', async () => {
    const parts = (names: string[]): UIMessage =>
      ({
        id: 'a2',
        role: 'assistant',
        parts: names.flatMap((name, i) => [
          { type: 'tool-call', id: `c${i}`, name, arguments: '{}', state: 'complete' },
          { type: 'tool-result', toolCallId: `c${i}`, content: '1' },
        ]),
      }) as UIMessage
    const show = (
      message: UIMessage,
      toolCall: Parameters<typeof PartRenderersProvider>[0]['renderers'],
    ): HTMLElement =>
      render(
        <TranscriptProvider status="ready">
          <PartRenderersProvider renderers={toolCall}>
            <Transcript>
              <TranscriptMessage message={message} />
            </Transcript>
          </PartRenderersProvider>
        </TranscriptProvider>,
      ).container

    // A named renderer is a card the caller built to be read: never folded, and it
    // breaks the run, so the lone built-in card after it does not group either.
    const own = show(parts(['book', 'b']), {
      toolCall: { book: () => <i data-testid="booking">booked</i> },
    })
    expect(own.querySelector('[data-slot=tool-call-group]')).toBeNull()
    expect(screen.getByTestId('booking').textContent).toBe('booked')

    // The `default` fallback stands in for the built-in card, so a run of it still folds.
    const fallback = show(parts(['a', 'b']), {
      toolCall: { default: () => <i data-testid="fallback">f</i> },
    })
    expect(fallback.querySelector('[data-slot=tool-call-group]')?.getAttribute('data-count')).toBe(
      '2',
    )
    await userEvent.click(screen.getByText('Ran 2 tools'))
    expect(screen.getAllByTestId('fallback')).toHaveLength(2)
  })

  it('transcriptError exposes the code', () => {
    const err = Object.assign(new Error('Stopped'), { code: 'aborted' })
    const { container } = render(
      <TranscriptProvider status="error">
        <TranscriptError error={err}>Stopped</TranscriptError>
      </TranscriptProvider>,
    )
    const el = container.querySelector('[data-slot=transcript-error]')!
    expect(el.getAttribute('role')).toBe('alert')
    expect(el.getAttribute('data-code')).toBe('aborted')
  })
})

describe('transcript frame', () => {
  const userTurn: UIMessage = { id: 'u1', role: 'user', parts: [{ type: 'text', content: 'hi' }] }
  const assistantTurn: UIMessage = {
    id: 'a1',
    role: 'assistant',
    parts: [{ type: 'text', content: 'hello' }],
  }

  it('anchors only the latest user turn by default, and none when anchorTurns is false', () => {
    const earlier: UIMessage = {
      id: 'u0',
      role: 'user',
      parts: [{ type: 'text', content: 'earlier' }],
    }
    const { unmount } = render(
      <TranscriptProvider status="ready">
        <Transcript>
          <TranscriptMessage message={earlier} />
          <TranscriptMessage message={assistantTurn} />
          <TranscriptMessage message={userTurn} />
        </Transcript>
      </TranscriptProvider>,
    )
    const anchors = Array.from(document.querySelectorAll('[data-scroll-anchor=true]')).map(e =>
      e.getAttribute('data-message-id'),
    )
    expect(anchors).toStrictEqual(['u1'])
    expect(
      document.querySelector('[data-role=assistant]')?.getAttribute('data-scroll-anchor'),
    ).toBe('false')
    unmount()
    render(
      <TranscriptProvider status="ready">
        <Transcript anchorTurns={false}>
          <TranscriptMessage message={userTurn} />
        </Transcript>
      </TranscriptProvider>,
    )
    expect(document.querySelector('[data-role=user]')?.getAttribute('data-scroll-anchor')).toBe(
      'false',
    )
  })

  it('renders after beside the viewport, outside the log', () => {
    render(
      <TranscriptProvider status="ready">
        <Transcript after={<button type="button">Jump</button>}>
          <TranscriptMessage message={userTurn} />
        </Transcript>
      </TranscriptProvider>,
    )
    const jump = screen.getByRole('button', { name: 'Jump' })
    expect(jump.closest('[role=log]')).toBeNull()
    expect(jump.closest('[data-slot=transcript]')).not.toBeNull()
  })

  it('folds a run of ordinary tool calls but lays provider-executed ones out flat', () => {
    const call = (id: string, name: string, providerExecuted?: boolean): unknown => ({
      type: 'tool-call',
      id,
      name,
      arguments: '{}',
      state: 'complete',
      output: {},
      ...(providerExecuted === true ? { metadata: { providerExecuted: true } } : {}),
    })
    const show = (parts: unknown[]): HTMLElement =>
      render(
        <TranscriptProvider status="ready">
          <Transcript>
            <TranscriptMessage message={{ id: 'a', role: 'assistant', parts } as UIMessage} />
          </Transcript>
        </TranscriptProvider>,
      ).container

    // Two calls the app ran: still one group, per spec G6.
    const grouped = show([call('c1', 'get_time'), call('c2', 'get_weather')])
    expect(grouped.querySelector('[data-slot=tool-call-group]')).not.toBeNull()

    // Two the provider ran: no group — nothing here ran them, and folding would
    // hide the only trace that the model went and searched.
    const flat = show([call('s1', 'web_search', true), call('s2', 'web_search', true)])
    expect(flat.querySelector('[data-slot=tool-call-group]')).toBeNull()
    expect(flat.querySelectorAll('[data-slot=tool-call-card]')).toHaveLength(2)
  })

  it('refuses to let wide content widen the column', () => {
    const { container } = render(
      <TranscriptProvider status="ready">
        <Transcript>
          <TranscriptMessage message={userTurn} />
        </Transcript>
      </TranscriptProvider>,
    )
    // jsdom does no layout, so the guarantee itself (viewport width unchanged by
    // a long code line) can only be measured in a browser — it was, on the
    // playground. What is assertable here is that the override survives: Base UI
    // gives the ScrollArea's content wrapper an inline `min-width: fit-content`,
    // and only this rule keeps a wide block from dragging the whole transcript
    // sideways.
    const viewport = container.querySelector('[data-slot=message-scroller-viewport]')
    expect(viewport?.className).toContain('*:[[role=presentation]]:min-inline-0!')
  })

  it('reaches renderers.toolResult for a result the tool-call scan walks past', () => {
    // The scan consumed interleaved `tool-result` parts and advanced `index`
    // past them, so a registered toolResult renderer was never dispatched.
    const message = {
      id: 'a2',
      role: 'assistant',
      parts: [
        {
          type: 'tool-call',
          id: 'c1',
          name: 'a',
          arguments: '{}',
          state: 'complete',
          output: { ok: 1 },
        },
        { type: 'tool-result', toolCallId: 'c1', name: 'a', content: '{"ok":1}' },
        { type: 'text', content: 'done' },
      ],
    } as unknown as UIMessage
    render(
      <TranscriptProvider status="ready">
        <PartRenderersProvider renderers={{ toolResult: () => <i data-testid="result">R</i> }}>
          <TranscriptParts message={message} />
        </PartRenderersProvider>
      </TranscriptProvider>,
    )
    expect(screen.getByTestId('result')).toBeTruthy()
  })
})
