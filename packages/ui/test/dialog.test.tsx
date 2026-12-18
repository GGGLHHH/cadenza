import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogFooter,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from '../src/components/dialog'

function openDialog(popupProps: Partial<Parameters<typeof DialogPopup>[0]> = {}): HTMLElement {
  const { baseElement } = render(
    <Dialog defaultOpen>
      <DialogPopup {...popupProps}>
        <DialogTitle>标题</DialogTitle>
      </DialogPopup>
    </Dialog>,
  )
  return baseElement
}

function slot(root: HTMLElement, name: string): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(`[data-slot=${name}]`)]
}

describe('dialogPopup structure', () => {
  // The whole reason this seam exists: the vendored DialogContent pinned itself
  // with `fixed ... -translate-1/2` and had no Viewport, so content taller than
  // the screen overflowed off both edges with nothing able to scroll it.
  it('wraps the popup in a scrollable viewport', () => {
    const base = openDialog()
    const [viewport] = slot(base, 'dialog-viewport')
    const [popup] = slot(base, 'dialog-popup')

    expect(viewport).toBeDefined()
    expect(popup).toBeDefined()
    expect(viewport!.contains(popup!)).toBe(true)
    expect(viewport!.className).toContain('overflow-y-auto')
  })

  // Auto margins, not `items-center` — centring a flex item taller than its
  // scroll container clips the leading edge out of reach.
  it('centres the popup with auto margins rather than a fixed translate', () => {
    const [popup] = slot(openDialog(), 'dialog-popup')

    expect(popup!.className).toContain('m-auto')
    expect(popup!.className).not.toContain('translate')
    expect(popup!.className).not.toContain('fixed')
  })

  // Renaming the public part to Backdrop is only half the job: reusing the
  // vendored overlay would leave `[data-slot=dialog-overlay]` in the DOM and
  // the documented selector would miss.
  it('stamps the backdrop with its Base UI part name', () => {
    const base = openDialog()

    expect(slot(base, 'dialog-backdrop')).toHaveLength(1)
    expect(slot(base, 'dialog-overlay')).toHaveLength(0)
  })

  it('routes backdropClassName and viewportClassName to their own layers', () => {
    const base = openDialog({
      backdropClassName: 'test-backdrop',
      viewportClassName: 'test-viewport',
      className: 'test-popup',
    })
    const [backdrop] = slot(base, 'dialog-backdrop')
    const [viewport] = slot(base, 'dialog-viewport')
    const [popup] = slot(base, 'dialog-popup')

    expect(backdrop!.className).toContain('test-backdrop')
    expect(viewport!.className).toContain('test-viewport')
    expect(popup!.className).toContain('test-popup')
  })
})

// Both parts are wrapped — animate-ui's Motion render on top of Base UI's
// own handlers — so a caller's handler has to survive the merge. "Save" is an ordinary DialogClose with an onClick; if that were
// swallowed the button would look fine and do nothing.
describe('dialog caller handlers', () => {
  it("keeps the trigger's own onClick", () => {
    const onClick = vi.fn()
    render(
      <Dialog>
        <DialogTrigger onClick={onClick}>打开</DialogTrigger>
        <DialogPopup>
          <DialogTitle>标题</DialogTitle>
        </DialogPopup>
      </Dialog>,
    )
    fireEvent.click(screen.getByText('打开'))

    expect(onClick).toHaveBeenCalledOnce()
  })

  it("keeps a close button's own onClick", () => {
    const onClick = vi.fn()
    render(
      <Dialog defaultOpen>
        <DialogPopup>
          <DialogTitle>标题</DialogTitle>
          <DialogClose onClick={onClick}>保存</DialogClose>
        </DialogPopup>
      </Dialog>,
    )
    fireEvent.click(screen.getByText('保存'))

    expect(onClick).toHaveBeenCalledOnce()
  })
})

