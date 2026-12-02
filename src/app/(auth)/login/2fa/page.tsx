import { redirect } from "next/navigation";
import { TwoFactorForm } from "@/components/TwoFactorForm";
import { getCurrentUser, getPendingTwoFactorUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function TwoFactorPage() {
  const user = await getPendingTwoFactorUser();
  if (!user) {
    const session = await getCurrentUser();
    if (session) redirect("/");
    redirect("/login?expired=1");
  }
  return <TwoFactorForm email={user.email} />;
}
