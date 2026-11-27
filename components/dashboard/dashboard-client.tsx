"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Bookmark,
  Brain,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  Highlighter,
  Library,
  NotebookPen,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { cn, formatRelative, toFa } from "@/lib/utils";
import { useStudyPrefs } from "@/lib/use-study-prefs";
import type { DashboardData, DashboardNote } from "@/lib/dashboard";

const activityMeta: Record<
  DashboardData["recentActivity"][number]["type"],
  { icon: typeof BookOpen; color: string; label: string }
> = {
  quiz: { icon: Target, color: "text-violet-500", label: "آزمون" },
  highlight: { icon: Highlighter, color: "text-amber-500", label: "هایلایت" },
  note: { icon: NotebookPen, color: "text-sky-500", label: "یادداشت" },
  bookmark: { icon: Bookmark, color: "text-rose-500", label: "نشان" },
  study: { icon: Clock, color: "text-teal-500", label: "مطالعه" },
};

export function DashboardClient({ initialStats }: { initialStats: DashboardData }) {
  const prefs = useStudyPrefs();
  const [stats, setStats] = useState<DashboardData>(initialStats);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function refresh(showSpinner = false) {
      if (showSpinner) setLoading(true);
      try {
        const res = await fetch("/api/dashboard/stats", { cache: "no-store" });
        if (!res.ok) throw new Error("stats");
        const data = (await res.json()) as DashboardData;
        if (mounted) {
          setStats(data);
          setError("");
        }
      } catch {
        if (mounted) setError("به‌روزرسانی آمار انجام نشد؛ نمایش داده‌های قبلی.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void refresh();
    const id = setInterval(() => void refresh(false), 60_000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const overall = stats.overall;
  const lessonProgress = overall.totalLessons
    ? Math.round((overall.completedLessons / overall.totalLessons) * 100)
    : 0;
  const dailyGoal = Math.max(5, prefs.dailyGoalMinutes);
  const dailyPercent = Math.min(100, Math.round((overall.todayMinutes / dailyGoal) * 100));
  const sortedNotes = useMemo(
    () =>
      [...stats.notes].sort((a, b) => {
        if (a.doneLessons !== b.doneLessons) return a.doneLessons - b.doneLessons;
        return new Date(b.lastActivity ?? 0).getTime() - new Date(a.lastActivity ?? 0).getTime();
      }),
    [stats.notes],
  );

  return (
    <AppShell>
      <main className="mx-auto max-w-7xl px-3 pb-6 pt-5 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-teal-500/10 px-2.5 py-1 text-[11px] font-medium text-teal-600 dark:text-teal-400">
              <Sparkles className="h-3 w-3" />
              مرکز مطالعه شما
            </div>
            <h1 className="text-2xl font-black sm:text-3xl">داشبورد</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              پیشرفت، دقت و برنامهٔ مطالعهٔ جزوه‌ها
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                setLoading(true);
                fetch("/api/dashboard/stats", { cache: "no-store" })
                  .then((res) => {
                    if (!res.ok) throw new Error("stats");
                    return res.json() as Promise<DashboardData>;
                  })
                  .then((data) => {
                    setStats(data);
                    setError("");
                  })
                  .catch(() => setError("به‌روزرسانی آمار انجام نشد."))
                  .finally(() => setLoading(false));
              }}
            >
              <RefreshCw className={cn("ml-1.5 h-4 w-4", loading && "animate-spin")} />
              به‌روزرسانی
            </Button>
            <Button asChild className="rounded-xl">
              <Link href="/modules">
                <Library className="ml-1.5 h-4 w-4" />
                جزوه‌ها
              </Link>
            </Button>
          </div>
        </div>

        {error && (
          <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
            {error}
          </p>
        )}

        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <OverviewCard
            icon={BookOpen}
            label="پیشرفت درس‌ها"
            value={`${toFa(lessonProgress)}٪`}
            sub={`${toFa(overall.completedLessons)} از ${toFa(overall.totalLessons)} درس`}
            accent="from-teal-500/15 to-cyan-500/15 text-teal-500"
          />
          <OverviewCard
            icon={Flame}
            label="استریک مطالعه"
            value={`${toFa(overall.studyStreak)} روز`}
            sub={overall.todayMinutes > 0 ? "امروز فعال بودی" : "امروز هنوز شروع نکردی"}
            accent="from-amber-500/15 to-orange-500/15 text-amber-500"
          />
          <OverviewCard
            icon={Brain}
            label="فلش‌کارت سررسید"
            value={toFa(overall.dueCards)}
            sub={`${toFa(overall.totalFlashcards)} کارت در مجموع`}
            accent="from-violet-500/15 to-fuchsia-500/15 text-violet-500"
          />
          <OverviewCard
            icon={Target}
            label="دقت پاسخ‌ها"
            value={`${toFa(overall.overallAccuracy)}٪`}
            sub={`${toFa(overall.totalAttempts)} آزمون ثبت‌شده`}
            accent="from-sky-500/15 to-blue-500/15 text-sky-500"
          />
        </div>

        <div className="mb-5 grid gap-4 lg:grid-cols-3">
          <Card className="border-border/60 lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4 text-teal-500" />
                هدف امروز
              </CardTitle>
              <Link href="/modules" className="text-xs font-medium text-primary hover:underline">
                ادامه مطالعه
              </Link>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <p className="text-2xl font-black text-teal-600 dark:text-teal-400">
                    {toFa(overall.todayMinutes)} <span className="text-sm font-medium">دقیقه</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    هدف روزانه {toFa(dailyGoal)} دقیقه
                  </p>
                </div>
                <div className="flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
                  <Zap className="h-3 w-3 text-amber-500" />
                  {toFa(dailyPercent)}٪ هدف
                </div>
              </div>
              <Progress value={dailyPercent} className="h-2" />
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <MiniStat icon={NotebookPen} value={overall.totalNotesCreated} label="یادداشت" />
                <MiniStat icon={Highlighter} value={overall.totalAnnotations} label="هایلایت" />
                <MiniStat icon={Brain} value={overall.moduleQuizAccuracy} label="دقت آزمون" suffix="٪" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4 text-teal-500" />
                فعالیت ۱۳ هفته
              </CardTitle>
            </CardHeader>
            <CardContent>
              <StudyHeatmap data={stats.studyHeatmap} />
              <div className="mt-3 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>کمتر</span>
                <div className="flex items-center gap-1">
                  {[0, 1, 2, 3].map((level) => (
                    <span
                      key={level}
                      className={cn(
                        "h-2.5 w-2.5 rounded-sm",
                        ["bg-muted", "bg-teal-500/30", "bg-teal-500/60", "bg-teal-500"][level],
                      )}
                    />
                  ))}
                </div>
                <span>بیشتر</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="border-border/60 lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-teal-500" />
                جزوه‌ها
              </CardTitle>
              <Link href="/modules" className="text-xs font-medium text-primary hover:underline">
                همه
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {sortedNotes.length === 0 ? (
                <EmptyState />
              ) : (
                sortedNotes.map((note, index) => (
                  <NoteRow key={note.id} note={note} index={index} />
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-teal-500" />
                فعالیت اخیر
              </CardTitle>
            </CardHeader>
            <CardContent>
              {stats.recentActivity.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  هنوز فعالیتی ثبت نشده است.
                </p>
              ) : (
                <ol className="relative space-y-3 border-r border-border/70 pr-3">
                  {stats.recentActivity.slice(0, 8).map((item, index) => {
                    const meta = activityMeta[item.type];
                    const Icon = meta.icon;
                    return (
                      <li key={`${item.type}-${item.at}-${index}`} className="relative">
                        <span className="absolute -right-[19px] top-1 flex h-3 w-3 items-center justify-center rounded-full border-2 border-background bg-current">
                          <span className={cn("h-full w-full rounded-full", meta.color)} />
                        </span>
                        <div className="flex items-start gap-2">
                          <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", meta.color)} />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium">
                              {item.noteTitle || meta.label}
                            </p>
                            <p className="truncate text-[10px] text-muted-foreground">
                              {item.detail} • {formatRelative(item.at)}
                            </p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </AppShell>
  );
}

function OverviewCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: typeof BookOpen;
  label: string;
  value: string;
  sub?: string;
  accent: string;
}) {
  return (
    <Card className="border-border/60">
      <CardContent className="flex items-center gap-3 p-3 sm:p-5">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br sm:h-12 sm:w-12",
            accent,
          )}
        >
          <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[10px] text-muted-foreground sm:text-xs">{label}</p>
          <p className="truncate text-lg font-black leading-6 sm:text-2xl">{value}</p>
          {sub && (
            <p className="truncate text-[9px] text-muted-foreground sm:text-[10px]">{sub}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function MiniStat({
  icon: Icon,
  value,
  label,
  suffix,
}: {
  icon: typeof BookOpen;
  value: number;
  label: string;
  suffix?: string;
}) {
  return (
    <div className="rounded-xl bg-muted/50 px-2 py-2">
      <Icon className="mx-auto mb-1 h-3.5 w-3.5 text-teal-500" />
      <div className="font-bold">
        {toFa(value)}
        {suffix}
      </div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
    </div>
  );
}

function NoteRow({ note, index }: { note: DashboardNote; index: number }) {
  const isDone = note.lessonCount > 0 && note.doneLessons >= note.lessonCount;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.2) }}
    >
      <Link
        href={`/modules/${note.id}`}
        className="block rounded-xl border border-border/60 p-3 transition-colors hover:border-teal-500/40 hover:bg-muted/30"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
              {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
              {note.cardTitle}
            </p>
            <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
              {note.description}
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
              isDone
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-teal-500/10 text-teal-600 dark:text-teal-400",
            )}
          >
            {toFa(note.progress)}٪
          </span>
        </div>
        <div className="mt-2">
          <Progress value={note.progress} className="h-1.5" />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
          <span>
            {toFa(note.doneLessons)}/{toFa(note.lessonCount)} درس
          </span>
          <span>{toFa(note.questionCount)} سوال</span>
          <span>{toFa(note.flashcardCount)} فلش‌کارت</span>
          {note.dueCards > 0 && (
            <span className="text-amber-600 dark:text-amber-400">
              {toFa(note.dueCards)} سررسید
            </span>
          )}
          {note.lastActivity && <span>{formatRelative(note.lastActivity)}</span>}
          <ArrowLeft className="mr-auto h-3.5 w-3.5" />
        </div>
      </Link>
    </motion.div>
  );
}

function StudyHeatmap({ data }: { data: { date: string; minutes: number }[] }) {
  const max = Math.max(1, ...data.map((item) => item.minutes));
  const weeks: { date: string; minutes: number }[][] = [];
  for (let index = 0; index < data.length; index += 7) {
    weeks.push(data.slice(index, index + 7));
  }
  return (
    <div className="flex gap-1 overflow-x-auto pb-1" dir="ltr">
      {weeks.map((week, weekIndex) => (
        <div key={weekIndex} className="flex flex-col gap-1">
          {week.map((day) => {
            const level =
              day.minutes === 0
                ? 0
                : day.minutes >= max * 0.75
                  ? 3
                  : day.minutes >= max * 0.35
                    ? 2
                    : 1;
            return (
              <span
                key={day.date}
                title={`${day.date} — ${toFa(day.minutes)} دقیقه`}
                className={cn(
                  "h-3 w-3 rounded-[3px]",
                  ["bg-muted", "bg-teal-500/30", "bg-teal-500/60", "bg-teal-500"][level],
                )}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center py-8 text-center">
      <BookOpen className="mb-2 h-8 w-8 text-muted-foreground/40" />
      <p className="text-sm font-medium">هنوز جزوه‌ای برای مطالعه وارد نشده است.</p>
      <Link href="/modules" className="mt-2 text-xs text-primary hover:underline">
        رفتن به جزوه‌ها
      </Link>
    </div>
  );
}
