"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { CreateInstituteDepartmentInput } from "@admin/shared";
import { createInstituteDepartmentSchema } from "@/lib/validation";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import {
  useAddInstituteDepartment,
  useUpdateInstituteDepartment,
  type InstituteView,
} from "@/lib/queries/institutes";

export interface DepartmentTarget {
  institute: InstituteView;
  department?: InstituteView["departments"][number];
}

/**
 * Add an academic department to an institute, or rename one.
 * Like the institute code, the name is locked once students have signed up
 * under it — their records store the name as plain text — and with the name
 * locked Save is disabled, since there is nothing else to change.
 */
export function InstituteDepartmentDialog({
  open, onOpenChange, target,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  target?: DepartmentTarget;
}) {
  const existing = target?.department;
  const isEdit = !!existing;
  const add = useAddInstituteDepartment();
  const update = useUpdateInstituteDepartment();
  const nameLocked = isEdit && (existing?.studentCount ?? 0) > 0;

  const {
    register, handleSubmit, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateInstituteDepartmentInput>({
    resolver: zodResolver(createInstituteDepartmentSchema) as never,
    defaultValues: { name: "" },
  });

  useEffect(() => {
    if (open) {
      reset(existing ? { name: existing.name } : { name: "" });
    }
  }, [open, existing, reset]);

  const onSubmit = async (values: CreateInstituteDepartmentInput) => {
    if (!target) return;
    try {
      if (isEdit && existing) {
        if (nameLocked) return; // nothing editable; Save is disabled anyway
        // `name` in the route is the CURRENT name; the body carries the new one.
        await update.mutateAsync({ id: target.institute.id, name: existing.name, newName: values.name });
        toast.success("Department updated");
      } else {
        await add.mutateAsync({ id: target.institute.id, ...values });
        toast.success("Department added");
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        for (const [f, msgs] of Object.entries(err.fieldErrors)) {
          setError(f as keyof CreateInstituteDepartmentInput, { message: msgs[0] });
        }
      }
      toast.error(err instanceof Error ? err.message : "Failed to save");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Department" : "Add Department"}</DialogTitle>
          <DialogDescription>
            {target ? <>Academic department under <span className="font-medium text-foreground">{target.institute.code}</span>.</> : null}
          </DialogDescription>
        </DialogHeader>
        <form id="institute-dept-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="dept-name">Department Name *</Label>
            <Input
              id="dept-name"
              placeholder="Computer Science &amp; Engineering"
              disabled={nameLocked}
              aria-invalid={!!errors.name}
              {...register("name")}
            />
            {nameLocked ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Locked — {existing?.studentCount} student{existing?.studentCount === 1 ? " is" : "s are"} registered
                under this department. Renaming it would orphan their records.
              </p>
            ) : null}
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="institute-dept-form" className="cursor-pointer" disabled={isSubmitting || nameLocked}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : isEdit ? "Save Changes" : "Add Department"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
