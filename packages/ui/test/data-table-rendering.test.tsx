import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { startTransition, Suspense, use, useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DataTableColumn, DataTableProps } from '../src/components/data-table'
import { DataTable } from '../src/components/data-table'
import { Progress, ProgressValue } from '../src/components/progress'

/**
 * What a DataTable renders again, and that skipping the rest never shows: the
 * cells hold the expensive part of a page (menus, tooltips, animated icons), so
 * a table that renders them all on every change of its parent is slow in
 * proportion to its rows.
 */

const { onCheckboxRender, onVirtualizerOptions } = vi.hoisted(() => ({
  onCheckboxRender: vi.fn<(label: string | undefined) => void>(),
  onVirtualizerOptions: vi.fn<(options: { getItemKey?: unknown }) => void>(),
}))

vi.mock(import('../src/components/checkbox'), async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    Checkbox: props => {
      onCheckboxRender(props['aria-label'])
      return <actual.Checkbox {...props} />
    },
  }
})

vi.mock(import('@tanstack/react-virtual'), async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    useVirtualizer: options => {
      onVirtualizerOptions(options)
      return actual.useVirtualizer(options)
    },
  }
})

beforeAll(() => {
  // Base UI's ScrollArea polls viewport.getAnimations(), absent in jsdom.
  Element.prototype.getAnimations = () => []
  // TanStack Virtual sizes its window from the viewport's content box.
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 400,
  })
})

interface Person {
  id: string
  name: string
  role: string
}

const people: Person[] = [
  { id: 'p1', name: 'Bach', role: 'Composer' },
  { id: 'p2', name: 'Argerich', role: 'Pianist' },
  { id: 'p3', name: 'Karajan', role: 'Conductor' },
]

const onRender = vi.fn<(text: string) => void>()

/** Stands in for what a cell is made of, and reports each of its renders. */
function Probe({ text, onPress }: { text: string; onPress?: () => void }): ReactElement {
  onRender(text)
  return (
    <button type="button" onClick={onPress}>
      {text}
    </button>
  )
}

const columns: DataTableColumn<Person>[] = [
  { id: 'name', header: 'Name', cell: person => <Probe text={person.name} />, rowHeader: true },
  {
    id: 'role',
    header: 'Role',
    // The inline callback every action column has: a new function on each call.
    cell: person => <Probe text={person.role} onPress={() => people.indexOf(person)} />,
  },
]

type TableProps = Partial<DataTableProps<Person>>

/** A page around the table: its own state changes, the table's data does not. */
function Page({ table }: { table: (count: number) => TableProps }): ReactElement {
  const [count, setCount] = useState(0)
  return (
    <>
      <button type="button" onClick={() => setCount(count + 1)}>
        page
      </button>
      {/* Everything an app passes inline: new functions and slots every time. */}
      <DataTable<Person>
        {...({
          'aria-label': 'People',
          columns,
          getRowId: (person: Person) => person.id,
          items: people,
          ...table(count),
        } as DataTableProps<Person>)}
      >
        <span>{count}</span>
      </DataTable>
    </>
  )
}

async function renderPage(): Promise<void> {
  onRender.mockClear()
  await userEvent.click(screen.getByRole('button', { name: 'page' }))
}

beforeEach(() => {
  onRender.mockClear()
  onCheckboxRender.mockClear()
  onVirtualizerOptions.mockClear()
})

