import { getSession } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard";
import { dbUnavailable, err, isDbConnectionError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return err("دسترسی غیرمجاز", 401);

  try {
    const data = await getDashboardData(session.userId);
    return ok(data);
  } catch (error) {
    if (isDbConnectionError(error)) return dbUnavailable(error);
    throw error;
  }
}
