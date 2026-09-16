"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  Archive, ArrowLeft, Building2, CalendarClock, CalendarDays, CircleSlash, Clock3,
  GraduationCap, Info, MapPin, Megaphone, Users, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AdStatusBadge, ApplicationStatusBadge } from "@/components/badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { useAdvertisement, useAdvertisementApplicants, useRetireAdvertisement } from "@/lib/queries/advertisements";

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm font-medium text-foreground break-words">{value || "—"}</div>
      </div>
    </div>
  );
}

/** A block of free text posted by the Cell. Rendered as plain text — never as
 *  markup — because it is author-supplied content. */
function TextBlock({ title, body }: { title: string; body: string }) {
  if (!body.trim()) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

export default function AdvertisementDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: ad, isLoading } = useAdvertisement(id);
  const retire = useRetireAdvertisement();
  const [confirm, setConfirm] = useState<"close" | "archive" | null>(null);
  const [applicantPage, setApplicantPage] = useState(1);
  const { data: applicants, isLoading: applicantsLoading } = useAdvertisementApplicants(id, applicantPage);

  if (isLoading) {
    return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;
  }
  if (!ad) return <p className="text-sm text-muted-foreground">Advertisement not found.</p>;

  const onConfirm = () => {
    if (!confirm) return;
    retire.mutate(
      { id: ad.id, action: confirm },
      {
        onSuccess: () => {
          toast.success(confirm === "close" ? "Advertisement closed" : "Advertisement archived");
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
      <Button render={<Link href="/advertisements" />} nativeButton={false} variant="ghost" size="sm" className="-ml-2 w-fit cursor-pointer">
        <ArrowLeft className="h-4 w-4" /> Back
      </Button>

      <PageHeader
        title={ad.title}
        description={`Posted by ${ad.createdByName || "the Training & Placement Cell"} on ${fmtDate(ad.createdAt)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {ad.status !== "Closed" && ad.status !== "Archived" ? (
              <Button variant="outline" className="cursor-pointer" onClick={() => setConfirm("close")}>
                <CircleSlash className="h-4 w-4" /> Close Applications
              </Button>
            ) : null}
            {ad.status !== "Archived" ? (
              <Button variant="outline" className="cursor-pointer" onClick={() => setConfirm("archive")}>
                <Archive className="h-4 w-4" /> Archive
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Why there is no Edit button here. */}
      <Card className="flex items-start gap-3 border-sky-200 bg-sky-50/60 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        <p className="text-sm text-sky-900">
          Advertisements are written and published by the Training &amp; Placement Cell portal. Admin has
          oversight only — you can stop an advertisement or hide it, but editing and publishing stay with
          the Cell so that a posting and its mass email are never sent twice under different rules.
        </p>
      </Card>

      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Megaphone className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold text-foreground">{ad.title}</h2>
          <AdStatusBadge status={ad.status} />
          {ad.isDeleted ? <Badge variant="secondary" className="bg-red-50 text-red-700 ring-1 ring-inset ring-red-200">Deleted</Badge> : null}
        </div>
        <Separator className="my-4" />
        <div className="grid grid-cols-1 gap-x-8 divide-y divide-border/60 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
          <Fact icon={<Building2 className="h-4 w-4" />} label="Placement Department" value={ad.placementDepartments.length ? ad.placementDepartments.join(", ") : ad.department} />
          <Fact icon={<Users className="h-4 w-4" />} label="Vacancies" value={ad.vacancy || "—"} />
          <Fact icon={<Users className="h-4 w-4" />} label="Applications Received" value={<span className="tabular-nums">{ad.applicationsCount}</span>} />
          <Fact icon={<Wallet className="h-4 w-4" />} label="Stipend" value={ad.stipend} />
          <Fact icon={<Clock3 className="h-4 w-4" />} label="Duration" value={ad.duration} />
          <Fact
            icon={<GraduationCap className="h-4 w-4" />}
            label="Minimum CGPA"
            value={ad.minCGPA === null ? "No CGPA bar" : ad.minCGPA.toFixed(2)}
          />
          <Fact icon={<CalendarClock className="h-4 w-4" />} label="Application Deadline" value={fmtDate(ad.applicationDeadline)} />
          <Fact
            icon={<CalendarDays className="h-4 w-4" />}
            label="Interview"
            value={ad.interviewDate ? `${fmtDate(ad.interviewDate)}${ad.interviewTime ? ` at ${ad.interviewTime}` : ""}` : "—"}
          />
          <Fact icon={<MapPin className="h-4 w-4" />} label="Venue" value={ad.venue} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="space-y-5 p-6 lg:col-span-2">
          <TextBlock title="Description" body={ad.description} />
          <TextBlock title="Responsibilities" body={ad.responsibilities} />
          <TextBlock title="Eligibility Criteria" body={ad.eligibilityCriteria} />
          {!ad.description.trim() && !ad.responsibilities.trim() && !ad.eligibilityCriteria.trim() ? (
            <p className="text-sm text-muted-foreground">No description was posted with this advertisement.</p>
          ) : null}
        </Card>

        <Card className="space-y-5 p-6">
          <div>
            <h3 className="text-sm font-semibold">Required Skills</h3>
            {ad.requiredSkills.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ad.requiredSkills.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">None listed.</p>
            )}
          </div>
          <Separator />
          <div>
            <h3 className="text-sm font-semibold">Email Audience</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {!ad.sendEmail
                ? "Email notification was switched off for this advertisement."
                : ad.audience === "all"
                  ? "Sent to the university-wide mailing list."
                  : ad.audience === "institutes"
                    ? `Sent to the mailing lists of ${ad.targetedInstitutes.length} institute${ad.targetedInstitutes.length === 1 ? "" : "s"}.`
                    : "No audience was selected, so no mail was sent."}
            </p>
            {ad.targetedInstitutes.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ad.targetedInstitutes.map((c) => <Badge key={c} variant="secondary">{c}</Badge>)}
              </div>
            ) : null}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between p-4">
          <h3 className="text-sm font-semibold">Applicants</h3>
          <Badge variant="secondary" className="tabular-nums">{ad.applicationsCount}</Badge>
        </div>
        <Separator />
        {applicantsLoading && !applicants ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
          </div>
        ) : !applicants || applicants.items.length === 0 ? (
          <EmptyState icon={Users} title="No applications yet" description="Students who apply to this advertisement will be listed here." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Enrollment Number</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="w-44">Status</TableHead>
                    <TableHead className="w-44">Applied</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applicants.items.map((a) => (
                    <TableRow key={a.key}>
                      <TableCell className="font-medium text-foreground">{a.studentName || "—"}</TableCell>
                      <TableCell className="font-mono text-sm text-muted-foreground">{a.enrollmentNumber || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{a.email || "—"}</TableCell>
                      <TableCell><ApplicationStatusBadge status={a.status} /></TableCell>
                      <TableCell className="text-muted-foreground">{fmtDateTime(a.appliedDate)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {applicants.totalPages > 1 ? (
              <>
                <Separator />
                <div className="px-3">
                  <PaginationBar
                    page={applicants.page}
                    totalPages={applicants.totalPages}
                    total={applicants.total}
                    onPageChange={setApplicantPage}
                  />
                </div>
              </>
            ) : null}
          </>
        )}
      </Card>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        title={confirm === "close" ? "Close this advertisement?" : "Archive this advertisement?"}
        description={
          confirm === "close"
            ? "Students will no longer be able to apply. Applications already submitted are untouched, and the Cell can reopen it."
            : "It will be hidden from the student listing. Applications already submitted are untouched."
        }
        confirmLabel={confirm === "close" ? "Close" : "Archive"}
        loading={retire.isPending}
        onConfirm={onConfirm}
      />
    </>
  );
}
