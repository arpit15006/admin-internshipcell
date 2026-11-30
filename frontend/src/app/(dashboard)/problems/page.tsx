"use client";

import { useState } from "react";
import { AlertOctagon, AlertTriangle, Bug, Eye, History, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  INCIDENT_STATUSES,
  PROBLEM_LEVELS,
  PROBLEM_SOURCE_LABELS,
  PROBLEM_SOURCES,
  type Incident,
  type IncidentInput,
  type ProblemLog,
} from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { MetricCard } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDeleteIncident, useIncidents, useProblems, useProblemSummary, useSaveIncident } from "@/lib/queries/problems";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ALL = "__all__";
const sourceLabel = (s: string) => PROBLEM_SOURCE_LABELS[s] ?? s;
const SOURCE_ITEMS: Record<string, string> = { [ALL]: "All portals", ...Object.fromEntries(PROBLEM_SOURCES.map((s) => [s, sourceLabel(s)])) };
const LEVEL_ITEMS: Record<string, string> = { [ALL]: "Errors and warnings", error: "Errors", warn: "Warnings" };
const CAUSE_LABELS: Record<string, string> = {
  "mail-blocked-not-production": "Mail blocked (not production)",
  "smtp-login-rejected": "Gmail login rejected",
  "smtp-daily-limit": "Gmail daily limit",
  "mongodb-down": "MongoDB down",
  "mongodb-login-rejected": "MongoDB login rejected",
  "mongodb-not-replica-set": "MongoDB not a replica set",
  "atlas-tls-flake": "Atlas TLS (dev)",
  "dns-failure": "Server DNS failure",
  "network-unreachable": "Network unreachable",
  "disk-full": "Disk full",
  "out-of-memory": "Out of memory",
  "file-permission": "File permission",
  "duplicate-record": "Duplicate record",
};
const causeLabel = (key: string | null) =>
  key ? CAUSE_LABELS[key] ?? key.replace(/-/g, " ") : "Not a known error";

function LevelBadge({ level }: { level: string }) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        "ring-1 ring-inset",
        level === "error" ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-700 ring-amber-200",
      )}
    >
      {level === "error" ? "Error" : "Warning"}
    </Badge>
  );
}

function Field({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className={cn("whitespace-pre-wrap break-words text-sm text-foreground", mono && "font-mono text-xs")}>{children || "—"}</div>
    </div>
  );
}

// --- Problems tab -------------------------------------------------------------

