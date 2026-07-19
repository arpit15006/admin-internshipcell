"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import {
  Loader2,
  Eye,
  EyeOff,
  ShieldCheck,
  Lock,
  ScrollText,
  Users,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema, type LoginInput } from "@/lib/validation";
import { useLogin } from "@/lib/queries/auth";
import { ApiError } from "@/lib/api";

// Demo helper is a development convenience only — never rendered in production.
const isDev = process.env.NODE_ENV !== "production";
const YEAR = new Date().getFullYear();

const HIGHLIGHTS = [
  { icon: ShieldCheck, title: "Role-based access control", desc: "Granular permissions across every portal." },
  { icon: Lock, title: "Encrypted sessions", desc: "Credentials and tokens secured end to end." },
  { icon: ScrollText, title: "Full audit trail", desc: "Every administrative action is logged." },
  { icon: Users, title: "Unified administration", desc: "Users, departments, cells and settings in one place." },
] as const;

export default function LoginPage() {
  const login = useLogin();
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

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

  const detectCaps = (e: React.KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(e.getModifierState?.("CapsLock") ?? false);

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* ── Brand / information panel ──────────────────────────────────────── */}
      <aside className="relative hidden flex-col justify-center border-r border-border bg-muted/40 px-12 py-12 lg:flex xl:px-16">
        <div className="max-w-md lg:-translate-y-24">
          <Image
            src="/parul-university.svg"
            alt="Parul University"
            width={560}
            height={150}
            className="-ml-4 -mb-8 h-40 w-auto object-contain xl:h-44"
            priority
          />
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Internship Management System
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-foreground">
            System administration console
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
            Central administration for the Technical Events Cell — manage users, departments,
            cells and system settings across every portal from one place.
          </p>

          <ul className="mt-10 space-y-6">
            {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary shadow-sm">
                  <Icon className="size-[18px]" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{title}</p>
                  <p className="text-[13px] leading-snug text-muted-foreground">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="absolute bottom-12 left-12 text-xs text-muted-foreground xl:left-16">
          {`© ${YEAR} Parul University · Technical Events Cell`}
        </p>
      </aside>

      {/* ── Sign-in form ───────────────────────────────────────────────────── */}
      <section className="flex flex-col justify-center bg-background px-6 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          {/* Compact logo — mobile only (panel is hidden < lg) */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Image
              src="/parul-university.svg"
              alt="Parul University"
              width={160}
              height={40}
              className="h-9 w-auto object-contain"
              priority
            />
          </div>

          <div className="mb-7">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
              <ShieldCheck className="size-3.5 text-primary" />
              Super Admin Portal
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Sign in to your account</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Enter your administrator credentials to continue.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            {errors.root ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{errors.root.message}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                placeholder="you@paruluniversity.ac.in"
                aria-invalid={!!errors.email}
                {...register("email")}
              />
              {errors.email ? <p className="text-xs text-destructive">{errors.email.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <span className="text-xs text-muted-foreground">Authorized access only</span>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="pr-10"
                  aria-invalid={!!errors.password}
                  {...register("password")}
                  onKeyUp={detectCaps}
                  onKeyDown={detectCaps}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {errors.password ? (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              ) : capsLock ? (
                <p className="flex items-center gap-1 text-xs text-warning">
                  <AlertCircle className="size-3.5" /> Caps Lock is on.
                </p>
              ) : null}
            </div>

            <Button type="submit" className="w-full cursor-pointer" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </Button>

            {isDev ? (
              <Button
                type="button"
                variant="outline"
                className="w-full cursor-pointer"
                onClick={fillDemoCredentials}
                disabled={isSubmitting}
              >
                <Sparkles className="size-4" /> Use demo credentials
              </Button>
            ) : null}
          </form>

          <div className="mt-8 space-y-4">
            <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
              <Lock className="size-3.5 shrink-0 text-success" />
              Secured, encrypted connection. This portal is restricted to authorized administrators.
            </div>
            <p className="text-center text-xs text-muted-foreground">
              Trouble signing in? Contact your system administrator.
            </p>
          </div>

          <p className="mt-8 text-center text-xs text-muted-foreground lg:hidden">
            {`© ${YEAR} Parul University · Technical Events Cell`}
          </p>
        </div>
      </section>
    </main>
  );
}
