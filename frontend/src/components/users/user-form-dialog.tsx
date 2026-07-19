"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  ROLE_LABELS, USER_STATUSES,
  type CreateUserInput, type Role, type SafeUser,
} from "@admin/shared";
import { createUserSchema } from "@/lib/validation";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useCreateUser, useUpdateUser } from "@/lib/queries/users";
import { useDepartments } from "@/lib/queries/org";
import { ApiError } from "@/lib/api";

const STATUS_ITEMS: Record<string, string> = { active: "Active", suspended: "Suspended" };

export function UserFormDialog({
  open, onOpenChange, initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: SafeUser;
}) {
  const isEdit = !!initial;
  const create = useCreateUser();
  const update = useUpdateUser(initial?.id ?? "");

  const {
    register, handleSubmit, reset, setValue, watch, setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema) as never,
    defaultValues: {
      name: "", email: "", role: "internship_cell", department: undefined, status: "active",
    },
  });

  useEffect(() => {
    if (open) {
      reset(
        initial
          ? { name: initial.name, email: initial.email, role: initial.role, department: initial.department ?? undefined, status: initial.status }
          : { name: "", email: "", role: "internship_cell", department: undefined, status: "active" },
      );
    }
  }, [open, initial, reset]);

  const role = watch("role");
  // Coordinators are created via Cell Management, students self-register — so
  // User Management only mints admins and internship-cell officers. On edit we
  // still surface the user's existing role so it displays correctly.
  const ALLOWED_ROLES = ["admin", "internship_cell"];
  const roleOptions = isEdit && initial ? Array.from(new Set([...ALLOWED_ROLES, initial.role])) : ALLOWED_ROLES;
  const roleItems: Record<string, string> = Object.fromEntries(roleOptions.map((r) => [r, ROLE_LABELS[r as Role]]));
  const dept = watch("department");
  // Only the departments that actually exist (Admin-managed), not a static list.
  const { data: deptData } = useDepartments({ limit: 100 });
  const deptOptions = (deptData?.items ?? []).map((d) => d.name).filter(Boolean);
  const deptItems: Record<string, string> = { __none__: "None", ...Object.fromEntries(deptOptions.map((d) => [d, d])) };

  const onSubmit = async (values: CreateUserInput) => {
    try {
      if (isEdit) {
        await update.mutateAsync({
          name: values.name, email: values.email, role: values.role,
          department: values.department, status: values.status,
        });
        toast.success("User updated");
      } else {
        const res = await create.mutateAsync(values);
        if (res.tempPassword) {
          toast.success("User created", {
            description: `Temporary password: ${res.tempPassword}`,
            duration: 12000,
          });
        } else {
          toast.success("User created");
        }
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        for (const [f, msgs] of Object.entries(err.fieldErrors)) {
          setError(f as keyof CreateUserInput, { message: msgs[0] });
        }
      }
      toast.error(err instanceof Error ? err.message : "Failed to save user");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit User" : "Create User"}</DialogTitle>
          <DialogDescription>
            {isEdit ? "Update the user's details." : "A temporary password is generated and shown once."}
          </DialogDescription>
        </DialogHeader>

        <form id="user-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="name">Full Name *</Label>
            <Input id="name" aria-invalid={!!errors.name} {...register("name")} />
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email *</Label>
            <Input id="email" type="email" aria-invalid={!!errors.email} {...register("email")} />
            {errors.email ? <p className="text-xs text-destructive">{errors.email.message}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Role *</Label>
              <Select items={roleItems} value={role} onValueChange={(v) => v && setValue("role", v as Role)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roleOptions.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r as Role]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <Select
                items={deptItems}
                value={dept ?? "__none__"}
                onValueChange={(v) => setValue("department", v === "__none__" || !v ? undefined : v)}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {deptOptions.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select items={STATUS_ITEMS} value={watch("status")} onValueChange={(v) => v && setValue("status", v as "active" | "suspended")}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {USER_STATUSES.map((s) => <SelectItem key={s} value={s}>{s === "active" ? "Active" : "Suspended"}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </form>

        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="user-form" className="cursor-pointer" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : isEdit ? "Save Changes" : "Create User"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
