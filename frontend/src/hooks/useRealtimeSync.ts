import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSocket } from "@/lib/realtime";

export function useRealtimeSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    function handleDataChanged(payload: { resource: string; action: string; id?: string }) {
      console.log("[realtime] data:changed", payload);
      
      // Invalidate the query key corresponding to the modified resource
      queryClient.invalidateQueries({ queryKey: [payload.resource] });

      // If the resource is any of the entities, dashboard metrics should also be updated
      if (payload.resource !== "dashboard") {
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      }
    }

    // Connect socket if not already connected
    if (!socket.connected) {
      socket.connect();
    }

    socket.on("data:changed", handleDataChanged);

    return () => {
      socket.off("data:changed", handleDataChanged);
    };
  }, [queryClient]);
}
