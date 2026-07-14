"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, Settings2, ShieldCheck, Mail, KeyRound } from "lucide-react";
import { toast } from "sonner";
import type { Settings } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettings, useUpdateSettings } from "@/lib/queries/monitoring";

type Group = "general" | "auth" | "email" | "security";

export default function SettingsPage() {
  const { data, isLoading } = useSettings();
  const update = useUpdateSettings();

  const [general, setGeneral] = useState<Settings["general"]>({ portalName: "", supportEmail: "", organizationName: "" });
  const [auth, setAuth] = useState<Settings["auth"]>({ accessTokenMinutes: 0, refreshTokenDays: 0, passwordMinLength: 0, passwordRequireUppercase: false, passwordRequireNumber: false });
  const [email, setEmail] = useState<Settings["email"]>({ smtpHost: "", smtpPort: 0, smtpUsername: "", smtpPassword: "", fromAddress: "" });
  const [security, setSecurity] = useState<Settings["security"]>({ rateLimitThreshold: 0, accountLockThreshold: 0, sessionTimeoutMinutes: 0 });

  useEffect(() => {
    if (data) {
      setGeneral(data.general);
      setAuth(data.auth);
      setEmail({ ...data.email, smtpPassword: "" });
      setSecurity(data.security);
    }
  }, [data]);

  const save = (group: Group, payload: Record<string, unknown>) => {
    update.mutate({ [group]: payload }, {
      onSuccess: () => toast.success("Settings updated"),
      onError: (err) => toast.error(err instanceof Error ? err.message : "Failed to save"),
    });
  };

  if (isLoading || !data) {
    return (
      <>
        <PageHeader title="System Settings" description="Configure the portal." />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <Card key={i} className="p-5"><Skeleton className="h-48 w-full" /></Card>)}
        </div>
      </>
    );
  }

  const saving = update.isPending;

  return (
    <>
      <PageHeader title="System Settings" description="Configure the portal." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* General */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Settings2 className="h-4 w-4 text-indigo-600" /> General</CardTitle>
            <CardDescription>Portal identity and contact details.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="portalName">Portal Name</Label>
              <Input id="portalName" value={general.portalName} onChange={(e) => setGeneral({ ...general, portalName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="supportEmail">Support Email</Label>
              <Input id="supportEmail" type="email" value={general.supportEmail} onChange={(e) => setGeneral({ ...general, supportEmail: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="organizationName">Organization Name</Label>
              <Input id="organizationName" value={general.organizationName} onChange={(e) => setGeneral({ ...general, organizationName: e.target.value })} />
            </div>
            <Button className="cursor-pointer" disabled={saving} onClick={() => save("general", general)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </Button>
          </CardContent>
        </Card>

        {/* Authentication */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-indigo-600" /> Authentication</CardTitle>
            <CardDescription>Token lifetimes and password policy.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="accessTokenMinutes">Access Token (min)</Label>
                <Input id="accessTokenMinutes" type="number" value={auth.accessTokenMinutes} onChange={(e) => setAuth({ ...auth, accessTokenMinutes: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="refreshTokenDays">Refresh Token (days)</Label>
                <Input id="refreshTokenDays" type="number" value={auth.refreshTokenDays} onChange={(e) => setAuth({ ...auth, refreshTokenDays: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="passwordMinLength">Password Min Length</Label>
              <Input id="passwordMinLength" type="number" value={auth.passwordMinLength} onChange={(e) => setAuth({ ...auth, passwordMinLength: Number(e.target.value) })} />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <Checkbox checked={auth.passwordRequireUppercase} onCheckedChange={(c) => setAuth({ ...auth, passwordRequireUppercase: c === true })} />
              Require uppercase character
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <Checkbox checked={auth.passwordRequireNumber} onCheckedChange={(c) => setAuth({ ...auth, passwordRequireNumber: c === true })} />
              Require number
            </label>
            <Button className="cursor-pointer" disabled={saving} onClick={() => save("auth", auth)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </Button>
          </CardContent>
        </Card>

        {/* Email */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Mail className="h-4 w-4 text-indigo-600" /> Email</CardTitle>
            <CardDescription>SMTP delivery configuration.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="smtpHost">SMTP Host</Label>
                <Input id="smtpHost" value={email.smtpHost} onChange={(e) => setEmail({ ...email, smtpHost: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="smtpPort">SMTP Port</Label>
                <Input id="smtpPort" type="number" value={email.smtpPort} onChange={(e) => setEmail({ ...email, smtpPort: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="smtpUsername">SMTP Username</Label>
              <Input id="smtpUsername" value={email.smtpUsername} onChange={(e) => setEmail({ ...email, smtpUsername: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="smtpPassword">SMTP Password</Label>
              <Input id="smtpPassword" type="password" placeholder="••••••••" value={email.smtpPassword} onChange={(e) => setEmail({ ...email, smtpPassword: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fromAddress">From Address</Label>
              <Input id="fromAddress" value={email.fromAddress} onChange={(e) => setEmail({ ...email, fromAddress: e.target.value })} />
            </div>
            <Button className="cursor-pointer" disabled={saving} onClick={() => save("email", email)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </Button>
          </CardContent>
        </Card>

        {/* Security */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-indigo-600" /> Security</CardTitle>
            <CardDescription>Rate limits, lockouts, and session policy.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rateLimitThreshold">Rate Limit Threshold</Label>
              <Input id="rateLimitThreshold" type="number" value={security.rateLimitThreshold} onChange={(e) => setSecurity({ ...security, rateLimitThreshold: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="accountLockThreshold">Account Lock Threshold</Label>
              <Input id="accountLockThreshold" type="number" value={security.accountLockThreshold} onChange={(e) => setSecurity({ ...security, accountLockThreshold: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sessionTimeoutMinutes">Session Timeout (min)</Label>
              <Input id="sessionTimeoutMinutes" type="number" value={security.sessionTimeoutMinutes} onChange={(e) => setSecurity({ ...security, sessionTimeoutMinutes: Number(e.target.value) })} />
            </div>
            <Button className="cursor-pointer" disabled={saving} onClick={() => save("security", security)}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
