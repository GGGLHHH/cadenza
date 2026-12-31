import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import type { ReactElement } from 'react'

export type TooltipProviderProps = TooltipPrimitive.Provider.Props

/**
 * Shares one open delay across the tooltips inside. Part of the Tooltip family
 * (see `Tooltip`), in a module of its own because of where it goes: around the
 * whole app. A bundler splits by module, and in the family's file the provider
 * took the popup, its positioning and Motion along into what every visitor
 * downloads first.
 *
 * Base UI's provider straight, which is also what animate-ui re-exports as its
 * own: there is nothing to animate here.
 */
export function TooltipProvider({ delay = 0, ...props }: TooltipProviderProps): ReactElement {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delay={delay} {...props} />
}
