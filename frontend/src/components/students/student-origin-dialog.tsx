"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Student } from "@admin/shared";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useInstitutes, useUpdateStudentOrigin } from "@/lib/queries/students";
import { ApiError } from "@/lib/api";

/**
 * Admin-only correction of the one thing a student can never change about
 * themselves. The two selects cascade the same way the signup form does:
 * departments belong to an institute, so picking a new institute clears the
 * department instead of leaving a pair the server would reject anyway.
 */
export function StudentOriginDialog({
  open, onOpenChange, student,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  student?: Student;
}) {
  const { data: institutes = [], isLoading: institutesLoading } = useInstitutes();
  const update = useUpdateStudentOrigin();

  const [institute, setInstitute] = useState("");
  const [department, setDepartment] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Reopening on a different row must start from THAT student's current values.
  useEffect(() => {
    if (open) {
      setInstitute(student?.institute ?? "");
      setDepartment(student?.department ?? "");
      setError(null);
    }
  }, [open, student]);

  const departments = institutes.find((i) => i.code === institute)?.departments ?? [];
  const instituteItems: Record<string, string> = Object.fromEntries(institutes.map((i) => [i.code, i.code]));
  const departmentItems: Record<string, string> = Object.fromEntries(departments.map((d) => [d, d]));

  const onSubmit = async () => {
    if (!student) return;
    if (!institute || !department) {
      setError("Pick both an institute and a department.");
      return;
    }
    try {
      await update.mutateAsync({ id: student.id, institute, department });
      toast.success("Institute and department updated");
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save";
      // Field errors come back keyed by field; surface the first one inline so
      // the admin sees which half of the pair the server rejected.
      const field = err instanceof ApiError ? Object.values(err.fieldErrors ?? {})[0]?.[0] : undefined;
      setError(field ?? msg);
      toast.error(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Institute / Department</DialogTitle>
          <DialogDescription>
            {student ? `${student.studentName} · ${student.enrollmentNumber}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Institute *</Label>
            <Select
              items={instituteItems}
              value={institute}
              onValueChange={(v) => {
                if (!v) return;
                setInstitute(v);
                // Departments belong to the institute — reset on change.
                setDepartment("");
                setError(null);
              }}
            >
              <SelectTrigger className="w-full" disabled={institutesLoading}>
                <SelectValue placeholder={institutesLoading ? "Loading…" : "Select institute"} />
              </SelectTrigger>
              <SelectContent className="max-h-72 w-[520px] max-w-[94vw] overflow-y-auto">
                {institutes.map((i) => (
                  <SelectItem key={i.code} value={i.code} className="whitespace-normal break-words pr-8 text-[13px] leading-snug">
                    {i.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Academic Department *</Label>
            <Select
              items={departmentItems}
              value={department}
              onValueChange={(v) => {
                if (!v) return;
                setDepartment(v);
                setError(null);
              }}
            >
              <SelectTrigger className="w-full" disabled={!institute}>
                <SelectValue placeholder={institute ? "Select department" : "Institute first"} />
              </SelectTrigger>
              <SelectContent className="max-h-72 w-[520px] max-w-[94vw] overflow-y-auto">
                {departments.map((d) => (
                  <SelectItem key={d} value={d} className="whitespace-normal break-words pr-8 text-[13px] leading-snug">
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {error ? <p className="text-xs text-destructive">{error}</p> : null}
          <p className="text-xs text-muted-foreground">
            These are locked for the student after signup — only an admin can change them. The change is audited.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button className="cursor-pointer" onClick={onSubmit} disabled={update.isPending}>
            {update.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
