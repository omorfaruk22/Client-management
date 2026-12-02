import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/lib/auth";
import { unreadNotificationCount } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const unread = await unreadNotificationCount(user.id);
  return (
    <AppShell user={user} notificationCount={unread}>
      {children}
    </AppShell>
  );
}
