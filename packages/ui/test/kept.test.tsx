import { fireEvent, render, screen } from '@testing-library/react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { createContext, createElement, use, useLayoutEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Kept, madeFrom } from '../src/lib/kept'

/**
 * What `Kept` renders again. Each case is a render callback, called once for
 * the first render and once for the second.
 */

const onRender = vi.fn<() => void>()

/** Around the content, so that there is always a component to see rendering. */
function Row({ children }: { children?: ReactNode }): ReactElement {
  onRender()
  return <p>{children}</p>
}

interface BadgeProps {
  children?: ReactNode | (() => ReactNode)
  className?: string | (() => string)
  data?: unknown
  icon?: ReactNode
  onPress?: ((...args: unknown[]) => unknown) | undefined
  onRenderLabel?: () => ReactNode
  style?: CSSProperties
  tone?: string
}

function Badge({ children, icon, onPress, onRenderLabel }: BadgeProps): ReactElement {
  return (
    <span>
      {icon}
      {onRenderLabel?.()}
      {typeof children === 'function' ? children() : children}
      {onPress && <button type="button" onClick={() => onPress()} />}
    </span>
  )
}

function kept(content: ReactNode, from: readonly unknown[] = []): ReactElement {
  return (
    <Kept from={from} pass={{}}>
      <Row>{content}</Row>
    </Kept>
  )
}

/** Whether the second result was rendered, or the first one left standing. */
function rendersAgain(call: (second: boolean) => ReactNode): boolean {
  const { rerender } = render(kept(call(false)))
  onRender.mockClear()
  rerender(kept(call(true)))
  return onRender.mock.calls.length > 0
}

beforeEach(() => {
  onRender.mockClear()
})

class Money {
  readonly cents = 100
}

const person = { name: 'Bach', roles: ['Composer'] }
const names = new Set(['Bach'])
const money = new Money()
const sealed = {
  get secret(): string {
    throw new Error('not for you')
  },
}
const endless: Record<string, unknown> = {}
endless['self'] = endless
const large = Array.from({ length: 1001 }, (_, index) => index)
function label(): string {
  return 'ok'
}
const debounced = Object.assign(() => {}, { cancel: () => {} })

