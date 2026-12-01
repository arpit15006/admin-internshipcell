"use client";

import { useEffect, useState } from "react";
import { Info, KeyRound, Loader2, Lock, Mail, Save, ShieldCheck } from "lucide-react";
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
import { useChangePassword } from "@/lib/queries/auth";
import { ApiError } from "@/lib/api";

type Group = "auth" | "email" | "security";

/**
 * Only settings the running system actually reads are on this page.
 *
 * It used to also offer a portal name, token lifetimes, a rate limit and a
 * session timeout. None of those were read by anything — the real values come
 * from the server environment — so saving them appeared to work and changed
 * nothing. They were removed rather than left as decoration.
 */
export default function SettingsPage() {
  const { data, isLoading } = useSettings();
  const update = useUpdateSettings();
  const changePassword = useChangePassword();

  const [auth, setAuth] = useState<Settings["auth"]>({
    passwordMinLength: 8,
    passwordRequireUppercase: false,
    passwordRequireNumber: false,
  });
  const [email, setEmail] = useState<Settings["email"]>({
    smtpHost: "",
    smtpPort: 587,
    smtpUsername: "",
    smtpPassword: "",
    fromAddress: "",
    internshipCellInbox: "",
  });
  const [security, setSecurity] = useState<Settings["security"]>({ accountLockThreshold: 5 });

  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });

  useEffect(() => {
    if (data) {
      setAuth(data.auth);
      // The stored password comes back masked; start blank so an untouched
      // field never overwrites it.
      setEmail({ ...data.email, smtpPassword: "", internshipCellInbox: data.email.internshipCellInbox ?? "" });
      setSecurity(data.security);
    }
  }, [data]);

  const save = (group: Group, payload: Record<string, unknown>) => {
    update.mutate(
      { [group]: payload },
      {
        onSuccess: () => toast.success("Settings updated"),
        onError: (err) => toast.error(err instanceof Error ? err.message : "Failed to save"),
      },
    );
  };

  const submitPassword = () => {
    if (pw.newPassword !== pw.confirmPassword) {
      toast.error("The two new passwords do not match");
      return;
    }
    // All three go to the server — it re-checks that they match, so the check
    // above is only for faster feedback, not the actual guarantee.
    changePassword.mutate(
      { currentPassword: pw.currentPassword, newPassword: pw.newPassword, confirmPassword: pw.confirmPassword },
      {
        onSuccess: () => {
          toast.success("Password changed");
          setPw({ currentPassword: "", newPassword: "", confirmPassword: "" });
        },
        onError: (err) =>
          toast.error(
            err instanceof ApiError || err instanceof Error ? err.message : "Could not change password",
          ),
      },
    );
  };

  if (isLoading || !data) {
    return (
      <>
        <PageHeader title="System Settings" description="Configure the portal." />
        <div className="columns-1 gap-4 lg:columns-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="mb-4 break-inside-avoid p-5"><Skeleton className="h-48 w-full" /></Card>
          ))}
        </div>
      </>
    );
  }

  const saving = update.isPending;
  // Blank host means nothing has been configured here and the server's own
  // environment is being used instead — worth saying, or the empty fields read
  // as "email is not set up".
  const usingServerConfig = !data.email.smtpHost;

  return (
    <>
      <PageHeader
        title="System Settings"
        description="Settings the portal actually uses. Everything here takes effect immediately."
      />

      {/* Columns rather than a grid: the cards are quite different heights, and
          a grid stretches every card in a row to match the tallest one — which
          left the short ones with a large empty area below their content. */}
      <div className="columns-1 gap-4 lg:columns-2">
        {/* Email */}
        <Card className="mb-4 break-inside-avoid">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Mail className="h-4 w-4 text-indigo-600" /> Email</CardTitle>
            <CardDescription>SMTP delivery for every email the system sends.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {usingServerConfig ? (
              <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/60 p-3 text-xs text-sky-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Nothing is configured here yet, so mail is being sent using the server&apos;s own
                  configuration. Fill these in to take over — what you save is what the system will use.
                </span>
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="smtpHost">SMTP Host</Label>
                <Input id="smtpHost" placeholder="smtp.gmail.com" value={email.smtpHost} onChange={(e) => setEmail({ ...email, smtpHost: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="smtpPort">SMTP Port</Label>
                <Input id="smtpPort" type="number" value={email.smtpPort} onChange={(e) => setEmail({ ...email, smtpPort: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="smtpUsername">SMTP Username</Label>
              <Input id="smtpUsername" placeholder="mailbox@paruluniversity.ac.in" value={email.smtpUsername} onChange={(e) => setEmail({ ...email, smtpUsername: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="smtpPassword">SMTP Password</Label>
              <Input id="smtpPassword" type="password" placeholder={data.email.smtpPassword ? "•••••••• (unchanged)" : "App password"} value={email.smtpPassword} onChange={(e) => setEmail({ ...email, smtpPassword: e.target.value })} />
              <p className="text-xs text-muted-foreground">Leave blank to keep the password already stored.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fromAddress">From Address</Label>
              <Input id="fromAddress" placeholder="Internship Portal <mailbox@paruluniversity.ac.in>" value={email.fromAddress} onChange={(e) => setEmail({ ...email, fromAddress: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="internshipCellInbox">Internship Cell Inbox</Label>
              <Input id="internshipCellInbox" type="email" placeholder="internship.communication@paruluniversity.ac.in" value={email.internshipCellInbox} onChange={(e) => setEmail({ ...email, internshipCellInbox: e.target.value })} />
              <p className="text-xs text-muted-foreground">
                Receives the milestone mails: training completed, student joined, and department reject / terminate alerts.
                Leave blank to use the address set on the server.
              </p>
            </div>
            <Button className="cursor-pointer" disabled={saving} onClick={() => {
              // Blank password = keep the stored one (the server ignores it too).
              const { smtpPassword, ...rest } = email;
              save("email", smtpPassword.trim() ? email : rest);
            }}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </Button>
            <p className="text-xs text-muted-foreground">
              Saving rebuilds the mail connection right away — no restart needed.
            </p>
          </CardContent>
        </Card>

        {/* My password */}
        <Card className="mb-4 break-inside-avoid">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Lock className="h-4 w-4 text-indigo-600" /> My Password</CardTitle>
            <CardDescription>Change the password for the account you are signed in with.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="currentPassword">Current Password</Label>
              <Input id="currentPassword" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">New Password</Label>
              <Input id="newPassword" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
              <p className="text-xs text-muted-foreground">
                At least {auth.passwordMinLength} characters, with an uppercase letter, a lowercase letter and a number.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm New Password</Label>
              <Input id="confirmPassword" type="password" autoComplete="new-password" value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} />
            </div>
            <Button
              className="cursor-pointer"
              disabled={changePassword.isPending || !pw.currentPassword || !pw.newPassword || !pw.confirmPassword}
              onClick={submitPassword}
            >
              {changePassword.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Change Password
            </Button>
          </CardContent>
        </Card>

        {/* Password policy */}
        <Card className="mb-4 break-inside-avoid">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-indigo-600" /> Password Policy</CardTitle>
            <CardDescription>Applied when an administrator sets a password for someone.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="passwordMinLength">Minimum Length</Label>
              <Input id="passwordMinLength" type="number" min={6} max={64} value={auth.passwordMinLength} onChange={(e) => setAuth({ ...auth, passwordMinLength: Number(e.target.value) })} />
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

        {/* Security */}
        <Card className="mb-4 break-inside-avoid">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-indigo-600" /> Security</CardTitle>
            <CardDescription>Account lockout after repeated failed sign-ins.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="accountLockThreshold">Failed Attempts Before Lockout</Label>
              <Input id="accountLockThreshold" type="number" min={3} max={50} value={security.accountLockThreshold} onChange={(e) => setSecurity({ accountLockThreshold: Number(e.target.value) })} />
              <p className="text-xs text-muted-foreground">
                After this many wrong passwords the account is suspended and all its sessions are
                revoked. An administrator reactivates it from User Management.
              </p>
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
