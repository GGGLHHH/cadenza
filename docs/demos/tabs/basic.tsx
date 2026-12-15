import { Tabs, TabsList, TabsPanel, TabsTab } from '@gedatou/cadenza-ui'
import type { ReactElement } from 'react'

// Uncontrolled usage: defaultValue picks the initial tab; TabsTab and
// TabsPanel pair up automatically through the shared value.
// Arrow-key switching and the aria-controls / aria-labelledby wiring are
// all handled by Base UI -- nothing to write by hand.
// The sliding selection background is animate-ui's and present by default:
// it glides to the selected tab, and the panels cross-fade as they swap.
// Nothing to write; indicator={false} turns it off, and writing your own
// <TabsIndicator className=…> (Base UI's own) hands it over entirely
export default function BasicDemo(): ReactElement {
  return (
    <Tabs defaultValue="analytics">
      <TabsList aria-label="Project dashboard">
        <TabsTab value="overview">Overview</TabsTab>
        <TabsTab value="analytics">Analytics</TabsTab>
        <TabsTab value="reports">Reports</TabsTab>
      </TabsList>
      <TabsPanel value="overview">
        <p className="text-sm text-muted-foreground">
          A summary view of overall progress, member assignments, and this week's to-dos.
        </p>
      </TabsPanel>
      <TabsPanel value="analytics">
        <p className="text-sm text-muted-foreground">
          Weekly aggregated traffic, retention, and conversion trends.
        </p>
      </TabsPanel>
      <TabsPanel value="reports">
        <p className="text-sm text-muted-foreground">
          Archived monthly reports, exportable as PDF or CSV.
        </p>
      </TabsPanel>
    </Tabs>
  )
}
