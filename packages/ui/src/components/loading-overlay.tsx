import type { ComponentProps, ReactElement } from 'react'
import { useEffect, useImperativeHandle, useRef, useState } from 'react'

import { HiddenSpinnerContext } from '#lib/hidden-spinner'
import { cn, dataAttr } from '#lib/utils'

import { Spinner } from './spinner'

export interface LoadingOverlayProps extends ComponentProps<'div'> {
  /**
   * Content-plane vocabulary on purpose — "what you want to see has not
   * arrived", same word as the data adapters use. `pending` stays on the
   * action plane (Button).
   *
   * A bare adjective, not the adapters' `isLoading`: the react-query word
   * forms are exempt only where a whole list object spreads onto the component
   * (`<DataTable {...list} />`), and nothing ever spreads onto this one.
   */
  loading?: boolean
}

/**
 * A region-level frosted-glass loading overlay: absolutely fills the nearest
 * positioned ancestor — **the parent must be `relative`** — dims and blurs the
 * content underneath, and centres a Spinner (replace it via `children`).
 *
 * Keep it rendered and toggle `loading`: both directions cross-fade in CSS
 * (150ms, motion-reduce exempt). `visibility` rides the same transition, so
 * the hidden overlay leaves the accessibility tree — no phantom "Loading"
 * announcements — and flips late on exit, letting the fade finish. Only then
 * does a spinner inside stop turning, too. Plain div underneath, no Base UI
 * state to be a function of: `className` is a string, everything else spreads,
 * `ref` included.
 *
 * It blocks the pointer, not the keyboard — Tab still reaches the controls
 * underneath (Mantine and antd behave the same). Truly sealing the region
 * means putting `inert` on the content, which is the caller's decision.
 */
export function LoadingOverlay({
  loading = false,
  className,
  children,
  ref,
  ...props
}: LoadingOverlayProps): ReactElement {
  const overlayRef = useRef<HTMLDivElement | null>(null)
  // Claimed, not taken: the caller's ref still gets the element.
  useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(
    ref,
    () => overlayRef.current,
    [],
  )
  // Seen from the render that sets `loading` until the fade-out is over.
  const [seen, setSeen] = useState(loading)
  if (loading && !seen) setSeen(true)

  useEffect(() => {
    if (loading || !seen) return
    // The overlay's own animations, as Base UI asks a closing popup for its:
    // right for any duration a caller sets, and empty where there is no fade to
    // wait for (reduced motion, a `display: none` ancestor, a load that ended
    // before it was painted). Test environments lack the method.
    const overlay = overlayRef.current
    const fades = typeof overlay?.getAnimations === 'function' ? overlay.getAnimations() : []
    if (fades.length === 0) {
      setSeen(false)
      return
    }
    let current = true
    void Promise.allSettled(fades.map(fade => fade.finished)).then(() => {
      if (current) setSeen(false)
    })
    return () => {
      current = false
    }
  }, [loading, seen])

  return (
    <div
      data-slot="loading-overlay"
      data-loading={dataAttr(loading)}
      ref={overlayRef}
      className={cn(
        // rounded-[inherit] is load-bearing: Chromium does not clip
        // backdrop-filter by an ancestor's rounded overflow — only the
        // element's OWN radius bounds the frost, anything else leaves square
        // corner notches (verified on the real Button at 6x magnification;
        // host transform/isolation do not help). Rounded hosts still add
        // overflow-hidden as the belt that shapes the painted background.
        `
          absolute inset-0 z-10 grid place-items-center rounded-[inherit] bg-background/60
          backdrop-blur-sm transition-[opacity,visibility] duration-150
          motion-reduce:transition-none
        `,
        loading ? 'cursor-wait opacity-100' : `pointer-events-none invisible opacity-0`,
        className,
      )}
      {...props}
    >
      <HiddenSpinnerContext value={!seen}>{children ?? <Spinner />}</HiddenSpinnerContext>
    </div>
  )
}
