import type { ReactElement, ReactNode } from 'react'
import { cloneElement, isValidElement, useInsertionEffect, useState } from 'react'

type Props = Record<string, unknown>
type Handler = (...args: unknown[]) => unknown

// Marks between the values of a snapshot, so that no two nodes read alike.
const LIST = Symbol('list')
const ELEMENT = Symbol('element')
const HANDLER = Symbol('handler')
const OBJECT = Symbol('object')
const END = Symbol('end')

/** An object is looked through this far. It also ends the walk of one that contains itself. */
const MAX_CONTENT = 2000

/**
 * Takes down what is in an object, everything inside included. False: there is
 * no telling. An instance of a class, say, can change without a trace on the
 * outside.
 */
function noteContent(
  value: object,
  values: unknown[],
  limit = values.length + MAX_CONTENT,
): boolean {
  if (Array.isArray(value)) {
    if (value.length > MAX_CONTENT) return false
  } else {
    const prototype: unknown = Object.getPrototypeOf(value)
    if (prototype !== Object.prototype && prototype !== null) return false
  }
  values.push(OBJECT)
  for (const name of Object.keys(value)) {
    const field = (value as Props)[name]
    values.push(name, field)
    if (values.length > limit) return false
    if (isObject(field) && !isValidElement(field) && !noteContent(field, values, limit)) {
      return false
    }
  }
  values.push(END)
  return true
}

/** What was in an object at one time. Once that has changed, the object gets another one. */
interface Content {
  /** Null: there is no telling, now or later. */
  values: readonly unknown[] | null
  /** The render of the list that last looked. */
  pass: object
}

const contents = new WeakMap<object, Content>()

function lookInto(value: object): unknown[] | null {
  const values: unknown[] = []
  try {
    return noteContent(value, values) ? values : null
  } catch {
    // A getter that throws, and the component it is for may never call it.
    return null
  }
}

/** Looks once for each `pass`: a list may hand the same large object to all of its rows. */
function contentOf(value: object, pass: object): Content {
  const known = contents.get(value)
  if (known && (known.pass === pass || known.values === null)) return known
  const values = lookInto(value)
  if (values && known?.values && sameValues(known.values, values)) {
    known.pass = pass
    return known
  }
  const content: Content = { values, pass }
  contents.set(value, content)
  return content
}

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

/**
 * A prop that is called when something happens, and so shows nothing. That
 * leaves out `onRenderCell` and its like, which draw, and functions that carry
 * something of their own (the `cancel` of a debounced one): a forward would not.
 */
function isHandler(name: string, value: unknown): value is Handler {
  return (
    typeof value === 'function' &&
    /^on(?!Render)[A-Z]/.test(name) &&
    Object.keys(value).length === 0
  )
}

const NO_HANDLERS: readonly Handler[] = []

/** What a node is made of right now, flattened in the order it was met. */
interface Snapshot {
  /** Everything that has to be the same for the node to be the same. */
  values: unknown[]
  /** Its event handlers. Not compared: a kept node calls the latest ones. */
  handlers: readonly Handler[]
  pass: object
}

function noteElement({ type, key, props }: ReactElement<Props>, to: Snapshot): boolean {
  to.values.push(ELEMENT, type, key)
  for (const name of Object.keys(props)) {
    const value = props[name]
    to.values.push(name)
    if (isHandler(name, value)) {
      to.values.push(HANDLER, value.length)
      to.handlers = [...to.handlers, value]
    } else if (name === 'children' || isValidElement(value)) {
      if (!noteNode(value, to)) return false
    } else if (!isObject(value)) {
      to.values.push(value)
    } else if (name === 'style') {
      // By content alone: written inline it is a new object every time.
      if (!noteContent(value, to.values)) return false
    } else {
      // Two objects never share a content, so this tells them apart, too: a
      // component may go by which one it was given.
      const content = contentOf(value, to.pass)
      if (content.values === null) return false
      to.values.push(content)
    }
  }
  to.values.push(END)
  return true
}

function noteNode(node: unknown, to: Snapshot): boolean {
  if (isValidElement<Props>(node)) return noteElement(node, to)
  if (Array.isArray(node)) {
    to.values.push(LIST, node.length)
    return node.every(entry => noteNode(entry, to))
  }
  to.values.push(node)
  return !isObject(node)
}

/** Null for a node with something in it that cannot be compared. */
function snapshotOf(node: ReactElement, pass: object): Snapshot | null {
  const snapshot: Snapshot = { values: [], handlers: NO_HANDLERS, pass }
  try {
    return noteNode(node, snapshot) ? snapshot : null
  } catch {
    // Something in it throws when touched, and the component it is for may never touch it.
    return null
  }
}

function sameValues(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((value, i) => Object.is(value, b[i]))
}

