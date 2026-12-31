import { AnimateUIProvider } from '@animate-ui/react/provider'
import { LoaderIcon } from '@gedatou/cadenza-icons'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createRef } from 'react'
import type { MockInstance } from 'vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Spinner } from '../src'

it('renders a status role with the aria-only English fallback name', () => {
  render(<Spinner />)
  const spinner = screen.getByRole('status', { name: 'Loading' })
  expect(spinner.getAttribute('data-slot')).toBe('spinner')
})

it('lets the caller replace the accessible name and the size', () => {
  render(<Spinner aria-label="加载中" className="block-6 inline-6" />)
  const spinner = screen.getByRole('status', { name: '加载中' })
  // The logical size utilities sort after the physical ones in the built
  // stylesheet, so at equal specificity they win over the baked-in size-4.
  expect(spinner.getAttribute('class')).toContain('block-6')
  expect(spinner.getAttribute('class')).toContain('inline-6')
})

it('hands its element to the ref, once for a callback', () => {
  const ref = createRef<SVGSVGElement>()
  const onRef = vi.fn<(node: SVGSVGElement | null) => void>()
  const { rerender } = render(
    <>
      <Spinner aria-label="object" ref={ref} />
      <Spinner aria-label="callback" ref={onRef} />
    </>,
  )
  expect(ref.current).toBe(screen.getByRole('status', { name: 'object' }))
  rerender(
    <>
      <Spinner aria-label="object" className="block-6" ref={ref} />
      <Spinner aria-label="callback" className="block-6" ref={onRef} />
    </>,
  )
  expect(onRef.mock.calls).toStrictEqual([[screen.getByRole('status', { name: 'callback' })]])
})

it("draws animate-ui's loader", () => {
  // Its shape and attributes, without its runtime: a sync that changes the
  // icon has to change the spinner too.
  const icon = render(<LoaderIcon />).container.querySelector('svg')!
  const spinner = render(<Spinner />).container.querySelector('svg')!
  expect([...spinner.children].map(spoke => spoke.getAttribute('d'))).toStrictEqual(
    [...icon.children].map(spoke => spoke.getAttribute('d')),
  )
  for (const name of [
    'width',
    'height',
    'viewBox',
    'fill',
    'stroke',
    'stroke-width',
    'stroke-linecap',
    'stroke-linejoin',
  ]) {
    expect(spinner.getAttribute(name), name).toBe(icon.getAttribute(name))
  }
})

describe('the turning', () => {
  interface Fade {
    spoke: string | null
    keyframes: unknown
    options: unknown
  }
  const fades = new Set<Fade>()
  let animate: MockInstance<Element['animate']>

  beforeEach(() => {
    fades.clear()
    animate = vi.spyOn(Element.prototype, 'animate').mockImplementation(function start(
      this: Element,
      keyframes,
      options,
    ) {
      const fade = { spoke: this.getAttribute('d'), keyframes, options }
      fades.add(fade)
      return { cancel: () => fades.delete(fade) } as unknown as Animation
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fades each spoke an eighth of a turn behind the next, without end', () => {
    const { rerender, unmount } = render(<Spinner />)
    expect([...fades]).toStrictEqual(
      [-1050, -900, -750, -600, -450, -300, -150, 0].map((delay, index) => ({
        spoke: screen.getByRole('status').children[index]!.getAttribute('d'),
        keyframes: { opacity: [1, 0.25] },
        options: { delay, duration: 1200, iterations: Number.POSITIVE_INFINITY },
      })),
    )
    // Another render must not start the turn over.
    const before = [...fades]
    rerender(<Spinner className="text-primary" />)
    expect([...fades]).toStrictEqual(before)
    expect(animate).toHaveBeenCalledTimes(8)
    unmount()
    expect(fades.size).toBe(0)
  })

  it("keeps to the tempo of animate-ui's provider", () => {
    render(
      <AnimateUIProvider tempo={2}>
        <Spinner />
      </AnimateUIProvider>,
    )
    expect([...fades][0]!.options).toMatchObject({ delay: -2100, duration: 2400 })
  })

  it('stands still for reduced motion, whoever asks for it', () => {
    const turns = (element: ReactElement): boolean => {
      const { unmount } = render(element)
      const { size } = fades
      unmount()
      return size > 0
    }
    expect(
      turns(
        <AnimateUIProvider reducedMotion="always">
          <Spinner />
        </AnimateUIProvider>,
      ),
    ).toBe(false)
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList)
    expect(turns(<Spinner />)).toBe(false)
    // An app may overrule the system.
    expect(
      turns(
        <AnimateUIProvider reducedMotion="never">
          <Spinner />
        </AnimateUIProvider>,
      ),
    ).toBe(true)
  })
})

it('renders where there is no animate(), as in a bare test environment', () => {
  const own = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')!
  Object.defineProperty(Element.prototype, 'animate', { ...own, value: undefined })
  try {
    render(<Spinner />)
    expect(screen.getByRole('status')).not.toBeNull()
  } finally {
    Object.defineProperty(Element.prototype, 'animate', own)
  }
})
