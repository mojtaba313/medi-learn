import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function seedAdmin() {
  const username = (process.env.ADMIN_USERNAME ?? "admin").toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "admin1234";
  const name = process.env.ADMIN_NAME ?? "مدیر";

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { username },
    create: { username, name, passwordHash, role: "ADMIN" },
    update: { passwordHash },
  });
  console.log(`✅ حساب مدیر ایجاد شد: ${username} (رمز: ${password})`);
  return user;
}

async function main() {
  await seedAdmin();
}

main()
  .catch((error) => {
    console.error("❌ خطا در اجرای seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
