"use client";

import { useEffect, useState } from "react";
import { Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import type { Student } from "@admin/shared";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateStudentEnrollment } from "@/lib/queries/students";
import { ApiError } from "@/lib/api";

/**
 * Correct or release a claimed enrollment number.
 *
 * Signup asserts this value and checks it only for uniqueness, so it can end up
 * on the wrong account — a typo, or someone claiming a number that is not
 * theirs. Nothing else can free it: this portal cannot create student accounts,
 * and deleting the user leaves the student record and its claim behind, so the
 * displaced student could never register.
 *
 * Releasing keeps the account and frees the number. The reason is mandatory
 * because this overrides a value the student themselves cannot change.
 */
export function StudentEnrollmentDialog({
  open, onOpenChange, student,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  student?: Student;
}) {
  const update = useUpdateStudentEnrollment();

  const [enrollment, setEnrollment] = useState("");
  const [reason, setReason] = useState("");
  const [release, setRelease] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reopening on a different row must start from THAT student's current value.
  useEffect(() => {
    if (open) {
      setEnrollment(student?.enrollmentNumber ?? "");
      setReason("");
      setRelease(false);
      setError(null);
    }
  }, [open, student]);

  const submit = async () => {
    setError(null);
    if (!student) return;
    const id = student.id ?? student.studentId;
    if (!id) return;
    try {
      await update.mutateAsync({
        id,
        enrollmentNumber: release ? null : enrollment.trim(),
        reason: reason.trim(),
      });
      toast.success(release ? "Enrollment number released" : "Enrollment number updated");
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not update the enrollment number");
    }
  };

  const valid = reason.trim().length >= 3 && (release || enrollment.trim().length > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enrollment number</DialogTitle>
          <DialogDescription>
            {student?.studentName} — currently{" "}
            <span className="font-medium">{student?.enrollmentNumber || "none"}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="enrollment">New enrollment number</Label>
            <Input
              id="enrollment"
              value={enrollment}
              disabled={release}
              maxLength={40}
              onChange={(e) => setEnrollment(e.target.value)}
              placeholder="Letters and digits only"
            />
          </div>

          <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <input
              type="checkbox"
              checked={release}
              onChange={(e) => setRelease(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <span className="font-medium">Release this number instead</span>
              <span className="block text-xs text-muted-foreground">
                Keeps the account but frees the number so the student it belongs to can register.
              </span>
            </span>
          </label>

          <div className="space-y-2">
            <Label htmlFor="reason">Reason (recorded in the audit log)</Label>
            <Input
              id="reason"
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why is this being changed?"
            />
          </div>

          {error && (
            <p className="flex items-start gap-2 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!valid || update.isPending}>
            {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : release ? "Release" : "Update"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
