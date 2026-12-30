import { useMotionTokens, useShouldReduceMotion } from '@animate-ui/react/utils/motion'
import type { ComponentProps, ReactElement } from 'react'
import { use, useEffect, useImperativeHandle, useRef } from 'react'

import { HiddenSpinnerContext } from '#lib/hidden-spinner'
import { cn } from '#lib/utils'

/**
 * The published Spinner: animate-ui's `Loader` with `role="status"` — its
 * segments dim in turn, the same eight-spoke shape the vendored Tabler
 * `IconLoader` drew, so the vendored part's `animate-spin` is gone rather than
 * stacked on top (that would spin the fading segments).
 *
 * Its shape and timing, not its component: `LoaderIcon` runs on Motion, which
 * the first screen of an app would then have to download just to say "wait".
 * Eight fades need no more than the browser's own `animate()`, which is what
 * Motion calls for them too.
 *
 * And not a CSS animation, which reads shorter: React listens for
 * `animationiteration` at every root, and with a listener on the page Chromium
 * runs endless CSS animations on the main thread (about ten times the work of
 * these, measured). `animate()` fires no such events and stays on the compositor.
 *
 * Plain svg underneath, no Base UI state to be a function of, so `className`
 * is a plain string (`ComponentProps<'svg'>`, ref included). Size rides the
 * baked `block-4 inline-4`; override with the same logical utilities
 * (`block-6 inline-6`, or `[1em]` values to track the ambient font), which the
 * class merge lets replace it outright.
 *
 * The `aria-label` defaults to English `'Loading'` — an aria-only fallback in
 * the house pattern ('Search', 'Rows per page'); it never renders visibly, and
 * a caller-passed `aria-label` wins since props spread after it. Purely
 * decorative placements (`Button`'s pending state does this) should pass
 * `aria-hidden` instead, so the live region does not compete with the host
 * component's own announcement.
 */
export type SpinnerProps = ComponentProps<'svg'>

// Clockwise from the top, as `LoaderIcon` draws them; the spinner's test compares the two.
const SPOKES = [
  'M12 2v4',
  'm16.2 7.8 2.9-2.9',
  'M18 12h4',
  'm16.2 16.2 2.9 2.9',
  'M12 18v4',
  'm4.9 19.1 2.9-2.9',
  'M2 12h4',
  'm4.9 4.9 2.9 2.9',
]

/** One turn, in ms. */
const TURN = 1200

export function Spinner({ className, ref, ...props }: SpinnerProps): ReactElement {
  const svgRef = useRef<SVGSVGElement | null>(null)
  // Claimed, not taken: the caller's ref still gets the element.
  useImperativeHandle<SVGSVGElement | null, SVGSVGElement | null>(ref, () => svgRef.current, [])
  const hidden = use(HiddenSpinnerContext)
  // What animate-ui's provider and the system ask of every animation in the library.
  const reduceMotion = useShouldReduceMotion()
  const { tempo } = useMotionTokens()
  const turning = !hidden && !reduceMotion

  useEffect(() => {
    const svg = svgRef.current
    // Test environments lack `animate`.
    if (!turning || typeof svg?.animate !== 'function') return
    const duration = TURN * tempo
    const fades = [...svg.children].map((spoke, index) =>
      spoke.animate(
        { opacity: [1, 0.25] },
        // Each spoke is an eighth of a turn behind the next.
        {
          delay: ((index + 1 - SPOKES.length) * duration) / SPOKES.length,
          duration,
          iterations: Number.POSITIVE_INFINITY,
        },
      ),
    )
    return () => {
      for (const fade of fades) fade.cancel()
    }
  }, [turning, tempo])

  return (
    <svg
      aria-label="Loading"
      className={cn('block-4 inline-4', className)}
      data-slot="spinner"
      fill="none"
      height={28}
      ref={svgRef}
      role="status"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 24 24"
      width={28}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      {SPOKES.map(d => (
        <path d={d} key={d} />
      ))}
    </svg>
  )
}
