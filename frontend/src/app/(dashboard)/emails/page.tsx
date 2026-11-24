"use client";

import { useState } from "react";
import { Search, MailX, MoreHorizontal, Eye, Send, Download } from "lucide-react";
import { toast } from "sonner";
import {
  EMAIL_TEMPLATES, EMAIL_TEMPLATE_LABELS, type EmailTemplate, type EmailLog,
} from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { DeliveryBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useEmails, useResendEmail } from "@/lib/queries/monitoring";
import { fmtDateTime } from "@/lib/format";

const ALL = "__all__";
const TEMPLATE_ITEMS: Record<string, string> = {
  [ALL]: "All templates",
  ...Object.fromEntries(EMAIL_TEMPLATES.map((t) => [t, EMAIL_TEMPLATE_LABELS[t]])),
};
const STATUS_ITEMS: Record<string, string> = {
  [ALL]: "All statuses",
  sent: "Sent",
  failed: "Failed",
  pending: "Pending",
};

export default function EmailsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [template, setTemplate] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  const [selected, setSelected] = useState<EmailLog | null>(null);

  // Only 15 of the logged emails carry their rendered HTML — the sibling
  // portals record that a mail was sent, not what it looked like. Opening a
  // preview for the rest showed an empty white box, so those rows simply do
  // not open, and the actions that need the HTML are hidden for them.
  const hasPreview = (log: EmailLog) => typeof log.html === "string" && log.html.trim().length > 0;

  const { data, isLoading } = useEmails({
    page,
    limit: 15,
    search: search || undefined,
    template: template === ALL ? undefined : (template as EmailTemplate),
    status: status === ALL ? undefined : (status as "sent" | "failed" | "pending"),
  });
  const resend = useResendEmail();
  const items = data?.items ?? [];

  const doResend = (id: string) =>
    resend.mutate(id, {
      onSuccess: () => toast.success("Email resent"),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to resend"),
    });

  const doDownload = (log: EmailLog) => {
    const blob = new Blob([log.html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `email-${log.id}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        title="Email Monitoring"
        description="All emails sent across the system. Never deleted."
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search by recipient or subject…" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search emails" />
          </div>
          <Select items={TEMPLATE_ITEMS} value={template} onValueChange={(v) => { setTemplate(v ?? ALL); setPage(1); }}>
            <SelectTrigger className="w-52 shrink-0" aria-label="Filter by template"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All templates</SelectItem>
              {EMAIL_TEMPLATES.map((t) => <SelectItem key={t} value={t}>{EMAIL_TEMPLATE_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={STATUS_ITEMS} value={status} onValueChange={(v) => { setStatus(v ?? ALL); setPage(1); }}>
            <SelectTrigger className="w-40 shrink-0" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              <SelectItem value="sent">Sent</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Recipient</TableHead>
                <TableHead>Template</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sent By</TableHead>
                <TableHead>Sent At</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={7}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="p-0"><EmptyState icon={MailX} title="No emails found" description="Adjust filters to see sent emails." /></TableCell></TableRow>
              ) : (
                items.map((log) => (
                  <TableRow
                    key={log.id}
                    className={hasPreview(log) ? "cursor-pointer" : undefined}
                    onClick={() => hasPreview(log) && setSelected(log)}
                  >
                    <TableCell>
                      <div className="font-medium text-foreground">{log.recipientName}</div>
                      <div className="text-xs text-muted-foreground">{log.recipient}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{EMAIL_TEMPLATE_LABELS[log.template]}</TableCell>
                    <TableCell className="max-w-[20rem] truncate text-muted-foreground">{log.subject}</TableCell>
                    <TableCell><DeliveryBadge status={log.deliveryStatus} /></TableCell>
                    <TableCell className="text-muted-foreground">{log.sentByName}</TableCell>
                    <TableCell className="text-muted-foreground">{fmtDateTime(log.sentAt)}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="Row actions" />}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {hasPreview(log) ? (
                            <DropdownMenuItem className="cursor-pointer" onClick={() => setSelected(log)}>
                              <Eye className="h-4 w-4" /> View Email
                            </DropdownMenuItem>
                          ) : null}
                          <DropdownMenuItem className="cursor-pointer" onClick={() => doResend(log.id)}>
                            <Send className="h-4 w-4" /> Resend Email
                          </DropdownMenuItem>
                          {hasPreview(log) ? (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="cursor-pointer" onClick={() => doDownload(log)}>
                                <Download className="h-4 w-4" /> Download HTML
                              </DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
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
            <DialogTitle>{selected?.subject ?? "Email"}</DialogTitle>
            <DialogDescription>
              {selected ? `To ${selected.recipientName} <${selected.recipient}> · ${fmtDateTime(selected.sentAt)}` : null}
            </DialogDescription>
          </DialogHeader>
          {selected?.html ? (
            <iframe sandbox="" srcDoc={selected.html} title="Email preview" className="h-[420px] w-full rounded-lg border bg-white" />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
