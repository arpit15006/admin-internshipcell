"use client";

import { useState } from "react";
import { Search, ScrollText, Eye } from "lucide-react";
import { AUDIT_ACTIONS, type AuditAction, type AuditLog } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { RoleBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useAuditLogs } from "@/lib/queries/monitoring";
import { fmtDateTime } from "@/lib/format";

const ALL = "__all__";
const actionLabel = (a: string) => a.replace(/_/g, " ");
const ACTION_ITEMS: Record<string, string> = {
  [ALL]: "All actions",
  ...Object.fromEntries(AUDIT_ACTIONS.map((a) => [a, actionLabel(a)])),
};

export default function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<string>(ALL);
  const [selected, setSelected] = useState<AuditLog | null>(null);

  const { data, isLoading } = useAuditLogs({
    page,
    limit: 15,
    search: search || undefined,
    action: action === ALL ? undefined : (action as AuditAction),
  });
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Audit Logs"
        description="Immutable record of every administrative action."
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search by user, entity, or IP…" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search audit logs" />
          </div>
          <Select items={ACTION_ITEMS} value={action} onValueChange={(v) => { setAction(v ?? ALL); setPage(1); }}>
            <SelectTrigger className="w-56 shrink-0" aria-label="Filter by action"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All actions</SelectItem>
              {AUDIT_ACTIONS.map((a) => <SelectItem key={a} value={a}>{actionLabel(a)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Entity Id</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Timestamp</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={8}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="p-0"><EmptyState icon={ScrollText} title="No audit logs found" description="Adjust filters to see logged actions." /></TableCell></TableRow>
              ) : (
                items.map((log) => (
                  <TableRow key={log.id} className="cursor-pointer" onClick={() => setSelected(log)}>
                    <TableCell className="font-medium text-foreground">{actionLabel(log.action)}</TableCell>
                    <TableCell className="text-muted-foreground">{log.userName}</TableCell>
                    <TableCell><RoleBadge role={log.role} /></TableCell>
                    <TableCell className="text-muted-foreground">{log.entity}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{log.entityId}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{log.ip}</TableCell>
                    <TableCell className="text-muted-foreground">{fmtDateTime(log.timestamp)}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="View details" onClick={() => setSelected(log)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {data && data.totalPages > 1 ? <PaginationBar page={data.page} totalPages={data.totalPages} total={data.total} onPageChange={setPage} /> : null}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selected ? actionLabel(selected.action) : "Audit Log"}</DialogTitle>
            <DialogDescription>
              {selected ? `${selected.userName} · ${selected.entity} · ${fmtDateTime(selected.timestamp)}` : null}
            </DialogDescription>
          </DialogHeader>
          {selected ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Previous Value</p>
                <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed text-foreground">{JSON.stringify(selected.previousValue, null, 2)}</pre>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">New Value</p>
                <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed text-foreground">{JSON.stringify(selected.newValue, null, 2)}</pre>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
