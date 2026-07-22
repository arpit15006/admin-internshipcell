"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Pencil, Ban, CheckCircle2, KeyRound, LogOut,
  Mail, Phone, Building2, ShieldCheck, CalendarClock, Clock3, Fingerprint, UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { RoleBadge, StatusBadge } from "@/components/badges";
import { UserFormDialog } from "@/components/users/user-form-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  useUser, useUserStatus, useResetPassword, useForceLogout,
} from "@/lib/queries/users";
import { fmtDateTime, fmtRelative, initials } from "@/lib/format";

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm font-medium text-foreground break-all">{value || "—"}</div>
      </div>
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

      {/* Identity strip */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="bg-primary text-primary-foreground text-xl font-semibold">
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">{user.name}</h2>
              <RoleBadge role={user.role} />
              <StatusBadge status={user.status} />
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{user.email}</p>
            {user.department ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Building2 className="h-3.5 w-3.5" /> {user.department}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col items-end gap-1 text-right">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Last login</p>
            <p className="text-sm font-medium">{user.lastLoginAt ? fmtRelative(user.lastLoginAt) : "Never"}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="text-sm font-semibold">Contact & Role</h3>
          <Separator className="my-3" />
          <div className="divide-y divide-border/60">
            <InfoRow icon={<UserRound className="h-4 w-4" />} label="Full Name" value={user.name} />
            <InfoRow icon={<Mail className="h-4 w-4" />} label="Email" value={user.email} />
            <InfoRow
              icon={<Phone className="h-4 w-4" />}
              label="Phone Number"
              value={user.phone ? <span className="font-mono">{user.phone}</span> : "—"}
            />
            <InfoRow icon={<ShieldCheck className="h-4 w-4" />} label="Role" value={<RoleBadge role={user.role} />} />
            <InfoRow icon={<Building2 className="h-4 w-4" />} label="Department" value={user.department} />
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-sm font-semibold">Account</h3>
          <Separator className="my-3" />
          <div className="divide-y divide-border/60">
            <InfoRow icon={<CheckCircle2 className="h-4 w-4" />} label="Status" value={<StatusBadge status={user.status} />} />
            <InfoRow icon={<CalendarClock className="h-4 w-4" />} label="Created" value={fmtDateTime(user.createdAt)} />
            <InfoRow
              icon={<Clock3 className="h-4 w-4" />}
              label="Last Login"
              value={user.lastLoginAt ? `${fmtDateTime(user.lastLoginAt)} (${fmtRelative(user.lastLoginAt)})` : "Never"}
            />
            <InfoRow icon={<Fingerprint className="h-4 w-4" />} label="User ID" value={<span className="font-mono text-xs">{user.id}</span>} />
          </div>
        </Card>
      </div>

      <UserFormDialog open={editOpen} onOpenChange={setEditOpen} initial={user} />
    </>
  );
}
