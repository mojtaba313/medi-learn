import { requireAuth } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata = { title: "داشبورد" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireAuth();
  const data = await getDashboardData(user.id);
  return <DashboardClient initialStats={data} />;
}
