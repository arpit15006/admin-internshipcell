import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, type Role, type SecuritySeverity } from "@admin/shared";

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
  return <ColorBadge className={ROLE_STYLES[role]}>{ROLE_LABELS[role]}</ColorBadge>;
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
