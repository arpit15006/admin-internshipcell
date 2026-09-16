"use client";

import { useMemo, useState } from "react";
import {
  ChevronRight, Landmark, Mail, MailWarning, MoreHorizontal, Pencil,
  Plus, Search, Trash2, Users,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { useClientPagination } from "@/lib/use-client-pagination";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InstituteFormDialog } from "@/components/institutes/institute-form-dialog";
import {
  InstituteDepartmentDialog,
  type DepartmentTarget,
} from "@/components/institutes/institute-department-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api";
import {
  useDeleteInstitute,
  useDeleteInstituteDepartment,
  useInstituteManagement,
  type InstituteView,
} from "@/lib/queries/institutes";

/** An alias cell: the address, or a muted "not set" that reads as a gap, not an error. */
function AliasCell({ alias }: { alias: string }) {
  if (!alias) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        <MailWarning className="h-3.5 w-3.5" /> Not set
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 break-all text-sm">
      <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> {alias}
    </span>
  );
}

function StudentCountBadge({ count }: { count: number }) {
  if (count === 0) return <span className="text-sm text-muted-foreground tabular-nums">0</span>;
  return (
    <Badge variant="secondary" className="gap-1 tabular-nums ring-1 ring-inset ring-slate-200">
      <Users className="h-3 w-3" /> {count}
    </Badge>
  );
}

