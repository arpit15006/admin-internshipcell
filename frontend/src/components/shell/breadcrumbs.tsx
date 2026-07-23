"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { NAV_ITEMS } from "./nav-config";

const SEGMENT_LABELS: Record<string, string> = Object.fromEntries(
  NAV_ITEMS.map((item) => [item.href.replace(/^\//, ""), item.label]),
);

/** Label for a path segment: nav label → entity id → prettified text. */
function labelFor(segment: string): string {
  if (SEGMENT_LABELS[segment]) return SEGMENT_LABELS[segment];
  // Entity ids (adv_…, app_…, TRN-…, hex ids …) read better as "Details".
  const looksLikeId =
    /^[a-z]{2,6}[_-][a-z0-9_-]+$/i.test(segment) && /\d/.test(segment);
  if (looksLikeId || /^[a-f0-9]{10,}$/i.test(segment)) return "Details";
  const pretty = decodeURIComponent(segment).replace(/[-_]+/g, " ");
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}

/**
 * Route-driven breadcrumbs for the top navbar (shadcn breadcrumb-08 outline
 * style): Home icon → each path segment, current page unlinked.
 */
export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);
  const parts = segments[0] === "dashboard" ? segments.slice(1) : segments;

  return (
    <Breadcrumb className="hidden md:block">
      <BreadcrumbList className="min-h-8 flex-nowrap rounded-md border px-3 py-0.5">
        <BreadcrumbItem>
          {parts.length === 0 ? (
            <BreadcrumbPage className="flex items-center">
              <HomeIcon className="size-4" />
              <span className="sr-only">Home</span>
            </BreadcrumbPage>
          ) : (
            <BreadcrumbLink render={<Link href="/dashboard" />}>
              <HomeIcon className="size-4" />
              <span className="sr-only">Home</span>
            </BreadcrumbLink>
          )}
        </BreadcrumbItem>
        {parts.map((segment, index) => {
          const href = "/" + parts.slice(0, index + 1).join("/");
          const isLast = index === parts.length - 1;
          return (
            <Fragment key={href}>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage className="max-w-40 truncate">{labelFor(segment)}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink render={<Link href={href} />}>{labelFor(segment)}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
