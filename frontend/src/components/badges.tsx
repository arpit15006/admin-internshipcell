import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, applicationStatusLabel, type Role, type SecuritySeverity } from "@admin/shared";

/**
 * Semantic, colour-coded badges built on the shadcn `Badge` primitive. The
 * per-status colour classes override the base variant via tailwind-merge, so
 * these stay visually distinct while sharing the shadcn Badge structure.
 */
function ColorBadge({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Badge variant="secondary" className={cn("ring-1 ring-inset", className)}>
      {children}
    </Badge>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  suspended: "bg-red-50 text-red-700 ring-red-200",
  archived: "bg-slate-100 text-slate-500 ring-slate-200",
};
export function StatusBadge({ status }: { status: string }) {
  return <ColorBadge className={STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200"}>{status}</ColorBadge>;
}

const ROLE_STYLES: Record<Role, string> = {
  admin: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  internship_cell: "bg-sky-50 text-sky-700 ring-sky-200",
  coordinator: "bg-violet-50 text-violet-700 ring-violet-200",
  student: "bg-slate-100 text-slate-700 ring-slate-200",
};
export function RoleBadge({ role }: { role: Role }) {
  // Audit rows written by the sibling portals carry no role, and an unknown one
  // used to render as an empty pill — a bare circle with no text. Say plainly
  // that it was not recorded instead.
  const label = ROLE_LABELS[role];
  if (!label) return <span className="text-sm text-muted-foreground">—</span>;
  return <ColorBadge className={ROLE_STYLES[role]}>{label}</ColorBadge>;
}

const SEVERITY_STYLES: Record<SecuritySeverity, string> = {
  low: "bg-slate-100 text-slate-600 ring-slate-200",
  medium: "bg-amber-50 text-amber-700 ring-amber-200",
  high: "bg-orange-50 text-orange-700 ring-orange-200",
  critical: "bg-red-50 text-red-700 ring-red-200",
};
export function SeverityBadge({ severity }: { severity: SecuritySeverity }) {
  return <ColorBadge className={cn(SEVERITY_STYLES[severity], "capitalize")}>{severity}</ColorBadge>;
}

const DELIVERY_STYLES: Record<string, string> = {
  sent: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
};
export function DeliveryBadge({ status }: { status: string }) {
  return <ColorBadge className={cn(DELIVERY_STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200", "capitalize")}>{status}</ColorBadge>;
}

const AD_STATUS_STYLES: Record<string, string> = {
  Published: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Draft: "bg-slate-100 text-slate-600 ring-slate-200",
  Closed: "bg-amber-50 text-amber-700 ring-amber-200",
  Archived: "bg-slate-100 text-slate-500 ring-slate-200",
};
/** Advertisement lifecycle status. The vocabulary is the TEC portal's. */
export function AdStatusBadge({ status }: { status: string }) {
  return <ColorBadge className={AD_STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200"}>{status}</ColorBadge>;
}

const APPLICATION_STATUS_STYLES: Record<string, string> = {
  Applied: "bg-sky-50 text-sky-700 ring-sky-200",
  "Interview Scheduled": "bg-violet-50 text-violet-700 ring-violet-200",
  "Selected For Training": "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "Training In Progress": "bg-blue-50 text-blue-700 ring-blue-200",
  "Training Completed": "bg-emerald-50 text-emerald-700 ring-emerald-200",
  // Not in APPLICATION_WORKFLOW_STATE, but present on live rows written by a
  // sibling portal — the unknown-status fallback below covers the rest.
  "Internship Completed": "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Rejected: "bg-red-50 text-red-700 ring-red-200",
  "Ready To Join": "bg-amber-50 text-amber-700 ring-amber-200",
  Joined: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};
/** One application's workflow stage. Sibling portals write the label verbatim,
 *  so an unrecognised value still renders rather than disappearing. */
export function ApplicationStatusBadge({ status }: { status: string }) {
  return <ColorBadge className={APPLICATION_STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200"}>{status ? applicationStatusLabel(status) : "—"}</ColorBadge>;
}