export default function InstitutesPage() {
  const { data, isLoading } = useInstituteManagement();
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const [instituteOpen, setInstituteOpen] = useState(false);
  const [editInstitute, setEditInstitute] = useState<InstituteView | undefined>();
  const [deptOpen, setDeptOpen] = useState(false);
  const [deptTarget, setDeptTarget] = useState<DepartmentTarget | undefined>();
  const [confirm, setConfirm] = useState<
    { kind: "institute"; institute: InstituteView } | { kind: "department"; institute: InstituteView; name: string } | null
  >(null);

  const deleteInstitute = useDeleteInstitute();
  const deleteDepartment = useDeleteInstituteDepartment();

  const institutes = useMemo(() => {
    const items = data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.code.toLowerCase().includes(q) ||
        i.emailAlias.toLowerCase().includes(q) ||
        i.departments.some((d) => d.name.toLowerCase().includes(q) || d.emailAlias.toLowerCase().includes(q)),
    );
  }, [data, search]);

  // The nested department tables are deliberately NOT paged: they hold at most
  // a couple of dozen rows inside a card someone expanded on purpose, and a bar
  // in there would be noise. The long list is the institutes themselves.
  const { pageItems, page, totalPages, total, setPage, showBar } = useClientPagination(institutes);

  const totals = useMemo(() => {
    const items = data ?? [];
    const departments = items.reduce((n, i) => n + i.departments.length, 0);
    const missing =
      items.filter((i) => !i.emailAlias).length +
      items.reduce((n, i) => n + i.departments.filter((d) => !d.emailAlias).length, 0);
    return { institutes: items.length, departments, missing };
  }, [data]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const onConfirmDelete = () => {
    if (!confirm) return;
    const done = (msg: string) => {
      toast.success(msg);
      setConfirm(null);
    };
    const failed = (err: unknown) => {
      toast.error(err instanceof ApiError || err instanceof Error ? err.message : "Delete failed");
      setConfirm(null);
    };
    if (confirm.kind === "institute") {
      deleteInstitute.mutate(confirm.institute.id, { onSuccess: () => done("Institute deleted"), onError: failed });
    } else {
      deleteDepartment.mutate(
        { id: confirm.institute.id, name: confirm.name },
        { onSuccess: () => done("Department deleted"), onError: failed },
      );
    }
  };

  return (
    <>
      <PageHeader
        title="Institute Management"
        description="The academic hierarchy students pick from at signup, and the mailing-list alias each group receives advertisement mail on."
        actions={
          <Button
            className="cursor-pointer"
            onClick={() => { setEditInstitute(undefined); setInstituteOpen(true); }}
          >
            <Plus className="h-4 w-4" /> Add Institute
          </Button>
        }
      />

      <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search institutes, departments or aliases…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search institutes"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary" className="tabular-nums">{totals.institutes} institutes</Badge>
          <Badge variant="secondary" className="tabular-nums">{totals.departments} departments</Badge>
          {totals.missing > 0 ? (
            <Badge variant="secondary" className="gap-1 bg-amber-50 tabular-nums text-amber-700 ring-1 ring-inset ring-amber-200">
              <MailWarning className="h-3 w-3" /> {totals.missing} without an alias
            </Badge>
          ) : null}
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      ) : institutes.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            icon={Landmark}
            title={search ? "No matching institutes" : "No institutes yet"}
            description={
              search
                ? "Nothing matches that search. Clear it to see the full list."
                : "Add the first institute, then add the academic departments students can pick from."
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {pageItems.map((inst) => {
            const isOpen = expanded.has(inst.id);
            const deletable = inst.studentCount === 0 && inst.departments.every((d) => d.studentCount === 0);
            return (
              <Card key={inst.id} className="overflow-hidden p-0">
                {/* Institute row */}
                <div className="flex flex-wrap items-center gap-3 p-4">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 cursor-pointer"
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `Collapse ${inst.code}` : `Expand ${inst.code}`}
                    onClick={() => toggle(inst.id)}
                  >
                    <ChevronRight className={cn("h-4 w-4 transition-transform", isOpen && "rotate-90")} />
                  </Button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{inst.code}</span>
                      <Badge variant="secondary" className="tabular-nums">
                        {inst.departments.length} department{inst.departments.length === 1 ? "" : "s"}
                      </Badge>
                      <StudentCountBadge count={inst.studentCount} />
                    </div>
                    <div className="mt-1"><AliasCell alias={inst.emailAlias} /></div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="cursor-pointer"
                      onClick={() => { setDeptTarget({ institute: inst }); setDeptOpen(true); }}
                    >
                      <Plus className="h-4 w-4" /> Department
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label={`Actions for ${inst.code}`} />}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="cursor-pointer"
                          onClick={() => { setEditInstitute(inst); setInstituteOpen(true); }}
                        >
                          <Pencil className="h-4 w-4" /> Edit code &amp; alias
                        </DropdownMenuItem>
                        {/* Blocked deletes stay clickable on purpose: a `disabled`
                            menu item also disables pointer events, so the reason
                            would never reach the person trying to use it. */}
                        <DropdownMenuItem
                          variant="destructive"
                          className="cursor-pointer"
                          onClick={() =>
                            deletable
                              ? setConfirm({ kind: "institute", institute: inst })
                              : toast.error(`${inst.code} still has students`, {
                                  description: "Delete is blocked while students are registered under this institute or any of its departments. Move them to another institute first.",
                                })
                          }
                        >
                          <Trash2 className="h-4 w-4" /> Delete institute
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Departments */}
                {isOpen ? (
                  <>
                    <Separator />
                    {inst.departments.length === 0 ? (
                      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                        No academic departments yet. Students cannot finish signup for this institute until one exists.
                      </p>
                    ) : (
                      <Table>
                        <TableHeader className="bg-muted/40">
                          <TableRow>
                            <TableHead>Academic Department</TableHead>
                            <TableHead>Email Alias</TableHead>
                            <TableHead className="w-24">Students</TableHead>
                            <TableHead className="w-12" />
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {inst.departments.map((d) => (
                            <TableRow key={d.name}>
                              <TableCell className="font-medium text-foreground">{d.name}</TableCell>
                              <TableCell><AliasCell alias={d.emailAlias} /></TableCell>
                              <TableCell><StudentCountBadge count={d.studentCount} /></TableCell>
                              <TableCell>
                                <DropdownMenu>
                                  <DropdownMenuTrigger
                                    render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label={`Actions for ${d.name}`} />}
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      className="cursor-pointer"
                                      onClick={() => { setDeptTarget({ institute: inst, department: d }); setDeptOpen(true); }}
                                    >
                                      <Pencil className="h-4 w-4" /> Edit name &amp; alias
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      variant="destructive"
                                      className="cursor-pointer"
                                      onClick={() =>
                                        d.studentCount === 0
                                          ? setConfirm({ kind: "department", institute: inst, name: d.name })
                                          : toast.error(`${d.name} still has students`, {
                                              description: `${d.studentCount} student${d.studentCount === 1 ? " is" : "s are"} registered under this department. Move them to another department first.`,
                                            })
                                      }
                                    >
                                      <Trash2 className="h-4 w-4" /> Delete department
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      {showBar ? (
        <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      ) : null}

      <InstituteFormDialog open={instituteOpen} onOpenChange={setInstituteOpen} initial={editInstitute} />
      <InstituteDepartmentDialog open={deptOpen} onOpenChange={setDeptOpen} target={deptTarget} />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        title={confirm?.kind === "institute" ? `Delete ${confirm.institute.code}?` : "Delete department?"}
        description={
          confirm?.kind === "institute"
            ? "This removes the institute and all of its academic departments from the signup and ad-targeting lists. It cannot be undone."
            : confirm
              ? `"${confirm.name}" will no longer be selectable under ${confirm.institute.code}. This cannot be undone.`
              : undefined
        }
        confirmLabel="Delete"
        destructive
        loading={deleteInstitute.isPending || deleteDepartment.isPending}
        onConfirm={onConfirmDelete}
      />
    </>
  );
}
