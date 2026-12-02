"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Live unread counter driven by `/api/stream/notifications` (Server-Sent Events).
 * Falls back gracefully: if the browser cannot open the stream the badge simply
 * keeps the server-rendered value.
 */
export function LiveNotificationBadge({
  initial,
  className,
}: {
  initial: number;
  className?: string;
}) {
  const [unread, setUnread] = useState(initial);

  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    const source = new EventSource("/api/stream/notifications");

    const handle = (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data) as { unread?: number };
        if (typeof payload.unread === "number") setUnread(payload.unread);
      } catch {
        /* ignore malformed frame */
      }
    };

    source.addEventListener("notifications", handle as EventListener);
    source.onmessage = handle;
    return () => source.close();
  }, []);

  if (unread <= 0) return null;

  return (
    <span className={cn(className)} aria-live="polite" title={`${unread} unread notifications`}>
      {unread > 9 ? "9+" : unread}
    </span>
  );
}
