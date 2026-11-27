# مدی‌لرن (MediLearn)

پلتفرم یادگیری تعاملی برای دانشجویان پزشکی — ساخته‌شده با Next.js 16 (App Router)، RTL فارسی.

## معماری داده

- **داده‌های برنامه در PostgreSQL** ذخیره می‌شوند: کاربران، جزوه‌ها، بلوک‌ها، پیشرفت، یادداشت‌ها، هایلایت‌ها، بوکمارک‌ها، سوالات، فلش‌کارت‌ها و تلاش‌های آزمون.
- **فایل‌ها و تصاویر در GitHub** ذخیره می‌شوند (Contents API) و هیچ فایلی روی فایل‌سیستم پروژه نوشته نمی‌شود.
- هر تصویر با کلید `notes/{noteId}/assets/{assetId}-{fileName}` زیر مسیر `GITHUB_BUCKET_DIR` در مخزن GitHub قرار می‌گیرد.

## ویژگی‌ها

- نقش‌ها: **ادمین** و **دانشجو**
- جزوه‌های ساختاریافته با درس‌های مجازی بر اساس تیترهای سطح ۲
- هایلایت متن، یادداشت درس، بوکمارک و ردیابی پیشرفت به‌صورت جداگانه برای هر درس
- حاشیه‌نویسی روی تصاویر: قلم، هایلایت، پاک‌کن، انتخاب، رنگ، اندازه، undo/redo، تمام‌صفحه و دانلود
- داشبورد پیشرفت، نقشه فعالیت، مرور فلش‌کارت و تحلیل آزمون
- جستجوی سراسری در جزوه‌ها، هایلایت‌ها، یادداشت‌ها و سوالات
- پنل ادمین: آپلود ZIP/JSON، ویرایش جزوه، مدیریت دارایی‌ها و حذف جزوه
- رابط واکنش‌گرا و بهینه‌شده برای موبایل

## پشته تکنولوژی

- Next.js 16 (App Router, TypeScript strict, Tailwind CSS v4)
- Prisma 6 + PostgreSQL (Neon)
- GitHub Contents API برای ذخیره فایل‌ها و تصاویر
- JWT (jose) + bcryptjs — سشن httpOnly cookie
- Radix UI، Framer Motion، Zustand، React Hook Form + Zod، Sonner

> ساخت production با `next build --webpack` انجام می‌شود.

## راه‌اندازی محلی

پیش‌نیاز: Node.js 20+ و pnpm.

```bash
pnpm install
pnpm approve-builds
cp .env.example .env
```

مقادیر `.env`:

- `DATABASE_URL` — آدرس PostgreSQL (Neon)
- `AUTH_SECRET` — رشته تصادفی برای امضای JWT
- `NEXT_PUBLIC_APP_URL` — آدرس برنامه
- `GITHUB_TOKEN` — توکن GitHub با دسترسی **Contents: Read and write**
- `GITHUB_OWNER` — نام کاربری یا سازمان مالک مخزن
- `GITHUB_REPO` — نام مخزن ذخیره فایل‌ها
- `GITHUB_BRANCH` — شاخهٔ مخزن (پیش‌فرض `main`)
- `GITHUB_BUCKET_DIR` — پوشهٔ ریشهٔ فایل‌ها داخل مخزن (پیش‌فرض `med-learn`)
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_NAME` — فقط برای seed

مخزن GitHub باید از قبل وجود داشته باشد و توکن اجازهٔ نوشتن در آن را داشته باشد. اگر دارایی‌های قبلی در مخزن نیستند، پس از تنظیم توکن `pnpm assets:sync` را اجرا کنید.

```bash
pnpm db:push      # اعمال schema روی PostgreSQL
pnpm db:seed      # ساخت حساب ادمین (اختیاری)
pnpm dev
```

## واردکردن محتوا

راهنمای کامل ساخت جزوه و ساختار ZIP برای تولید با AI:
[`docs/content-format.md`](docs/content-format.md)

پنل ادمین از این فرمت‌ها پشتیبانی می‌کند:

- `note.json` به‌همراه دارایی‌ها
- `module.json` + فایل‌های `lessons/*.json` + پوشهٔ `assets`
- فایل ZIP شامل یکی از ساختارهای بالا

دادهٔ runtime از PostgreSQL و فایل‌ها از GitHub خوانده می‌شوند؛ هیچ محتوای نمونه‌ای داخل پروژه نگهداری نمی‌شود.

## اسکریپت‌ها

| دستور | توضیح |
|---|---|
| `pnpm dev` | سرور توسعه |
| `pnpm build` | `prisma db push` سپس ساخت production |
| `pnpm start` | اجرای production |
| `pnpm lint` | ESLint |
| `pnpm db:generate` / `db:push` / `db:migrate` / `db:seed` / `db:studio` | ابزارهای Prisma |
| `pnpm assets:sync` | همگام‌سازی دارایی‌های موجود دیتابیس با مخزن GitHub (`-- --dry-run` برای بررسی) |

## دیپلوی

متغیرهای محیطی PostgreSQL و GitHub را در سرویس میزبان تنظیم کنید. هنگام دیپلوی، schema با `prisma db push` اعمال می‌شود. توکن GitHub باید دسترسی خواندن و نوشتن فایل‌ها را داشته باشد؛ در غیر این صورت آپلود دارایی با خطای واضح متوقف می‌شود و هیچ فایلی به‌صورت محلی ذخیره نخواهد شد.

## ساختار

- `prisma/schema.prisma` — مدل‌های PostgreSQL
- `lib/s3.ts` — ذخیره‌سازی GitHub (بدون fallback محلی)
- `lib/module-import.ts` — واردکردن جزوه و دارایی‌ها
- `lib/dashboard.ts` — تجمیع داده‌های داشبورد
- `app/` — صفحات و API routes
- `components/modules/` — مطالعه، آزمون، فلش‌کارت و حاشیه‌نویسی
- `components/admin/` — پنل مدیریت