describe('dataTable leaves alone what did not change', () => {
  it('the cells, when only its parent renders again', async () => {
    render(<Page table={() => ({ onRowAction: () => {} })} />)
    expect(onRender).toHaveBeenCalledTimes(6)
    await renderPage()
    expect(onRender).not.toHaveBeenCalled()
  })

  it('the cells, for column objects rebuilt around the same cell functions', async () => {
    // What a wrapper that fills in column defaults does on every render.
    render(<Page table={() => ({ columns: columns.map(column => ({ ...column })) })} />)
    await renderPage()
    expect(onRender).not.toHaveBeenCalled()
  })

  it('the rows whose item is the same, when one item changes', async () => {
    const table = (count: number): TableProps => ({
      items: people.map(person =>
        person.id === 'p2' && count > 0 ? { ...person, name: 'Martha' } : person,
      ),
    })
    render(<Page table={table} />)
    await renderPage()
    expect(onRender.mock.calls).toStrictEqual([['Martha'], ['Pianist']])
    expect(screen.getByRole('rowheader', { name: 'Martha' })).not.toBeNull()
  })

  it('the rows that stay, when others leave', async () => {
    render(<Page table={count => ({ items: count > 0 ? people.slice(0, 2) : people })} />)
    await renderPage()
    expect(onRender).not.toHaveBeenCalled()
    expect(screen.queryByText('Karajan')).toBeNull()
  })

  it('every other row, when one is selected', async () => {
    render(
      <Page
        table={() => ({ selectionColumn: true, selectionMode: 'multiple', defaultValue: [] })}
      />,
    )
    onRender.mockClear()
    onCheckboxRender.mockClear()
    await userEvent.click(screen.getAllByRole('checkbox', { name: 'Select row' })[1]!)
    expect(onRender).not.toHaveBeenCalled()
    // Its own checkbox, and the header's, which is half ticked now.
    expect(onCheckboxRender.mock.calls).toStrictEqual([['Select all rows'], ['Select row']])
    expect(screen.getByRole('row', { name: /Argerich/ }).hasAttribute('data-selected')).toBe(true)
  })

  it('the checkboxes, for column objects rebuilt around the same cell functions', async () => {
    render(
      <Page
        table={() => ({
          columns: columns.map(column => ({ ...column })),
          selectionColumn: true,
          selectionMode: 'multiple',
        })}
      />,
    )
    onCheckboxRender.mockClear()
    await renderPage()
    // The one in the header belongs to no row.
    expect(onCheckboxRender.mock.calls).toStrictEqual([['Select all rows']])
  })

  it('an object that every row is given: it looks through it once', async () => {
    const ownKeys = vi.fn<(target: object) => (string | symbol)[]>(Reflect.ownKeys)
    const titles = new Proxy<Record<string, string>>({ p1: 'Maestro' }, { ownKeys })
    function Title({ id, all }: { id: string; all: Record<string, string> }): ReactElement {
      return <i>{all[id]}</i>
    }
    const cell = vi.fn<DataTableColumn<Person>['cell']>(person => (
      <Title all={titles} id={person.id} />
    ))
    render(<Page table={() => ({ columns: [{ id: 'title', header: 'Title', cell }] })} />)
    await renderPage()
    expect(screen.getByText('Maestro')).not.toBeNull()
    expect(ownKeys).toHaveBeenCalledTimes(cell.mock.calls.length / people.length)
  })

  it('the cells, when all rows are selected', async () => {
    render(
      <Page
        table={() => ({ selectionColumn: true, selectionMode: 'multiple', defaultValue: [] })}
      />,
    )
    onRender.mockClear()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }))
    expect(onRender).not.toHaveBeenCalled()
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox.getAttribute('aria-checked')).toBe('true')
    }
  })
})

