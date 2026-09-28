"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-config";
import {
  Sidebar,
  SidebarContent as UISidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      {/* The lockup is 5:1 and fills the header on its own; the portal name sits
          just below so the header keeps the navbar's h-16 line. */}
      <div className="flex h-16 items-center border-b border-border px-5">
        <Image
          src="/parul-university-logo.svg"
          alt="Parul University — NAAC A++"
          width={358}
          height={70}
          className="h-9 w-auto max-w-full shrink-0"
          priority
        />
      </div>
      <div className="px-5 pb-1 pt-4 leading-tight">
        <p className="text-sm font-semibold text-foreground">Admin Portal</p>
        <p className="text-xs text-muted-foreground">Command Center</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-border p-4">
        <p className="text-xs text-muted-foreground">Admin Portal v1.0 · {new Date().getFullYear()}</p>
      </div>
    </div>
  );
}

/**
 * Restores the collapsed/expanded choice across reloads. The sidebar writes
 * this cookie itself on every toggle; reading it back is left to the app.
 * Safe to read at render: this layout shows a spinner until the session
 * resolves on the client, so the provider never renders on the server.
 */
function readSidebarOpen(): boolean {
  if (typeof document === "undefined") return true;
  return !document.cookie.split("; ").includes("sidebar_state=false");
}

/** Holds the collapsed state for the sidebar and for the trigger in the navbar. */
export function SidebarShell({ children }: { children: React.ReactNode }) {
  const [defaultOpen] = useState(readSidebarOpen);
  return (
    <SidebarProvider defaultOpen={defaultOpen} className="bg-background">
      {children}
    </SidebarProvider>
  );
}

/**
 * The page's content column. Expanded, it keeps its 80rem width, centred.
 * Collapsing the sidebar is a request for more room, so the cap lifts and the
 * content takes the full width — easing over the same 200ms the sidebar does,
 * so the two move together instead of the content jumping when it lands.
 */
export function PageContent({ children }: { children: React.ReactNode }) {
  const { state } = useSidebar();
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-7xl transition-[max-width] duration-200 ease-linear",
        state === "collapsed" && "lg:max-w-full",
      )}
    >
      {children}
    </div>
  );
}

/**
 * How far the desktop sidebar currently pushes the page right: its expanded or
 * collapsed width, or nothing below lg, where it is a sheet. Anything fixed to
 * the viewport that should centre on the page content — not on the window —
 * offsets by half of this.
 */
export function useSidebarOffset(): string {
  const { state, isMobile } = useSidebar();
  if (isMobile) return "0px";
  return state === "collapsed" ? "var(--sidebar-width-icon)" : "var(--sidebar-width)";
}

/**
 * The same sidebar as before — logo, portal name, links, footer — made
 * collapsible to an icon rail. Links keep their existing look; collapsed, each
 * shows its label as a tooltip instead. Toggle with the button in the navbar,
 * the rail on the sidebar's edge, or ⌘B / Ctrl+B.
 */
export function DesktopSidebar() {
  const pathname = usePathname();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 flex-row items-center gap-0 border-b border-border px-5 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <Image
          src="/parul-university-logo.svg"
          alt="Parul University — NAAC A++"
          width={358}
          height={70}
          className="h-9 w-auto max-w-full shrink-0 group-data-[collapsible=icon]:hidden"
          priority
        />
        <Image
          src="/parul-university-icon.svg"
          alt="Parul University"
          width={32}
          height={32}
          className="hidden size-8 shrink-0 rounded-md group-data-[collapsible=icon]:block"
        />
      </SidebarHeader>
      <div className="px-5 pb-1 pt-4 leading-tight group-data-[collapsible=icon]:hidden">
        <p className="text-sm font-semibold text-foreground">Admin Portal</p>
        <p className="text-xs text-muted-foreground">Command Center</p>
      </div>
      <UISidebarContent>
        <nav className="p-3 group-data-[collapsible=icon]:p-2" aria-label="Primary">
          <SidebarMenu className="gap-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    isActive={active}
                    tooltip={item.label}
                    render={<Link href={item.href} aria-current={active ? "page" : undefined} />}
                    className={NAV_LINK}
                  >
                    <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </nav>
      </UISidebarContent>
      <SidebarFooter className="gap-0 border-t border-border p-4 group-data-[collapsible=icon]:hidden">
        <p className="text-xs text-muted-foreground">Admin Portal v1.0 · {new Date().getFullYear()}</p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/*
  The link styling SidebarContent above uses, restated over the menu button's
  defaults so the two sidebars look identical. Collapsed, the button's own
  size-8 wins (it is !important); the padding is trimmed so the 18px icon
  sits in the 32px square without clipping.
*/
const NAV_LINK = cn(
  "h-auto gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground",
  "transition-[width,height,padding,color,background-color] duration-150",
  "hover:bg-muted hover:text-foreground active:bg-muted active:text-foreground",
  "data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground",
  "data-active:hover:bg-sidebar-accent data-active:hover:text-sidebar-accent-foreground",
  "[&_svg]:size-4.5 group-data-[collapsible=icon]:p-[7px]!",
);
