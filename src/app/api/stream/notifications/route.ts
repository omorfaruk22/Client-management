import { getCurrentUser } from "@/lib/auth";
import { listNotifications } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live notification stream (Server-Sent Events).
 *
 * Vercel functions cannot hold a WebSocket open, but they can stream a response,
 * and `EventSource` reconnects by itself — so this is the honest "realtime"
 * transport for this deployment. Each connection polls the store every 5 s
 * **server-side** and only pushes when the unread count actually changes, and
 * closes itself just before the 300 s function limit so the client reconnects
 * cleanly instead of being killed mid-frame.
 */
const TICK_MS = 5_000;
const MAX_STREAM_MS = 240_000;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
  let closed = false;
  let interval: ReturnType<typeof setInterval> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const finish = () => {
        if (closed) return;
        closed = true;
        if (interval) clearInterval(interval);
        if (timeout) clearTimeout(timeout);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      let lastUnread = -1;
      let lastLatest: string | null = null;

      const tick = async () => {
        if (closed) return;
        try {
          const rows = await listNotifications(user.id, { limit: 60 });
          const unread = rows.filter((row) => !row.readAt).length;
          const latest = rows[0];
          if (unread !== lastUnread || (latest?.id ?? null) !== lastLatest) {
            lastUnread = unread;
            lastLatest = latest?.id ?? null;
            write(
              `event: notifications\ndata: ${JSON.stringify({
                unread,
                latestAt: latest?.createdAt ?? null,
                latestTitle: latest?.title ?? null,
                latestKind: latest?.kind ?? null,
              })}\n\n`,
            );
          } else {
            // Comment frames keep proxies from closing an idle stream.
            write(": keep-alive\n\n");
          }
        } catch {
          // Store hiccup: stay connected and retry on the next tick.
        }
      };

      write("retry: 5000\n\n");
      await tick();
      interval = setInterval(tick, TICK_MS);
      timeout = setTimeout(finish, MAX_STREAM_MS);
      request.signal.addEventListener("abort", finish);
    },
    cancel() {
      closed = true;
      if (interval) clearInterval(interval);
      if (timeout) clearTimeout(timeout);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
