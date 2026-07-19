"use client";

import { useState } from "react";
import { Plus, MoreHorizontal, Search, Pencil, Archive, Trash2, Network } from "lucide-react";
import { toast } from "sonner";
import type { Cell } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CellFormDialog } from "@/components/cells/cell-form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCells, useCellAction } from "@/lib/queries/org";
import { fmtDate } from "@/lib/format";

function departmentsLabel(departments: string[]): string {
  if (departments.length === 0) return "—";
  if (departments.length <= 2) return departments.join(", ");
  return `${departments.slice(0, 2).join(", ")} +${departments.length - 2}`;
}

export default function CellsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editCell, setEditCell] = useState<Cell | undefined>();
  const [confirmDelete, setConfirmDelete] = useState<Cell | null>(null);

  const { data, isLoading } = useCells({ page, limit: 12, search: search || undefined });
  const action = useCellAction();
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Cell Management"
        description="Manage internship cells, assigned officers, and departments."
        actions={<Button className="cursor-pointer" onClick={() => { setEditCell(undefined); setFormOpen(true); }}><Plus className="h-4 w-4" /> New Cell</Button>}
      />

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by name…" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search cells" />
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Name</TableHead><TableHead>Officer</TableHead><TableHead>Departments</TableHead>
                <TableHead>Status</TableHead><TableHead>Created</TableHead><TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell></TableRow>)
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="p-0"><EmptyState icon={Network} title="No cells found" description="Create a cell to get started." /></TableCell></TableRow>
              ) : (
                items.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium text-foreground">{c.name}</TableCell>
                    <TableCell className="text-muted-foreground">{c.officerName ?? "—"}</TableCell>
                    <TableCell className="max-w-[260px] truncate text-muted-foreground" title={c.departments.join(", ")}>{departmentsLabel(c.departments)}</TableCell>
                    <TableCell><StatusBadge status={c.status} /></TableCell>
                    <TableCell className="text-muted-foreground">{fmtDate(c.createdAt)}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="Row actions" />}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem className="cursor-pointer" onClick={() => { setEditCell(c); setFormOpen(true); }}><Pencil className="h-4 w-4" /> Edit</DropdownMenuItem>
                          <DropdownMenuItem className="cursor-pointer" onClick={() => action.mutate({ id: c.id, action: "archive" }, { onSuccess: () => toast.success("Archived") })}><Archive className="h-4 w-4" /> Archive</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="cursor-pointer text-destructive focus:text-destructive" onClick={() => setConfirmDelete(c)}><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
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

      <CellFormDialog open={formOpen} onOpenChange={setFormOpen} initial={editCell} />
      <ConfirmDialog
        open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Delete cell?" description="Soft-deletes the cell. This action is logged."
        confirmLabel="Delete" destructive loading={action.isPending}
        onConfirm={() => { if (confirmDelete) { action.mutate({ id: confirmDelete.id, action: "delete" }, { onSuccess: () => toast.success("Deleted") }); setConfirmDelete(null); } }}
      />
    </>
  );
}
