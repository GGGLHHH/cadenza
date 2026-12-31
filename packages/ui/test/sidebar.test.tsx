import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps, ReactElement } from 'react'
import { expect, it, vi } from 'vitest'

import {
  Sidebar,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  TooltipProvider,
} from '../src'

// The published entry wires the provider, panel and trigger together (jsdom is
// 1024px wide, so the desktop panel renders, not the mobile sheet).
it('toggles the panel from the trigger and from ⌘B', () => {
  const { container } = render(
    <SidebarProvider>
      <Sidebar collapsible="icon">导航</Sidebar>
      <SidebarInset>
        <SidebarTrigger />
      </SidebarInset>
    </SidebarProvider>,
  )
  const panel = container.querySelector('[data-slot=sidebar]')!
  expect(panel.getAttribute('data-state')).toBe('expanded')
  fireEvent.click(screen.getByRole('button', { name: 'Toggle Sidebar' }))
  expect(panel.getAttribute('data-state')).toBe('collapsed')
  expect(panel.getAttribute('data-collapsible')).toBe('icon')
  fireEvent.keyDown(window, { key: 'b', metaKey: true })
  expect(panel.getAttribute('data-state')).toBe('expanded')
})

// One text for both: the library's tooltip, never a native `title`.
it('shows the rail its translated label in a tooltip and still toggles', async () => {
  const user = userEvent.setup()
  const { container } = render(
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarRail aria-label="收起侧边栏" />
        </Sidebar>
      </SidebarProvider>
    </TooltipProvider>,
  )
  const rail = screen.getByRole('button', { name: '收起侧边栏' })
  expect(rail.dataset.slot).toBe('sidebar-rail')
  expect(rail.hasAttribute('title')).toBe(false)
  await user.hover(rail)
  const tooltip = await waitFor(() => {
    const popup = document.querySelector('[data-slot=tooltip-content]')
    expect(popup).not.toBeNull()
    return popup!
  })
  expect(tooltip.textContent).toBe('收起侧边栏')
  await user.click(rail)
  expect(container.querySelector('[data-slot=sidebar]')!.getAttribute('data-state')).toBe(
    'collapsed',
  )
})

// One surface, the active button's background: it rests there, follows the
// hover, and comes back once the pointer leaves (after the 100ms leave delay).
it('keeps one highlight that rests on the active button and follows the hover', async () => {
  const user = userEvent.setup()
  render(
    <SidebarProvider>
      <Sidebar collapsible="none">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive>首页</SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton>收件箱</SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </Sidebar>
    </SidebarProvider>,
  )
  // A surface handed off stays mounted, at opacity 0, until its exit settles.
  const lit = (): (string | null)[] =>
    [...document.querySelectorAll<HTMLElement>('[data-slot=sidebar-menu-highlight]')]
      .filter(surface => surface.style.opacity !== '0')
      .map(surface => surface.parentElement!.textContent)
  expect(lit()).toStrictEqual(['首页'])
  await user.hover(screen.getByRole('button', { name: '收件箱' }))
  await waitFor(() => expect(lit()).toStrictEqual(['收件箱']))
  await user.unhover(screen.getByRole('button', { name: '收件箱' }))
  await waitFor(() => expect(lit()).toStrictEqual(['首页']))
})

// Every button is a tooltip and an icon, and the pointer crosses many on its way
// down the menu: only the highlight may render for that.
it('moves the highlight without rendering a single button again', async () => {
  const user = userEvent.setup()
  const onRender = vi.fn<(name: unknown) => void>()
  function Probe({ children, ...props }: ComponentProps<'button'>): ReactElement {
    onRender(children)
    return (
      <button type="button" {...props}>
        {children}
      </button>
    )
  }
  render(
    <SidebarProvider>
      <Sidebar collapsible="none">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive render={<Probe />} tooltip="首页">
              首页
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Probe />}>收件箱</SidebarMenuButton>
            <SidebarMenuSub>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton render={<Probe />}>归档</SidebarMenuSubButton>
              </SidebarMenuSubItem>
            </SidebarMenuSub>
          </SidebarMenuItem>
        </SidebarMenu>
      </Sidebar>
    </SidebarProvider>,
  )
  const surfaces = (): (string | null)[] =>
    [...document.querySelectorAll<HTMLElement>('[data-slot=sidebar-menu-highlight]')]
      .filter(surface => surface.style.opacity !== '0')
      .map(surface => surface.nextElementSibling!.textContent)
  expect(surfaces()).toStrictEqual(['首页'])
  onRender.mockClear()
  for (const name of ['收件箱', '归档', '首页']) {
    await user.hover(screen.getByRole('button', { name }))
    await waitFor(() => expect(surfaces()).toStrictEqual([name]))
  }
  expect(onRender).not.toHaveBeenCalled()
})

// Expanded, a tooltip stays disabled — unless the object form says
// `hidden: false`, as the vendored spread order allowed (shadcn's sidebar-09).
it('shows an expanded tooltip only when the object form unhides it', async () => {
  const user = userEvent.setup()
  render(
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar collapsible="none">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="首页提示">首页</SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip={{ children: '收件箱提示', hidden: false }}>
                收件箱
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </Sidebar>
      </SidebarProvider>
    </TooltipProvider>,
  )
  await user.hover(screen.getByRole('button', { name: '收件箱' }))
  expect(await screen.findByText('收件箱提示')).toBeTruthy()
  await user.hover(screen.getByRole('button', { name: '首页' }))
  await new Promise(resolve => {
    setTimeout(resolve, 50)
  })
  expect(screen.queryByText('首页提示')).toBeNull()
})

// A sub-item's surface keeps `-z-1` reaching the panel only while no element
// between it and the panel is a stacking context: a `translate` on the
// sub-menu made the whole list paint over the labels above it, so a surface
// gliding in or out covered them. jsdom has no Tailwind, so read the classes.
it('nudges the sub-menu without making it a stacking context', () => {
  render(
    <SidebarProvider>
      <Sidebar collapsible="none">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton>报表</SidebarMenuButton>
            <SidebarMenuSub>
              <SidebarMenuSubItem>
                <SidebarMenuSubButton isActive>地区</SidebarMenuSubButton>
              </SidebarMenuSubItem>
            </SidebarMenuSub>
          </SidebarMenuItem>
        </SidebarMenu>
      </Sidebar>
    </SidebarProvider>,
  )
  const sub = document.querySelector('[data-slot=sidebar-menu-sub]')!
  expect([...sub.classList]).toStrictEqual(
    expect.arrayContaining(['relative', 'inset-s-px', 'translate-none']),
  )
  expect([...sub.classList].filter(name => /^-?translate-(?!none$)/.test(name))).toStrictEqual([])
})
