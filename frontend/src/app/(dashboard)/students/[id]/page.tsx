"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Building2, CalendarClock, ClipboardList, Fingerprint, GraduationCap,
  Hash, Landmark, Mail, MapPin, Pencil, Phone, UserRound,
} from "lucide-react";
import type { Student } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { useClientPagination } from "@/lib/use-client-pagination";
import { ApplicationStatusBadge } from "@/components/badges";
import { StudentOriginDialog } from "@/components/students/student-origin-dialog";
import { StudentEnrollmentDialog } from "@/components/students/student-enrollment-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, fmtDateTime, initials } from "@/lib/format";
import { useStudentDetail } from "@/lib/queries/students";

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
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

/** Reads a field the Student type does not declare. The students collection is
 *  written by the Student Portal, which carries more than Admin's view of it. */
function extra(record: Record<string, unknown>, key: string): string {
  const v = record[key];
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
}

export default function StudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, isLoading } = useStudentDetail(id);
  // Memoised so the slice is not recomputed from a fresh [] on every render.
  const applications = useMemo(() => data?.applications ?? [], [data]);
  const apps = useClientPagination(applications);
  const [originOpen, setOriginOpen] = useState(false);
  const [enrollmentOpen, setEnrollmentOpen] = useState(false);

  if (isLoading) {
    return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;
  }
  if (!data) return <p className="text-sm text-muted-foreground">Student not found.</p>;

  const student = data.student;
  const training = data.training;

  return (
    <>
      <Button render={<Link href="/students" />} nativeButton={false} variant="ghost" size="sm" className="-ml-2 w-fit cursor-pointer">
        <ArrowLeft className="h-4 w-4" /> Back
      </Button>

      <PageHeader
        title={student.studentName || "Student"}
        description={student.email}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="cursor-pointer" onClick={() => setOriginOpen(true)}>
              <Pencil className="h-4 w-4" /> Institute / Department
            </Button>
            <Button variant="outline" className="cursor-pointer" onClick={() => setEnrollmentOpen(true)}>
              <Hash className="h-4 w-4" /> Enrollment Number
            </Button>
          </div>
        }
      />

      {/* Identity strip */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="bg-primary text-xl font-semibold text-primary-foreground">
              {initials(student.studentName || "?")}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">{student.studentName || "—"}</h2>
              {student.enrollmentNumber ? (
                <Badge variant="secondary" className="font-mono">{student.enrollmentNumber}</Badge>
              ) : (
                <Badge variant="secondary" className="bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200">
                  No enrollment number
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{student.email || "—"}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {student.institute ? <span className="flex items-center gap-1.5"><Landmark className="h-3.5 w-3.5" /> {student.institute}</span> : null}
              {student.department ? <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" /> {student.department}</span> : null}
              {student.semester ? <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5" /> Semester {student.semester}</span> : null}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 text-right">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">CGPA</p>
            <p className="text-2xl font-semibold tabular-nums">
              {typeof student.cgpa === "number" && student.cgpa > 0 ? student.cgpa.toFixed(2) : "—"}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="text-sm font-semibold">Contact</h3>
          <Separator className="my-3" />
          <div className="divide-y divide-border/60">
            <InfoRow icon={<UserRound className="h-4 w-4" />} label="Full Name" value={student.studentName} />
            <InfoRow icon={<Mail className="h-4 w-4" />} label="Email" value={student.email} />
            <InfoRow icon={<Phone className="h-4 w-4" />} label="Contact Number" value={student.contactNumber ? <span className="font-mono">{student.contactNumber}</span> : "—"} />
            <InfoRow icon={<MapPin className="h-4 w-4" />} label="Address" value={student.address} />
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-sm font-semibold">Academic</h3>
          <Separator className="my-3" />
          <div className="divide-y divide-border/60">
            <InfoRow icon={<Landmark className="h-4 w-4" />} label="Institute" value={student.institute} />
            <InfoRow icon={<Building2 className="h-4 w-4" />} label="Academic Department" value={student.department} />
            <InfoRow icon={<GraduationCap className="h-4 w-4" />} label="Semester" value={student.semester ? `Semester ${student.semester}` : "—"} />
            <InfoRow
              icon={<Hash className="h-4 w-4" />}
              label="Enrollment Number"
              value={student.enrollmentNumber ? <span className="font-mono">{student.enrollmentNumber}</span> : "Not claimed"}
            />
            <InfoRow icon={<CalendarClock className="h-4 w-4" />} label="Registered" value={fmtDateTime(student.createdAt)} />
            <InfoRow icon={<Fingerprint className="h-4 w-4" />} label="Student ID" value={<span className="font-mono text-xs">{student.studentId || student.id}</span>} />
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <h3 className="text-sm font-semibold">Skills</h3>
        <Separator className="my-3" />
        {student.skills?.length ? (
          <div className="flex flex-wrap gap-1.5">
            {student.skills.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No skills listed on this profile.</p>
        )}
      </Card>

      {/* Applications — the whole point of this page. */}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between p-4">
          <h3 className="text-sm font-semibold">Applications</h3>
          <Badge variant="secondary" className="tabular-nums">{applications.length}</Badge>
        </div>
        <Separator />
        {applications.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No applications yet"
            description="Every advertisement this student applies to will appear here, with its current stage."
          />
        ) : (
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Advertisement</TableHead>
                <TableHead>Placement Department</TableHead>
                <TableHead className="w-48">Status</TableHead>
                <TableHead className="w-40">Applied</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apps.pageItems.map((a) => (
                <TableRow key={a.key}>
                  <TableCell className="font-medium text-foreground">{a.advertisementTitle}</TableCell>
                  <TableCell className="text-muted-foreground">{a.assignedDepartment || a.department || "—"}</TableCell>
                  <TableCell><ApplicationStatusBadge status={a.status} /></TableCell>
                  <TableCell className="text-muted-foreground">{fmtDate(a.appliedDate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {apps.showBar ? (
          <>
            <Separator />
            <div className="px-3">
              <PaginationBar
                page={apps.page}
                totalPages={apps.totalPages}
                total={apps.total}
                onPageChange={apps.setPage}
              />
            </div>
          </>
        ) : null}
      </Card>

      {training ? (
        <Card className="p-6">
          <h3 className="text-sm font-semibold">Training</h3>
          <Separator className="my-3" />
          <div className="grid grid-cols-1 gap-x-8 divide-y divide-border/60 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
            <InfoRow icon={<ClipboardList className="h-4 w-4" />} label="Status" value={extra(training, "trainingStatus") || extra(training, "status")} />
            <InfoRow icon={<UserRound className="h-4 w-4" />} label="Mentor" value={extra(training, "mentorName")} />
            <InfoRow icon={<Phone className="h-4 w-4" />} label="Mentor Contact" value={extra(training, "mentorContact")} />
            <InfoRow icon={<CalendarClock className="h-4 w-4" />} label="Start Date" value={fmtDate(extra(training, "startDate"))} />
            <InfoRow icon={<CalendarClock className="h-4 w-4" />} label="End Date" value={fmtDate(extra(training, "endDate"))} />
            <InfoRow icon={<MapPin className="h-4 w-4" />} label="Reporting Location" value={extra(training, "reportingLocation")} />
          </div>
        </Card>
      ) : null}

      <StudentOriginDialog open={originOpen} onOpenChange={setOriginOpen} student={student as Student} />
      <StudentEnrollmentDialog open={enrollmentOpen} onOpenChange={setEnrollmentOpen} student={student as Student} />
    </>
  );
}
