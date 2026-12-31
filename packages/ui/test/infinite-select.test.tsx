import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { useState } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type {
  InfiniteSelectItemRenderParams,
  InfiniteSelectListProps,
  InfiniteSelectOption,
  InfiniteSelectProps,
} from '../src/components/infinite-select'
import {
  InfiniteSelect,
  InfiniteSelectEmpty,
  InfiniteSelectError,
  InfiniteSelectInputGroup,
  InfiniteSelectList,
  InfiniteSelectLoadingMore,
  InfiniteSelectLoadingOverlay,
  InfiniteSelectNoMore,
  InfiniteSelectRetry,
} from '../src/components/infinite-select'

beforeAll(() => {
  // Base UI's ScrollArea polls viewport.getAnimations(), absent in jsdom.
  Element.prototype.getAnimations = () => []
  // jsdom measures everything as 0×0, and TanStack Virtual computes its window
  // from the scroll element's rect — a zero-height viewport yields an empty
  // window and no rows at all. Giving the prototype a size is what makes
  // windowing observable here; a real browser needs none of this.
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 256,
  })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 288,
  })
  HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 288,
      bottom: 256,
      width: 288,
      height: 256,
      toJSON: () => ({}),
    }
  }
})

function getOption(item: { id: string; label: string }): InfiniteSelectOption {
  return {
    id: item.id,
    label: item.label,
  }
}

// State slots: context-driven, self-rendering per panel state. The base has
// zero copy — all text below comes from these children. The List part joins
// the same composition channel (composed parts, caller order).
const slots = (
  <>
    <InfiniteSelectList />
    <InfiniteSelectEmpty>No results</InfiniteSelectEmpty>
    <InfiniteSelectError>
      Failed
      <InfiniteSelectRetry>Retry</InfiniteSelectRetry>
    </InfiniteSelectError>
  </>
)

