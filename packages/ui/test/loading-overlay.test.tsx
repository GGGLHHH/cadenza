import { act, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Button, LoadingOverlay, Spinner } from '../src'

it('stays mounted but invisible at rest, so the exit can animate', () => {
  render(<LoadingOverlay />)
  const overlay = document.querySelector('[data-slot="loading-overlay"]')
  expect(overlay).not.toBeNull()
  expect(overlay?.getAttribute('data-loading')).toBeNull()
  // invisible removes it from the accessibility tree — no phantom "Loading"
  // announcement — and pointer-events-none keeps it from eating clicks.
  expect(overlay?.className).toContain('invisible')
  expect(overlay?.className).toContain('pointer-events-none')
})

it('shows the centred spinner and the wait cursor while loading', () => {
  render(<LoadingOverlay loading />)
  const overlay = document.querySelector('[data-slot="loading-overlay"]')
  expect(overlay?.getAttribute('data-loading')).toBe('')
  expect(overlay?.className).toContain('cursor-wait')
  expect(overlay?.className).not.toContain('invisible')
  // Load-bearing, not cosmetic: Chromium only clips backdrop-filter by the
  // element's own radius — dropping this reopens square corner notches.
  expect(overlay?.className).toContain('rounded-[inherit]')
  expect(screen.getByRole('status', { name: 'Loading' })).not.toBeNull()
})

it('lets children replace the default spinner', () => {
  render(<LoadingOverlay loading>正在加载数据…</LoadingOverlay>)
  expect(document.querySelector('[data-slot="spinner"]')).toBeNull()
  expect(screen.getByText('正在加载数据…')).not.toBeNull()
})

it('spreads div props and forwards the ref', () => {
  const ref = createRef<HTMLDivElement>()
  render(<LoadingOverlay className="rounded-xl" data-testid="mask" loading ref={ref} />)
  expect(ref.current?.dataset.slot).toBe('loading-overlay')
  expect(screen.getByTestId('mask').className).toContain('rounded-xl')
  expect(screen.getByTestId('mask').className).toContain('backdrop-blur-sm')
})

it('calls a callback ref once, not again for every render', () => {
  const onRef = vi.fn<(node: HTMLDivElement | null) => void>()
  const { rerender } = render(<LoadingOverlay data-testid="mask" ref={onRef} />)
  rerender(<LoadingOverlay data-testid="mask" loading ref={onRef} />)
  rerender(<LoadingOverlay data-testid="mask" ref={onRef} />)
  expect(onRef.mock.calls).toStrictEqual([[screen.getByTestId('mask')]])
})

describe('the spinner in a hidden overlay', () => {
  /** Animations under way that would go on for as long as the page is open. */
  const endless = new Set<Animation>()

  beforeEach(() => {
    endless.clear()
    vi.spyOn(Element.prototype, 'animate').mockImplementation((_keyframes, options) => {
      const animation = { cancel: () => endless.delete(animation) } as unknown as Animation
      if (typeof options === 'object' && options.iterations === Number.POSITIVE_INFINITY) {
        endless.add(animation)
      }
      return animation
    })
  })

  /** The overlay's fades, one per `loading` turned off, ended by hand. */
  function holdFades(): { end: () => Promise<void> }[] {
    const fades: { end: () => Promise<void> }[] = []
    vi.spyOn(Element.prototype, 'getAnimations').mockImplementation(() => {
      const { promise, resolve } = Promise.withResolvers<Animation>()
      const fade = { finished: promise } as Animation
      fades.push({
        end: () =>
          act(async () => {
            resolve(fade)
            await promise
          }),
      })
      return [fade]
    })
    return fades
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each<[string, (loading: boolean) => ReactElement]>([
    ['the default one', loading => <LoadingOverlay loading={loading} />],
    [
      'one composed inside',
      loading => (
        <LoadingOverlay loading={loading}>
          <span>
            <Spinner aria-hidden /> 正在同步…
          </span>
        </LoadingOverlay>
      ),
    ],
    ["a button's", loading => <Button pending={loading}>保存</Button>],
  ])('turns only while it can be seen: %s', async (_, overlay) => {
    const fades = holdFades()
    const { rerender } = render(overlay(false))
    expect(document.querySelectorAll('[data-slot=spinner] path')).toHaveLength(8)
    expect(endless.size).toBe(0)

    rerender(overlay(true))
    expect(endless.size).toBe(8)

    // Still on screen, fading out.
    rerender(overlay(false))
    expect(endless.size).toBe(8)
    await fades[0]!.end()
    expect(endless.size).toBe(0)
  })

  it('turns on through a fade-out that loading cuts short', async () => {
    const fades = holdFades()
    const { rerender } = render(<LoadingOverlay loading />)
    rerender(<LoadingOverlay />)
    rerender(<LoadingOverlay loading />)
    await fades[0]!.end()
    expect(endless.size).toBe(8)
    rerender(<LoadingOverlay />)
    expect(endless.size).toBe(8)
    await fades[1]!.end()
    expect(endless.size).toBe(0)
  })

  it('stops at once where nothing fades', () => {
    // Reduced motion, a `display: none` ancestor, or a load that ended before it was painted.
    vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([])
    const { rerender } = render(<LoadingOverlay loading />)
    rerender(<LoadingOverlay />)
    expect(endless.size).toBe(0)
  })

  it('does without getAnimations, which test environments lack', () => {
    const own = Object.getOwnPropertyDescriptor(Element.prototype, 'getAnimations')!
    Object.defineProperty(Element.prototype, 'getAnimations', { ...own, value: undefined })
    try {
      const { rerender } = render(<LoadingOverlay loading />)
      rerender(<LoadingOverlay />)
      expect(endless.size).toBe(0)
    } finally {
      Object.defineProperty(Element.prototype, 'getAnimations', own)
    }
  })
})
