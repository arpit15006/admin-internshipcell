"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { CreateInstituteInput } from "@admin/shared";
import { createInstituteSchema } from "@/lib/validation";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { useCreateInstitute, useUpdateInstitute, type InstituteView } from "@/lib/queries/institutes";

/**
 * Create an institute, or rename an existing one's code.
 *
 * The code is locked once students are attached to it: every student record
 * stores the institute as plain text, so renaming it here would leave those
 * students pointing at an institute that no longer exists. With the code locked
 * there is nothing left to change, so Save is disabled rather than sending an
 * empty update.
 */
export function InstituteFormDialog({
  open, onOpenChange, initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: InstituteView;
}) {
  const isEdit = !!initial;
  const create = useCreateInstitute();
  const update = useUpdateInstitute();
  const codeLocked = isEdit && (initial?.studentCount ?? 0) > 0;

  const {
    register, handleSubmit, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateInstituteInput>({
    resolver: zodResolver(createInstituteSchema) as never,
    defaultValues: { code: "" },
  });

  useEffect(() => {
    if (open) {
      reset(initial ? { code: initial.code } : { code: "" });
    }
  }, [open, initial, reset]);

  const onSubmit = async (values: CreateInstituteInput) => {
    try {
      if (isEdit && initial) {
        if (codeLocked) return; // nothing editable; Save is disabled anyway
        await update.mutateAsync({ id: initial.id, ...values });
        toast.success("Institute updated");
      } else {
        await create.mutateAsync(values);
        toast.success("Institute created");
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        for (const [f, msgs] of Object.entries(err.fieldErrors)) {
          setError(f as keyof CreateInstituteInput, { message: msgs[0] });
        }
      }
      toast.error(err instanceof Error ? err.message : "Failed to save");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Institute" : "Add Institute"}</DialogTitle>
          <DialogDescription>
            Students pick an institute at signup.
          </DialogDescription>
        </DialogHeader>
        <form id="institute-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="code">Institute Code *</Label>
            <Input
              id="code"
              placeholder="PIET"
              disabled={codeLocked}
              aria-invalid={!!errors.code}
              {...register("code")}
            />
            {codeLocked ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Locked — {initial?.studentCount} student{initial?.studentCount === 1 ? " is" : "s are"} registered
                under this code. Renaming it would orphan their records.
              </p>
            ) : null}
            {errors.code ? <p className="text-xs text-destructive">{errors.code.message}</p> : null}
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="institute-form" className="cursor-pointer" disabled={isSubmitting || codeLocked}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : isEdit ? "Save Changes" : "Add Institute"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
