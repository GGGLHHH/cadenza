import { pathClassName } from '@animate-ui/react/icons'
import { render, waitFor } from '@testing-library/react'
import type { ComponentType } from 'react'
import { expect, it } from 'vitest'

import * as icons from '../src'
import manifest from '../src/animate-ui/manifest.json'
import * as drawnIcons from '../src/drawn'

// Every icon is exported once, as `<Name>Icon`; AnimateIcon is the trigger.
// Typed loosely: each icon's props name its own animations, so the union of
// all of them is not something a bare `<Icon />` can be checked against.
const all = (Object.entries(icons) as [string, ComponentType<Record<string, unknown>>][]).filter(
  ([name]) => name !== 'AnimateIcon',
)

it('exports each pulled and each drawn icon once, as <Name>Icon', () => {
  expect(all.every(([name]) => name.endsWith('Icon'))).toBe(true)
  const drawn = Object.keys(drawnIcons)
  expect(drawn.every(name => all.some(([n]) => n === name))).toBe(true)
  expect(all).toHaveLength(Object.keys(manifest).length + drawn.length)
})

it('renders every icon as an svg, hidden from assistive tech', () => {
  for (const [name, Icon] of all) {
    const { container, unmount } = render(<Icon />)
    expect(container.querySelector('svg')?.getAttribute('aria-hidden'), name).toBe('true')
    unmount()
  }
})

it('leaves a named icon to assistive tech', () => {
  const Bell = icons.BellIcon as ComponentType<Record<string, unknown>>
  for (const props of [
    { 'aria-label': 'Notifications' },
    { 'aria-labelledby': 'x' },
    { role: 'img', 'aria-label': 'Bell' },
  ]) {
    const { container, unmount } = render(<Bell {...props} />)
    expect(container.querySelector('svg')?.hasAttribute('aria-hidden'), JSON.stringify(props)).toBe(
      false,
    )
    unmount()
  }
})

it("takes animate-ui's triggers and a size on the icon itself", () => {
  const Bell = icons.BellIcon as ComponentType<{ animateOnHover?: boolean; size?: number }>
  const { container } = render(<Bell animateOnHover size={32} />)
  expect(container.querySelector('svg')?.getAttribute('width')).toBe('32')
})

it("draws the drawn icons with the stroke-draw class beside the caller's", () => {
  const Bold = icons.BoldIcon as ComponentType<{ className?: string }>
  const { container } = render(<Bold className="text-primary" />)
  expect(container.querySelector('svg')?.getAttribute('class')).toBe(
    `${pathClassName} text-primary`,
  )
  // React hoists the <style href precedence> into the head.
  expect(document.head.querySelector('style[data-href="animate-ui-icon-path"]')).not.toBeNull()
})

// Motion 15's own gap is `1 - pathLength`: the next dash would start on the
// path's very end, and its round cap show there as a dot while the stroke draws.
it('keeps a gap as long as the path behind every drawn stroke', () => {
  let drawn = 0
  for (const [name, Icon] of all) {
    for (const animation of [undefined, 'path']) {
      const { container, unmount } = render(<Icon animation={animation} />)
      for (const shape of container.querySelectorAll('[stroke-dasharray]')) {
        drawn += 1
        expect(shape.getAttribute('stroke-dasharray')?.split(' ')[1], name).toBe('1')
      }
      unmount()
    }
  }
  expect(drawn).toBeGreaterThan(0)
})

// Motion 15 gives an SVG shape an origin only for `x`, `scale` and the like. A
// variant animating a whole `transform` would turn around the viewBox's corner.
it.each([
  ['CreditCardIcon', 'default'],
  ['MapPinIcon', 'rotate'],
  ['PinIcon', 'rotate'],
])('%s turns around its own centre', async (name, animation) => {
  const Icon = (icons as unknown as Record<string, ComponentType<Record<string, unknown>>>)[name]!
  const { container } = render(<Icon animate={animation} />)
  const group = container.querySelector<SVGGElement>('g')!
  await waitFor(() => expect(group.style.transform).toContain('360deg'))
  expect(group.style.transformOrigin).toBe('50% 50%')
  expect(group.style.getPropertyValue('transform-box') || group.getAttribute('transform-box')).toBe(
    'fill-box',
  )
})
