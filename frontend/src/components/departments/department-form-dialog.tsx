"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ENTITY_STATUSES, type CreateDepartmentInput, type Department_ } from "@admin/shared";
import { createDepartmentSchema } from "@/lib/validation";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateDepartment, useUpdateDepartment } from "@/lib/queries/org";
import { ApiError } from "@/lib/api";

const STATUS_ITEMS: Record<string, string> = { active: "Active", suspended: "Suspended", archived: "Archived" };

export function DepartmentFormDialog({
  open, onOpenChange, initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Department_;
}) {
  const isEdit = !!initial;
  const create = useCreateDepartment();
  const update = useUpdateDepartment(initial?.id ?? "");

  const {
    register, handleSubmit, reset, setValue, watch, setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateDepartmentInput>({
    resolver: zodResolver(createDepartmentSchema) as never,
    defaultValues: { name: "", code: "", status: "active", description: "" },
  });

  useEffect(() => {
    if (open) {
      reset(initial
        ? { name: initial.name, code: initial.code, status: initial.status, description: initial.description }
        : { name: "", code: "", status: "active", description: "" });
    }
  }, [open, initial, reset]);

  const onSubmit = async (values: CreateDepartmentInput) => {
    try {
      if (isEdit) { await update.mutateAsync(values); toast.success("Department updated"); }
      else { await create.mutateAsync(values); toast.success("Department created"); }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        for (const [f, msgs] of Object.entries(err.fieldErrors)) setError(f as keyof CreateDepartmentInput, { message: msgs[0] });
      }
      toast.error(err instanceof Error ? err.message : "Failed to save");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Department" : "Create Department"}</DialogTitle>
          <DialogDescription>Departments group users and applications.</DialogDescription>
        </DialogHeader>
        <form id="dept-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label htmlFor="name">Department Name *</Label>
              <Input id="name" aria-invalid={!!errors.name} {...register("name")} />
              {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
            </div>
            <div className="space-y-1.5 col-span-2 sm:col-span-1">
              <Label htmlFor="code">Department Code *</Label>
              <Input id="code" placeholder="CS" aria-invalid={!!errors.code} {...register("code")} />
              {errors.code ? <p className="text-xs text-destructive">{errors.code.message}</p> : null}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select items={STATUS_ITEMS} value={watch("status")} onValueChange={(v) => v && setValue("status", v as typeof ENTITY_STATUSES[number])}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ENTITY_STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={3} {...register("description")} />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="dept-form" className="cursor-pointer" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : isEdit ? "Save Changes" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