// Composing a DialogBody is what switches the popup to inside-scrolling, and
// the popup detects it with `:has(> [data-slot=dialog-body])` — a DIRECT child
// selector. Anything that nests the body one level deeper silently turns the
// whole feature off, with no error and no failing type.
describe('dialogBody', () => {
  it('is a direct child of the popup, which the :has() selector requires', () => {
    const { baseElement } = render(
      <Dialog defaultOpen>
        <DialogPopup>
          <DialogTitle>标题</DialogTitle>
          <DialogBody>内容</DialogBody>
        </DialogPopup>
      </Dialog>,
    )
    const [popup] = slot(baseElement, 'dialog-popup')
    const [body] = slot(baseElement, 'dialog-body')

    expect(body).toBeDefined()
    expect(body!.parentElement).toBe(popup)
  })

  // `overflow` has to sit on the flex item itself. Handing the scrolling to a
  // nested element that sizes with a percentage silently does nothing: a flex
  // main size leaves `height` computing to `auto`, so the percentage never
  // resolves and the content is never clipped.
  it('scrolls on the flex item itself, with no percentage in the chain', () => {
    const { baseElement } = render(
      <Dialog defaultOpen>
        <DialogPopup>
          <DialogTitle>标题</DialogTitle>
          <DialogBody>内容</DialogBody>
        </DialogPopup>
      </Dialog>,
    )
    const [body] = slot(baseElement, 'dialog-body')

    expect(body!.className).toContain('flex-1')
    expect(body!.className).toContain('min-block-0')
    // ScrollFade writes the overflow inline, on the same element it masks.
    expect(body!.style.overflowY).toBe('auto')
  })
})

// A form dialog puts the fields and the footer in one <form> so the submit
// button sits inside it. That makes the form the popup's only grid item, and
// the popup's gap never reaches between the last field and the footer.
describe('dialogPopup with a form', () => {
  function popupClasses(): string[] {
    const { baseElement } = render(
      <Dialog defaultOpen>
        <DialogPopup>
          <DialogTitle>标题</DialogTitle>
          <form>
            <input aria-label="名称" />
            <DialogFooter>
              <button type="submit">保存</button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>,
    )
    const [popup] = slot(baseElement, 'dialog-popup')
    return popup!.className.split(/\s+/)
  }

  it("lays a direct-child form out with the popup's own grid and gap", () => {
    const classes = popupClasses()

    expect(classes).toContain('gap-4')
    expect(classes).toContain('[&>form]:grid')
    expect(classes).toContain('[&>form]:gap-4')
  })

  // DialogBody inside the form: the popup cannot see it with `:has(> body)`,
  // so it looks one level down, and the form becomes the shrinkable column.
  it('switches to inside scrolling when the form holds a DialogBody', () => {
    const classes = popupClasses()

    expect(classes).toContain('has-[>form>[data-slot=dialog-body]]:flex')
    expect(classes).toContain('has-[>form>[data-slot=dialog-body]]:max-block-full')
    expect(classes).toContain('[&>form:has(>[data-slot=dialog-body])]:flex')
    expect(classes).toContain('[&>form:has(>[data-slot=dialog-body])]:min-block-0')
  })
})

describe('dialogPopup close button', () => {
  it('renders one by default', () => {
    expect(slot(openDialog(), 'dialog-close')).toHaveLength(1)
  })

  // `inset-bs-2` is block-START. Typing `inset-be-2` puts the ✕ in the bottom
  // corner, on top of whatever the footer holds — and the logical-properties
  // lint rule only checks that a logical property was used, not which end.
  it('pins itself to the top corner', () => {
    const [close] = slot(openDialog(), 'dialog-close')

    expect(close!.className).toContain('inset-bs-2')
    expect(close!.className).not.toContain('inset-be-')
  })

  it('drops it under showCloseButton={false}', () => {
    expect(slot(openDialog({ showCloseButton: false }), 'dialog-close')).toHaveLength(0)
  })
})
