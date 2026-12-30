import { createContext } from 'react'

/**
 * True around a spinner nobody can see: a `LoadingOverlay` stays mounted while
 * it is hidden, and its spinner would go on turning for as long as the page is
 * open. `Spinner` stands still under it, wherever in the overlay it is
 * composed.
 *
 * Private: in `#lib`, never re-exported.
 */
export const HiddenSpinnerContext = createContext(false)
if (process.env.NODE_ENV !== 'production') {
  HiddenSpinnerContext.displayName = 'HiddenSpinnerContext'
}
