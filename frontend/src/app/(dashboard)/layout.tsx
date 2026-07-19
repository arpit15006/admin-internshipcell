"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { DesktopSidebar } from "@/components/shell/sidebar";
import { Navbar } from "@/components/shell/navbar";
import { PageTransition } from "@/components/page-transition";
import { useMe } from "@/lib/queries/auth";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useStopImpersonating } from "@/lib/queries/users";
import { toast } from "sonner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { data: user, isLoading, isError } = useMe();
  const stopImpersonateM = useStopImpersonating();
  
  // Activate realtime change-stream listener
  useRealtimeSync();

  const handleStopImpersonation = () => {
    stopImpersonateM.mutate(undefined, {
      onSuccess: () => {
        toast.success("Impersonation stopped. Restored admin session.");
        router.push("/dashboard");
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to stop impersonation"),
    });
  };

  useEffect(() => {
    if (!isLoading && isError) router.replace("/login");
  }, [isLoading, isError, router]);

  if (isLoading || isError || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <DesktopSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {user.impersonatorId && (
          <div className="flex items-center justify-between bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 text-sm text-amber-600 dark:text-amber-400 backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
              </span>
              <span>
                You are currently impersonating <strong>{user.name}</strong> ({user.email}).
              </span>
            </div>
            <button
              onClick={handleStopImpersonation}
              disabled={stopImpersonateM.isPending}
              className="px-3 py-1 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded transition-colors disabled:opacity-50 cursor-pointer"
            >
              {stopImpersonateM.isPending ? "Restoring..." : "Stop Impersonating"}
            </button>
          </div>
        )}
        <Navbar />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <PageTransition className="space-y-6">{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
