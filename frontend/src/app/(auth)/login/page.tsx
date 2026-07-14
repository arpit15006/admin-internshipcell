"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema, type LoginInput } from "@/lib/validation";
import { useLogin } from "@/lib/queries/auth";
import { ApiError } from "@/lib/api";

export default function LoginPage() {
  const login = useLogin();
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const fillDemoCredentials = () => {
    setValue("email", "admin@icmp.local", { shouldValidate: true });
    setValue("password", "ChangeMe@123", { shouldValidate: true });
  };

  const onSubmit = async (values: LoginInput) => {
    try {
      await login.mutateAsync(values);
    } catch (err) {
      setError("root", { message: err instanceof ApiError ? err.message : "Login failed" });
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Super Admin Portal</h1>
            <p className="text-sm text-muted-foreground">Sign in to the command center</p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm" noValidate>
          {errors.root ? (
            <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
              {errors.root.message}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" placeholder="admin@icmp.local" aria-invalid={!!errors.email} {...register("email")} />
            {errors.email ? <p className="text-xs text-destructive">{errors.email.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••" aria-invalid={!!errors.password} {...register("password")} />
            {errors.password ? <p className="text-xs text-destructive">{errors.password.message}</p> : null}
          </div>

          <Button type="submit" className="w-full cursor-pointer" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : "Sign in"}
          </Button>
          <Button type="button" variant="outline" className="w-full cursor-pointer" onClick={fillDemoCredentials} disabled={isSubmitting}>
            <Sparkles className="h-4 w-4" /> Use demo credentials
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">Authorized administrators only.</p>
      </div>
    </main>
  );
}
