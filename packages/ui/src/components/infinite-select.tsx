'use client'

import { AnimateIcon } from '@animate-ui/react/icons'
import { Combobox as AnimatedCombobox } from '@animate-ui/react/primitives/base-ui/combobox'
import { Effect } from '@animate-ui/react/primitives/effects/effect'
import { Highlight, HighlightItem } from '@animate-ui/react/primitives/effects/highlight'
import { motionTokens } from '@animate-ui/react/utils/motion'
import { Combobox } from '@base-ui/react/combobox'
import { SearchIcon } from '@gedatou/cadenza-icons'
import { useControllableState } from '@gedatou/cadenza-utils'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { createContext, use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { ChangeEventDetails } from '#lib/change-event-details'
import { createChangeEventDetails } from '#lib/change-event-details'
import { findComposedPart } from '#lib/find-part'
import { InfiniteSelectHostContext } from '#lib/infinite-select-host'
import { Kept, madeFrom } from '#lib/kept'
import { cn, dataAttr } from '#lib/utils'
import { Separator } from '#primitives/separator'

import { IndicatorCheck } from '../icons/indicator-check'
import type { ButtonProps } from './button'
import { Button } from './button'
import type { LoadingOverlayProps } from './loading-overlay'
import { LoadingOverlay } from './loading-overlay'
import type { ScrollAreaProps, ScrollAreaScrollbars } from './scroll-area'
import { ScrollArea } from './scroll-area'
import { Spinner } from './spinner'

/**
 * Searchable infinite-scrolling list panel, single or multi select.
 *
 * Base UI owns the behaviour: `Combobox.Root` in `inline` mode wires the search
 * input to the list with virtual focus (arrow keys navigate while the input
 * keeps DOM focus) and owns selection semantics. Filtering is *off*
 * (`filter={null}`) because it happens on the server — typing drives
 * `onInputValueChange`, the caller refetches, and the panel renders whatever comes
 * back. Rows can be virtualized with TanStack Virtual, and `onLoadMore` fires
 * from an intersection sentinel that trails the loaded rows. The panel renders
 * zero copy — empty/error messages come in through the slot children
 * (`InfiniteSelectEmpty` / `Error`), so i18n stays in the caller's layer;
 * loading is copyless by design, the List part's frosted `LoadingOverlay`.
 */
export interface InfiniteSelectOption {
  id: string
  label: ReactNode
  disabled?: boolean
}

/**
 * Why the selection changed. Base UI's Combobox reasons pass through whole
 * (`item-press`, `clear-press`, `escape-key`, …); `'none'` is programmatic.
 *
 * `'cancel-press'` is the one word not in Base UI's table: nothing upstream has
 * a draft, so nothing upstream has a word for throwing one away. It rides the
 * same channel as the footer's `clear-press` / `close-press` and only ever
 * reaches `onOpenChange` — a cancel commits nothing, so no value change fires.
 */
export type InfiniteSelectChangeEventReason =
  | Combobox.Root.ChangeEventReason
  | 'none'
  | 'cancel-press'

export type InfiniteSelectChangeEventDetails = ChangeEventDetails<InfiniteSelectChangeEventReason>

/**
 * Context handed to a custom item renderer. Unlike the DOM-level version this
 * replaces the row *content*, not the row: the `Combobox.Item` shell stays, so
 * keyboard navigation and selection wiring survive the override.
 */
export interface InfiniteSelectItemRenderParams<T> {
  item: T
  option: InfiniteSelectOption
  /**
   * Position in the currently loaded (server-filtered) list — a display
   * ordinal for ranks and zebra striping, not an identity: searching reshuffles
   * it. Identity is `option.id`. Provided because CSS ordinal selectors cannot
   * work across a virtualized window.
   */
  index: number
  // Base UI's item-state vocabulary, passed through whole: a custom renderer
  // gets the same states CSS gets as data-*.
  selected: boolean
  disabled: boolean
  selectionMode: 'single' | 'multiple'
}

/** The list-state props a data adapter must supply (a react-query wrapper, say). */
export interface InfiniteSelectAdapterProps<T> {
  items: T[]
  isLoading: boolean
  isFetchingNextPage: boolean
  hasNextPage: boolean
  isError: boolean
  onLoadMore: () => void
  onRetry: () => void
}

interface InfiniteSelectCommonProps<T> {
  /** Root accessible name; the List part falls back to it. */
  'aria-label'?: string
  items: T[]

  isLoading?: boolean
  isFetchingNextPage?: boolean
  hasNextPage?: boolean
  isError?: boolean

  onLoadMore?: () => void
  onRetry?: () => void

  // The search text. The root hosts Base UI's Combobox, which context-wires any
  // Input / List descendants — that is what lets the parts compose freely as
  // children. The callback is Base UI's own, details included — `reason`
  // distinguishes typing from clearing from an item press backfilling.
  inputValue?: string
  onInputValueChange?: (value: string, eventDetails: Combobox.Root.ChangeEventDetails) => void

  /**
   * Identifies the selection when a form is submitted: with a `name` the panel
   * renders `<input type="hidden">` per selected id (one input for single
   * mode). Plain hidden inputs, not Base UI's focusable visually-hidden one —
   * that machinery exists for native validation and autofill, neither of which
   * a server-filtered panel participates in.
   */
  name?: string

  /**
   * Placeholder for the default composition's input group, doubling as its
   * accessible name — the same word `InfiniteCombobox` uses. Ignored once you
   * write your own children.
   */
  searchPlaceholder?: string

  getOption: (item: T) => InfiniteSelectOption

  /**
   * Virtualize rows with TanStack Virtual: only the visible window plus
   * overscan reaches the DOM. Off by default — a few hundred rows don't need
   * it. Lives on the root rather than the List because Base UI has to know too:
   * with rows missing from the DOM it navigates by the value list instead of by
   * DOM order.
   */
  virtualized?: boolean
  /**
   * Fixed pixel height of every virtualized row. Heights come from this number,
   * never from DOM measurement, so a custom `renderItem` taller than the default
   * must set it accordingly. Ignored when `virtualized` is off.
   */
  rowHeight?: number

  className?: string
  /**
   * The composition channel: parts (`InfiniteSelectInputGroup` /
   * `InfiniteSelectList`), state slots (`InfiniteSelectEmpty` / `Error`) and
   * the footer bar, in caller order. Not writing it renders the default
   * composition — input group + list (the default-presence rule); writing it
   * takes the whole channel over. The base renders no copy of its own either
   * way.
   */
  children?: ReactNode
}

/**
 * Props of the input-group part (Base UI's word for an input plus its
 * adornments — `Combobox.InputGroup` is the native sibling). `value` /
 * `onValueChange` are not reopened here: the root owns the query and the input
 * claims it from context, so a second channel would only be a way to sever it.
 */
export interface InfiniteSelectInputGroupProps extends Omit<ComponentProps<'div'>, 'children'> {
  /**
   * Placeholder for the default input, doubling as the field's accessible
   * name. No default copy: the base renders zero visible text of its own.
   * Without it (and without an `aria-label`) the accessible name falls back
   * to `'Search'` — a safety net, not copy, since it never renders.
   */
  placeholder?: string
  /**
   * Focus the input on mount. Off by default (an inline panel must not steal
   * page focus); popover hosts pass it so typing works the moment the panel
   * opens — `InfiniteCombobox` does.
   */
  autoFocus?: boolean
  /** Replaces the default composition (icon + input). */
  children?: ReactNode
}

/** Props of the option-list part. */
export interface InfiniteSelectListProps<T = unknown> {
  /** Accessible name for the listbox. Falls back to the root `aria-label`. */
  'aria-label'?: string
  /**
   * Replaces the default row content while keeping selection and focus.
   *
   * The keyboard/pointer highlight is deliberately absent from the params: it is
   * Base UI's to own and it is not readable during render. Style it off
   * `data-highlighted` on the row instead — that is the real API.
   */
  renderItem?: (params: InfiniteSelectItemRenderParams<T>) => ReactNode
  /**
   * How far ahead of the visible bottom the next page starts loading, in
   * viewport heights. Larger values make the loading state rarer at the cost of
   * eager requests.
   */
  loadMoreScrollOffset?: number
  maxListHeight?: number
  /** Scrollbar visibility for the list: always shown, shown on hover, or none. */
  scrollbars?: ScrollAreaScrollbars
  /**
   * Class for the scroll container around the list. Function form receives the
   * ScrollArea root's Base UI state (`scrolling`, the overflow flags) — the
   * list's own container is a Base UI slot, not a plain div.
   */
  className?: ScrollAreaProps['className']
  /** Class for the listbox element itself. Function form receives Base UI's list state. */
  listClassName?: ComponentProps<typeof Combobox.List>['className']
  /** Class for every row. Function form receives Base UI's item state. */
  itemClassName?: ComponentProps<typeof Combobox.Item>['className']
}

/**
 * Controlled/uncontrolled selection props, discriminated on `selectionMode`
 * (an enum, same as our DataTable — never a `multiple` boolean).
 */
export type ControllableSelectionProps<TItem = unknown> =
  | {
      selectionMode: 'multiple'
      value?: string[]
      defaultValue?: string[]
      /**
       * `ids` is the authoritative selection (every toggled id), while `items`
       * only holds the objects that were actually loaded — a preselected id from
       * an unloaded page has an id but no item. Persist `ids`, not `items`.
       * `eventDetails.cancel()` rejects the change.
       */
      onValueChange?: (
        items: TItem[],
        ids: string[],
        eventDetails: InfiniteSelectChangeEventDetails,
      ) => void
    }
  | {
      selectionMode?: 'single'
      /** Controlled selected id. `null` is the controlled empty value — `undefined` means uncontrolled. */
      value?: string | null
      defaultValue?: string
      onValueChange?: (item: TItem | null, eventDetails: InfiniteSelectChangeEventDetails) => void
    }

export type InfiniteSelectProps<T> = InfiniteSelectCommonProps<T> & ControllableSelectionProps<T>

const EMPTY_IDS: string[] = []

/**
 * Controlled-ness is `value !== undefined`, Base UI's judgment: `undefined`
 * belongs to "uncontrolled", and a controlled single select clears with `null`
 * — never with `undefined`, which would read as handing control back.
 *
 * Module scope so the memos below can depend on the raw prop alone.
 */
function normalizeIds(value: string | string[] | null | undefined): string[] {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

// ── Hooks layer: the selection state that drives the panel, exported for
//    headless composition. ──

export interface InfiniteSelectSelectionState<T> {
  /** The authoritative selection — unloaded pages included. */
  selectedIds: string[]
  /** Selected item objects, loaded pages only (cross-page cache). */
  selectedItems: T[]
  /**
   * Feed Base UI's `onValueChange` with this — its details pass straight
   * through. Driving it yourself means constructing the details too
   * (`createChangeEventDetails('none')` for a programmatic change): the second
   * argument is never optional, same as every other change callback here.
   */
  onValueChange: (
    value: string | string[] | null,
    eventDetails: InfiniteSelectChangeEventDetails,
  ) => void
}

/**
 * Controllable selection + the cross-page item cache + the Base UI value →
 * business `onValueChange` translation. `InfiniteSelect` consumes it internally;
 * a custom composition can drive its own list with it.
 */
export function useInfiniteSelectSelection<T>(
  options: ControllableSelectionProps<T> & {
    items: T[]
    getOption: (item: T) => InfiniteSelectOption
  },
): InfiniteSelectSelectionState<T> {
  const { items, getOption } = options
  const isMultiple = options.selectionMode === 'multiple'

  // Memoised because `normalizeIds` mints a fresh array every call, and the
  // controlled-state guard compares by identity: an honest uncontrolled caller
  // would otherwise trip "the defaultValue changed after mount" on every single
  // render, and every downstream useMemo keyed on `selectedIds` would go stale
  // just as often.
  const valueIds = useMemo(
    () => (options.value === undefined ? undefined : normalizeIds(options.value)),
    [options.value],
  )
  const defaultValueIds = useMemo(
    () => (options.defaultValue === undefined ? undefined : normalizeIds(options.defaultValue)),
    [options.defaultValue],
  )
  const [selectedIds, setSelectedIds] = useControllableState<string[]>({
    value: valueIds,
    defaultValue: defaultValueIds,
    fallback: EMPTY_IDS,
  })

  // `ids` from onValueChange is authoritative; this cache only echoes item
  // objects for ids whose page happens to be loaded. Search can swap `items`
  // wholesale, so selected objects are remembered across pages here.
  const selectedItemsCacheRef = useRef<Map<string, T>>(new Map())
  if (isMultiple) {
    for (const item of items) {
      const id = getOption(item).id
      // oxlint-disable-next-line react/refs -- render-time cache keyed by id; filling it twice changes nothing
      if (selectedIds.includes(id)) selectedItemsCacheRef.current.set(id, item)
    }
  }

  const onValueChange = (
    value: string | string[] | null,
    eventDetails: InfiniteSelectChangeEventDetails,
  ): void => {
    const ids = value === null ? [] : Array.isArray(value) ? value : [value]

    // The user callback runs before the state write; cancel() skips it. When
    // the details came from Base UI, the same flag also stops Base UI's own
    // post-callback handling — one cancel, every layer.
    if (options.selectionMode === 'multiple') {
      // Staging additions before the callback so the emitted `items` resolve;
      // pruning waits for the commit.
      for (const item of items) {
        const id = getOption(item).id
        if (ids.includes(id)) selectedItemsCacheRef.current.set(id, item)
      }
      const nextItems = ids
        .map(id => selectedItemsCacheRef.current.get(id))
        .filter((entry): entry is T => entry !== undefined)
      options.onValueChange?.(nextItems, ids, eventDetails)
      if (eventDetails.isCanceled) return
      // Map 迭代器允许边遍历边删,无需先拷贝
      for (const id of selectedItemsCacheRef.current.keys()) {
        if (!ids.includes(id)) selectedItemsCacheRef.current.delete(id)
      }
      setSelectedIds(ids)
      return
    }

    const id = ids[0]
    options.onValueChange?.(
      id === undefined ? null : (items.find(item => getOption(item).id === id) ?? null),
      eventDetails,
    )
    if (eventDetails.isCanceled) return
    // Controlled mode makes this a no-op (the hook only mirrors props there).
    setSelectedIds(ids)
  }

  const selectedItems = selectedIds
    // oxlint-disable-next-line react/refs -- render-time cache keyed by id; filling it twice changes nothing
    .map(id => selectedItemsCacheRef.current.get(id))
    .filter((entry): entry is T => entry !== undefined)

  return { selectedIds, selectedItems, onValueChange }
}

// ── Wiring context: the root provides data + selection, the parts consume, so
//    parts compose in caller order as plain children. ──

export interface InfiniteSelectContextValue<T = unknown> {
  items: T[]
  getOption: (item: T) => InfiniteSelectOption
  selectionMode: 'single' | 'multiple'
  selectedIds: string[]
  /**
   * The list has rows to show (loaded, no error, non-empty) — Base UI's Field
   * word for "has content", not a coined `hasItems`.
   */
  filled: boolean
  // Verbatim mirrors of the adapter contract props, kept in react-query's word
  // forms on purpose: a custom part reads them and hands them back to the same
  // adapter. The exemption covers these two, nothing derived.
  hasNextPage: boolean
  isFetchingNextPage: boolean
  onLoadMore?: (() => void) | undefined
  virtualized: boolean
  rowHeight: number
  /** Root-level accessible name — the List part's fallback. */
  'aria-label'?: string | undefined
  /** Lifted from a composed `InfiniteSelectLoadingOverlay`; the List renders it. */
  loadingOverlayProps?: InfiniteSelectLoadingOverlayProps | undefined
  /** Lifted from a composed `InfiniteSelectNoMore`; the List renders it. */
  noMoreProps?: InfiniteSelectNoMoreProps | undefined
  /** Lifted from a composed `InfiniteSelectLoadingMore`; the List renders it. */
  loadingMoreProps?: InfiniteSelectLoadingMoreProps | undefined
}

const InfiniteSelectContext = createContext<InfiniteSelectContextValue | null>(null)
if (process.env.NODE_ENV !== 'production') {
  InfiniteSelectContext.displayName = 'InfiniteSelectContext'
}

// The highlighted option's id, for the List's gliding highlight only. Private
// on purpose: the public word for the highlight stays `data-highlighted`.
const HighlightedIdContext = createContext<string | null>(null)

/** Read the panel wiring inside custom parts. Throws outside `InfiniteSelect`. */
export function useInfiniteSelectContext<T = unknown>(): InfiniteSelectContextValue<T> {
  const ctx = use(InfiniteSelectContext)
  if (ctx === null) {
    throw new Error(
      'cadenza-ui: InfiniteSelectContext is missing. InfiniteSelect parts must be placed within <InfiniteSelect>.',
    )
  }
  return ctx as InfiniteSelectContextValue<T>
}

/** Shared status container for the state slots: `role=status` announces changes. */
export function InfiniteSelectStatus({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      className={cn('px-2 py-3 text-sm text-muted-foreground', className)}
      data-slot="infinite-select-status"
      role="status"
      {...props}
    />
  )
}

// ── State slots: context-driven, zero copy in the base. States are mutually
//    exclusive, so at most one InfiniteSelectStatus renders at a time. ──
// Bare adjectives: the react-query word forms stop at the adapter props, they
// do not travel inward.
interface InfiniteSelectStateContextValue {
  loading: boolean
  error: boolean
  empty: boolean
  onRetry?: (() => void) | undefined
}

const InfiniteSelectStateContext = createContext<InfiniteSelectStateContextValue | null>(null)
if (process.env.NODE_ENV !== 'production') {
  InfiniteSelectStateContext.displayName = 'InfiniteSelectStateContext'
}

function useInfiniteSelectState(): InfiniteSelectStateContextValue {
  const ctx = use(InfiniteSelectStateContext)
  if (ctx === null) {
    throw new Error(
      'cadenza-ui: InfiniteSelectStateContext is missing. InfiniteSelect parts must be placed within <InfiniteSelect>.',
    )
  }
  return ctx
}

/** Empty slot: renders its children when the list has no results. */
export function InfiniteSelectEmpty(props: ComponentProps<'div'>): ReactElement | null {
  const { empty } = useInfiniteSelectState()
  return empty ? <InfiniteSelectStatus {...props} /> : null
}

export type InfiniteSelectLoadingOverlayProps = Omit<LoadingOverlayProps, 'loading'>

/**
 * Slotted customization for the built-in loading overlay: compose it anywhere
 * in the panel's children and the List part renders your props over the list
 * region — `children` replace the centred spinner, `className` tunes the
 * frost. A marker part: it renders nothing where written (an
 * absolute overlay cannot live in the panel's flow), and `loading` stays
 * the base's wiring. Direct child or inside a Fragment only — a custom
 * wrapper hides it.
 */
export function InfiniteSelectLoadingOverlay(_props: InfiniteSelectLoadingOverlayProps): null {
  return null
}

export type InfiniteSelectLoadingMoreProps = ComponentProps<'div'>

/**
 * Slotted customization for the next-page indicator: while a page is fetching,
 * the List part renders a row at the end of the scrolled content. The default
 * is a Spinner — a mark, not a sentence, because the base ships zero copy.
 * Compose this to replace it:
 *
 * ```tsx
 * <InfiniteSelectLoadingMore>加载更多…</InfiniteSelectLoadingMore>
 * ```
 *
 * In-flow on purpose: prefetch fires a viewport ahead, so a user at the top
 * never sees it — only someone at the bottom, exactly when it is relevant.
 *
 * A marker like `InfiniteSelectNoMore`: composing it is customization, not a
 * switch. Leave it out and the Spinner still renders.
 */
export function InfiniteSelectLoadingMore(_props: InfiniteSelectLoadingMoreProps): null {
  return null
}

export type InfiniteSelectNoMoreProps = ComponentProps<'div'>

/**
 * Slotted customization for the end-of-list mark: once every page is loaded,
 * the List part renders a terminal row at the end of the scrolled content so
 * the list visibly *ends* instead of just stopping. The default is a fading
 * rule — a mark, not a sentence, because the base ships zero copy. Compose
 * this to replace it with your own text:
 *
 * ```tsx
 * <InfiniteSelectNoMore>没有更多数据</InfiniteSelectNoMore>
 * ```
 *
 * A marker like `InfiniteSelectLoadingOverlay`: it renders nothing where
 * written, and composing it is customization, not a switch — leave it out and
 * the default rule still renders. Direct child or inside a Fragment only.
 *
 * It rides the scroll flow *outside* the listbox element, so it never counts
 * as an option: no `aria-setsize` distortion and nothing extra for
 * `getAllByRole('option')` to find.
 */
export function InfiniteSelectNoMore(_props: InfiniteSelectNoMoreProps): null {
  return null
}

/** Error slot: container for the error copy plus `InfiniteSelectRetry`. */
export function InfiniteSelectError({
  className,
  ...props
}: ComponentProps<'div'>): ReactElement | null {
  const { error } = useInfiniteSelectState()
  return error ? (
    <InfiniteSelectStatus
      className={cn(`flex flex-col items-center gap-2 py-4`, className)}
      {...props}
    />
  ) : null
}

/** Retry button: wired to the panel's `onRetry`; renders nothing without one. */
export function InfiniteSelectRetry({ onClick, ...props }: ButtonProps): ReactElement | null {
  const { onRetry } = useInfiniteSelectState()
  if (!onRetry) return null
  return (
    <Button
      data-slot="infinite-select-retry"
      onClick={event => {
        onRetry()
        onClick?.(event)
      }}
      size="sm"
      type="button"
      variant="outline"
      {...props}
    />
  )
}

export function InfiniteSelect<T>(props: InfiniteSelectProps<T>): ReactElement {
  const {
    items,
    isLoading = false,
    isFetchingNextPage = false,
    hasNextPage = false,
    isError = false,
    onLoadMore,
    onRetry,
    inputValue,
    onInputValueChange,
    getOption,
    name,
    searchPlaceholder,
    virtualized = false,
    rowHeight = 32,
    'aria-label': ariaLabel,
    className,
    children,
  } = props

  const selectionMode = props.selectionMode ?? 'single'
  const isMultiple = selectionMode === 'multiple'
  const { selectedIds, onValueChange } = useInfiniteSelectSelection<T>(props)
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const host = use(InfiniteSelectHostContext)

  // One loading look everywhere: `isLoading` always renders the List part's
  // frosted LoadingOverlay — over the results when a reload keeps them on
  // screen (react-query placeholderData), over a min-height blank while the
  // first page is still coming. Only errors unmount the list.
  const isEmpty = !isLoading && !isError && items.length === 0
  const filled = !isError && items.length > 0

  // Provider value memoised (the house rule): the wiring context feeds every
  // part, and an unstable object would re-render them all per keystroke of
  // unrelated state. The marker-part lookups live inside so `children` is
  // their honest dependency.
  const contextValue = useMemo<InfiniteSelectContextValue<T>>(
    () => ({
      items,
      getOption,
      selectionMode,
      selectedIds,
      filled,
      hasNextPage,
      isFetchingNextPage,
      onLoadMore,
      virtualized,
      rowHeight,
      'aria-label': ariaLabel,
      loadingOverlayProps: findComposedPart(children, InfiniteSelectLoadingOverlay),
      noMoreProps: findComposedPart(children, InfiniteSelectNoMore),
      loadingMoreProps: findComposedPart(children, InfiniteSelectLoadingMore),
    }),
    [
      items,
      getOption,
      selectionMode,
      selectedIds,
      filled,
      hasNextPage,
      isFetchingNextPage,
      onLoadMore,
      virtualized,
      rowHeight,
      ariaLabel,
      children,
    ],
  )

  const stateContextValue = useMemo<InfiniteSelectStateContextValue>(
    () => ({ loading: isLoading, error: isError, empty: isEmpty, onRetry }),
    [isLoading, isError, isEmpty, onRetry],
  )

  const panelProps = {
    className: cn(`
      flex flex-col rounded-md border border-border bg-popover text-popover-foreground shadow-md
      inline-full
    `, className),
    'data-empty': dataAttr(isEmpty),
    'data-error': dataAttr(isError),
    'data-loading': dataAttr(isLoading),
    'data-slot': 'infinite-select',
  }
  const content = (
    <HighlightedIdContext value={highlightedId}>
      {children ?? (
        <>
          <InfiniteSelectInputGroup placeholder={searchPlaceholder} />
          <InfiniteSelectList />
        </>
      )}
    </HighlightedIdContext>
  )
  const hiddenInputs =
    name !== undefined &&
    (isMultiple ? (
      selectedIds.map(id => <input key={id} name={name} type="hidden" value={id} />)
    ) : (
      <input name={name} type="hidden" value={selectedIds[0] ?? ''} />
    ))

  const root = (inner: ReactNode): ReactElement => (
    <InfiniteSelectStateContext value={stateContextValue}>
      <InfiniteSelectContext value={contextValue as InfiniteSelectContextValue}>
        <AnimatedCombobox.Root
          // Standalone: `inline` + a pinned `open`, no popup of its own — the
          // list is just part of the panel. Under a host (InfiniteCombobox)
          // the root is the popup's, and the host owns open state.
          {...(host
            ? { open: host.open, onOpenChange: host.onOpenChange, modal: host.modal }
            : {
                inline: true,
                open: true,
                onItemHighlighted: (value: string | undefined) => setHighlightedId(value ?? null),
              })}
          // Our filtering is the server's: typing drives onInputValueChange, the
          // caller refetches, and `items` is already the answer. Leaving Base
          // UI's client filter on would filter the results a second time.
          filter={null}
          inputValue={inputValue}
          items={items.map(item => getOption(item).id)}
          multiple={isMultiple}
          value={isMultiple ? selectedIds : (selectedIds[0] ?? null)}
          virtualized={virtualized}
          onInputValueChange={onInputValueChange}
          onValueChange={onValueChange}
        >
          {inner}
        </AnimatedCombobox.Root>
      </InfiniteSelectContext>
    </InfiniteSelectStateContext>
  )

  return host ? (
    <>
      {root(host.wrap(<div {...panelProps}>{content}</div>))}
      {hiddenInputs}
    </>
  ) : (
    <div {...panelProps}>
      {root(content)}
      {hiddenInputs}
    </div>
  )
}

/** The input-group part: animate-ui's `Combobox.Input` plus the icon, wired by the root. */
export function InfiniteSelectInputGroup({
  placeholder,
  autoFocus = false,
  className,
  children,
  ...props
}: InfiniteSelectInputGroupProps): ReactElement {
  return (
    // Hovering the search row plays the search icon (animate-ui's).
    <AnimateIcon animateOnHover asChild>
      <div
        className={cn('flex items-center gap-2 border-be border-border px-3', className)}
        data-slot="infinite-select-input-group"
        {...props}
      >
        {children ?? (
          <>
            <SearchIcon
              className="shrink-0 text-muted-foreground block-4 inline-4"
              data-slot="infinite-select-input-group-icon"
            />
            {/* animate-ui's, as in ComboboxInput: it swaps the text when a
              pick rewrites it and tells the popup the pick did so. */}
            <AnimatedCombobox.Input
              aria-label={placeholder ?? 'Search'}
              autoFocus={autoFocus}
              className="
                flex-1 bg-transparent py-2 text-sm/5 text-popover-foreground outline-none
                min-inline-0
                placeholder:text-muted-foreground
                [&::-webkit-search-cancel-button]:appearance-none
              "
              data-slot="infinite-select-input"
              placeholder={placeholder}
              type="search"
            />
          </>
        )}
      </div>
    </AnimateIcon>
  )
}

/**
 * Fires `onLoadMore` when it scrolls into view, a viewport-height early by
 * default. This is the whole of infinite scroll here: an empty div trailing the
 * rows, *outside* the listbox so it is never mistaken for an option.
 *
 * An observer rather than a scroll handler because the sentinel's position is
 * what matters, not the scroll offset — under virtualization the offset says
 * nothing about how many rows are left.
 */
function LoadMoreSentinel({
  onLoadMore,
  isFetchingNextPage,
  scrollOffset,
}: {
  onLoadMore: (() => void) | undefined
  isFetchingNextPage: boolean
  scrollOffset: number
}): ReactElement {
  const ref = useRef<HTMLDivElement>(null)
  // Read at fire time so a re-render never has to re-arm the observer.
  const latestRef = useRef({ onLoadMore, isFetchingNextPage })
  // oxlint-disable-next-line react/refs -- latest-value ref: handlers and effects read it, render never does
  latestRef.current = { onLoadMore, isFetchingNextPage }

  useEffect(() => {
    const node = ref.current
    const viewport = node?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (!node || !viewport) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !latestRef.current.isFetchingNextPage) {
          latestRef.current.onLoadMore?.()
        }
      },
      { root: viewport, rootMargin: `0px 0px ${scrollOffset * 100}% 0px` },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [scrollOffset])

  return <div aria-hidden data-slot="infinite-select-load-more-sentinel" ref={ref} />
}

// animate-ui's row stagger, the one its popup plays on open: 0.3s on the soft
// ease, rows sliding 8px in from the side out of a 4px blur, 33ms apart —
// closer together past ten rows. The timings are internal to animate-ui
// (internal/stagger.js), so they are restated here.
const ARRIVAL_TRANSITION = { duration: 0.3, ease: motionTokens.ease.soft }
const ARRIVAL_STEP_MS = 33
const ARRIVAL_CALM = 10
const NO_ARRIVALS: ReadonlyMap<string, number> = new Map()

/**
 * Plays animate-ui's row entrance on a row a page has just appended. Decided
 * once, at mount: a row the virtualizer remounts on scroll just shows, and
 * the element tree never changes under a mounted row.
 */
function Arrival({
  delay,
  children,
}: {
  delay: number | undefined
  children: ReactElement
}): ReactElement {
  const [arriving] = useState(delay !== undefined)
  const ref = useRef<HTMLDivElement>(null)
  return arriving ? (
    <Effect
      blur={{ initialBlur: 4 }}
      data-slot="infinite-select-arrival"
      delay={delay}
      fade
      // The blur settles at `blur(0px)`, which is still a filter, and a
      // filter keeps the row in a stacking context of its own. The gliding
      // highlight inside it (z-index -1, meant to pass under every row)
      // would then paint over the text of the rows before it. Motion
      // writes that final value inline after this callback runs, so the
      // reset is an important class keyed to a mark Motion never touches.
      className="data-arrived:filter-none!"
      onAnimationComplete={() => ref.current?.setAttribute('data-arrived', '')}
      ref={ref}
      slide={{ direction: 'left', offset: 8 }}
      transition={ARRIVAL_TRANSITION}
    >
      {children}
    </Effect>
  ) : (
    children
  )
}

/** The option-list part: ScrollArea + Base UI `Combobox.List`, virtualized on demand. */
export function InfiniteSelectList<T = unknown>(
  props: InfiniteSelectListProps<T>,
): ReactElement | null {
  const {
    renderItem,
    loadMoreScrollOffset = 1,
    maxListHeight = 256,
    scrollbars,
    className,
    listClassName,
    itemClassName,
    'aria-label': ariaLabelProp,
  } = props

  const ctx = useInfiniteSelectContext<T>()
  const {
    items,
    getOption,
    selectionMode,
    selectedIds,
    filled,
    hasNextPage,
    isFetchingNextPage,
    onLoadMore,
    virtualized,
    rowHeight,
    loadingOverlayProps,
    noMoreProps,
    loadingMoreProps,
  } = ctx
  const { loading } = useInfiniteSelectState()
  const isMultiple = selectionMode === 'multiple'
  const ariaLabel = ariaLabelProp ?? ctx['aria-label']

  const viewportRef = useRef<HTMLDivElement>(null)
  // oxlint-disable-next-line react/incompatible-library -- not compiled by React Compiler, and the result is not memoised
  const virtualizer = useVirtualizer({
    count: virtualized ? items.length : 0,
    estimateSize: () => rowHeight,
    getScrollElement: () => viewportRef.current,
    // The viewport's height is `maxListHeight` until it is measured. Without
    // this the first window is computed against a zero-height rect and renders
    // nothing — on the server, and anywhere ResizeObserver has not fired yet.
    initialRect: { width: 0, height: maxListHeight },
    overscan: 8,
  })
  const virtualItems = virtualizer.getVirtualItems()

  // A new batch of rows starts at the top — the same rule the table follows.
  // Typing replaces the results wholesale, and keeping the old offset would
  // drop the user into the middle of a fresh result set. The tell is the first
  // option's id: loading the next page keeps it, a new search does not.
  const firstItemId = items[0] === undefined ? undefined : getOption(items[0]).id
  const previousFirstItemIdRef = useRef(firstItemId)
  useLayoutEffect(() => {
    if (previousFirstItemIdRef.current === firstItemId) return
    previousFirstItemIdRef.current = firstItemId
    if (viewportRef.current !== null) viewportRef.current.scrollTop = 0
  }, [firstItemId])

  // The gliding highlight. In a host's popup it is animate-ui's own: the popup
  // lifts the row's `data-highlighted` background off and glides a copy of it.
  // Standalone there is no popup, so animate-ui's Highlight effect stands in,
  // in parent mode: one surface, measured onto the row Base UI highlights —
  // virtualized rows included, since it never unmounts with them.
  const inPopup = use(InfiniteSelectHostContext) !== null
  const highlightedId = use(HighlightedIdContext)
  const glide = (rows: ReactNode, containerClassName: string): ReactNode =>
    inPopup ? (
      rows
    ) : (
      <Highlight
        className="rounded-lg bg-muted"
        click={false}
        containerClassName={containerClassName}
        controlledItems
        mode="parent"
        value={highlightedId}
      >
        {rows}
      </Highlight>
    )

  // Rows a page appends arrive the way the popup's rows do on open. Only
  // appends: the first option kept its id (the same tell as the scroll reset
  // above) and new ids showed up. A new search replaces the list — no
  // arrival — and the first render has none either: the popup's own stagger
  // covers it. The map is cleared right after the commit it lands in, so only
  // the rows mounted with the page play it.
  const [arrivals, setArrivals] = useState({ items, delays: NO_ARRIVALS })
  if (arrivals.items !== items) {
    const before = new Set(arrivals.items.map(item => getOption(item).id))
    const added = before.has(firstItemId ?? '')
      ? items.map(item => getOption(item).id).filter(id => !before.has(id))
      : []
    const step =
      added.length > ARRIVAL_CALM
        ? ARRIVAL_STEP_MS * Math.sqrt(ARRIVAL_CALM / added.length)
        : ARRIVAL_STEP_MS
    setArrivals({
      items,
      delays: added.length > 0 ? new Map(added.map((id, i) => [id, i * step])) : NO_ARRIVALS,
    })
  }
  useEffect(() => {
    if (arrivals.delays.size > 0)
    // One extra render per page landed, and it has to come after the commit:
    // the arriving rows read their delay while mounting in it.
    {
      setArrivals(current => ({ ...current, delays: NO_ARRIVALS }))
    }
  }, [arrivals.delays])

  // This render, to the rows: what they share is compared once for all of them.
  const pass = {}

  // One for all rows, and the same one between renders: a function
  // `itemClassName` makes `cn` return a new function on every call.
  const rowClassName = useMemo(
    () =>
      cn(
        // Positioned, so it paints above the gliding surface. No color
        // transition: in a popup animate-ui lifts the row's own background the
        // moment it lights, and a transition would turn that lift into a 150ms
        // fade — the row's own fill showing beside the gliding one.
        `
          group/option relative flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5
          text-sm/5 text-popover-foreground outline-none select-none
        `,
        inPopup && 'data-highlighted:bg-muted',
        `
          data-selected:not-data-highlighted:bg-muted/50
          data-disabled:cursor-not-allowed data-disabled:opacity-50
        `,
        itemClassName,
      ),
    [inPopup, itemClassName],
  )

  const renderOption = (item: T, index: number): ReactElement => {
    const option = getOption(item)
    const content = renderItem
      ? renderItem({
          item,
          option,
          index,
          selected: selectedIds.includes(option.id),
          disabled: option.disabled ?? false,
          selectionMode,
        })
      : option.label
    const row = (
      <AnimatedCombobox.Item
        className={rowClassName}
        data-slot="infinite-select-item"
        disabled={option.disabled}
        value={option.id}
      >
        {renderItem ? (
          content
        ) : (
          <>
            {/* State lives on the row's data-selected (Base UI writes it);
                    the box reads it through CSS, and a custom itemClassName
                    sees the same channel. The checks are animate-ui's item
                    indicators: drawn in on select, erased on deselect. */}
            {isMultiple && (
              <span
                aria-hidden
                data-slot="infinite-select-checkbox"
                className="
                  flex shrink-0 items-center justify-center rounded-sm border border-input
                  bg-background transition-colors block-4 inline-4
                  group-data-selected/option:border-primary group-data-selected/option:bg-primary
                  group-data-selected/option:text-primary-foreground
                "
              >
                <AnimatedCombobox.ItemIndicator render={<span className="flex" />}>
                  <IndicatorCheck className="block-3 inline-3" />
                </AnimatedCombobox.ItemIndicator>
              </span>
            )}
            <span className="flex-1 truncate min-inline-0">{content}</span>
            {!isMultiple && (
              <AnimatedCombobox.ItemIndicator
                render={<span className="flex shrink-0 text-primary block-4 inline-4" />}
              >
                <IndicatorCheck className="block-4 inline-4" />
              </AnimatedCombobox.ItemIndicator>
            )}
          </>
        )}
      </AnimatedCombobox.Item>
    )
    return (
      // The list renders for every keystroke in the search field, for every
      // pick, and three times over for a page that lands (its rows' arrival).
      <Kept from={madeFrom(content, renderItem ?? getOption, item)} key={option.id} pass={pass}>
        <Arrival delay={arrivals.delays.get(option.id)}>
          {inPopup ? (
            row
          ) : (
            <HighlightItem asChild value={option.id}>
              {row}
            </HighlightItem>
          )}
        </Arrival>
      </Kept>
    )
  }

  // First page still coming: nothing exists to size the list yet, so the
  // shell gets a minimum height for the frosted overlay to show on. Same
  // look as a refresh — one loading visual everywhere.
  if (!filled) {
    return loading ? (
      <div className="relative min-block-24" data-slot="infinite-select-list-container">
        <LoadingOverlay {...loadingOverlayProps} loading />
      </div>
    ) : null
  }

  return (
    // The overlay must cover the visible viewport, not scroll with the rows —
    // hence the positioned shell around the ScrollArea rather than inside it.
    // The search field stays outside on purpose: typing is what drives the
    // refresh, covering the input would interrupt it.
    <div className="relative" data-slot="infinite-select-list-container">
      <ScrollArea
        className={className}
        // Mask only. The fade looks for items inside lists and groups, not a
        // listbox, so the sentinel and status rows beside it would turn the
        // whole list into one item that blurs as a block; and a shrunk or
        // blurred row gets a stacking context, which lets the gliding
        // highlight inside it paint over the rows before it.
        fade={{ blur: 0, shrink: 0 }}
        scrollbars={scrollbars}
        viewportClassName="overscroll-contain"
        viewportRef={viewportRef}
        viewportStyle={{ maxHeight: maxListHeight }}
      >
        <Combobox.List
          aria-label={ariaLabel}
          className={cn(
            'flex flex-col gap-0.5 p-1 outline-none',
            virtualized && 'relative block gap-0 p-0',
            listClassName,
          )}
          data-slot="infinite-select-list"
        >
          {virtualized ? (
            <div className="relative inline-full" style={{ height: virtualizer.getTotalSize() }}>
              {glide(
                virtualItems.map(virtualItem => {
                  const item = items[virtualItem.index]
                  if (item === undefined) return null
                  // Placed by offset, not `transform`: a transform gives
                  // every row a stacking context, and the popup's gliding
                  // highlight inside a row would then paint over the text of
                  // the rows before it.
                  return (
                    <div
                      key={virtualItem.key}
                      className="absolute inset-s-0 px-1 inline-full"
                      style={{ height: virtualItem.size, insetBlockStart: virtualItem.start }}
                    >
                      {renderOption(item, virtualItem.index)}
                    </div>
                  )
                }),
                'block-full',
              )}
            </div>
          ) : (
            // The standalone glide's container is one more box between the
            // list and its rows; it takes the list's gap so `listClassName`
            // still spaces them.
            glide(
              items.map((item, index) => renderOption(item, index)),
              'flex flex-col gap-[inherit]',
            )
          )}
        </Combobox.List>

        {hasNextPage ? (
          <>
            <LoadMoreSentinel
              isFetchingNextPage={isFetchingNextPage}
              scrollOffset={loadMoreScrollOffset}
              onLoadMore={onLoadMore}
            />
            {isFetchingNextPage && (
              <div data-slot="infinite-select-load-more" {...loadingMoreProps} className={cn(`
                flex items-center justify-center py-1.5 text-center text-xs text-muted-foreground
              `, loadingMoreProps?.className)}>
                {/* A default, not an optional extra: without it the next
                        page would arrive with no feedback at all. A Spinner is
                        the copyless default, same rule as LoadingOverlay. */}
                {loadingMoreProps?.children ?? (
                  <Spinner aria-hidden className="block-3.5 inline-3.5" />
                )}
              </div>
            )}
          </>
        ) : (
          // Every page is in: the list visibly ends instead of just stopping.
          <div data-slot="infinite-select-no-more" {...noMoreProps} className={cn(`
            flex items-center justify-center py-3 text-center text-xs text-muted-foreground
          `, noMoreProps?.className)}>
            {noMoreProps?.children ?? <span aria-hidden className={`
              bg-linear-to-r from-transparent via-muted-foreground/40 to-transparent block-px
              inline-24
            `} data-slot="infinite-select-no-more-rule" />}
          </div>
        )}
      </ScrollArea>
      <LoadingOverlay {...loadingOverlayProps} loading={loading} />
    </div>
  )
}

// ── Footer actions (clear/close): the context lives in this base layer because
//    infinite-combobox already imports this file — hosting the hook up there
//    would make the import cycle. The combobox only fills the value. ──

/** Selection actions available inside the footer. The combobox supplies them. */
export interface InfiniteSelectActions<T = unknown> {
  /** Currently selected item objects (loaded pages only). */
  selectedItems: T[]
  /** Authoritative selected ids. */
  selectedIds: string[]
  /** Clear the selection. Details default to reason `'none'`. */
  clear: (eventDetails?: InfiniteSelectChangeEventDetails) => void
  /** Close the popover host, if there is one. */
  close: (eventDetails?: InfiniteSelectChangeEventDetails) => void
  /**
   * Throw the draft away and close, committing nothing — the opposite of
   * `close` under `commitOnClose`, where closing *is* the commit. With no draft
   * to discard (single mode, or multi without `commitOnClose`) there is nothing
   * to undo and it is plainly `close`; hand-fed providers can pass `close`.
   */
  cancel: (eventDetails?: InfiniteSelectChangeEventDetails) => void
}

const InfiniteSelectActionsContext = createContext<InfiniteSelectActions | null>(null)
if (process.env.NODE_ENV !== 'production') {
  InfiniteSelectActionsContext.displayName = 'InfiniteSelectActionsContext'
}

/**
 * Feeds the footer parts their actions. `InfiniteCombobox` fills it in for you
 * — reach for this only when you skip the convenience layer and build a popover
 * around the bare `InfiniteSelect` yourself, which is the one case where
 * nothing else supplies `clear` / `close` (the docs' "动作上下文" section shows
 * it). It lives in this file rather than in infinite-combobox.tsx only because
 * hosting it up there would make an import cycle.
 */
export function InfiniteSelectActionsProvider<T>({
  value,
  children,
}: {
  value: InfiniteSelectActions<T>
  children: ReactNode
}): ReactElement {
  return <InfiniteSelectActionsContext value={value}>{children}</InfiniteSelectActionsContext>
}

export function useInfiniteSelectActions<T = unknown>(): InfiniteSelectActions<T> {
  const ctx = use(InfiniteSelectActionsContext)
  if (ctx === null) {
    throw new Error(
      'cadenza-ui: InfiniteSelectActionsContext is missing. Footer action parts must be placed within <InfiniteCombobox>.',
    )
  }
  return ctx as InfiniteSelectActions<T>
}

/** Footer bar: the row of actions under the list. */
export function InfiniteSelectFooter({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      className={cn('flex items-center border-bs border-border', className)}
      data-slot="infinite-select-footer"
      {...props}
    />
  )
}

/** Divider between footer actions. Vertical, sized by the footer's height. */
export function InfiniteSelectFooterSeparator({
  className,
  ...props
}: ComponentProps<typeof Separator>): ReactElement {
  return (
    <Separator
      className={className}
      data-slot="infinite-select-footer-separator"
      orientation="vertical"
      {...props}
    />
  )
}

/**
 * Clears the selection and closes the popover. Label via children. `Clear` is
 * the vocabulary word for this role (`Combobox.Clear`), never `ClearButton` —
 * named action parts carry the role, not the element.
 */
export function InfiniteSelectClear({ className, onClick, ...props }: ButtonProps): ReactElement {
  const { clear, close } = useInfiniteSelectActions()
  return (
    <Button
      className={cn('flex-1 rounded-none rounded-es-lg', className)}
      data-slot="infinite-select-clear"
      onClick={event => {
        clear(createChangeEventDetails('clear-press', event.nativeEvent))
        close(createChangeEventDetails('close-press', event.nativeEvent))
        onClick?.(event)
      }}
      size="sm"
      type="button"
      variant="ghost"
      {...props}
    />
  )
}

/**
 * Closes the popover, which commits the draft under `commitOnClose` — "close
 * and submit" is exactly the vocabulary's `Close` (`Dialog.Close`), so no
 * `Confirm` coinage.
 */
export function InfiniteSelectClose({ className, onClick, ...props }: ButtonProps): ReactElement {
  const { close } = useInfiniteSelectActions()
  return (
    <Button
      className={cn('flex-1 rounded-none rounded-ee-lg', className)}
      data-slot="infinite-select-close"
      onClick={event => {
        close(createChangeEventDetails('close-press', event.nativeEvent))
        onClick?.(event)
      }}
      size="sm"
      type="button"
      variant="ghost"
      {...props}
    />
  )
}

/**
 * Discards the draft and closes — the counterpart to `Close` under
 * `commitOnClose`. Not `Clear`: clearing commits an empty selection, cancelling
 * commits nothing at all and puts the applied selection back.
 *
 * No corner radius of its own, unlike `Clear`/`Close`: this one is as likely to
 * sit mid-footer as at an end, and the popover's `overflow-hidden` rounds off
 * whichever button lands on the edge anyway.
 */
export function InfiniteSelectCancel({ className, onClick, ...props }: ButtonProps): ReactElement {
  const { cancel } = useInfiniteSelectActions()
  return (
    <Button
      className={cn('flex-1 rounded-none', className)}
      data-slot="infinite-select-cancel"
      onClick={event => {
        cancel(createChangeEventDetails('cancel-press', event.nativeEvent))
        onClick?.(event)
      }}
      size="sm"
      type="button"
      variant="ghost"
      {...props}
    />
  )
}
