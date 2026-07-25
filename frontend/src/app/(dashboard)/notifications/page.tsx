"use client";

import Link from "next/link";
import { BellOff, CheckCheck } from "lucide-react";
import { adminNotifHref } from "@/lib/notif-link";
import type { Notification } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useNotifications, useMarkNotificationRead, useMarkAllNotificationsRead,
} from "@/lib/queries/monitoring";
import { fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

function NotificationRow({ n, onRead }: { n: Notification; onRead: (id: string) => void }) {
  const handleClick = () => {
    if (!n.read) onRead(n.id);
  };

  const body = (
    <div
      className={cn(
        "flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40",
        !n.read && "bg-indigo-50/40",
      )}
    >
      <span className="mt-1.5 flex h-2 w-2 shrink-0 items-center justify-center">
        {!n.read ? <span className="h-2 w-2 rounded-full bg-indigo-500" aria-label="Unread" /> : null}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <p className="font-medium text-foreground">{n.title}</p>
          <Badge variant="secondary" className="capitalize">{n.type}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{n.message}</p>
        <p className="text-xs text-muted-foreground">{fmtRelative(n.createdAt)}</p>
      </div>
    </div>
  );

  const href = adminNotifHref(n.link);
  if (href) {
    return (
      <Link href={href} onClick={handleClick} className="block cursor-pointer">
        {body}
      </Link>
    );
  }
  return (
    <div onClick={handleClick} className={cn(!n.read && "cursor-pointer")}>
      {body}
    </div>
  );
}

export default function NotificationsPage() {
  const { data, isLoading } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const items = data?.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  return (
    <>
      <PageHeader
        title="Notifications"
        description="System-wide activity feed."
        actions={
          <Button
            variant="outline"
            className="cursor-pointer"
            disabled={unreadCount === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        }
      />

      <Card className="overflow-hidden p-0">
        {isLoading ? (
          <div className="divide-y">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="px-4 py-3.5"><Skeleton className="h-12 w-full" /></div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={BellOff} title="No notifications" description="You're all caught up." />
        ) : (
          <div className="divide-y">
            {items.map((n) => (
              <NotificationRow key={n.id} n={n} onRead={(id) => markRead.mutate(id)} />
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
