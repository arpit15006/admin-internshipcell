"use client";

import { useState } from "react";
import Link from "next/link";
import { BellOff, CheckCheck, History, Inbox } from "lucide-react";
import { adminNotifHref } from "@/lib/notif-link";
import type { Notification } from "@admin/shared";
import { PageHeader } from "@/components/page-header";
import { PaginationBar } from "@/components/pagination-bar";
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
  // The feed is an inbox: marking everything read empties it. The read history
  // stays reachable behind the toggle, and administrative actions are recorded
  // permanently in the Audit Log either way.
  const [showRead, setShowRead] = useState(false);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useNotifications(!showRead, page);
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
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="cursor-pointer"
              onClick={() => { setShowRead((v) => !v); setPage(1); }}
            >
              {showRead ? <><Inbox className="h-4 w-4" /> Unread only</> : <><History className="h-4 w-4" /> Show read</>}
            </Button>
            <Button
              variant="outline"
              className="cursor-pointer"
              disabled={unreadCount === 0 || markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              <CheckCheck className="h-4 w-4" /> Mark all read
            </Button>
          </div>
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
          <EmptyState
            icon={BellOff}
            title={showRead ? "No notifications" : "Nothing unread"}
            description={
              showRead
                ? "Activity across the system will appear here."
                : "You're all caught up. Use \u201cShow read\u201d to look back over earlier activity."
            }
          />
        ) : (
          <div className="divide-y">
            {items.map((n) => (
              <NotificationRow key={n.id} n={n} onRead={(id) => markRead.mutate(id)} />
            ))}
          </div>
        )}
      </Card>

      {data && data.totalPages > 1 ? (
        <PaginationBar
          page={data.page}
          totalPages={data.totalPages}
          total={data.total}
          onPageChange={setPage}
        />
      ) : null}
    </>
  );
}
