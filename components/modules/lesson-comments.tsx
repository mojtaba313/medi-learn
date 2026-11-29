"use client";

import { useEffect, useState } from "react";
import {
  Loader2,
  MessageSquare,
  MessagesSquare,
  Pencil,
  Pin,
  PinOff,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatRelative, toFa } from "@/lib/utils";
import type { LessonCommentData } from "@/components/modules/types";

interface LessonCommentsProps {
  moduleId: string;
  lessonId: string;
  currentUserId: string;
  isAdmin: boolean;
}

function sortComments(list: LessonCommentData[]) {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.pinned && b.pinned) {
      return new Date(b.pinnedAt ?? 0).getTime() - new Date(a.pinnedAt ?? 0).getTime();
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("");

export function LessonComments({
  moduleId,
  lessonId,
  currentUserId,
  isAdmin,
}: LessonCommentsProps) {
  const [comments, setComments] = useState<LessonCommentData[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const endpoint = `/api/modules/${encodeURIComponent(moduleId)}/lessons/${encodeURIComponent(lessonId)}/comments`;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(endpoint);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { comments: LessonCommentData[] };
        if (cancelled) return;
        setComments(sortComments(data.comments ?? []));
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [endpoint, reloadKey]);

  const loading = status === "loading";
  const failed = status === "error";

  const submit = async () => {
    const body = draft.trim();
    if (!body || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { comment: LessonCommentData };
      setComments((current) => sortComments([...current, data.comment]));
      setDraft("");
    } catch {
      toast.error("ارسال دیدگاه ناموفق بود", {
        description: "اتصال را بررسی کنید و دوباره تلاش کنید.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const togglePin = async (comment: LessonCommentData) => {
    const nextPinned = !comment.pinned;
    setBusyId(comment.id);
    try {
      const res = await fetch(`${endpoint}/${encodeURIComponent(comment.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: nextPinned }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        comment: { id: string; pinned: boolean; pinnedAt: string | null };
      };
      setComments((current) =>
        sortComments(
          current.map((item) =>
            item.id === data.comment.id
              ? {
                  ...item,
                  pinned: data.comment.pinned,
                  pinnedAt: data.comment.pinnedAt,
                }
              : item,
          ),
        ),
      );
      toast.success(data.comment.pinned ? "دیدگاه سنجاق شد" : "سنجاق دیدگاه برداشته شد");
    } catch {
      toast.error("تغییر وضعیت سنجاق ناموفق بود");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (comment: LessonCommentData) => {
    if (!window.confirm("این دیدگاه حذف شود؟")) return;
    setBusyId(comment.id);
    try {
      const res = await fetch(`${endpoint}/${encodeURIComponent(comment.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setComments((current) => current.filter((item) => item.id !== comment.id));
    } catch {
      toast.error("حذف دیدگاه ناموفق بود");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-border/60 bg-card/70 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <MessagesSquare className="h-4 w-4 text-teal-500" />
          پرسش و گفتگوی درس
        </h3>
        <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
          {toFa(comments.length)} دیدگاه
        </span>
      </div>

      <div className="rounded-xl border border-input bg-background p-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder="سؤالی داری یا نکته‌ای برای بقیه داری؟ همین‌جا بنویس…"
          rows={3}
          maxLength={2000}
          className="w-full resize-y bg-transparent px-2 py-2 text-sm leading-7 outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
          <span className="text-[11px] text-muted-foreground">
            {toFa(draft.length)} از {toFa(2000)} نویسه • ارسال با Ctrl+Enter
          </span>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={!draft.trim() || submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            ارسال دیدگاه
          </button>
        </div>
      </div>

      {loading && (
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          در حال بارگذاری دیدگاه‌ها…
        </p>
      )}

      {!loading && failed && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          <span>دریافت دیدگاه‌ها ممکن نشد.</span>
          <button
            type="button"
            onClick={() => {
              setStatus("loading");
              setReloadKey((key) => key + 1);
            }}
            className="rounded-lg border border-border px-2 py-1 hover:bg-muted hover:text-foreground"
          >
            تلاش دوباره
          </button>
        </div>
      )}

      {!loading && !failed && comments.length === 0 && (
        <p className="mt-4 flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
          <MessageSquare className="h-3.5 w-3.5" />
          هنوز دیدگاهی برای این درس ثبت نشده است. اولین نفر باشید.
        </p>
      )}

      {!loading && comments.length > 0 && (
        <ul className="mt-4 space-y-2.5">
          {comments.map((comment) => {
            const canDelete = isAdmin || comment.author.id === currentUserId;
            const busy = busyId === comment.id;
            return (
              <li
                key={comment.id}
                className={cn(
                  "rounded-xl border px-3 py-2.5",
                  comment.pinned
                    ? "border-amber-400/40 bg-amber-500/5"
                    : "border-border/60 bg-background/60",
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn(
                      "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                      comment.author.role === "ADMIN"
                        ? "bg-teal-500/15 text-teal-700 dark:text-teal-300"
                        : comment.author.role === "EDITOR"
                          ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {initialsOf(comment.author.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold">{comment.author.name}</span>
                      {comment.author.role === "ADMIN" && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-teal-500/10 px-1.5 py-0.5 text-[10px] text-teal-700 dark:text-teal-300">
                          <ShieldCheck className="h-3 w-3" />
                          مدرس
                        </span>
                      )}
                      {comment.author.role === "EDITOR" && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-700 dark:text-violet-300">
                          <Pencil className="h-3 w-3" />
                          ویرایشگر
                        </span>
                      )}
                      {comment.pinned && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                          <Pin className="h-3 w-3" />
                          سنجاق‌شده
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        {formatRelative(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-7">
                      {comment.body}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void togglePin(comment)}
                        disabled={busy}
                        title={comment.pinned ? "برداشتن سنجاق" : "سنجاق کردن دیدگاه"}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-amber-600 disabled:opacity-40"
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : comment.pinned ? (
                          <PinOff className="h-3.5 w-3.5" />
                        ) : (
                          <Pin className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void remove(comment)}
                        disabled={busy}
                        title="حذف دیدگاه"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
