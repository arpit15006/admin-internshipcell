"use client";

import { useMemo, useState } from "react";
import { Search, GraduationCap, Activity, CheckCircle2, Layers } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PaginationBar } from "@/components/pagination-bar";
import { useClientPagination } from "@/lib/use-client-pagination";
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
  const [trainingDept, setTrainingDept] = useState<string>(ALL);

  const items = data?.items ?? [];
  const trainingDepts = data?.byDepartment ?? [];

  // Distinct departments present in the data → filter options + label map.
  const departments = useMemo(
    () => [...new Set(items.map((t) => t.department).filter((d) => d && d !== "—"))].sort(),
    [items],
  );
  const DEPT_ITEMS = useMemo<Record<string, string>>(
    () => ({ [ALL]: "All departments", ...Object.fromEntries(departments.map((d) => [d, d])) }),
    [departments],
  );
  const TRAINING_DEPT_ITEMS = useMemo<Record<string, string>>(
    () => ({ [ALL]: "All training departments", ...Object.fromEntries(trainingDepts.map((c) => [c.department, c.department])) }),
    [trainingDepts],
  );

  const filtered = useMemo(() => {
    const rx = search.trim() ? new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
    return items.filter((t) => {
      if (status !== ALL && t.status !== status) return false;
      if (department !== ALL && t.department !== department) return false;
      if (trainingDept !== ALL && t.trainingDepartment !== trainingDept) return false;
      if (rx && !(rx.test(t.studentName) || rx.test(t.enrollmentNumber) || rx.test(t.mentorName) || rx.test(t.trainingModule) || rx.test(t.department) || rx.test(t.trainingDepartment))) return false;
      return true;
    });
  }, [items, search, status, department, trainingDept]);

  const { pageItems, page, totalPages, total, setPage, showBar } = useClientPagination(filtered);

  return (
    <>
      <PageHeader
        title="Training Monitor"
        description="Read-only oversight of every student's training — training department, mentor, and workflow stage."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Layers} label="Total Trainings" value={isLoading ? "—" : data?.total ?? 0} tone="bg-primary/10 text-primary" />
        <StatCard icon={Activity} label="In Progress" value={isLoading ? "—" : data?.active ?? 0} tone="bg-blue-500/10 text-blue-600" />
        <StatCard icon={CheckCircle2} label="Completed" value={isLoading ? "—" : data?.completed ?? 0} tone="bg-emerald-500/10 text-emerald-600" />
        <StatCard icon={GraduationCap} label="Departments Active" value={isLoading ? "—" : trainingDepts.length} tone="bg-amber-500/10 text-amber-600" />
      </div>

      <Card className="p-4">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search student, enrollment, mentor, module…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search trainings" />
          </div>
          <Select items={DEPT_ITEMS} value={department} onValueChange={(v) => setDepartment(v ?? ALL)}>
            <SelectTrigger className="w-52 shrink-0" aria-label="Filter by department"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-64 w-auto min-w-(--anchor-width) max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto">
              <SelectItem value={ALL}>All departments</SelectItem>
              {departments.map((d) => <SelectItem key={d} value={d} className="whitespace-normal break-words">{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={TRAINING_DEPT_ITEMS} value={trainingDept} onValueChange={(v) => setTrainingDept(v ?? ALL)}>
            <SelectTrigger className="w-56 shrink-0" aria-label="Filter by training department"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-64 w-auto min-w-(--anchor-width) max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto">
              <SelectItem value={ALL}>All training departments</SelectItem>
              {trainingDepts.map((c) => <SelectItem key={c.department} value={c.department} className="whitespace-normal break-words">{c.department}</SelectItem>)}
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
        ) : pageItems.length === 0 ? (
          <EmptyState icon={GraduationCap} title="No trainings found" description="No training records match the current filters." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Training Department</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Mentor</TableHead>
                  <TableHead>Training</TableHead>
                  <TableHead>Application</TableHead>
                  <TableHead>Started</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageItems.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div className="font-medium text-foreground">{t.studentName}</div>
                      <div className="text-xs text-muted-foreground">{t.enrollmentNumber}</div>
                    </TableCell>
                    <TableCell className="text-sm">{t.department}</TableCell>
                    <TableCell className="text-sm">{t.trainingDepartment}</TableCell>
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

      {showBar ? (
        <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      ) : null}
    </>
  );
}
