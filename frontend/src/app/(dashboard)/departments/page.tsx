"use client";

import { useState } from "react";
import { Plus, MoreHorizontal, Search, Pencil, Archive, Trash2, Building2 } from "lucide-react";
import { toast } from "sonner";
import type { Department_ } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DepartmentFormDialog } from "@/components/departments/department-form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDepartments, useDepartmentAction } from "@/lib/queries/org";
import { fmtDate } from "@/lib/format";

export default function DepartmentsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editDept, setEditDept] = useState<Department_ | undefined>();
  const [confirmDelete, setConfirmDelete] = useState<Department_ | null>(null);

  const { data, isLoading } = useDepartments({ page, limit: 12, search: search || undefined });
  const action = useDepartmentAction();
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Departments"
        description="Create and manage academic departments."
        actions={<Button className="cursor-pointer" onClick={() => { setEditDept(undefined); setFormOpen(true); }}><Plus className="h-4 w-4" /> New Department</Button>}
      />

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by name or code…" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search departments" />
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Name</TableHead><TableHead>Coordinator</TableHead>
                <TableHead className="text-right">Users</TableHead><TableHead>Status</TableHead><TableHead>Created</TableHead><TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell></TableRow>)
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="p-0"><EmptyState icon={Building2} title="No departments found" /></TableCell></TableRow>
              ) : (
                items.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium text-foreground">{d.name}</TableCell>
                    <TableCell className={d.coordinatorName ? "text-foreground" : "text-muted-foreground italic"}>
                      {d.coordinatorName ?? "Not assigned"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{d.userCount}</TableCell>
                    <TableCell><StatusBadge status={d.status} /></TableCell>
                    <TableCell className="text-muted-foreground">{fmtDate(d.createdAt)}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="Row actions" />}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem className="cursor-pointer" onClick={() => { setEditDept(d); setFormOpen(true); }}><Pencil className="h-4 w-4" /> Edit</DropdownMenuItem>
                          <DropdownMenuItem className="cursor-pointer" onClick={() => action.mutate({ id: d.id, action: "archive" }, { onSuccess: () => toast.success("Archived") })}><Archive className="h-4 w-4" /> Archive</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="cursor-pointer text-destructive focus:text-destructive" onClick={() => setConfirmDelete(d)}><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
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

      <DepartmentFormDialog open={formOpen} onOpenChange={setFormOpen} initial={editDept} />
      <ConfirmDialog
        open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Delete department?" description="Soft-deletes the department. This action is logged."
        confirmLabel="Delete" destructive loading={action.isPending}
        onConfirm={() => { if (confirmDelete) { action.mutate({ id: confirmDelete.id, action: "delete" }, { onSuccess: () => toast.success("Deleted") }); setConfirmDelete(null); } }}
      />
    </>
  );
}
