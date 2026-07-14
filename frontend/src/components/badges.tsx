import { cn } from "@/lib/utils";
import { ROLE_LABELS, type Role, type SecuritySeverity } from "@admin/shared";

function Pill({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", className)}>
      {children}
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  suspended: "bg-red-50 text-red-700 ring-red-200",
  archived: "bg-slate-100 text-slate-500 ring-slate-200",
};
export function StatusBadge({ status }: { status: string }) {
  return <Pill className={STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200"}>{status}</Pill>;
}

const ROLE_STYLES: Record<Role, string> = {
  admin: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  internship_cell: "bg-sky-50 text-sky-700 ring-sky-200",
  coordinator: "bg-violet-50 text-violet-700 ring-violet-200",
  student: "bg-slate-100 text-slate-700 ring-slate-200",
};
export function RoleBadge({ role }: { role: Role }) {
  return <Pill className={ROLE_STYLES[role]}>{ROLE_LABELS[role]}</Pill>;
}

const SEVERITY_STYLES: Record<SecuritySeverity, string> = {
  low: "bg-slate-100 text-slate-600 ring-slate-200",
  medium: "bg-amber-50 text-amber-700 ring-amber-200",
  high: "bg-orange-50 text-orange-700 ring-orange-200",
  critical: "bg-red-50 text-red-700 ring-red-200",
};
export function SeverityBadge({ severity }: { severity: SecuritySeverity }) {
  return <Pill className={cn(SEVERITY_STYLES[severity], "capitalize")}>{severity}</Pill>;
}

const DELIVERY_STYLES: Record<string, string> = {
  sent: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
};
export function DeliveryBadge({ status }: { status: string }) {
  return <Pill className={cn(DELIVERY_STYLES[status] ?? "bg-slate-100 text-slate-700 ring-slate-200", "capitalize")}>{status}</Pill>;
}