describe('dataTable never shows or calls something stale', () => {
  it('hands a click to the callback of the latest render', async () => {
    const onRowAction = vi.fn<(id: string, count: number) => void>()
    render(<Page table={count => ({ onRowAction: person => onRowAction(person.id, count) })} />)
    await renderPage()
    await userEvent.click(screen.getByRole('row', { name: /Argerich/ }))
    expect(onRowAction.mock.calls).toStrictEqual([['p2', 1]])
  })

  it('adds to the latest selection from a checkbox that did not render since', async () => {
    const onValueChange = vi.fn<(ids: string[], count: number) => void>()
    const table = (count: number): TableProps => ({
      defaultValue: [],
      onValueChange: (_items: Person[], ids: string[]) => onValueChange(ids, count),
      selectionColumn: true,
      selectionMode: 'multiple',
    })
    render(<Page table={table} />)
    const checkboxes = screen.getAllByRole('checkbox', { name: 'Select row' })
    await userEvent.click(checkboxes[0]!)
    await renderPage()
    await userEvent.click(checkboxes[2]!)
    await userEvent.click(checkboxes[0]!)
    expect(onValueChange.mock.calls).toStrictEqual([
      [['p1'], 0],
      [['p1', 'p3'], 1],
      [['p3'], 1],
    ])
  })

  it('renders the callbacks of a new cell function, however alike the cells look', async () => {
    const onPick = vi.fn<(id: string, count: number) => void>()
    const table = (count: number): TableProps => ({
      columns: [
        {
          id: 'pick',
          header: 'Pick',
          cell: person => (
            <Probe text={`Pick ${person.name}`} onPress={() => onPick(person.id, count)} />
          ),
        },
      ],
    })
    render(<Page table={table} />)
    await renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Pick Bach' }))
    expect(onPick.mock.calls).toStrictEqual([['p1', 1]])
  })

  it('takes over new column settings around the same cell functions', async () => {
    const table = (count: number): TableProps => ({
      columns: [
        { ...columns[0]!, pinned: 'start', rowHeader: count === 0, width: count === 0 ? 100 : 160 },
        {
          ...columns[1]!,
          className: count === 0 ? 'text-start' : 'text-end',
          pinned: 'start',
          rowHeader: count > 0,
          width: 120,
        },
      ],
    })
    render(<Page table={table} />)
    await renderPage()
    const [name, role] = [...screen.getByRole('row', { name: /Bach/ }).children] as HTMLElement[]
    expect([name!.tagName, role!.tagName]).toStrictEqual(['TD', 'TH'])
    expect(role!.className).toContain('text-end')
    // The offset comes from the column before, whose width is the one that changed.
    expect(role!.style.insetInlineStart).toBe('160px')
  })

  it('moves the row header between cells that look alike', async () => {
    const table = (count: number): TableProps => ({
      columns: columns.map((column, index) => ({
        ...column,
        // What the row header is styled with.
        className: 'font-normal text-foreground',
        rowHeader: index === count,
      })),
    })
    render(<Page table={table} />)
    expect(screen.getByRole('rowheader', { name: 'Bach' })).not.toBeNull()
    await renderPage()
    expect(screen.getByRole('rowheader', { name: 'Composer' })).not.toBeNull()
    expect(screen.queryByRole('rowheader', { name: 'Bach' })).toBeNull()
  })

  it('hands a press what its cell read elsewhere the last time', async () => {
    const store = { mode: 'archive' }
    const onGo = vi.fn<(mode: string, id: string) => void>()
    const go: DataTableColumn<Person>[] = [
      {
        id: 'go',
        header: 'Go',
        cell: person => {
          const { mode } = store
          return <Probe text={`Go ${person.name}`} onPress={() => onGo(mode, person.id)} />
        },
      },
    ]
    render(<Page table={() => ({ columns: go })} />)
    store.mode = 'delete'
    await renderPage()
    expect(onRender).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Go Bach' }))
    expect(onGo.mock.calls).toStrictEqual([['delete', 'p1']])
  })

  it('shows an item that was changed in place and handed on whole', async () => {
    const list = people.map(person => ({ ...person }))
    function Status({ person }: { person: Person }): ReactElement {
      return <i>{person.role}</i>
    }
    const status: DataTableColumn<Person>[] = [
      { id: 'status', header: 'Status', cell: person => <Status person={person} /> },
    ]
    render(<Page table={() => ({ columns: status, items: list })} />)
    list[0]!.role = 'Organist'
    await renderPage()
    expect(screen.getByText('Organist')).not.toBeNull()
  })

  it('renders for a new cell function what looks further than its props', async () => {
    // The <Trans> of react-i18next: it reads the language, but subscribes to nothing.
    let language = 'en'
    function Trans({ i18nKey }: { i18nKey: string }): ReactElement {
      return <i>{`${i18nKey} (${language})`}</i>
    }
    const table = (): TableProps => ({
      columns: [{ id: 'role', header: 'Role', cell: person => <Trans i18nKey={person.role} /> }],
    })
    render(<Page table={table} />)
    language = 'zh'
    await renderPage()
    expect(screen.getByText('Composer (zh)')).not.toBeNull()
  })

  it('takes over a column pushed into the same array', async () => {
    const pushed = [columns[0]!]
    render(<Page table={() => ({ columns: pushed })} />)
    pushed.push(columns[1]!)
    await renderPage()
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.getByRole('row', { name: /Bach/ }).children).toHaveLength(2)
  })

  it('calls cell on its own column', () => {
    class Shouted implements DataTableColumn<Person> {
      id = 'name'
      header = 'Name'
      readonly #mark = '!'
      cell(person: Person): string {
        return `${person.name}${this.#mark}`
      }
    }
    const named: DataTableColumn<Person> = {
      id: 'role',
      header: 'Role',
      cell(person) {
        return `${this.id}: ${person.role}`
      },
    }
    render(<DataTable aria-label="People" columns={[new Shouted(), named]} items={people} />)
    expect(screen.getByRole('row', { name: 'Bach! role: Composer' })).not.toBeNull()
  })

  it.each(['single', 'multiple'] as const)(
    'reports a row of the page on screen while the next one is held back (%s)',
    async selectionMode => {
      const pages: Record<number, Person[]> = {
        1: people,
        // Bach is on both: his row is kept, with the callbacks of the page he is shown on.
        2: [...people.slice(0, 1), { id: 'p9', name: 'Callas', role: 'Soprano' }],
      }
      let release = (): void => {}
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      function Detail({ page }: { page: number }): ReactElement {
        if (page === 2) use(gate)
        return <p>page {page}</p>
      }
      const onValueChange = vi.fn<(page: number, value: Person | Person[] | null) => void>()
      function Pages(): ReactElement {
        const [page, setPage] = useState(1)
        return (
          <>
            <button type="button" onClick={() => startTransition(() => setPage(2))}>
              next
            </button>
            <DataTable<Person>
              {...({
                'aria-label': 'People',
                columns,
                items: pages[page],
                onValueChange: (value: Person | Person[] | null) => onValueChange(page, value),
                selectionColumn: true,
                selectionMode,
              } as DataTableProps<Person>)}
            />
            <Detail page={page} />
          </>
        )
      }
      render(
        <Suspense>
          <Pages />
        </Suspense>,
      )
      // Awaited throughout, or React would not hear in a test that the wait is over.
      const press = (element: HTMLElement): Promise<void> =>
        act(async () => {
          element.click()
        })
      await press(screen.getByRole('button', { name: 'next' }))
      // Rendered, not shown: page 1 stays up until all of page 2 is ready.
      expect(screen.getByText('page 1')).not.toBeNull()
      await press(screen.getAllByRole('checkbox', { name: 'Select row' })[0]!)
      const [bach] = people
      expect(onValueChange.mock.calls).toStrictEqual([
        [1, selectionMode === 'single' ? bach : [bach]],
      ])
      await act(async () => {
        release()
      })
      expect(screen.getByText('page 2')).not.toBeNull()
    },
  )
})

