"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Search } from "lucide-react";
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
      name: "", email: "", role: "internship_cell", department: undefined, phone: "", status: "active",
    },
  });

  // Search filter for the 78-department coordinator dropdown.
  const [deptQuery, setDeptQuery] = useState("");

  useEffect(() => {
    if (open) {
      setDeptQuery("");
      reset(
        initial
          ? { name: initial.name, email: initial.email, role: initial.role, department: initial.department ?? undefined, phone: initial.phone ?? "", status: initial.status }
          : { name: "", email: "", role: "internship_cell", department: undefined, phone: "", status: "active" },
      );
    }
  }, [open, initial, reset]);

  const role = watch("role");
  // User Management mints admins, internship-cell officers and department
  // coordinators. Students self-register on the Student Portal.
  const ALLOWED_ROLES = ["admin", "internship_cell", "coordinator"];
  const roleOptions = isEdit && initial ? Array.from(new Set([...ALLOWED_ROLES, initial.role])) : ALLOWED_ROLES;
  const roleItems: Record<string, string> = Object.fromEntries(roleOptions.map((r) => [r, ROLE_LABELS[r as Role]]));
  const dept = watch("department");
  // A student's phone and department are NOT stored on the users document —
  // they live on the linked `students` profile, and the list/detail views only
  // borrow them for display. Writing them back here would create a second,
  // silently diverging copy, so the field is shown read-only and the edit is
  // pointed at the Students page, which owns it.
  const isStudent = isEdit && initial?.role === "student";
  // Admin-managed administrative departments (the 78 from the college sheet).
  const { data: deptData } = useDepartments({ limit: 100 });
  const allDepts = deptData?.items ?? [];
  // Department Coordinator: one department = one coordinator, so only the
  // departments WITHOUT a coordinator are offered (plus the user's own current
  // department when editing). Other roles keep the full optional list.
  const deptOptions = (
    role === "coordinator"
      ? allDepts
          .filter((d) => !d.coordinatorId || (isEdit && initial?.department === d.name))
          .map((d) => d.name)
          .filter(Boolean)
      : allDepts.map((d) => d.name).filter(Boolean)
  ).sort((a, b) => a.localeCompare(b));
  const deptItems: Record<string, string> =
    role === "coordinator"
      ? Object.fromEntries(deptOptions.map((d) => [d, d]))
      : { __none__: "None", ...Object.fromEntries(deptOptions.map((d) => [d, d])) };

  const onSubmit = async (values: CreateUserInput) => {
    try {
      if (isEdit) {
        await update.mutateAsync({
          name: values.name, email: values.email, role: values.role,
          // Both are omitted for a student: the values on screen were borrowed
          // from their profile, and sending them back would copy them onto the
          // users document, where nothing would keep the two in step.
          department: isStudent ? undefined : values.department,
          phone: isStudent ? undefined : values.phone,
          status: values.status,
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
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email *</Label>
              <Input id="email" type="email" aria-invalid={!!errors.email} {...register("email")} />
              {errors.email ? <p className="text-xs text-destructive">{errors.email.message}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone Number{isStudent ? "" : " *"}</Label>
              <Input
                id="phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder={isStudent ? "Not set on the student profile" : "10-digit mobile"}
                disabled={isStudent}
                aria-invalid={!!errors.phone}
                {...register("phone")}
              />
              {isStudent ? (
                <p className="text-xs text-muted-foreground">
                  Shown from the student&apos;s own profile, which they maintain in the Student Portal.{" "}
                  <Link href={`/students/${initial?.studentId ?? ""}`} className="underline underline-offset-2">
                    View their record
                  </Link>
                  .
                </p>
              ) : null}
              {errors.phone ? <p className="text-xs text-destructive">{errors.phone.message}</p> : null}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Role *</Label>
              <Select
                items={roleItems}
                value={role}
                onValueChange={(v) => {
                  if (!v) return;
                  setValue("role", v as Role);
                  // Department applies only to coordinators — clear it when
                  // switching to admin / internship officer.
                  if (v !== "coordinator") setValue("department", undefined);
                }}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent className="min-w-[240px]">
                  {roleOptions.map((r) => (
                    <SelectItem key={r} value={r} className="pr-8">
                      {ROLE_LABELS[r as Role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Department is a coordinator-only concept — admins and internship
                officers are department-less, so the field is hidden entirely. */}
            {role === "coordinator" ? (
              <div className="space-y-1.5">
                <Label>Department *</Label>
                <Select
                  items={deptItems}
                  // No "__none__" item here — an empty value keeps the
                  // placeholder visible instead of rendering the raw sentinel.
                  value={dept ?? ""}
                  onValueChange={(v) => setValue("department", v || undefined)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select department" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72 w-[560px] max-w-[94vw] overflow-y-auto">
                    {/* Search box — keydown is stopped so the Select's built-in
                        typeahead doesn't steal keystrokes from the input. */}
                    <div className="sticky top-0 z-10 border-b border-border bg-popover p-2">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={deptQuery}
                          onChange={(e) => setDeptQuery(e.target.value)}
                          onKeyDown={(e) => e.stopPropagation()}
                          placeholder="Search department…"
                          className="h-8 pl-8 text-[13px]"
                        />
                      </div>
                    </div>
                    {(() => {
                      const q = deptQuery.trim().toLowerCase();
                      const filtered = q ? deptOptions.filter((d) => d.toLowerCase().includes(q)) : deptOptions;
                      if (deptOptions.length === 0) {
                        return <div className="px-2 py-1.5 text-sm text-muted-foreground">All departments already have coordinators.</div>;
                      }
                      if (filtered.length === 0) {
                        return <div className="px-2 py-1.5 text-sm text-muted-foreground">No department matches “{deptQuery.trim()}”.</div>;
                      }
                      return filtered.map((d) => (
                        <SelectItem key={d} value={d} className="whitespace-normal break-words pr-8 text-[13px] leading-snug">{d}</SelectItem>
                      ));
                    })()}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Only departments without a coordinator are listed.</p>
              </div>
            ) : null}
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