/** Stands in for a handler of a kept node. */
interface Forward {
  /** What the components get: one function for as long as they are kept. */
  call: Handler
  /** What it calls: the handler of the latest render on screen. */
  latest: Handler
}

function forwardTo(handler: Handler): Forward {
  const forward: Forward = { call: (...args) => forward.latest(...args), latest: handler }
  // Some components ask how many arguments a handler takes, antd's `onOk` for one.
  Object.defineProperty(forward.call, 'length', { value: handler.length })
  return forward
}

/** `node` with a forward for each handler, taken in the order of its snapshot. */
function withForwards(node: unknown, forwards: Iterator<Forward, undefined>): unknown {
  if (Array.isArray(node)) {
    const entries = node.map(entry => withForwards(entry, forwards))
    return sameValues(entries, node) ? node : entries
  }
  if (!isValidElement<Props>(node)) return node
  const changed: Props = {}
  for (const [name, value] of Object.entries(node.props)) {
    if (isHandler(name, value)) {
      changed[name] = forwards.next().value?.call
    } else if (name === 'children' || isValidElement(value)) {
      const made = withForwards(value, forwards)
      if (made !== value) changed[name] = made
    }
  }
  if (Object.keys(changed).length === 0) return node
  const { children } = changed
  // Children written out in JSX (frozen, in development) go back as arguments:
  // in an array of ours, React would ask each of them for a key.
  return Array.isArray(children) && children.length > 1 && Object.isFrozen(node.props['children'])
    ? cloneElement(node, changed, ...(children as ReactNode[]))
    : cloneElement(node, changed)
}

/** What `Kept` has rendered. */
interface Shown {
  /** The children, their handlers replaced by forwards. */
  node: ReactNode
  /** What they are compared by next time. None: they cannot be compared. */
  values: readonly unknown[] | undefined
  from: readonly unknown[]
  forwards: Forward[]
}

function show(
  children: ReactElement,
  from: readonly unknown[],
  snapshot: Snapshot | null,
  before: Forward[],
): Shown {
  if (snapshot === null || snapshot.handlers.length === 0) {
    return { node: children, values: snapshot?.values, from, forwards: [] }
  }
  // A handler that is the same function as before is the same for the
  // components too: their effects and memos may depend on it.
  const free = new Set(before)
  const forwards = snapshot.handlers.map(handler => {
    const forward = [...free].find(({ latest }) => latest === handler) ?? forwardTo(handler)
    free.delete(forward)
    return forward
  })
  const node = withForwards(children, forwards.values()) as ReactNode
  return { node, values: snapshot.values, from, forwards }
}

/** Written when React puts a render on screen, never while it renders: it may yet throw that one away. */
interface Screen {
  shown?: Shown
}

function put(screen: Screen, shown: Shown, handlers: readonly Handler[]): void {
  screen.shown = shown
  for (const [i, forward] of shown.forwards.entries()) {
    forward.latest = handlers[i] ?? forward.latest
  }
}

interface KeptProps {
  children: ReactElement
  /**
   * What made the children: a caller's callback and the data it was given.
   * Anything new in here renders them again, however alike they look.
   */
  from: readonly unknown[]
  /** An object of its own for every render of the list, the same one for all rows. */
  pass: object
}

/**
 * Renders its children again only when there is something new in them. It goes
 * around what a caller's callback makes of each row (a table's `cell`, an
 * option's `renderItem`): a list renders for many reasons that leave its rows
 * as they were, and what is inside the rows (menus, tooltips, animated icons)
 * is nearly all of what that costs.
 *
 * The list still makes every call. What comes back is compared with what is on
 * screen, rather than what went in: callbacks read more than they are given
 * ("3 min ago", "expired"), and those have to keep up while the data stands
 * still. Making the elements is the cheap part.
 *
 * In doubt the children are rendered. That costs time, the other way costs a
 * stale screen. What no comparison can see is a component that reads something
 * it was neither given nor subscribes to; the docs of DataTable name it.
 */
export function Kept({ children, from, pass }: KeptProps): ReactNode {
  const [screen] = useState<Screen>(() => ({}))
  const snapshot = snapshotOf(children, pass)
  const before = screen.shown
  const same =
    snapshot !== null &&
    before?.values !== undefined &&
    sameValues(before.from, from) &&
    sameValues(before.values, snapshot.values)
  const shown = same ? before : show(children, from, snapshot, before?.forwards ?? [])
  const handlers = snapshot?.handlers ?? NO_HANDLERS
  // Ahead of every layout effect: one may call a handler already.
  useInsertionEffect(() => put(screen, shown, handlers), [screen, shown, handlers])
  return shown.node
}

/**
 * `from` for what a callback returned. Text needs none: all there is to it is
 * compared as it is. An element may hold components that look further.
 */
export function madeFrom(content: ReactNode, ...from: unknown[]): readonly unknown[] {
  return typeof content === 'object' && content !== null ? from : []
}