describe('dataTable cells that read more than their item', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T10:00:00Z'), toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays current with the clock on every render', () => {
    // "3 min ago", "expired", "stalled": the item never changes, what it means does.
    const seen: DataTableColumn<Person>[] = [
      {
        id: 'seen',
        header: 'Seen',
        cell: person => (
          <Probe
            text={`${person.name} ${(Date.now() - Date.parse('2026-12-30T09:57:00Z')) / 60_000} min ago`}
          />
        ),
      },
    ]
    const table = <DataTable aria-label="People" columns={seen} items={people} />
    const { rerender } = render(table)
    expect(screen.getByText('Bach 3 min ago')).not.toBeNull()
    vi.setSystemTime(new Date('2026-12-30T10:02:00Z'))
    rerender(<DataTable aria-label="People" columns={seen} items={people} />)
    expect(screen.getByText('Bach 5 min ago')).not.toBeNull()
  })

  // A value worked out in `cell` and handed on in a function: the function has to be the latest one.
  const ago = (person: Person): string =>
    `${person.name} ${(Date.now() - Date.parse('2026-12-30T09:57:00Z')) / 60_000} min ago`

  it('hands a press the time of the last render', () => {
    const onCopy = vi.fn<(text: string) => void>()
    const copy: DataTableColumn<Person>[] = [
      {
        id: 'copy',
        header: 'Copy',
        cell: person => {
          const text = ago(person)
          return <Probe text={`Copy ${person.name}`} onPress={() => onCopy(text)} />
        },
      },
    ]
    const { rerender } = render(<DataTable aria-label="People" columns={copy} items={people} />)
    vi.setSystemTime(new Date('2026-12-30T10:02:00Z'))
    rerender(<DataTable aria-label="People" columns={copy} items={people} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy Bach' }))
    expect(onCopy.mock.calls).toStrictEqual([['Bach 5 min ago']])
  })

  it('shows the time of the last render where a function draws it', () => {
    const seen: DataTableColumn<Person>[] = [
      {
        id: 'seen',
        header: 'Seen',
        cell: person => {
          const text = ago(person)
          return (
            <Progress aria-label={person.name} value={40}>
              <ProgressValue>{() => text}</ProgressValue>
            </Progress>
          )
        },
      },
    ]
    const { rerender } = render(<DataTable aria-label="People" columns={seen} items={people} />)
    expect(screen.getByText('Bach 3 min ago')).not.toBeNull()
    vi.setSystemTime(new Date('2026-12-30T10:02:00Z'))
    rerender(<DataTable aria-label="People" columns={seen} items={people} />)
    expect(screen.getByText('Bach 5 min ago')).not.toBeNull()
  })
})

