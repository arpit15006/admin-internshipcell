"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { RealtimeProvider } from "@/providers/realtime";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // MongoDB is the single shared source of truth — always refetch the
            // latest DB state on navigation/refocus so the admin sees changes
            // made by the other portals in near-real-time.
            staleTime: 0,
            retry: 1,
            refetchOnWindowFocus: true,
            refetchOnMount: true,
            refetchOnReconnect: true,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <RealtimeProvider>
        <TooltipProvider delay={200}>{children}</TooltipProvider>
      </RealtimeProvider>
      <Toaster position="top-right" richColors closeButton />
    </QueryClientProvider>
  );
}
