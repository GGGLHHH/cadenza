import { AnimateIcon, ChevronDownIcon } from '@gedatou/cadenza-icons'
import { Button, Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@gedatou/cadenza-ui'
import type { ReactElement } from 'react'

// Minimal composition: trigger + panel. The expand/collapse height transition
// is a default of the seam layer -- this demo writes zero animation classes.
// The only customisation here is the chevron rotating with data-panel-open
export default function BasicDemo(): ReactElement {
  return (
    <Collapsible className="flex flex-col gap-2 inline-80">
      <AnimateIcon animateOnHover asChild>
        <CollapsibleTrigger
          className="group/trigger justify-between"
          render={<Button variant="outline" />}
        >
          Can I use this in commercial projects?
          <ChevronDownIcon
            className="
              transition-transform
              group-data-panel-open/trigger:rotate-180
            "
          />
        </CollapsibleTrigger>
      </AnimateIcon>
      <CollapsiblePanel>
        <p className="rounded-md border p-4 text-sm text-muted-foreground">
          Yes. Free for personal and commercial projects, no attribution required.
        </p>
      </CollapsiblePanel>
    </Collapsible>
  )
}
