"use client";

import { useMemo, useState } from "react";
import { Search, GraduationCap, Activity, CheckCircle2, Layers } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTrainingsOverview } from "@/lib/queries/monitoring";
import { fmtDate } from "@/lib/format";

const ALL = "__all__";
const STATUS_ITEMS: Record<string, string> = {
  [ALL]: "All statuses",
  ACTIVE: "In Progress",
  COMPLETED: "Completed",
  PENDING: "Pending",
};

function StatCard({ icon: Icon, label, value, tone }: { icon: typeof Activity; label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tone ?? "bg-muted text-foreground"}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums text-foreground">{value}</p>
        </div>
      </div>
    </Card>
  );
}

export default function TrainingsPage() {
  const { data, isLoading } = useTrainingsOverview();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>(ALL);
  const [department, setDepartment] = useState<string>(ALL);
  const [cell, setCell] = useState<string>(ALL);

  const items = data?.items ?? [];
  const cells = data?.byCell ?? [];

  // Distinct departments present in the data → filter options + label map.
  const departments = useMemo(
    () => [...new Set(items.map((t) => t.department).filter((d) => d && d !== "—"))].sort(),
    [items],
  );
  const DEPT_ITEMS = useMemo<Record<string, string>>(
    () => ({ [ALL]: "All departments", ...Object.fromEntries(departments.map((d) => [d, d])) }),
    [departments],
  );
  const CELL_ITEMS = useMemo<Record<string, string>>(
    () => ({ [ALL]: "All cells", ...Object.fromEntries(cells.map((c) => [c.cellId || c.cellName, c.cellName])) }),
    [cells],
  );

  const filtered = useMemo(() => {
    const rx = search.trim() ? new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
    return items.filter((t) => {
      if (status !== ALL && t.status !== status) return false;
      if (department !== ALL && t.department !== department) return false;
      if (cell !== ALL && t.cellId !== cell && t.cellName !== cell) return false;
      if (rx && !(rx.test(t.studentName) || rx.test(t.enrollmentNumber) || rx.test(t.mentorName) || rx.test(t.trainingModule) || rx.test(t.department))) return false;
      return true;
    });
  }, [items, search, status, department, cell]);

  return (
    <>
      <PageHeader
        title="Training Monitor"
        description="Read-only oversight of every student's training across all cells — department, cell, mentor, and workflow stage."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Layers} label="Total Trainings" value={isLoading ? "—" : data?.total ?? 0} tone="bg-primary/10 text-primary" />
        <StatCard icon={Activity} label="In Progress" value={isLoading ? "—" : data?.active ?? 0} tone="bg-blue-500/10 text-blue-600" />
        <StatCard icon={CheckCircle2} label="Completed" value={isLoading ? "—" : data?.completed ?? 0} tone="bg-emerald-500/10 text-emerald-600" />
        <StatCard icon={GraduationCap} label="Cells Active" value={isLoading ? "—" : cells.length} tone="bg-amber-500/10 text-amber-600" />
      </div>

      {cells.length > 0 && (
        <Card className="p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Per-cell breakdown</p>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {cells.map((c) => (
              <div
                key={c.cellId || c.cellName}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm"
              >
                <span className="truncate text-sm font-medium text-foreground">{c.cellName}</span>
                <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums text-muted-foreground">
                  <span>
                    <span className="font-semibold text-foreground">{c.total}</span> total
                  </span>
                  <span className="h-3.5 w-px bg-border" />
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    <span className="font-semibold text-foreground">{c.active}</span> active
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span className="font-semibold text-foreground">{c.completed}</span> done
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-4">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search student, enrollment, mentor, module…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search trainings" />
          </div>
          <Select items={DEPT_ITEMS} value={department} onValueChange={(v) => setDepartment(v ?? ALL)}>
            <SelectTrigger className="w-52 shrink-0" aria-label="Filter by department"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All departments</SelectItem>
              {departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={CELL_ITEMS} value={cell} onValueChange={(v) => setCell(v ?? ALL)}>
            <SelectTrigger className="w-48 shrink-0" aria-label="Filter by cell"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All cells</SelectItem>
              {cells.map((c) => <SelectItem key={c.cellId || c.cellName} value={c.cellId || c.cellName}>{c.cellName}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={STATUS_ITEMS} value={status} onValueChange={(v) => setStatus(v ?? ALL)}>
            <SelectTrigger className="w-44 shrink-0" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(STATUS_ITEMS).map(([v, label]) => <SelectItem key={v} value={v}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={GraduationCap} title="No trainings found" description="No training records match the current filters." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Cell</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Mentor</TableHead>
                  <TableHead>Training</TableHead>
                  <TableHead>Application</TableHead>
                  <TableHead>Started</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div className="font-medium text-foreground">{t.studentName}</div>
                      <div className="text-xs text-muted-foreground">{t.enrollmentNumber}</div>
                    </TableCell>
                    <TableCell className="text-sm">{t.department}</TableCell>
                    <TableCell className="text-sm">{t.cellName}</TableCell>
                    <TableCell className="text-sm">{t.trainingModule}</TableCell>
                    <TableCell className="text-sm">{t.mentorName}</TableCell>
                    <TableCell><StatusBadge status={t.status} /></TableCell>
                    <TableCell><StatusBadge status={t.applicationStatus} /></TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{fmtDate(t.startDate)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </>
  );
}
