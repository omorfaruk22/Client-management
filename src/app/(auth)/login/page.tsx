import { redirect } from "next/navigation";
import { LoginForm } from "@/components/AuthForms";
import { getCurrentUser } from "@/lib/auth";
import { ensureDemoData } from "@/lib/seed";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");
  await ensureDemoData();
  const store = await getStore();
  const dbWarning = store.driver === "sqlite" && Boolean(process.env.VERCEL);
  return <LoginForm dbWarning={dbWarning} />;
}
