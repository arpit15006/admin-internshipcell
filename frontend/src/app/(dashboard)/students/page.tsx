"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Search, Hash, Pencil, GraduationCap, Eye } from "lucide-react";
import type { Student } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { PaginationBar } from "@/components/pagination-bar";
import { StudentOriginDialog } from "@/components/students/student-origin-dialog";
import { StudentEnrollmentDialog } from "@/components/students/student-enrollment-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStudents } from "@/lib/queries/students";

export default function StudentsPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [editStudent, setEditStudent] = useState<Student | undefined>();
  const [originOpen, setOriginOpen] = useState(false);
  const [enrollmentOpen, setEnrollmentOpen] = useState(false);

  const { data, isLoading } = useStudents({ page, limit: 12, search: search || undefined });
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Students"
        description="The live student roster. Open a student to see their full record and every advertisement they applied to."
      />

      <Card className="p-4">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, enrollment number or email…"
            className="pl-9"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            aria-label="Search students"
          />
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        <div className="max-h-[calc(100vh-24rem)] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Enrollment Number</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Institute</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}><TableCell colSpan={7}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="p-0">
                    <EmptyState icon={GraduationCap} title="No students found" description="Students appear here once they register in the Student Portal." />
                  </TableCell>
                </TableRow>
              ) : (
                items.map((s) => (
                  <TableRow
                    key={s.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/students/${s.id}`)}
                  >
                    <TableCell className="font-medium text-foreground">{s.studentName || "—"}</TableCell>
                    <TableCell className="text-muted-foreground font-mono text-sm">{s.enrollmentNumber || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.email || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.institute || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.department || "—"}</TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">{s.semester ?? "—"}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" aria-label="Row actions" />}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem className="cursor-pointer" onClick={() => router.push(`/students/${s.id}`)}>
                            <Eye className="h-4 w-4" /> View details
                          </DropdownMenuItem>
                          <DropdownMenuItem className="cursor-pointer" onClick={() => { setEditStudent(s); setOriginOpen(true); }}>
                            <Pencil className="h-4 w-4" /> Edit Institute / Department
                          </DropdownMenuItem>
                          <DropdownMenuItem className="cursor-pointer" onClick={() => { setEditStudent(s); setEnrollmentOpen(true); }}>
                            <Hash className="h-4 w-4" /> Enrollment Number
                          </DropdownMenuItem>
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

      <StudentOriginDialog open={originOpen} onOpenChange={setOriginOpen} student={editStudent} />
      <StudentEnrollmentDialog open={enrollmentOpen} onOpenChange={setEnrollmentOpen} student={editStudent} />
    </>
  );
}