function ProblemsTab({ causeKey, setCauseKey }: { causeKey: string | null; setCauseKey: (k: string | null) => void }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<string>(ALL);
  const [level, setLevel] = useState<string>(ALL);
  const [selected, setSelected] = useState<ProblemLog | null>(null);

  const { data, isLoading } = useProblems({
    page,
    limit: 20,
    search: search || undefined,
    source: source === ALL ? undefined : (source as (typeof PROBLEM_SOURCES)[number]),
    level: level === ALL ? undefined : (level as (typeof PROBLEM_LEVELS)[number]),
    causeKey: causeKey ?? undefined,
  });
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search problem, detail or cause…" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search problems" />
          </div>
          <Select items={SOURCE_ITEMS} value={source} onValueChange={(v) => { setSource(v ?? ALL); setPage(1); }}>
            <SelectTrigger className="w-48 shrink-0" aria-label="Filter by portal"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(SOURCE_ITEMS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={LEVEL_ITEMS} value={level} onValueChange={(v) => { setLevel(v ?? ALL); setPage(1); }}>
            <SelectTrigger className="w-48 shrink-0" aria-label="Filter by level"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(LEVEL_ITEMS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
          {causeKey ? (
            <Button variant="outline" size="sm" className="cursor-pointer gap-1" onClick={() => { setCauseKey(null); setPage(1); }}>
              {causeLabel(causeKey === "unknown" ? null : causeKey)} <X className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Last seen</TableHead>
                <TableHead>Portal</TableHead>
                <TableHead>Level</TableHead>
                <TableHead>Problem and likely cause</TableHead>
                <TableHead className="text-right">Times</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="p-0"><EmptyState icon={Bug} title="No problems recorded" description="Warnings and errors from every portal appear here." /></TableCell></TableRow>
              ) : (
                items.map((p) => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => setSelected(p)}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{fmtDateTime(p.lastAt)}</TableCell>
                    <TableCell className="whitespace-nowrap">{sourceLabel(p.source)}</TableCell>
                    <TableCell><LevelBadge level={p.level} /></TableCell>
                    <TableCell className="max-w-xl">
                      <div className="font-medium text-foreground">{p.message}</div>
                      <div className="line-clamp-1 text-xs text-muted-foreground">{p.cause ?? p.detail}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{p.count}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="View details" onClick={() => setSelected(p)}>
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
            <DialogTitle>{selected?.message}</DialogTitle>
            <DialogDescription>
              {selected ? `${sourceLabel(selected.source)} · ${selected.count} time${selected.count === 1 ? "" : "s"} · last ${fmtDateTime(selected.lastAt)}` : null}
            </DialogDescription>
          </DialogHeader>
          {selected ? (
            <div className="max-h-[70vh] space-y-4 overflow-y-auto">
              <div className={cn("rounded-lg border p-3", selected.cause ? "border-amber-200 bg-amber-50/60" : "bg-muted/40")}>
                <p className="mb-1 text-xs font-semibold text-foreground">Likely cause</p>
                <p className="text-sm text-foreground">{selected.cause ?? "Not a known error. The detail below is what the portal reported."}</p>
                {selected.fix ? (
                  <>
                    <p className="mb-1 mt-3 text-xs font-semibold text-foreground">Check / fix</p>
                    <p className="whitespace-pre-wrap text-sm text-foreground">{selected.fix}</p>
                  </>
                ) : null}
              </div>
              <Field label="Detail" mono>{selected.detail}</Field>
              {selected.count > 1 && selected.lastDetail ? <Field label="Detail of the latest repeat" mono>{selected.lastDetail}</Field> : null}
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Level"><LevelBadge level={selected.level} /></Field>
                <Field label="First seen">{fmtDateTime(selected.firstAt)}</Field>
                <Field label="Last seen">{fmtDateTime(selected.lastAt)}</Field>
                <Field label="Portal">{sourceLabel(selected.source)}</Field>
                <Field label="Server">{selected.host}</Field>
                <Field label="Cause key" mono>{selected.causeKey ?? "unknown"}</Field>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// --- Incident history tab -----------------------------------------------------

type Draft = { id?: string; title: string; status: "open" | "resolved"; startedAt: string; endedAt: string; affected: string; impact: string; cause: string; fix: string; prevention: string; causeKey: string | null };
const EMPTY: Draft = { title: "", status: "open", startedAt: new Date().toISOString().slice(0, 10), endedAt: "", affected: "", impact: "", cause: "", fix: "", prevention: "", causeKey: null };
const toDraft = (i: Incident): Draft => ({
  id: i.id, title: i.title, status: i.status, startedAt: i.startedAt.slice(0, 10), endedAt: i.endedAt?.slice(0, 10) ?? "",
  affected: i.affected.join(", "), impact: i.impact, cause: i.cause, fix: i.fix, prevention: i.prevention, causeKey: i.causeKey,
});
const STATUS_ITEMS: Record<string, string> = Object.fromEntries(INCIDENT_STATUSES.map((s) => [s, s === "open" ? "Open" : "Resolved"]));

function IncidentsTab() {
  const { data, isLoading } = useIncidents();
  const save = useSaveIncident();
  const remove = useDeleteIncident();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [viewing, setViewing] = useState<Incident | null>(null);
  const [deleting, setDeleting] = useState<Incident | null>(null);
  const items = data ?? [];

  const submit = () => {
    if (!draft) return;
    const input: IncidentInput = {
      title: draft.title,
      status: draft.status,
      startedAt: draft.startedAt,
      endedAt: draft.endedAt || null,
      affected: draft.affected.split(",").map((s) => s.trim()).filter(Boolean),
      impact: draft.impact,
      cause: draft.cause,
      fix: draft.fix,
      prevention: draft.prevention,
      causeKey: draft.causeKey,
    };
    save.mutate(
      { id: draft.id, input },
      {
        onSuccess: () => { toast.success(draft.id ? "Incident updated" : "Incident added"); setDraft(null); },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">What went wrong in production, why, and how it was fixed.</p>
        <Button className="cursor-pointer gap-1.5" onClick={() => setDraft({ ...EMPTY })}><Plus className="h-4 w-4" /> Add incident</Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}</div>
      ) : items.length === 0 ? (
        <Card className="p-0"><EmptyState icon={History} title="No incidents yet" description="Record production problems here." /></Card>
      ) : (
        <div className="space-y-3">
          {items.map((inc) => (
            <Card key={inc.id} className="cursor-pointer p-5 transition-colors hover:bg-muted/30" onClick={() => setViewing(inc)}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-foreground">{inc.title}</h3>
                    <Badge variant="secondary" className={cn("ring-1 ring-inset", inc.status === "open" ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200")}>
                      {inc.status === "open" ? "Open" : "Resolved"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(inc.startedAt)}{inc.endedAt ? ` – ${fmtDate(inc.endedAt)}` : " – ongoing"}
                    {inc.affected.length ? ` · ${inc.affected.join(", ")}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="Edit" onClick={() => setDraft(toDraft(inc))}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer text-destructive" aria-label="Delete" onClick={() => setDeleting(inc)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div><p className="text-xs font-medium text-muted-foreground">Cause</p><p className="line-clamp-2 text-sm text-foreground">{inc.cause || "—"}</p></div>
                <div><p className="text-xs font-medium text-muted-foreground">Fix</p><p className="line-clamp-2 text-sm text-foreground">{inc.fix || "—"}</p></div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>
              {viewing ? `${fmtDate(viewing.startedAt)}${viewing.endedAt ? ` – ${fmtDate(viewing.endedAt)}` : " – ongoing"} · ${viewing.status === "open" ? "Open" : "Resolved"}` : null}
            </DialogDescription>
          </DialogHeader>
          {viewing ? (
            <div className="max-h-[70vh] space-y-4 overflow-y-auto">
              <Field label="Affected">{viewing.affected.join(", ")}</Field>
              <Field label="What happened">{viewing.impact}</Field>
              <Field label="Why">{viewing.cause}</Field>
              <Field label="How it was fixed">{viewing.fix}</Field>
              <Field label="To prevent it / follow-up">{viewing.prevention}</Field>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit incident" : "Add incident"}</DialogTitle>
            <DialogDescription>Keep it short: what happened, why, and what fixed it.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
              <div className="space-y-1.5"><Label htmlFor="inc-title">Title *</Label><Input id="inc-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select items={STATUS_ITEMS} value={draft.status} onValueChange={(v) => setDraft({ ...draft, status: (v as Draft["status"]) ?? "open" })}>
                    <SelectTrigger className="w-full" aria-label="Status"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(STATUS_ITEMS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label htmlFor="inc-start">Started</Label><Input id="inc-start" type="date" value={draft.startedAt} onChange={(e) => setDraft({ ...draft, startedAt: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="inc-end">Ended</Label><Input id="inc-end" type="date" value={draft.endedAt} onChange={(e) => setDraft({ ...draft, endedAt: e.target.value })} /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="inc-aff">Affected (comma separated)</Label><Input id="inc-aff" placeholder="Student, Email" value={draft.affected} onChange={(e) => setDraft({ ...draft, affected: e.target.value })} /></div>
              {([
                ["impact", "What happened"],
                ["cause", "Why"],
                ["fix", "How it was fixed"],
                ["prevention", "To prevent it / follow-up"],
              ] as const).map(([k, l]) => (
                <div key={k} className="space-y-1.5">
                  <Label htmlFor={`inc-${k}`}>{l}</Label>
                  <Textarea id={`inc-${k}`} rows={3} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
                </div>
              ))}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={() => setDraft(null)}>Cancel</Button>
            <Button className="cursor-pointer" disabled={!draft || draft.title.trim().length < 3 || !draft.startedAt || save.isPending} onClick={submit}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this incident?"
        description={deleting ? `"${deleting.title}" will be removed from the history.` : ""}
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, {
          onSuccess: () => { toast.success("Incident deleted"); setDeleting(null); },
          onError: (e) => toast.error(e instanceof Error ? e.message : "Could not delete"),
        })}
      />
    </div>
  );
}

// --- Page ----------------------------------------------------------------------

export default function ProblemLogPage() {
  const { data: summary, isLoading } = useProblemSummary();
  const [tab, setTab] = useState("problems");
  const [causeKey, setCauseKey] = useState<string | null>(null);
  const total7d = (summary?.bySource7d ?? []).reduce((n, s) => n + s.count, 0);

  return (
    <>
      <PageHeader title="Problem Log" description="Warnings and errors from every portal with their likely cause, and the history of production incidents." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Errors (last 24 h)" value={summary?.last24h.errors ?? 0} icon={AlertOctagon} tone="red" loading={isLoading} />
        <MetricCard label="Warnings (last 24 h)" value={summary?.last24h.warnings ?? 0} icon={AlertTriangle} tone="amber" loading={isLoading} />
        <MetricCard label="Problems (last 7 days)" value={total7d} icon={Bug} tone="default" loading={isLoading} />
        <MetricCard label="Portals affected (7 days)" value={summary?.bySource7d.length ?? 0} icon={History} tone="indigo" loading={isLoading} />
      </div>

      {summary && summary.topCauses7d.length > 0 ? (
        <Card className="p-4">
          <p className="mb-3 text-sm font-semibold text-foreground">Most common causes, last 7 days</p>
          <div className="flex flex-wrap gap-2">
            {summary.topCauses7d.map((c) => (
              <button
                key={c.causeKey ?? "unknown"}
                type="button"
                title={c.cause ?? "Errors that match no known cause"}
                onClick={() => { setCauseKey(c.causeKey ?? "unknown"); setTab("problems"); }}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors hover:bg-muted",
                  causeKey === (c.causeKey ?? "unknown") && "border-primary bg-primary/5",
                )}
              >
                {causeLabel(c.causeKey)} <span className="ml-1 font-semibold tabular-nums">{c.count}</span>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="w-full">
        <TabsList>
          <TabsTrigger value="problems">Problems</TabsTrigger>
          <TabsTrigger value="incidents">Incident history</TabsTrigger>
        </TabsList>
        <TabsContent value="problems"><ProblemsTab causeKey={causeKey} setCauseKey={setCauseKey} /></TabsContent>
        <TabsContent value="incidents"><IncidentsTab /></TabsContent>
      </Tabs>
    </>
  );
}
