import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Separator,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@gedatou/cadenza-ui'
import type { CSSProperties, ReactElement } from 'react'

import { SidebarFrame } from '../../lib/sidebar-frame'
import { AppSidebar } from './components/app-sidebar'

// shadcn block sidebar-04: a floating sidebar, wider (--sidebar-width: 19rem),
// with borderless submenus and the inset content beside it.
export default function SidebarBlock04(): ReactElement {
  return (
    <SidebarFrame className="block-180">
      <SidebarProvider
        style={
          {
            '--sidebar-width': '19rem',
          } as CSSProperties
        }
      >
        <AppSidebar />
        <SidebarInset>
          <header className="flex shrink-0 items-center gap-2 px-4 block-16">
            <SidebarTrigger className="-ms-1" />
            <Separator
              orientation="vertical"
              className="
                me-2
                data-vertical:self-auto data-vertical:block-4
              "
            />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem
                  className="
                    hidden
                    md:block
                  "
                >
                  <BreadcrumbLink href="#">Build Your Application</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator
                  className="
                    hidden
                    md:block
                  "
                />
                <BreadcrumbItem>
                  <BreadcrumbPage>Data Fetching</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </header>
          <div className="flex flex-1 flex-col gap-4 p-4 pbs-0">
            <div
              className="
                grid auto-rows-min gap-4
                md:grid-cols-3
              "
            >
              <div className="aspect-video rounded-xl bg-muted/50" />
              <div className="aspect-video rounded-xl bg-muted/50" />
              <div className="aspect-video rounded-xl bg-muted/50" />
            </div>
            <div
              className="
                flex-1 rounded-xl bg-muted/50 min-block-screen
                md:min-block-min
              "
            />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </SidebarFrame>
  )
}