describe('kept', () => {
  it.each<[string, () => ReactNode]>([
    ['text', () => 'Bach'],
    ['a number', () => 1685],
    ['nothing', () => null],
    ['an element', () => <Badge tone="ok" />],
    [
      'elements and text inside one another',
      () => (
        <span className="flex">
          <Badge tone="ok" /> since {3}
        </span>
      ),
    ],
    ['a list', () => [<Badge key="1" tone="ok" />, 'x']],
    ['an element in a prop', () => <Badge icon={<i className="block-4" />} />],
    ['an inline style', () => <Badge style={{ width: 4 }} />],
    [
      'more than an object may hold',
      () => large.map(id => <Badge key={id} style={{ width: id }} tone="ok" />),
    ],
    ['an object made outside', () => <Badge data={person} />],
    ['a function made outside', () => <Badge className={label}>{label}</Badge>],
    ['an event handler made inside', () => <Badge onPress={() => {}} />],
  ])('stands for %s that came back the same', (_, call) => {
    expect(rendersAgain(call)).toBe(false)
  })

  it.each<[string, (second: boolean) => ReactNode]>([
    ['other text', second => (second ? 'Bach' : 'Ravel')],
    ['a value gone', second => (second ? null : 'Bach')],
    ['an element for text', second => (second ? <Badge tone="ok" /> : 'ok')],
    ['a list for an element', second => (second ? [<b key="1" />] : <b key="1" />)],
    ['another type', second => (second ? <b>x</b> : <i>x</i>)],
    ['another key', second => <b key={second ? 1 : 2}>x</b>],
    ['another prop value', second => <Badge tone={second ? 'ok' : 'down'} />],
    ['a prop added', second => (second ? <b hidden>x</b> : <b>x</b>)],
    ['a prop for another', second => (second ? <b title="x" /> : <b lang="x" />)],
    [
      'a change deep inside',
      second => (
        <span>
          <b>since {second ? 3 : 5}</b>
        </span>
      ),
    ],
    ['a change in an element in a prop', second => <Badge icon={<i hidden={second} />} />],
    ['a longer list', second => (second ? ['a', 'b'] : ['a'])],
    ['another order', second => (second ? ['a', 'b'] : ['b', 'a'])],
    ['another inline style', second => <Badge style={{ width: second ? 4 : 5 }} />],
    ['an event handler gone', second => <Badge onPress={second ? undefined : () => {}} />],
    [
      'an event handler that takes other arguments',
      second => <Badge onPress={second ? count => count : () => {}} />,
    ],
    // A component may tell objects apart, or call the function while it renders.
    ['an object made inside', () => <Badge data={{ name: 'Bach' }} />],
    ['a list made inside', () => <Badge data={['Composer']} />],
    ['a function child made inside', () => <Badge>{() => 'ok'}</Badge>],
    ['a class function made inside', () => <Badge className={() => 'ok'} />],
    ['a function that draws', () => <Badge onRenderLabel={() => 'ok'} />],
    // In doubt: none of these says whether anything in it changed.
    ['a set of nodes', () => names],
    ['an instance of a class', () => <Badge data={money} />],
    ['data that goes on and on', () => <Badge data={large} />],
    ['data that contains itself', () => <Badge data={endless} />],
    ['data that will not be read', () => <Badge data={sealed} />],
    [
      'a handler with functions of its own',
      second => <Badge onPress={second ? debounced : Object.assign(() => {}, debounced)} />,
    ],
  ])('renders %s', (_, call) => {
    expect(rendersAgain(call)).toBe(true)
  })

  it.each<[string, (item: typeof person) => void]>([
    ['a field', item => (item.name = 'Ravel')],
    ['a field added', item => Object.assign(item, { born: 1685 })],
    ['a list in it', item => item.roles.push('Organist')],
  ])('renders an object after a change in place to %s', (_, change) => {
    const item = structuredClone(person)
    expect(
      rendersAgain(second => {
        if (second) change(item)
        return <Badge data={item} />
      }),
    ).toBe(true)
  })

  it('stands for an object that holds an element', () => {
    function Page(): ReactElement {
      // Made while rendering, as in an app: in development it then knows its component.
      const [tab] = useState(() => ({ icon: <i />, title: 'Scores' }))
      return kept(<Badge data={tab} />)
    }
    const { rerender } = render(<Page />)
    rerender(<Page />)
    expect(onRender).toHaveBeenCalledOnce()
  })

  it('looks through an object once for all rows of a render', () => {
    const ownKeys = vi.fn<(target: object) => (string | symbol)[]>(Reflect.ownKeys)
    const shared = new Proxy({ name: 'Bach' }, { ownKeys })
    const list = (): ReactElement => {
      const pass = {}
      return (
        <>
          <Kept from={[]} pass={pass}>
            <Badge data={shared} />
          </Kept>
          <Kept from={[]} pass={pass}>
            <Badge data={shared} />
          </Kept>
        </>
      )
    }
    const { rerender } = render(list())
    expect(ownKeys).toHaveBeenCalledTimes(1)
    rerender(list())
    expect(ownKeys).toHaveBeenCalledTimes(2)
  })

  it('never looks again through an object with too much in it', () => {
    const ownKeys = vi.fn<(target: object) => (string | symbol)[]>(Reflect.ownKeys)
    const byId = new Proxy(Object.fromEntries(large.map(id => [`p${id}`, id])), { ownKeys })
    const { rerender } = render(kept(<Badge data={byId} />))
    rerender(kept(<Badge data={byId} />))
    rerender(kept(<Badge data={byId} />))
    expect(ownKeys).toHaveBeenCalledOnce()
    expect(onRender).toHaveBeenCalledTimes(3)
  })

  it('does not go through a list that is too long in the first place', () => {
    const ownKeys = vi.fn<(target: object) => (string | symbol)[]>(Reflect.ownKeys)
    render(kept(<Badge data={new Proxy(Array.from({ length: 5000 }), { ownKeys })} />))
    expect(ownKeys).not.toHaveBeenCalled()
  })

  it('puts up with a prop that throws when touched', () => {
    const { proxy, revoke } = Proxy.revocable({}, {})
    revoke()
    const style: CSSProperties = {
      get color(): string {
        throw new Error('nobody asked for it')
      },
    }
    for (const props of [{ data: proxy }, { style }]) {
      onRender.mockClear()
      const { rerender, unmount } = render(kept(<Badge {...props} />))
      rerender(kept(<Badge {...props} />))
      expect(onRender).toHaveBeenCalledTimes(2)
      unmount()
    }
  })

  it('renders for anything new in what the children were made from', () => {
    const { rerender } = render(kept(<Badge />, [label, person]))
    onRender.mockClear()
    rerender(kept(<Badge />, [label, person]))
    expect(onRender).not.toHaveBeenCalled()
    rerender(kept(<Badge />, [label, { ...person }]))
    rerender(kept(<Badge />, [() => 'ok', person]))
    expect(onRender).toHaveBeenCalledTimes(2)
  })

  it('asks what made it of an element, not of text', () => {
    expect(madeFrom('Bach', label, person)).toStrictEqual([])
    expect(madeFrom(null, label, person)).toStrictEqual([])
    expect(madeFrom(<Badge />, label, person)).toStrictEqual([label, person])
    expect(madeFrom(['Bach', <Badge key="1" />], label, person)).toStrictEqual([label, person])
  })
})

