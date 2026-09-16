"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, CircleSlash, Megaphone, MoreHorizontal, Search, Eye } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { PaginationBar } from "@/components/pagination-bar";
import { AdStatusBadge } from "@/components/badges";
import { useClientPagination } from "@/lib/use-client-pagination";
import { EmptyState } from "@/components/empty-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useAdvertisements, useRetireAdvertisement, type AdvertisementRow,
} from "@/lib/queries/advertisements";

const STATUS_ITEMS: Record<string, string> = {
  all: "All statuses",
  Published: "Published",
  Draft: "Draft",
  Closed: "Closed",
  Archived: "Archived",
};

export default function AdvertisementsPage() {
  const router = useRouter();
  const { data, isLoading } = useAdvertisements();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const retire = useRetireAdvertisement();
  const [confirm, setConfirm] = useState<{ ad: AdvertisementRow; action: "close" | "archive" } | null>(null);

  const items = useMemo(() => {
    const rows = data ?? [];
    const q = search.trim().toLowerCase();
    return rows.filter(
      (a) =>
        (status === "all" || a.status === status) &&
        (!q ||
          a.title.toLowerCase().includes(q) ||
          a.department.toLowerCase().includes(q) ||
          a.createdByName.toLowerCase().includes(q)),
    );
  }, [data, search, status]);

  const { pageItems, page, totalPages, total, setPage, showBar } = useClientPagination(items);

  const onConfirm = () => {
    if (!confirm) return;
    retire.mutate(
      { id: confirm.ad.id, action: confirm.action },
      {
        onSuccess: () => {
          toast.success(confirm.action === "close" ? "Advertisement closed" : "Advertisement archived");
          setConfirm(null);
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Action failed");
          setConfirm(null);
        },
      },
    );
  };

  return (
    <>
      <PageHeader
        title="Advertisements"
        description="Every internship advertisement posted by the Training & Placement Cell. Read-only oversight — you can close or archive one, but posting and editing stay with the Cell."
      />

      <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by title, department or author…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search advertisements"
          />
        </div>
        <Select items={STATUS_ITEMS} value={status} onValueChange={(v) => v && setStatus(v as string)}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries(STATUS_ITEMS).map(([v, label]) => (
              <SelectItem key={v} value={v}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Placement Department</TableHead>
                <TableHead className="w-24">Vacancies</TableHead>
                <TableHead className="w-28">Applications</TableHead>
                <TableHead className="w-24">Min CGPA</TableHead>
                <TableHead className="w-32">Deadline</TableHead>
                <TableHead className="w-28">Status</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={8}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : pageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="p-0">
                    <EmptyState
                      icon={Megaphone}
                      title="No advertisements found"
                      description="Advertisements appear here as soon as the Training & Placement Cell posts them."
                    />
                  </TableCell>
                </TableRow>
              ) : (
                pageItems.map((a) => (
                  <TableRow
                    key={a.id}
                    className={cn("cursor-pointer", a.isDeleted && "opacity-60")}
                    onClick={() => router.push(`/advertisements/${a.id}`)}
                  >
                    <TableCell className="font-medium text-foreground">
                      {a.title}
                      {a.isDeleted ? <span className="ml-2 text-xs text-muted-foreground">(deleted)</span> : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {a.placementDepartments.length ? a.placementDepartments.join(", ") : a.department || "—"}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">{a.vacancy || "—"}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">{a.applicationsCount}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {a.minCGPA === null ? "—" : a.minCGPA.toFixed(2)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{fmtDate(a.applicationDeadline)}</TableCell>
                    <TableCell><AdStatusBadge status={a.status} /></TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label={`Actions for ${a.title}`} />}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem className="cursor-pointer" render={<Link href={`/advertisements/${a.id}`} />}>
                            <Eye className="h-4 w-4" /> View details
                          </DropdownMenuItem>
                          {a.status !== "Closed" && a.status !== "Archived" ? (
                            <DropdownMenuItem className="cursor-pointer" onClick={() => setConfirm({ ad: a, action: "close" })}>
                              <CircleSlash className="h-4 w-4" /> Close applications
                            </DropdownMenuItem>
                          ) : null}
                          {a.status !== "Archived" ? (
                            <DropdownMenuItem className="cursor-pointer" onClick={() => setConfirm({ ad: a, action: "archive" })}>
                              <Archive className="h-4 w-4" /> Archive
                            </DropdownMenuItem>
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

      {showBar ? (
        <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      ) : null}

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        title={confirm?.action === "close" ? "Close this advertisement?" : "Archive this advertisement?"}
        description={
          confirm?.action === "close"
            ? `Students will no longer be able to apply to "${confirm.ad.title}". Applications already submitted are untouched, and the Cell can reopen it.`
            : confirm
              ? `"${confirm.ad.title}" will be hidden from the student listing. Applications already submitted are untouched.`
              : undefined
        }
        confirmLabel={confirm?.action === "close" ? "Close" : "Archive"}
        loading={retire.isPending}
        onConfirm={onConfirm}
      />
    </>
  );
}
