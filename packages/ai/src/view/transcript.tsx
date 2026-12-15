'use client'
import type {
  ButtonProps,
  EmptyProps,
  MessageAlign,
  MessageScrollerDefaultScrollPosition,
  MessageScrollerViewportProps,
} from '@gedatou/cadenza-ui'
import {
  Bubble,
  BubbleContent,
  Button,
  cn,
  dataAttr,
  Empty,
  Marker,
  MarkerContent,
  Message,
  MessageContent,
  MessageFooter,
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@gedatou/cadenza-ui'
import type { ChatClientState, ChatInterrupt, UIMessage } from '@tanstack/ai-client'
import type { ToolCallPart, ToolResultPart } from '@tanstack/ai/client'
import type { MemoExoticComponent, ReactElement, ReactNode } from 'react'
import { Children, createContext, isValidElement, memo, use, useMemo } from 'react'

import { isThinkingComplete, sourcesOf } from '../runtime/messages'
import type { AnyToolApprovalInterrupt } from '../runtime/renderers'
import { usePartRenderers } from '../runtime/renderers'
import { ApprovalActions, ApprovalApprove, ApprovalDeny } from './approval'
import { Markdown } from './markdown'
import { MediaPart } from './media-part'
import { Reasoning } from './reasoning'
import { Sources } from './sources'
import { StructuredOutput } from './structured-output'
import { ToolCallCard, ToolCallGroup, ToolCallGroupTrigger } from './tool-call'

/* -------------------------------------------------------------------------- */
/* Provider                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * `ChatInterrupt`'s default generic folds the approval member away, and the
 * per-tool `ToolApprovalInterrupt<T>` instantiations do not unify (see
 * `AnyToolApprovalInterrupt`), so the transcript names the union itself.
 */
export type TranscriptInterrupt = ChatInterrupt | AnyToolApprovalInterrupt

export interface TranscriptContextValue {
  status: ChatClientState
  interrupts: readonly TranscriptInterrupt[]
}

const TranscriptContext = createContext<TranscriptContextValue | null>(null)
if (process.env.NODE_ENV !== 'production') TranscriptContext.displayName = 'TranscriptContext'

export interface TranscriptProviderProps {
  status: ChatClientState
  interrupts?: readonly TranscriptInterrupt[]
  children: ReactNode
}

const NO_INTERRUPTS: readonly TranscriptInterrupt[] = []

/** Hands `useChat()`'s run state to every Transcript part below it. */
export function TranscriptProvider({
  status,
  interrupts = NO_INTERRUPTS,
  children,
}: TranscriptProviderProps): ReactElement {
  const value = useMemo<TranscriptContextValue>(
    () => ({ status, interrupts }),
    [status, interrupts],
  )
  return <TranscriptContext value={value}>{children}</TranscriptContext>
}

export function useTranscript(): TranscriptContextValue {
  const value = use(TranscriptContext)
  if (value === null) {
    throw new Error(
      'cadenza-ai: TranscriptContext is missing. Transcript parts must be placed within <TranscriptProvider>.',
    )
  }
  return value
}

/* -------------------------------------------------------------------------- */
/* Transcript                                                                  */
/* -------------------------------------------------------------------------- */

export interface TranscriptProps extends Omit<
  MessageScrollerViewportProps,
  'className' | 'children'
> {
  children: ReactNode
  /** Follow new messages while the reader is at the end. Default true. */
  autoScroll?: boolean
  /** Where a freshly mounted transcript rests. Default `'end'`. */
  defaultScrollPosition?: MessageScrollerDefaultScrollPosition
  /**
   * Pin each sent user message to the top of the viewport and let the reply fill
   * the space below (the ChatGPT turn anchor). Default true. `false` keeps the
   * classic behaviour: the view stays at the end and follows the reply.
   */
  anchorTurns?: boolean
  /**
   * How much of the previous row stays visible above a freshly anchored user
   * message, in px. The scroller's default is 80 (a context cue); 0 pins the
   * message flush to the top, ChatGPT style.
   */
  previousPeek?: number
  /** Rendered beside the viewport, inside the frame — the place for `MessageScrollerButton`. */
  after?: ReactNode
  /** Lands on the scroller frame. */
  className?: string
}

interface TranscriptFrameContextValue {
  anchorTurns: boolean
  /** The one row that may anchor: the latest user message among the direct children, or null when none is found. */
  anchorId: string | null
}

const TranscriptFrameContext = createContext<TranscriptFrameContextValue>({
  anchorTurns: true,
  anchorId: null,
})
if (process.env.NODE_ENV !== 'production') {
  TranscriptFrameContext.displayName = 'TranscriptFrameContext'
}

/** Ran on the provider's side (Anthropic's or DeepSeek's server search), by the convention adapters stamp on the call. */
function providerExecuted(part: ToolCallPart): boolean {
  const metadata = (part as { metadata?: { providerExecuted?: unknown } }).metadata
  return metadata?.providerExecuted === true
}

/** The scrolling frame: `MessageScroller` with the house viewport, one row per `TranscriptMessage`. */
export function Transcript({
  children,
  autoScroll = true,
  defaultScrollPosition = 'end',
  anchorTurns = true,
  previousPeek,
  after,
  className,
  ...viewport
}: TranscriptProps): ReactElement {
  useTranscript()
  // Only the latest user message is an anchor. The scroller treats every anchor
  // it has not scrolled to as a pending target, and on a content change that
  // keeps the child count (the pending marker giving way to the reply row) it
  // scrolls to the first such anchor — with a loaded history that was the
  // oldest message, and the view jumped there the moment a reply arrived.
  const anchorId = useMemo(() => {
    let id: string | null = null
    // oxlint-disable-next-line react-extra/no-children-to-array -- lift contract, see below
    for (const child of Children.toArray(children)) {
      // By props, not by type: TranscriptMessage is declared below, and a caller's row wrapper that takes `message` should count too.
      if (isValidElement<{ message?: UIMessage }>(child) && child.props.message?.role === 'user') {
        id = child.props.message.id
      }
    }
    return id
  }, [children])
  const frame = useMemo<TranscriptFrameContextValue>(
    () => ({ anchorTurns, anchorId }),
    [anchorTurns, anchorId],
  )
  return (
    <TranscriptFrameContext value={frame}>
      <MessageScrollerProvider
        autoScroll={autoScroll}
        defaultScrollPosition={defaultScrollPosition}
        scrollPreviousItemPeek={previousPeek}
      >
        <MessageScroller
          data-slot="transcript"
          className={cn(`relative flex flex-1 flex-col min-block-0`, className)}
        >
          {/*
            Base UI's ScrollArea gives its content wrapper an inline
            `min-width: fit-content`, so anything wide scrolls the whole area
            sideways. A transcript must not work that way: one long line in a
            code fence — a URL, say — drags the entire column past the viewport
            and every sibling stretches with it, which reads as "the tool card
            is too wide". Zeroed, the column stays at the viewport's width and
            the wide block scrolls inside its own box, which is what `Markdown`
            already hands tables and code fences. `!` because the wrapper's
            width is an inline style.
          */}
          <MessageScrollerViewport {...viewport} className="*:[[role=presentation]]:min-inline-0!">
            <MessageScrollerContent className="flex flex-col gap-6 p-4">
              {children}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          {after}
        </MessageScroller>
      </MessageScrollerProvider>
    </TranscriptFrameContext>
  )
}

/* -------------------------------------------------------------------------- */
/* TranscriptMessage                                                           */
/* -------------------------------------------------------------------------- */

export interface TranscriptMessageProps {
  message: UIMessage
  /** Default: user rows end-aligned, everything else start-aligned. */
  align?: MessageAlign
  /** True for the row the current run is writing into. */
  streaming?: boolean
  /** Default: `<TranscriptParts message={message} />`. A `TranscriptActions` child is lifted into the footer. */
  children?: ReactNode
  className?: string
}

export interface TranscriptMessageState {
  role: string
  streaming: boolean
}

function TranscriptMessageImpl({
  message,
  align,
  streaming = false,
  children,
  className,
}: TranscriptMessageProps): ReactElement {
  const user = message.role === 'user'
  const { anchorTurns, anchorId } = use(TranscriptFrameContext)
  // Falls back to every user row when the frame could not see the rows (they were not direct children).
  const anchor = anchorTurns && user && (anchorId === null || anchorId === message.id)
  const parts: ReactNode[] = []
  const actions: ReactNode[] = []
  // oxlint-disable-next-line react-extra/no-children-for-each -- lift contract: a TranscriptActions child moves from the bubble to the footer
  Children.forEach(children, child => {
    if (isValidElement(child) && child.type === TranscriptActions) actions.push(child)
    else if (child !== null && child !== undefined && child !== false) parts.push(child)
  })
  return (
    <MessageScrollerItem
      messageId={message.id}
      scrollAnchor={anchor}
      data-slot="transcript-message"
      data-role={message.role}
      data-streaming={dataAttr(streaming)}
      // The vendored item opts into `content-visibility: auto` with a 10rem
      // placeholder. Relevance is decided asynchronously, so a row that just
      // mounted or just changed is laid out at 160px for one frame before its
      // real height returns — a visible flicker on every reply and a scroll
      // jump with it. Conversation rows are rendered in full instead.
      className={cn('[content-visibility:visible]', className)}
    >
      <Message align={align ?? (user ? 'end' : 'start')}>
        <MessageContent>
          {/* Bubble shrink-wraps its content; an assistant reply is prose plus cards, and a card must
              not widen as the text behind it streams in — so those rows take the full width up front. */}
          <Bubble
            variant={user ? 'muted' : 'ghost'}
            className={user ? undefined : `min-inline-full`}
          >
            <BubbleContent className={user ? undefined : 'min-inline-full'}>
              {parts.length > 0 ? parts : <TranscriptParts message={message} />}
            </BubbleContent>
          </Bubble>
          {actions}
        </MessageContent>
      </Message>
    </MessageScrollerItem>
  )
}

/** One row. Memoised so a streaming row re-renders alone. */
export const TranscriptMessage: MemoExoticComponent<typeof TranscriptMessageImpl> =
  memo(TranscriptMessageImpl)
if (process.env.NODE_ENV !== 'production') TranscriptMessage.displayName = 'TranscriptMessage'

/* -------------------------------------------------------------------------- */
/* TranscriptParts                                                             */
/* -------------------------------------------------------------------------- */

export interface TranscriptPartsProps {
  message: UIMessage
  className?: string
}

function isApproval(interrupt: TranscriptInterrupt): interrupt is AnyToolApprovalInterrupt {
  return interrupt.kind === 'tool-approval'
}

/** Dispatches every part of a message through the renderer registry and the default parts. */
export function TranscriptParts({ message, className }: TranscriptPartsProps): ReactElement {
  const { renderers, labels } = usePartRenderers()
  const { status, interrupts } = useTranscript()
  const results = useMemo(() => {
    const map = new Map<string, ToolResultPart>()
    for (const part of message.parts) {
      if (part.type === 'tool-result') map.set(part.toolCallId, part)
    }
    return map
  }, [message.parts])
  const lastIndex = message.parts.length - 1

  const renderTool = (part: ToolCallPart, index: number): ReactNode => {
    const result = results.get(part.id)
    const interrupt = interrupts.filter(isApproval).find(i => i.toolCallId === part.id)
    const streaming = status === 'streaming' && index === lastIndex
    const custom = renderers.toolCall?.[part.name] ?? renderers.toolCall?.default
    if (custom) return custom({ part, result, interrupt, streaming })
    // Only a live interrupt can be answered: an `approval-requested` part without one (history
    // restored after a reload) has nothing left to resume, so it shows no buttons.
    const approval: ReactNode =
      part.state === 'approval-requested' && interrupt ? (
        <ApprovalActions interrupt={interrupt}>
          <ApprovalApprove>{labels.approve}</ApprovalApprove>
          <ApprovalDeny>{labels.deny}</ApprovalDeny>
        </ApprovalActions>
      ) : null
    return (
      <ToolCallCard part={part} result={result} interrupt={interrupt} streaming={streaming}>
        {approval}
      </ToolCallCard>
    )
  }

  /**
   * The `tool-result` parts a tool-call scan walked past. They carry no node of
   * their own by default — the card renders the output — but a caller who
   * registers `renderers.toolResult` has asked for one, and the scan used to
   * advance `index` straight over them so that renderer was never reached.
   */
  const walkedResults = (from: number, to: number): ReactNode[] => {
    const render = renderers.toolResult
    if (!render) return []
    const out: ReactNode[] = []
    for (let i = from; i < to; i += 1) {
      const part = message.parts[i]
      if (part?.type === 'tool-result') {
        out.push(<div key={`tool-result-${i}`}>{render({ part })}</div>)
      }
    }
    return out
  }

  const ownsCard = (part: ToolCallPart): boolean => renderers.toolCall?.[part.name] !== undefined

  const nodes: ReactNode[] = []
  let index = 0
  while (index <= lastIndex) {
    const part = message.parts[index]
    if (part === undefined) break
    if (part.type === 'tool-call') {
      // A provider-executed call is not ours to fold: nothing here ran it, so
      // "Ran N tools" would be untrue, and a fold would hide the only trace the
      // reader has that the model went and searched. A call whose tool has its
      // own renderer (`renderers.toolCall[name]`) is not a log line either: the
      // caller built that card to be read — a booking, a summary, an alert —
      // and "Ran 3 tools" would hide it behind a click. Both lay out flat, one
      // row each, and never join a group; the fallback `default` renderer still
      // folds like the built-in card.
      if (providerExecuted(part) || ownsCard(part)) {
        nodes.push(<div key={part.id}>{renderTool(part, index)}</div>)
        let next = index + 1
        while (next <= lastIndex && message.parts[next]?.type === 'tool-result') next += 1
        nodes.push(...walkedResults(index + 1, next))
        index = next
        continue
      }
      // Consecutive tool calls (results interleaved) collapse into one group.
      const run: [ToolCallPart, number][] = []
      let cursor = index
      while (cursor <= lastIndex) {
        const next = message.parts[cursor]
        if (next?.type === 'tool-call') {
          // oxlint-disable-next-line max-depth -- the walk over one run of calls
          if (providerExecuted(next) || ownsCard(next)) break
          run.push([next, cursor])
        } else if (next?.type !== 'tool-result') {
          break
        }
        cursor += 1
      }
      const cards = run.map(([p, i]) => <div key={p.id}>{renderTool(p, i)}</div>)
      nodes.push(
        run.length > 1 ? (
          <ToolCallGroup key={`group-${index}`} count={run.length}>
            <ToolCallGroupTrigger>{labels.toolGroup(run.length)}</ToolCallGroupTrigger>
            {cards}
          </ToolCallGroup>
        ) : (
          cards[0]
        ),
        ...walkedResults(index, cursor),
      )
      index = cursor
      continue
    }
    const key = `${part.type}-${index}`
    switch (part.type) {
      case 'text': {
        const streaming = status === 'streaming' && index === lastIndex
        nodes.push(
          <div key={key}>
            {renderers.text ? (
              renderers.text({ part, message, streaming })
            ) : (
              <Markdown content={part.content} streaming={streaming} />
            )}
          </div>,
        )
        break
      }
      case 'thinking': {
        const complete = isThinkingComplete(message, index, status)
        // Reasoning times itself from mount; the label is copy, the seconds are its data.
        nodes.push(
          <div key={key}>
            {renderers.thinking ? (
              renderers.thinking({ part, complete })
            ) : (
              <Reasoning content={part.content} complete={complete}>
                {complete ? labels.thought : labels.thinking}
              </Reasoning>
            )}
          </div>,
        )
        break
      }
      case 'tool-result':
        if (renderers.toolResult) nodes.push(<div key={key}>{renderers.toolResult({ part })}</div>)
        break
      case 'image':
        nodes.push(
          <div key={key}>
            {renderers.image ? renderers.image({ part, message }) : <MediaPart part={part} />}
          </div>,
        )
        break
      case 'audio':
        nodes.push(
          <div key={key}>
            {renderers.audio ? renderers.audio({ part, message }) : <MediaPart part={part} />}
          </div>,
        )
        break
      case 'video':
        nodes.push(
          <div key={key}>
            {renderers.video ? renderers.video({ part, message }) : <MediaPart part={part} />}
          </div>,
        )
        break
      case 'document':
        nodes.push(
          <div key={key}>
            {renderers.document ? renderers.document({ part, message }) : <MediaPart part={part} />}
          </div>,
        )
        break
      case 'structured-output':
        nodes.push(
          <div key={key}>
            {renderers.structuredOutput ? (
              renderers.structuredOutput({ part })
            ) : (
              <StructuredOutput part={part} />
            )}
          </div>,
        )
        break
      case 'ui-resource':
        if (renderers.uiResource) nodes.push(<div key={key}>{renderers.uiResource({ part })}</div>)
        break
      // What an activity or a child run means is the app's to say, so neither has a built-in view.
      case 'activity':
        if (renderers.activity) nodes.push(<div key={key}>{renderers.activity({ part })}</div>)
        break
      case 'subagent':
        if (renderers.subagent) nodes.push(<div key={key}>{renderers.subagent({ part })}</div>)
        break
      default:
        break
    }
    index += 1
  }

  // A streaming row re-renders per chunk; unmemoised this walks every part
  // building a fresh array plus a Set each time, like `results` above.
  const sources = useMemo(() => sourcesOf(message), [message])
  return (
    <div data-slot="transcript-parts" className={cn('flex flex-col gap-3', className)}>
      {nodes}
      {sources.length > 0 && <Sources sources={sources}>{labels.sources(sources.length)}</Sources>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Actions / Empty / Pending / Error                                           */
/* -------------------------------------------------------------------------- */

export interface TranscriptActionsProps {
  children: ReactNode
  className?: string
}

/** The row's toolbar, hidden while a run streams. Place it as a child of `TranscriptMessage`. */
export function TranscriptActions({ children, className }: TranscriptActionsProps): ReactElement {
  const { status } = useTranscript()
  return (
    <MessageFooter>
      <div
        role="toolbar"
        data-slot="transcript-actions"
        data-hidden={dataAttr(status === 'streaming')}
        className={cn(`
          flex items-center gap-1
          data-hidden:invisible
        `, className)}
      >
        {children}
      </div>
    </MessageFooter>
  )
}

export type TranscriptActionProps = ButtonProps

export function TranscriptAction({ className, ...props }: TranscriptActionProps): ReactElement {
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      data-slot="transcript-action"
      className={className}
      {...props}
    />
  )
}

export type TranscriptEmptyProps = EmptyProps

export function TranscriptEmpty(props: TranscriptEmptyProps): ReactElement {
  return <Empty data-slot="transcript-empty" {...props} />
}

export interface TranscriptPendingProps {
  children: ReactNode
  className?: string
}

/** Shown between submit and the first chunk. */
export function TranscriptPending({ children, className }: TranscriptPendingProps): ReactElement {
  return (
    <Marker role="status" data-slot="transcript-pending" className={className}>
      <MarkerContent className="shimmer">{children}</MarkerContent>
    </Marker>
  )
}

export interface TranscriptErrorProps {
  error: Error
  children: ReactNode
  className?: string
}

export function TranscriptError({
  error,
  children,
  className,
}: TranscriptErrorProps): ReactElement {
  const code = (error as { code?: unknown }).code
  return (
    <div
      role="alert"
      data-slot="transcript-error"
      data-code={typeof code === 'string' ? code : undefined}
      className={cn(`
        rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive
      `, className)}
    >
      {children}
    </div>
  )
}