describe('kept event handlers', () => {
  const onPress = vi.fn<(...args: unknown[]) => string>(count => `pressed ${String(count)}`)

  beforeEach(() => {
    onPress.mockClear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each<[string, (handler: () => void) => ReactNode]>([
    ['an element', handler => <button type="button" onClick={handler} />],
    ['a component', handler => <Badge onPress={handler} />],
    [
      'an element in a prop',
      handler => <Badge icon={<button type="button" onClick={handler} />} />,
    ],
    [
      'the second of two',
      handler => (
        <>
          <Badge onPress={() => {}} />
          <Badge onPress={handler} />
        </>
      ),
    ],
    ['a list', handler => [<i key="1" />, <Badge key="2" onPress={handler} />]],
  ])('are those of the latest render in %s', (_, call) => {
    const { rerender } = render(kept(call(() => onPress(1))))
    onRender.mockClear()
    rerender(kept(call(() => onPress(2))))
    expect(onRender).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button').at(-1)!)
    expect(onPress.mock.calls).toStrictEqual([[2]])
  })

  it('are told apart where one function was in two places', () => {
    const seen: unknown[] = []
    function Both({ onLeft, onRight }: { onLeft: () => void; onRight: () => void }): ReactElement {
      return (
        <button
          type="button"
          onClick={() => {
            onLeft()
            onRight()
          }}
        />
      )
    }
    const either = (): void => {}
    const { rerender } = render(kept(<Both onLeft={either} onRight={either} />))
    rerender(kept(<Both onLeft={() => seen.push('left')} onRight={() => seen.push('right')} />))
    fireEvent.click(screen.getByRole('button'))
    expect(seen).toStrictEqual(['left', 'right'])
  })

  it('get every argument and give their result back', () => {
    const seen: unknown[] = []
    function Ask({ onAsk }: { onAsk: (...args: unknown[]) => unknown }): ReactElement {
      return <button type="button" onClick={() => seen.push(onAsk(7, 'up'), onAsk.length)} />
    }
    render(kept(<Ask onAsk={(count, way) => onPress(count, way)} />))
    fireEvent.click(screen.getByRole('button'))
    expect(onPress.mock.calls).toStrictEqual([[7, 'up']])
    expect(seen).toStrictEqual(['pressed 7', 2])
  })

  it('are in place before a layout effect calls one', () => {
    const VersionContext = createContext(0)
    /** Renders for the context on its own, in the commit that brings the new handler. */
    function Announce({ onAnnounce }: { onAnnounce: () => void }): null {
      use(VersionContext)
      useLayoutEffect(() => {
        onAnnounce()
      })
      return null
    }
    const page = (version: number): ReactElement => (
      <VersionContext value={version}>
        {kept(<Announce onAnnounce={() => onPress(version)} />)}
      </VersionContext>
    )
    const { rerender } = render(page(1))
    rerender(page(2))
    expect(onPress.mock.calls).toStrictEqual([[1], [2]])
  })

  it('stay the same function for as long as they were one', () => {
    const seen: unknown[] = []
    function Watch({ onWatch }: { onWatch: () => void; tone: string }): null {
      seen.push(onWatch)
      return null
    }
    const watch = (): void => {}
    const { rerender } = render(kept(<Watch onWatch={watch} tone="ok" />))
    rerender(kept(<Watch onWatch={watch} tone="down" />))
    rerender(kept(<Watch onWatch={() => {}} tone="ok" />))
    expect(seen).toHaveLength(3)
    expect(seen[1]).toBe(seen[0])
    expect(seen[2]).not.toBe(seen[1])
  })

  it('leave the children around them the way they were written', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const seen: unknown[] = []
    function Count({ children }: { children: ReactNode }): ReactElement {
      seen.push(Array.isArray(children) ? children.length : 'one')
      return <span>{children}</span>
    }
    const button = <Badge onPress={() => {}} />
    render(kept(<Count>{button}</Count>))
    render(kept(<Count>{Object.freeze([<Badge key="1" onPress={() => {}} />])}</Count>))
    render(
      kept(
        <Count>
          {button}
          <Badge onPress={() => {}} />
        </Count>,
      ),
    )
    expect(seen).toStrictEqual(['one', 1, 2])
    expect(error).not.toHaveBeenCalled()

    // A list made without keys is still the caller's to fix.
    function List({ children }: { children: ReactNode }): ReactElement {
      return <span>{children}</span>
    }
    const badges = [1, 2].map(() => createElement(Badge, { onPress: () => {} }))
    render(kept(<List>{badges}</List>))
    expect(error).toHaveBeenCalledOnce()
    expect(String(error.mock.calls[0]?.[0])).toContain('unique "key" prop')
  })
})