describe('dataTable virtualized', () => {
  const many: Person[] = Array.from({ length: 500 }, (_, index) => ({
    id: `p${index}`,
    name: `Person ${index}`,
    role: 'Composer',
  }))
  const names: DataTableColumn<Person>[] = [columns[0]!]
  const spacers = (): string[] =>
    [...document.querySelectorAll<HTMLElement>('[data-slot=data-table-spacer]')].map(
      row => row.style.blockSize,
    )

  it('renders only the rows that scroll into the window', () => {
    render(<DataTable aria-label="People" columns={names} items={many} virtualized />)
    const inWindow = (): string[] => screen.getAllByRole('rowheader').map(cell => cell.textContent)
    const before = new Set(inWindow())
    onRender.mockClear()
    const viewport = document.querySelector<HTMLElement>('[data-slot=scroll-area-viewport]')!
    viewport.scrollTop = 800
    fireEvent.scroll(viewport)
    const arrived = inWindow().filter(name => !before.has(name))
    expect(arrived.length).toBeGreaterThan(0)
    expect(inWindow().some(name => before.has(name))).toBe(true)
    expect(onRender.mock.calls.flat()).toStrictEqual(arrived)
  })

  it('lays the list out again only for new rows or a new row height', () => {
    const table = (rowHeight: number, items = many): ReactElement => (
      <DataTable
        aria-label="People"
        columns={names}
        items={items}
        rowHeight={rowHeight}
        virtualized
      />
    )
    // The virtualizer walks every row whenever `getItemKey` is a new function.
    const layouts = (): number =>
      new Set(onVirtualizerOptions.mock.calls.map(([options]) => options.getItemKey)).size
    const { rerender } = render(table(40))
    rerender(table(40))
    rerender(table(40))
    expect(layouts()).toBe(1)
    const total = 500 * 40
    const rows = document.querySelectorAll('[data-slot=data-table-row]').length
    expect(spacers()).toStrictEqual([`${total - rows * 40}px`])

    // It does not watch `estimateSize`: a new height has to get through all the same.
    rerender(table(20))
    expect(layouts()).toBe(2)
    const shorter = document.querySelectorAll('[data-slot=data-table-row]').length
    expect(spacers()).toStrictEqual([`${500 * 20 - shorter * 20}px`])

    rerender(table(20, many.slice(0, 300)))
    expect(layouts()).toBe(3)
    expect(spacers()).toStrictEqual([`${300 * 20 - shorter * 20}px`])
  })
})
describe('dataTable after any run of updates', () => {
  /** Park–Miller: the same steps on every run. */
  function picker(seed: number): (below: number) => number {
    let state = seed
    return below => {
      state = (state * 48_271) % 2_147_483_647
      return state % below
    }
  }

  /**
   * Tags, attributes and text. Minus what tells how a table got there, not what
   * it shows: generated ids, the order styles were set in, the hidden inputs'
   * `checked` (their state as they were mounted) and the drawing of a tick.
   */
  function outline(element: Element): unknown {
    const {
      checked: _checked,
      style = '',
      ...attributes
    } = Object.fromEntries(
      [...element.attributes]
        .filter(({ value }) => !value.startsWith('base-ui-'))
        .map(({ name, value }) => [name, value]),
    )
    return {
      tag: element.tagName,
      attributes,
      style: new Set(style.split(/;\s*/).filter(Boolean)),
      children:
        attributes['role'] === 'checkbox'
          ? []
          : [...element.childNodes].map(child =>
              child instanceof Element ? outline(child) : child.textContent,
            ),
    }
  }

  it.each([11, 23, 37, 41, 59, 67])(
    'shows and does what a table mounted afresh does (%i)',
    seed => {
      const pick = picker(seed)
      let made = 0
      let count = 0
      let clock = 0
      let items = people.map(person => ({ ...person }))
      let selected: string[] = []
      let settings: TableProps = {}
      let pressed: unknown[] = []
      /** Given the whole item, so it has to notice what was changed in place. */
      function Whole({ person, onPress }: { person: Person; onPress: () => void }): ReactElement {
        return (
          <button type="button" onClick={onPress}>
            {person.name} {person.role}
          </button>
        )
      }
      let shown: DataTableColumn<Person>[] = [
        ...columns,
        // Made anew for every render, around a value of that render.
        { id: 'count', header: 'Count', cell: () => null },
        {
          id: 'whole',
          header: 'Whole',
          // By identity: an equal copy of the item is not in the list.
          cell: person => (
            <Whole person={person} onPress={() => pressed.push(items.indexOf(person))} />
          ),
        },
        {
          id: 'clock',
          header: 'Clock',
          // Looks the same whatever the time, and tells it when pressed.
          cell: person => {
            const time = clock
            return <Probe text="Time" onPress={() => pressed.push(`${person.name} ${time}`)} />
          },
        },
      ]
      const patchColumn = (patch: Partial<DataTableColumn<Person>>): void => {
        const at = pick(shown.length)
        shown = shown.map((column, index) => (index === at ? { ...column, ...patch } : column))
      }
      const steps: (() => void)[] = [
        () => {
          const at = pick(items.length + 1)
          items = items.map((person, index) =>
            index === at ? { ...person, name: `${person.name}!` } : person,
          )
        },
        () => {
          const person = items[pick(items.length + 1)]
          if (person) person.role = `${person.role}?`
        },
        () => {
          clock += 1
        },
        () => {
          const at = pick(items.length + 1)
          const person = { id: `new-${made}`, name: `New ${made}`, role: 'Composer' }
          made += 1
          items = [...items.slice(0, at), person, ...items.slice(at)]
        },
        () => {
          const at = pick(items.length + 1)
          items = items.filter((_, index) => index !== at)
        },
        () => {
          items = [...items.slice(1), ...items.slice(0, 1)]
        },
        () => {
          shown = [...shown.slice(1), ...shown.slice(0, 1)]
        },
        () => patchColumn({ width: 80 + pick(3) * 20 }),
        () => patchColumn({ pinned: ([undefined, 'start', 'end'] as const)[pick(3)] }),
        () => patchColumn({ className: ['', 'text-end', 'font-mono'][pick(3)] }),
        () => patchColumn({ rowHeader: pick(2) === 0 }),
        () => {
          selected = items.map(person => person.id).filter(() => pick(2) === 0)
        },
        () => {
          settings = {
            selectionColumn: pick(2) === 0,
            selectionMode: 'multiple',
            onRowAction: pick(2) === 0 ? () => {} : undefined,
          }
        },
        // Nothing but another render.
        () => {},
      ]
      const table = (): ReactElement => (
        <DataTable<Person>
          {...({
            'aria-label': 'People',
            ...settings,
            columns: shown.map(column =>
              column.id === 'count'
                ? { ...column, cell: (person: Person) => `${person.id} ${count}` }
                : column,
            ),
            items,
            onValueChange: () => {},
            selectionMode: settings.selectionMode ?? 'multiple',
            value: selected,
          } as DataTableProps<Person>)}
        />
      )
      const pressAll = (container: Element): unknown[] => {
        pressed = []
        for (const button of container.querySelectorAll('td button, th[scope=row] button')) {
          fireEvent.click(button)
        }
        return pressed
      }
      const kept = render(table())
      for (let step = 0; step < 40; step += 1) {
        steps[pick(steps.length)]!()
        count += pick(2)
        kept.rerender(table())
        const fresh = render(table())
        expect(outline(kept.container), `step ${step}`).toStrictEqual(outline(fresh.container))
        expect(pressAll(kept.container), `step ${step}`).toStrictEqual(pressAll(fresh.container))
        fresh.unmount()
      }
    },
  )
})
