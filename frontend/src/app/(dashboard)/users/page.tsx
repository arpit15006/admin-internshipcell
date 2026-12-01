"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus, MoreHorizontal, Search, Eye, Pencil, Ban, CheckCircle2, KeyRound, UserCog, Trash2, Users as UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { ROLES, ROLE_LABELS, type Role } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { RoleBadge, StatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { RecordCount } from "@/components/record-count";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { UserFormDialog } from "@/components/users/user-form-dialog";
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
  useUsers, useUserStatus, useResetPassword, useDeleteUser, usePurgeUser, useImpersonate, useBulkStatus,
} from "@/lib/queries/users";
import { fmtDate, fmtRelative } from "@/lib/format";
import type { SafeUser } from "@admin/shared";
import { BulkImportDialog } from "@/components/users/bulk-import-dialog";
import { useSidebarOffset } from "@/components/shell/sidebar";

const ALL = "__all__";
const ROLE_ITEMS: Record<string, string> = { [ALL]: "All roles", ...Object.fromEntries(ROLES.map((r) => [r, ROLE_LABELS[r]])) };
const STATUS_ITEMS: Record<string, string> = { [ALL]: "All statuses", active: "Active", suspended: "Suspended" };

function UsersContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  const [formOpen, setFormOpen] = useState(sp.get("create") === "1");
  const [importOpen, setImportOpen] = useState(false);
  const [editUser, setEditUser] = useState<SafeUser | undefined>();
  const [confirmDelete, setConfirmDelete] = useState<SafeUser | null>(null);
  const [confirmPurge, setConfirmPurge] = useState<SafeUser | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const sidebarOffset = useSidebarOffset();

  const { data, isLoading } = useUsers({
    search: search || undefined,
    role: role === ALL ? undefined : (role as Role),
    status: status === ALL ? undefined : (status as "active" | "suspended"),
  }, true);
  const statusM = useUserStatus();
  const resetM = useResetPassword();
  const deleteM = useDeleteUser();
  const purgeM = usePurgeUser();
  const impersonateM = useImpersonate();
  const bulkStatusM = useBulkStatus();

  const items = data?.items ?? [];

  const handleBulkStatus = (s: "active" | "suspended") => {
    if (selectedIds.length === 0) return;
    bulkStatusM.mutate({ ids: selectedIds, status: s }, {
      onSuccess: (res) => {
        toast.success(`Successfully updated status for ${res.modifiedCount} users.`);
        setSelectedIds([]);
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to update users"),
    });
  };

  const doReset = (u: SafeUser) =>
    resetM.mutate(u.id, {
      onSuccess: (r) => toast.success("Password reset", { description: r.tempPassword ? `Temp password: ${r.tempPassword}` : undefined, duration: 12000 }),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
    });
  const doImpersonate = (u: SafeUser) =>
    impersonateM.mutate(u.id, {
      onSuccess: () => {
        toast.success(`Impersonation started for ${u.name}`);
        router.push("/dashboard");
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Cannot impersonate"),
    });

  return (
    <>
      <PageHeader
        title="User Management"
        description="Manage administrators, officers, coordinators, and students."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" className="cursor-pointer" onClick={() => setImportOpen(true)}>
              Bulk Import
            </Button>
            <Button className="cursor-pointer" onClick={() => { setEditUser(undefined); setFormOpen(true); }}>
              <Plus className="h-4 w-4" /> New User
            </Button>
          </div>
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search by name or email…" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); }} aria-label="Search users" />
          </div>
          <Select items={ROLE_ITEMS} value={role} onValueChange={(v) => { setRole(v ?? ALL); }}>
            <SelectTrigger className="w-44 shrink-0" aria-label="Filter by role"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All roles</SelectItem>
              {ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select items={STATUS_ITEMS} value={status} onValueChange={(v) => { setStatus(v ?? ALL); }}>
            <SelectTrigger className="w-40 shrink-0" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead className="w-12 text-center">
                  <input
                    type="checkbox"
                    checked={items.length > 0 && selectedIds.length === items.length}
                    ref={(el) => {
                      if (el) {
                        el.indeterminate = selectedIds.length > 0 && selectedIds.length < items.length;
                      }
                    }}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(items.map((u) => u.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                    className="cursor-pointer rounded border-muted-foreground/30 h-4 w-4 accent-indigo-600"
                  />
                </TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last Login</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={10}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={10} className="p-0"><EmptyState icon={UsersIcon} title="No users found" description="Adjust filters or create a user." /></TableCell></TableRow>
              ) : (
                items.map((u) => (
                  <TableRow key={u.id} className="cursor-pointer" onClick={() => router.push(`/users/${u.id}`)}>
                    <TableCell onClick={(e) => e.stopPropagation()} className="text-center w-12">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(u.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds([...selectedIds, u.id]);
                          } else {
                            setSelectedIds(selectedIds.filter((id) => id !== u.id));
                          }
                        }}
                        className="cursor-pointer rounded border-muted-foreground/30 h-4 w-4 accent-indigo-600"
                      />
                    </TableCell>
                    <TableCell className="font-medium text-foreground">{u.name}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell className="text-muted-foreground font-mono text-sm">{u.phone || "—"}</TableCell>
                    <TableCell><RoleBadge role={u.role} /></TableCell>
                    <TableCell className="text-muted-foreground">{u.department ?? "—"}</TableCell>
                    <TableCell><StatusBadge status={u.status} /></TableCell>
                    <TableCell className="text-muted-foreground">{fmtDate(u.createdAt)}</TableCell>
                    <TableCell className="text-muted-foreground">{u.lastLoginAt ? fmtRelative(u.lastLoginAt) : "Never"}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="Row actions" />}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem className="cursor-pointer" onClick={() => router.push(`/users/${u.id}`)}>
                            <Eye className="h-4 w-4" /> View
                          </DropdownMenuItem>
                          <DropdownMenuItem className="cursor-pointer" onClick={() => { setEditUser(u); setFormOpen(true); }}>
                            <Pencil className="h-4 w-4" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {u.status === "active" ? (
                            <DropdownMenuItem className="cursor-pointer" onClick={() => statusM.mutate({ id: u.id, status: "suspended" }, { onSuccess: () => toast.success("User suspended") })}>
                              <Ban className="h-4 w-4" /> Suspend
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem className="cursor-pointer" onClick={() => statusM.mutate({ id: u.id, status: "active" }, { onSuccess: () => toast.success("User activated") })}>
                              <CheckCircle2 className="h-4 w-4" /> Activate
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem className="cursor-pointer" onClick={() => doReset(u)}>
                            <KeyRound className="h-4 w-4" /> Reset Password
                          </DropdownMenuItem>
                          {(u.role === "coordinator" || u.role === "internship_cell") ? (
                            <DropdownMenuItem className="cursor-pointer" onClick={() => doImpersonate(u)}>
                              <UserCog className="h-4 w-4" /> Impersonate
                            </DropdownMenuItem>
                          ) : null}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="cursor-pointer text-destructive focus:text-destructive" onClick={() => setConfirmDelete(u)}>
                            <Trash2 className="h-4 w-4" /> Delete
                          </DropdownMenuItem>
                          {u.role !== "admin" ? (
                            <DropdownMenuItem className="cursor-pointer text-destructive focus:text-destructive" onClick={() => setConfirmPurge(u)}>
                              <Trash2 className="h-4 w-4" /> Delete permanently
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

      {data ? <RecordCount total={data.total} /> : null}

      {selectedIds.length > 0 && (
        <div
          // Centred on the page content rather than the window, so it sits
          // under the table whether the sidebar is expanded or collapsed.
          style={{ left: `calc(50% + ${sidebarOffset} / 2)` }}
          className="fixed bottom-6 -translate-x-1/2 transition-[left] duration-200 ease-linear z-50 bg-background/95 border border-border/80 shadow-2xl rounded-full px-6 py-3 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <span className="text-sm font-semibold text-muted-foreground whitespace-nowrap">
            {selectedIds.length} users selected
          </span>
          <div className="h-4 w-px bg-border" />
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-emerald-600 border-emerald-600/30 hover:bg-emerald-500/10 cursor-pointer text-xs"
              onClick={() => handleBulkStatus("active")}
              disabled={bulkStatusM.isPending}
            >
              Bulk Activate
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive border-destructive/30 hover:bg-destructive/10 cursor-pointer text-xs"
              onClick={() => handleBulkStatus("suspended")}
              disabled={bulkStatusM.isPending}
            >
              Bulk Suspend
            </Button>
          </div>
        </div>
      )}

      <UserFormDialog open={formOpen} onOpenChange={setFormOpen} initial={editUser} />
      <BulkImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Delete user?"
        description="This soft-deletes the user (retained for audit) and revokes their sessions. This action is logged."
        confirmLabel="Delete"
        destructive
        loading={deleteM.isPending}
        onConfirm={() => {
          if (confirmDelete) {
            deleteM.mutate(confirmDelete.id, { onSuccess: () => toast.success("User deleted") });
            setConfirmDelete(null);
          }
        }}
      />
      <ConfirmDialog
        open={!!confirmPurge}
        onOpenChange={(o) => !o && setConfirmPurge(null)}
        title={`Permanently delete ${confirmPurge?.name ?? "this user"}?`}
        description={
          confirmPurge?.role === "student"
            ? "The student is removed from every portal: this account and any older deleted accounts with the same email, the profile, every application and training, notifications, email and activity logs, and generated PDFs. Only an anonymous record that a student was deleted is kept. This cannot be undone."
            : "The account and its notifications are removed for good, and a coordinator's department is freed. Email and audit logs are kept. This cannot be undone."
        }
        confirmLabel="Delete permanently"
        destructive
        loading={purgeM.isPending}
        onConfirm={() => {
          if (!confirmPurge) return;
          const name = confirmPurge.name;
          purgeM.mutate(confirmPurge.id, {
            onSuccess: (r) => {
              const parts = [
                r.applications ? `${r.applications} application(s)` : "",
                r.trainings ? `${r.trainings} training(s)` : "",
                r.emailLogs ? `${r.emailLogs} email log(s)` : "",
                r.auditLogs ? `${r.auditLogs} activity log(s)` : "",
                r.files ? `${r.files} file(s)` : "",
                r.oldAccounts ? `${r.oldAccounts} older account(s)` : "",
              ].filter(Boolean);
              toast.success(`${name} permanently deleted`, {
                description: parts.length ? `Removed ${parts.join(", ")}.` : undefined,
              });
              setConfirmPurge(null);
            },
            onError: (e) => toast.error(e instanceof Error ? e.message : "Could not delete"),
          });
        }}
      />
    </>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <UsersContent />
    </Suspense>
  );
}
