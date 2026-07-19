"use client";

import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Ban, CheckCircle2, KeyRound, LogOut } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { RoleBadge, StatusBadge } from "@/components/badges";
import { UserFormDialog } from "@/components/users/user-form-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  useUser, useUserStatus, useResetPassword, useForceLogout,
} from "@/lib/queries/users";
import { fmtDateTime, initials } from "@/lib/format";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground break-all">{value || "—"}</p>
    </div>
  );
}

export default function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: user, isLoading } = useUser(id);
  const statusM = useUserStatus();
  const resetM = useResetPassword();
  const forceLogoutM = useForceLogout();
  const [editOpen, setEditOpen] = useState(false);

  if (isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;
  if (!user) return <p className="text-sm text-muted-foreground">User not found.</p>;

  return (
    <>
      <Button render={<Link href="/users" />} nativeButton={false} variant="ghost" size="sm" className="cursor-pointer -ml-2 w-fit">
        <ArrowLeft className="h-4 w-4" /> Back
      </Button>

      <PageHeader
        title={user.name}
        description={user.email}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="cursor-pointer" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" /> Edit</Button>
            {user.status === "active" ? (
              <Button variant="outline" className="cursor-pointer text-destructive" onClick={() => statusM.mutate({ id: user.id, status: "suspended" }, { onSuccess: () => toast.success("Suspended") })}>
                <Ban className="h-4 w-4" /> Suspend
              </Button>
            ) : (
              <Button variant="outline" className="cursor-pointer" onClick={() => statusM.mutate({ id: user.id, status: "active" }, { onSuccess: () => toast.success("Activated") })}>
                <CheckCircle2 className="h-4 w-4" /> Activate
              </Button>
            )}
            <Button variant="outline" className="cursor-pointer" onClick={() => resetM.mutate(user.id, { onSuccess: (r) => toast.success("Password reset", { description: r.tempPassword ? `Temp: ${r.tempPassword}` : undefined, duration: 12000 }) })}>
              <KeyRound className="h-4 w-4" /> Reset Password
            </Button>
            <Button variant="outline" className="cursor-pointer" onClick={() => forceLogoutM.mutate(user.id, { onSuccess: (r) => toast.success(`Revoked ${r.revoked} session(s)`) })}>
              <LogOut className="h-4 w-4" /> Force Logout
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-3">
        <Avatar className="h-12 w-12"><AvatarFallback className="bg-primary text-primary-foreground">{initials(user.name)}</AvatarFallback></Avatar>
        <RoleBadge role={user.role} />
        <StatusBadge status={user.status} />
      </div>

      <Card className="p-6">
        <h2 className="mb-4 text-sm font-semibold">Profile</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label="Name" value={user.name} />
          <Field label="Email" value={user.email} />
          <Field label="Role" value={<RoleBadge role={user.role} />} />
          <Field label="Department" value={user.department} />
          <Field label="Status" value={<StatusBadge status={user.status} />} />
          <Field label="Created" value={fmtDateTime(user.createdAt)} />
          <Field label="Last Login" value={user.lastLoginAt ? fmtDateTime(user.lastLoginAt) : "Never"} />
          <Field label="User ID" value={<span className="font-mono text-xs">{user.id}</span>} />
        </div>
      </Card>

      <UserFormDialog open={editOpen} onOpenChange={setEditOpen} initial={user} />
    </>
  );
}
