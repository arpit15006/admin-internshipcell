"use client";

import { useState } from "react";
import {
  ShieldAlert, Gauge, Eye, Lock, MonitorSmartphone, Search, ShieldX,
} from "lucide-react";
import { toast } from "sonner";
import {
  SECURITY_EVENT_TYPES, SECURITY_SEVERITIES,
  type SecurityEventType, type SecuritySeverity,
} from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { RoleBadge, SeverityBadge } from "@/components/badges";
import { MetricCard } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSecurityDashboard, useSecurityEvents, useSessions, useRevokeSession } from "@/lib/queries/monitoring";
import { fmtDateTime, fmtRelative } from "@/lib/format";

const ALL = "__all__";
const TYPE_ITEMS: Record<string, string> = { [ALL]: "All types", ...Object.fromEntries(SECURITY_EVENT_TYPES.map((t) => [t, t])) };
const SEVERITY_ITEMS: Record<string, string> = { [ALL]: "All severities", ...Object.fromEntries(SECURITY_SEVERITIES.map((s) => [s, s])) };

function EventsTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string>(ALL);
  const [severity, setSeverity] = useState<string>(ALL);

  const { data, isLoading } = useSecurityEvents({
    page, limit: 15, search: search || undefined,
    type: type === ALL ? undefined : (type as SecurityEventType),
    severity: severity === ALL ? undefined : (severity as SecuritySeverity),
  });
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search events…" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search security events" />
          </div>
          <Select items={TYPE_ITEMS} value={type} onValueChange={(v) => { setType(v ?? ALL); setPage(1); }}>
            <SelectTrigger className="w-56 shrink-0" aria-label="Filter by type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              {SECURITY_EVENT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={SEVERITY_ITEMS} value={severity} onValueChange={(v) => { setSeverity(v ?? ALL); setPage(1); }}>
            <SelectTrigger className="w-44 shrink-0" aria-label="Filter by severity"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All severities</SelectItem>
              {SECURITY_SEVERITIES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-30rem)] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Type</TableHead><TableHead>User</TableHead><TableHead>IP</TableHead>
                <TableHead>Severity</TableHead><TableHead>Message</TableHead><TableHead>Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell></TableRow>)
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="p-0"><EmptyState icon={ShieldAlert} title="No security events" description="Adjust filters to widen the search." /></TableCell></TableRow>
              ) : (
                items.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-mono text-xs font-medium text-foreground">{e.type}</TableCell>
                    <TableCell className="text-muted-foreground">{e.userName ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{e.ip}</TableCell>
                    <TableCell><SeverityBadge severity={e.severity} /></TableCell>
                    <TableCell className="max-w-[320px] truncate text-muted-foreground" title={e.message}>{e.message}</TableCell>
                    <TableCell className="text-muted-foreground">{fmtDateTime(e.timestamp)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {data && data.totalPages > 1 ? <PaginationBar page={data.page} totalPages={data.totalPages} total={data.total} onPageChange={setPage} /> : null}
    </div>
  );
}

function SessionsTab() {
  const { data, isLoading } = useSessions();
  const revoke = useRevokeSession();
  const sessions = data ?? [];

  return (
    <Card className="overflow-hidden p-0">
      <div className="max-h-[calc(100vh-26rem)] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead>User</TableHead><TableHead>Role</TableHead><TableHead>IP</TableHead>
              <TableHead>User Agent</TableHead><TableHead>Last Active</TableHead><TableHead className="w-24 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 6 }).map((_, i) => <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell></TableRow>)
            ) : sessions.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="p-0"><EmptyState icon={MonitorSmartphone} title="No active sessions" /></TableCell></TableRow>
            ) : (
              sessions.map((s) => (
                <TableRow key={s.id} className={s.revoked ? "opacity-50" : undefined}>
                  <TableCell className="font-medium text-foreground">{s.userName}</TableCell>
                  <TableCell><RoleBadge role={s.role} /></TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{s.ip}</TableCell>
                  <TableCell className="max-w-[280px] truncate text-muted-foreground" title={s.userAgent}>{s.userAgent}</TableCell>
                  <TableCell className="text-muted-foreground">{fmtRelative(s.lastActiveAt)}</TableCell>
                  <TableCell className="text-right">
                    {s.revoked ? (
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-inset ring-slate-200">revoked</span>
                    ) : (
                      <Button
                        variant="outline" size="sm" className="cursor-pointer"
                        disabled={revoke.isPending}
                        onClick={() => revoke.mutate(s.id, { onSuccess: () => toast.success("Session revoked"), onError: (err) => toast.error(err instanceof Error ? err.message : "Failed") })}
                      >
                        Revoke
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

export default function SecurityPage() {
  const { data, isLoading } = useSecurityDashboard();

  return (
    <>
      <PageHeader title="Security Center" description="Monitor security events, sessions, and threats." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard label="Failed Login Attempts" value={data?.failedLogins ?? 0} icon={ShieldX} tone="red" loading={isLoading} />
        <MetricCard label="Rate Limited Requests" value={data?.rateLimitedRequests ?? 0} icon={Gauge} tone="amber" loading={isLoading} />
        <MetricCard label="Suspicious Activity" value={data?.suspiciousActivity ?? 0} icon={Eye} tone="default" loading={isLoading} />
        <MetricCard label="Locked Accounts" value={data?.lockedAccounts ?? 0} icon={Lock} tone="red" loading={isLoading} />
        <MetricCard label="Active Sessions" value={data?.activeSessions ?? 0} icon={MonitorSmartphone} tone="indigo" loading={isLoading} />
      </div>

      <Tabs defaultValue="events" className="w-full">
        <TabsList>
          <TabsTrigger value="events">Security Events</TabsTrigger>
          <TabsTrigger value="sessions">Active Sessions</TabsTrigger>
        </TabsList>
        <TabsContent value="events">
          <EventsTab />
        </TabsContent>
        <TabsContent value="sessions">
          <SessionsTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
