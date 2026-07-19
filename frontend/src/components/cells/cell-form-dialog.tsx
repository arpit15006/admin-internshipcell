"use client";

import { useEffect, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import {
  ENTITY_STATUSES, type CreateCellInput, type Cell,
} from "@admin/shared";
import { createCellSchema } from "@/lib/validation";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateCell, useUpdateCell, useDepartments } from "@/lib/queries/org";
import { useUsers } from "@/lib/queries/users";
import { ApiError } from "@/lib/api";

const STATUS_ITEMS: Record<string, string> = { active: "Active", suspended: "Suspended", archived: "Archived" };

export function CellFormDialog({
  open, onOpenChange, initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: Cell;
}) {
  const isEdit = !!initial;
  const create = useCreateCell();
  const update = useUpdateCell(initial?.id ?? "");
  const { data: officersData } = useUsers({ role: "internship_cell", limit: 100 });
  const officers = officersData?.items ?? [];
  const OFFICER_ITEMS: Record<string, string> = { __none__: "None", ...Object.fromEntries(officers.map((o) => [o.id, o.name])) };

  // Only the departments that actually exist (Admin-managed), not a static list.
  const { data: deptData } = useDepartments({ limit: 100 });
  const deptOptions = (deptData?.items ?? []).map((d) => d.name).filter(Boolean);

  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    loginId?: string;
    loginPassword?: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const {
    register, handleSubmit, reset, setValue, watch, setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateCellInput>({
    resolver: zodResolver(createCellSchema) as Resolver<CreateCellInput>,
    defaultValues: { name: "", officerId: undefined, departments: [], status: "active", description: "" },
  });

  useEffect(() => {
    if (open) {
      setCreatedCredentials(null);
      reset(initial
        ? { name: initial.name, officerId: initial.officerId ?? undefined, departments: initial.departments, status: initial.status, description: initial.description }
        : { name: "", officerId: undefined, departments: [], status: "active", description: "" });
    }
  }, [open, initial, reset]);

  // One cell = one department. Stored as a single-element array to keep the
  // existing `departments: string[]` shape unchanged on the backend.
  const departments = watch("departments") ?? [];
  const selectedDept = departments[0] ?? "__none__";
  const deptItems: Record<string, string> = { __none__: "None", ...Object.fromEntries(deptOptions.map((d) => [d, d])) };

  const handleCopy = async (field: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      toast.success(`${field} copied to clipboard`);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const onSubmit = async (values: CreateCellInput) => {
    try {
      if (isEdit) {
        await update.mutateAsync(values);
        toast.success("Cell updated");
        onOpenChange(false);
      } else {
        const result = await create.mutateAsync(values);
        toast.success("Cell created");
        if (result.loginId) {
          setCreatedCredentials({
            name: result.name,
            loginId: result.loginId,
            loginPassword: result.loginPassword,
          });
        } else {
          onOpenChange(false);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        for (const [f, msgs] of Object.entries(err.fieldErrors)) setError(f as keyof CreateCellInput, { message: msgs[0] });
      }
      toast.error(err instanceof Error ? err.message : "Failed to save");
    }
  };

  if (createdCredentials) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-emerald-500 flex items-center gap-2">
              ✓ Cell Created Successfully
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-sm">
              Please copy and save the cell login credentials below. They are required for the cell officer to log in to the Cell Portal.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-1.5 rounded-lg bg-muted/40 p-4 border border-border">
              <div className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Cell Name</div>
              <div className="text-sm font-medium text-foreground">{createdCredentials.name}</div>
            </div>

            <div className="space-y-1.5 rounded-lg bg-muted/40 p-4 border border-border">
              <div className="flex justify-between items-center">
                <div className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Login ID (Email)</div>
                {createdCredentials.loginId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs font-normal flex items-center gap-1 cursor-pointer"
                    onClick={() => handleCopy("Login ID", createdCredentials.loginId!)}
                  >
                    {copiedField === "Login ID" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    {copiedField === "Login ID" ? "Copied" : "Copy"}
                  </Button>
                )}
              </div>
              <div className="text-sm font-mono font-medium text-foreground select-all break-all">{createdCredentials.loginId ?? "—"}</div>
            </div>

            <div className="space-y-1.5 rounded-lg bg-muted/40 p-4 border border-border">
              <div className="flex justify-between items-center">
                <div className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Password</div>
                {createdCredentials.loginPassword && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs font-normal flex items-center gap-1 cursor-pointer"
                    onClick={() => handleCopy("Password", createdCredentials.loginPassword!)}
                  >
                    {copiedField === "Password" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    {copiedField === "Password" ? "Copied" : "Copy"}
                  </Button>
                )}
              </div>
              <div className="text-sm font-mono font-medium text-foreground select-all break-all">{createdCredentials.loginPassword ?? "—"}</div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              className="w-full cursor-pointer bg-emerald-500 hover:bg-emerald-600 text-white font-medium"
              onClick={() => onOpenChange(false)}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Cell" : "Create Cell"}</DialogTitle>
          <DialogDescription>Cells group officers and the departments they oversee.</DialogDescription>
        </DialogHeader>
        <form id="cell-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="name">Cell Name *</Label>
            <Input id="name" aria-invalid={!!errors.name} {...register("name")} />
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Officer</Label>
              <Select items={OFFICER_ITEMS} value={watch("officerId") ?? "__none__"} onValueChange={(v) => setValue("officerId", v === "__none__" || !v ? undefined : v)}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {officers.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select items={STATUS_ITEMS} value={watch("status")} onValueChange={(v) => v && setValue("status", v as typeof ENTITY_STATUSES[number])}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ENTITY_STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Department</Label>
            <Select
              items={deptItems}
              value={selectedDept}
              onValueChange={(v) => setValue("departments", v === "__none__" || !v ? [] : [v], { shouldDirty: true })}
            >
              <SelectTrigger><SelectValue placeholder="Select a department" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {deptOptions.length === 0 ? (
                  <div className="px-2 py-1.5 text-sm text-muted-foreground">No departments — create one first.</div>
                ) : (
                  deptOptions.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)
                )}
              </SelectContent>
            </Select>
            {errors.departments ? <p className="text-xs text-destructive">{errors.departments.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" rows={3} {...register("description")} />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="cell-form" className="cursor-pointer" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : isEdit ? "Save Changes" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