describe('infiniteSelect state slots', () => {
  it('shows the empty slot when there are no items (and nothing else)', () => {
    render(
      <InfiniteSelect getOption={getOption} items={[]}>
        {slots}
      </InfiniteSelect>,
    )
    expect(screen.getByText('No results')).not.toBeNull()
    expect(screen.queryByText('Failed')).toBeNull()
  })

  it('frosts a min-height shell while first-page loading — one loading look, no copy', () => {
    render(
      <InfiniteSelect getOption={getOption} isLoading items={[]}>
        {slots}
      </InfiniteSelect>,
    )
    expect(screen.queryByText('No results')).toBeNull()
    const shell = document.querySelector('[data-slot="infinite-select-list-container"]')
    expect(shell?.className).toContain('min-block-24')
    expect(
      shell?.querySelector('[data-slot="loading-overlay"]')?.getAttribute('data-loading'),
    ).toBe('')
  })

  it('keeps the list under a frosted overlay on refresh — never the loading slot', () => {
    // isLoading with results on screen (react-query placeholderData) used to
    // unmount the whole list; now the rows stay put and frost over.
    render(
      <InfiniteSelect getOption={getOption} isLoading items={[{ id: '1', label: 'Alice' }]}>
        {slots}
      </InfiniteSelect>,
    )
    expect(screen.getByText('Alice')).not.toBeNull()
    const overlay = document.querySelector('[data-slot="loading-overlay"]')
    expect(overlay?.getAttribute('data-loading')).toBe('')
  })

  it('lifts a composed LoadingOverlay part into the list shell — fragment included', () => {
    // The marker renders null where written; the List renders its props at
    // the one position an absolute overlay works. Wrapped in a fragment on
    // purpose: slot channels routinely are.
    render(
      <InfiniteSelect getOption={getOption} isLoading items={[{ id: '1', label: 'Alice' }]}>
        <InfiniteSelectList />
        {/* oxlint-disable-next-line react/jsx-no-useless-fragment -- the fragment is what is being tested */}
        <>
          <InfiniteSelectLoadingOverlay className="backdrop-blur-lg">
            <span data-testid="brand">品牌加载</span>
          </InfiniteSelectLoadingOverlay>
        </>
      </InfiniteSelect>,
    )
    const overlay = document.querySelector('[data-slot="loading-overlay"]')
    expect(overlay?.className).toContain('backdrop-blur-lg')
    expect(screen.getByTestId('brand')).not.toBeNull()
    expect(overlay?.querySelector('[data-slot="spinner"]')).toBeNull()
  })

  it('shows the error slot with a retry button wired to onRetry', async () => {
    const onRetry = vi.fn()
    render(
      <InfiniteSelect getOption={getOption} isError items={[]} onRetry={onRetry}>
        {slots}
      </InfiniteSelect>,
    )
    expect(screen.getByText('Failed')).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('renders items and hides state slots when loaded', () => {
    render(
      <InfiniteSelect getOption={getOption} items={[{ id: '1', label: 'Alice' }]}>
        {slots}
      </InfiniteSelect>,
    )
    expect(screen.getByText('Alice')).not.toBeNull()
    expect(screen.queryByText('No results')).toBeNull()
  })

  it('retry slot renders nothing when onRetry is absent', () => {
    render(
      <InfiniteSelect getOption={getOption} isError items={[]}>
        {slots}
      </InfiniteSelect>,
    )
    expect(screen.getByText('Failed')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })
})

describe('infiniteSelect selection', () => {
  const items = [
    { id: 'a', label: 'Alice' },
    { id: 'b', label: 'Bob' },
  ]

  it('renders an aria listbox with options', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(screen.getByRole('listbox')).not.toBeNull()
    // Exactly the data rows. The end-of-list mark and the load-more sentinel
    // live OUTSIDE the listbox element, so they are not options and never
    // distort aria-setsize — unlike React Aria's loader rows, which had to be
    // non-selectable `role="option"` elements because a listbox may only
    // contain options.
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(document.querySelectorAll('[data-slot="infinite-select-item"]')).toHaveLength(2)
  })

  // animate-ui lifts a lit row's own background to transparent and glides a
  // copy; a color transition on the row turns that lift into a visible fade,
  // two highlights at once.
  it('gives rows no color transition to fight the gliding highlight', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    for (const option of screen.getAllByRole('option')) {
      expect(option.className).not.toMatch(/\btransition/)
    }
  })

  it('single: reports the picked item, and re-clicking it keeps it picked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <InfiniteSelect getOption={getOption} items={items} onValueChange={onChange}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )

    await user.click(screen.getByRole('option', { name: 'Alice' }))
    expect(onChange).toHaveBeenLastCalledWith(
      items[0],
      expect.objectContaining({ reason: 'item-press' }),
    )

    // Base UI does not toggle a single selection off by re-clicking it — once
    // a value is picked the control has one, the way a native <select> does.
    // Clearing goes through the footer's clear action. (React Aria toggled it
    // back to undefined here.)
    await user.click(screen.getByRole('option', { name: 'Alice' }))
    expect(onChange).toHaveBeenLastCalledWith(items[0], expect.anything())
    expect(screen.getByRole('option', { name: 'Alice', selected: true })).not.toBeNull()
  })

  it('multi: keeps preselected ids whose items were never loaded', async () => {
    // value=['x'] but only a/b are loaded — x has an id and no item object.
    // Toggling 'a' must yield ids ['x','a'], not collapse to ['a'].
    const onChange = vi.fn()
    render(
      <InfiniteSelect
        getOption={getOption}
        items={items}
        selectionMode="multiple"
        onValueChange={onChange}
        value={['x']}
      >
        <InfiniteSelectList />
      </InfiniteSelect>,
    )

    await userEvent.click(screen.getByRole('option', { name: 'Alice' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    const [loadedItems, ids] = onChange.mock.calls[0] as [unknown[], string[]]
    expect([...ids].sort()).toStrictEqual(['a', 'x'])
    // Only the loaded object echoes back.
    expect(loadedItems).toStrictEqual([items[0]])
  })

  it('single: a controlled value clears with null — undefined belongs to "uncontrolled"', () => {
    const { rerender } = render(
      <InfiniteSelect getOption={getOption} items={items} value="a">
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(screen.getByRole('option', { name: 'Alice', selected: true })).not.toBeNull()

    rerender(
      <InfiniteSelect getOption={getOption} items={items} value={null}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(screen.getByRole('option', { name: 'Alice', selected: false })).not.toBeNull()
  })

  // TanStack Virtual computes its window from real layout, and jsdom reports
  // none — so the window itself is browser-verified (10000 rows → 16 in the
  // DOM). What jsdom can see is the spacer the virtualizer sizes from the row
  // count, which is proof the virtualizer is live and wired to the data.
  it('virtualized: sizes the scroll height from the whole loaded list', () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }))
    render(
      <InfiniteSelect getOption={getOption} items={many} rowHeight={32} virtualized>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    const spacer = document.querySelector<HTMLElement>('[data-slot="infinite-select-list"] > div')
    expect(spacer?.style.height).toBe('32000px')
    // Not the plain path: there is one spacer, not a thousand rows in flow.
    expect(document.querySelectorAll('[data-slot="infinite-select-item"]').length).toBeLessThan(
      1000,
    )
  })

  // The sentinel fires from an IntersectionObserver, which jsdom's stub can
  // never trip — so what is testable here is which tail element is present, in
  // both render paths. The trigger distance is browser-verified.
  it.each([true, false])(
    'the tail row switches from load-more to end-of-list (virtualized: %s)',
    virtualized => {
      // Enough rows to overflow the list either way; the count is not under test.
      const many = Array.from({ length: 100 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }))
      const loadMore = '[data-slot="infinite-select-load-more"]'
      const noMore = '[data-slot="infinite-select-no-more"]'
      const { container, rerender } = render(
        <InfiniteSelect
          getOption={getOption}
          hasNextPage
          items={many}
          virtualized={virtualized}
          onLoadMore={vi.fn()}
        >
          <InfiniteSelectList />
        </InfiniteSelect>,
      )
      // More to come and not fetching: only the invisible sentinel, no visible row.
      expect(
        container.querySelector('[data-slot="infinite-select-load-more-sentinel"]'),
      ).not.toBeNull()
      expect(container.querySelector(loadMore)).toBeNull()
      expect(container.querySelector(noMore)).toBeNull()

      rerender(
        <InfiniteSelect
          getOption={getOption}
          hasNextPage
          isFetchingNextPage
          items={many}
          virtualized={virtualized}
          onLoadMore={vi.fn()}
        >
          <InfiniteSelectList />
          <InfiniteSelectLoadingMore>loading…</InfiniteSelectLoadingMore>
        </InfiniteSelect>,
      )
      expect(container.querySelector(loadMore)?.textContent).toBe('loading…')
      expect(container.querySelector(noMore)).toBeNull()

      // No indicator passed: the row still renders, with the copyless default.
      // The default is required, not decorative — without it the next page would
      // land with no feedback at all.
      rerender(
        <InfiniteSelect
          getOption={getOption}
          hasNextPage
          isFetchingNextPage
          items={many}
          virtualized={virtualized}
          onLoadMore={vi.fn()}
        >
          <InfiniteSelectList />
        </InfiniteSelect>,
      )
      expect(container.querySelector(`${loadMore} [data-slot="spinner"]`)).not.toBeNull()

      rerender(
        <InfiniteSelect
          getOption={getOption}
          items={many}
          virtualized={virtualized}
          onLoadMore={vi.fn()}
        >
          <InfiniteSelectList />
        </InfiniteSelect>,
      )
      expect(container.querySelector(loadMore)).toBeNull()
      // Default: a mark, not a sentence — the base ships zero copy.
      expect(container.querySelector(noMore)?.textContent).toBe('')
      expect(container.querySelector('[data-slot="infinite-select-no-more-rule"]')).not.toBeNull()
    },
  )

  it("rows a page appends arrive with animate-ui's entrance; a new search does not", () => {
    const page = (from: number, to: number): { id: string; label: string }[] =>
      Array.from({ length: to - from }, (_, i) => ({
        id: `i${from + i}`,
        label: `Item ${from + i}`,
      }))
    const arriving = (): string[] =>
      [...document.querySelectorAll('[data-slot="infinite-select-arrival"]')].map(
        wrapper => wrapper.textContent ?? '',
      )
    const { rerender } = render(
      <InfiniteSelect getOption={getOption} items={page(0, 2)}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(arriving()).toStrictEqual([])

    rerender(
      <InfiniteSelect getOption={getOption} items={page(0, 4)}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(arriving()).toStrictEqual(['Item 2', 'Item 3'])

    rerender(
      <InfiniteSelect getOption={getOption} items={page(10, 12)}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(arriving()).toStrictEqual([])
  })

  it('infiniteSelectNoMore replaces the default end-of-list mark, and only then', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectList />
        <InfiniteSelectNoMore>没有更多数据</InfiniteSelectNoMore>
      </InfiniteSelect>,
    )
    expect(document.querySelector('[data-slot="infinite-select-no-more"]')?.textContent).toBe(
      '没有更多数据',
    )
    expect(document.querySelector('[data-slot="infinite-select-no-more-rule"]')).toBeNull()
  })

  it('no end-of-list mark while a next page exists or the list is empty', () => {
    const { rerender } = render(
      <InfiniteSelect getOption={getOption} hasNextPage items={items} onLoadMore={vi.fn()}>
        <InfiniteSelectList />
        <InfiniteSelectNoMore>没有更多数据</InfiniteSelectNoMore>
      </InfiniteSelect>,
    )
    expect(document.querySelector('[data-slot="infinite-select-no-more"]')).toBeNull()

    rerender(
      <InfiniteSelect getOption={getOption} items={[]}>
        <InfiniteSelectList />
        <InfiniteSelectNoMore>没有更多数据</InfiniteSelectNoMore>
      </InfiniteSelect>,
    )
    expect(document.querySelector('[data-slot="infinite-select-no-more"]')).toBeNull()
  })

  it('renderItem receives the loaded-list index', () => {
    const many = Array.from({ length: 3 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }))
    const renderWithIndex = ({
      option,
      index,
    }: {
      option: InfiniteSelectOption
      index: number
    }): string => `#${index} ${option.label as string}`

    render(
      <InfiniteSelect getOption={getOption} items={many}>
        <InfiniteSelectList renderItem={renderWithIndex} />
      </InfiniteSelect>,
    )
    expect(screen.getByText('#2 Item 2')).not.toBeNull()
  })

  it('multi: marks selected options with aria-selected', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items} selectionMode="multiple" value={['b']}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(screen.getByRole('option', { name: 'Bob', selected: true })).not.toBeNull()
    expect(screen.getByRole('option', { name: 'Alice', selected: false })).not.toBeNull()
  })

  it('names the search input from its placeholder', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectInputGroup />
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(screen.getByRole('combobox', { name: 'Search' })).not.toBeNull()
  })

  it('lets children replace the search composition', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectInputGroup>
          <span data-testid="custom-search">自定义搜索</span>
        </InfiniteSelectInputGroup>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(screen.getByTestId('custom-search')).not.toBeNull()
    expect(document.querySelector('[data-slot="infinite-select-search-input"]')).toBeNull()
  })

  it('renders no placeholder copy by default — the aria fallback never shows', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectInputGroup />
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    const input = screen.getByRole('combobox', { name: 'Search' })
    expect(input.getAttribute('placeholder')).toBeNull()
  })

  it('hands renderItem the full render-prop vocabulary', () => {
    let captured: unknown
    render(
      <InfiniteSelect getOption={getOption} items={items} value="a">
        <InfiniteSelectList
          renderItem={params => {
            if (params.option.id === 'a') captured = params
            return params.option.label
          }}
        />
      </InfiniteSelect>,
    )
    expect(captured).toMatchObject({
      index: 0,
      selected: true,
      disabled: false,
      selectionMode: 'single',
    })
  })

  it('styles the listbox and the rows through their own outlets, function form included', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items} value="b">
        <InfiniteSelectList
          itemClassName={({ selected }) => (selected ? 'opacity-25' : 'opacity-75')}
          listClassName="tracking-widest"
        />
      </InfiniteSelect>,
    )
    expect(document.querySelector('[data-slot="infinite-select-list"]')?.className).toContain(
      'tracking-widest',
    )
    expect(screen.getByRole('option', { name: 'Bob' }).className).toContain('opacity-25')
    expect(screen.getByRole('option', { name: 'Alice' }).className).toContain('opacity-75')
  })

  it('serializes into a form through name — one hidden input per selected id', () => {
    const { rerender } = render(
      <InfiniteSelect
        getOption={getOption}
        items={items}
        name="composer"
        selectionMode="multiple"
        value={['a', 'x']}
      >
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    const hidden = [
      ...document.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="composer"]'),
    ]
    // Every selected id serializes — the unloaded 'x' included, ids are authoritative.
    expect(hidden.map(input => input.value)).toStrictEqual(['a', 'x'])

    rerender(
      <InfiniteSelect getOption={getOption} items={items} selectionMode="multiple" value={['a']}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    // No name, no inputs: absence is the decision, not a leak.
    expect(document.querySelector('input[type="hidden"]')).toBeNull()
  })

  it('single mode serializes the one value, empty string when cleared', () => {
    const { rerender } = render(
      <InfiniteSelect getOption={getOption} items={items} name="composer" value="a">
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(document.querySelector<HTMLInputElement>('input[name="composer"]')?.value).toBe('a')
    rerender(
      <InfiniteSelect getOption={getOption} items={items} name="composer" value={null}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(document.querySelector<HTMLInputElement>('input[name="composer"]')?.value).toBe('')
  })

  it('default composition: no children renders the input group and the list', () => {
    render(<InfiniteSelect getOption={getOption} items={items} searchPlaceholder="搜索作曲家" />)
    // The input group with its placeholder-as-name (Base UI's Combobox.Input
    // maps to role=combobox), and the listbox with the options.
    expect(screen.getByRole('combobox', { name: '搜索作曲家' })).not.toBeNull()
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })

  it('a new result set scrolls the list back to the top, appending does not', () => {
    const { container, rerender } = render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    // jsdom has no layout, so scrollTop is a no-op there: give the viewport a
    // real accessor and watch what the list writes to it.
    const viewport = container.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (viewport === null) throw new Error('no viewport')
    let scrollTop = 240
    Object.defineProperty(viewport, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (next: number) => {
        scrollTop = next
      },
    })

    // Next page appended: same first option, so the reading position stays.
    rerender(
      <InfiniteSelect getOption={getOption} items={[...items, { id: 'c', label: 'Clara' }]}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(scrollTop).toBe(240)

    // A search replaces the results wholesale — back to the first row.
    rerender(
      <InfiniteSelect getOption={getOption} items={[{ id: 'd', label: 'Debussy' }]}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    expect(scrollTop).toBe(0)
  })

  it('written children take the whole channel over — no implicit parts', () => {
    render(
      <InfiniteSelect getOption={getOption} items={items}>
        <InfiniteSelectList />
      </InfiniteSelect>,
    )
    // Only what was written: the list, no input group.
    expect(document.querySelector('[data-slot="infinite-select-input-group"]')).toBeNull()
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })
})

describe('infiniteSelect rows', () => {
  interface City {
    id: string
    label: string
  }
  const cities = (count: number): City[] =>
    Array.from({ length: count }, (_, index) => ({ id: `c${index}`, label: `City ${index}` }))
  const all = cities(6)

  const onRender = vi.fn<(text: string) => void>()

  /** Stands in for what a row is made of, and reports each of its renders. */
  function Probe({ text, onPress }: { text: string; onPress: () => void }): ReactElement {
    onRender(text)
    return (
      <button type="button" onClick={onPress}>
        {text}
      </button>
    )
  }

  type Row = InfiniteSelectItemRenderParams<City>
  type Props = Partial<InfiniteSelectProps<City>> &
    Pick<InfiniteSelectListProps<City>, 'itemClassName'> & {
      renderItem?: (row: Row) => ReactElement
    }

  function cityRow({ item, selected }: Row): ReactElement {
    return <Probe text={selected ? `${item.label} picked` : item.label} onPress={() => {}} />
  }

  /** The page around the list, holding the search text as an app does. */
  function Picker({ props }: { props: (count: number) => Props }): ReactElement {
    const [count, setCount] = useState(0)
    const [text, setText] = useState('')
    const { itemClassName, renderItem = cityRow, ...rest } = props(count)
    return (
      <>
        <button type="button" onClick={() => setCount(count + 1)}>
          page
        </button>
        <InfiniteSelect<City>
          {...({
            getOption,
            inputValue: text,
            items: all,
            onInputValueChange: setText,
            ...rest,
          } as InfiniteSelectProps<City>)}
        >
          <InfiniteSelectInputGroup placeholder="Search" />
          <InfiniteSelectList<City> itemClassName={itemClassName} renderItem={renderItem} />
        </InfiniteSelect>
      </>
    )
  }

  it('stay as they are when the next page lands below them', async () => {
    render(<Picker props={count => ({ items: all.slice(0, count === 0 ? 4 : 6) })} />)
    onRender.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'page' }))
    // The new ones, once more when their entrance has begun.
    expect(new Set(onRender.mock.calls.flat())).toStrictEqual(new Set(['City 4', 'City 5']))
  })

  it('stay as they are while the search text changes', async () => {
    const itemClassName = ({ selected }: { selected: boolean }): string =>
      selected ? 'font-bold' : ''
    render(<Picker props={() => ({ itemClassName })} />)
    onRender.mockClear()
    await userEvent.type(screen.getByRole('combobox'), 'ci')
    expect(onRender).not.toHaveBeenCalled()
  })

  it('stay as they are when another one is picked', async () => {
    render(<Picker props={() => ({ selectionMode: 'multiple', defaultValue: [] })} />)
    onRender.mockClear()
    await userEvent.click(screen.getByText('City 2'))
    expect(onRender.mock.calls).toStrictEqual([['City 2 picked']])
  })

  it('take the callbacks of a new renderItem, however alike the rows look', async () => {
    const onPress = vi.fn<(id: string, count: number) => void>()
    render(
      <Picker
        props={count => ({
          renderItem: ({ item }) => (
            <Probe text={item.label} onPress={() => onPress(item.id, count)} />
          ),
        })}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'page' }))
    await userEvent.click(screen.getByText('City 3'))
    expect(onPress.mock.calls).toStrictEqual([['c3', 1]])
  })

  // The <Trans> of react-i18next: it reads the language, but subscribes to nothing.
  let language = 'en'
  function Trans({ i18nKey }: { i18nKey: string }): ReactElement {
    return <i>{`${i18nKey} (${language})`}</i>
  }
  function translatedRow({ item }: Row): ReactElement {
    return <Trans i18nKey={item.label} />
  }

  it.each<[string, () => Props]>([
    ['renderItem', () => ({ renderItem: row => translatedRow(row) })],
    ['item', () => ({ items: all.map(city => ({ ...city })), renderItem: translatedRow })],
  ])('render for a new %s what looks further than its props', async (_, props) => {
    language = 'en'
    render(<Picker props={props} />)
    language = 'zh'
    await userEvent.click(screen.getByRole('button', { name: 'page' }))
    expect(screen.getByText('City 0 (zh)')).not.toBeNull()
  })

  it('share what all of them are given: it is looked through once', async () => {
    const ownKeys = vi.fn<(target: object) => (string | symbol)[]>(Reflect.ownKeys)
    const zones = new Proxy<Record<string, string>>({ c1: 'UTC' }, { ownKeys })
    function Zone({ id, all: byId }: { id: string; all: Record<string, string> }): ReactElement {
      return <i>{byId[id]}</i>
    }
    const renderItem = vi.fn<(row: Row) => ReactElement>(({ item }) => (
      <Zone all={zones} id={item.id} />
    ))
    render(<Picker props={() => ({ renderItem })} />)
    await userEvent.click(screen.getByRole('button', { name: 'page' }))
    expect(screen.getByText('UTC')).not.toBeNull()
    expect(ownKeys).toHaveBeenCalledTimes(renderItem.mock.calls.length / all.length)
  })

  it('know whether they are picked even where only a callback asks', async () => {
    const onPress = vi.fn<(selected: boolean) => void>()
    // Nothing on screen differs between the two states: the callback has to.
    function quiet({ item, selected }: Row): ReactElement {
      return <Probe text={item.label} onPress={() => onPress(selected)} />
    }
    render(
      <Picker props={() => ({ defaultValue: [], renderItem: quiet, selectionMode: 'multiple' })} />,
    )
    await userEvent.click(screen.getByText('City 1'))
    await userEvent.click(screen.getByText('City 1'))
    expect(onPress.mock.calls).toStrictEqual([[false], [true]])
  })

  it.each([false, true])(
    'take over a new itemClassName function (virtualized: %s)',
    virtualized => {
      const list = (dense: boolean): ReactElement => (
        <InfiniteSelect
          aria-label="Cities"
          getOption={getOption}
          items={all}
          value="c1"
          virtualized={virtualized}
        >
          <InfiniteSelectList
            itemClassName={({ selected }) =>
              `${dense ? 'py-0' : 'py-4'} ${selected ? 'font-bold' : ''}`
            }
          />
        </InfiniteSelect>
      )
      const { rerender } = render(list(false))
      const classesOf = (name: string): string[] => [
        ...screen.getByRole('option', { name }).classList,
      ]
      expect(classesOf('City 1')).toContain('py-4')
      rerender(list(true))
      expect(classesOf('City 0')).toContain('py-0')
      expect(classesOf('City 1')).toStrictEqual(expect.arrayContaining(['py-0', 'font-bold']))
    },
  )
})
