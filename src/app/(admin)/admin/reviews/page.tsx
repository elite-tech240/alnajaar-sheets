"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { BookmarkIcon, ChatBubbleLeftIcon, CheckIcon, ExclamationTriangleIcon, EyeSlashIcon, StarIcon, TrashIcon } from "@heroicons/react/24/outline";
import { BookmarkIcon as BookmarkSolid, StarIcon as StarSolid } from "@heroicons/react/24/solid";
import { browserClient, imageUrl } from "@/lib/supabase";
import type { Review } from "@/lib/types";
import { useAdmin } from "@/components/admin/AdminShell";
import { Badge, btn, Card, Chips, Confirm, Empty, Field, fmtDate, isMissingTable, Modal, PageHead, SetupNotice, Skeleton, useToast } from "@/components/admin/ui";

const MAX_PINS = 3;

export default function Reviews() {
  const { tr, lang, refreshCounts } = useAdmin();
  const toast = useToast();
  const [list, setList] = useState<Review[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<"pending" | "published" | "hidden" | "all">("pending");
  const [reply, setReply] = useState<Review | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Review | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await browserClient().from("reviews").select("*, products(name_ar,name_en,slug,images)").order("created_at", { ascending: false });
    setMissing(isMissingTable(error));
    setList((data ?? []) as Review[]);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  async function patch(r: Review, p: Partial<Review>, msg: string) {
    setList((l) => l?.map((x) => (x.id === r.id ? { ...x, ...p } : x)) ?? null);
    const { error } = await browserClient().from("reviews").update(p).eq("id", r.id);
    if (error) { toast(tr("مقدرناش نحفظ التغيير.", "Couldn't save the change."), "err"); void load(); return; }
    toast(msg);
    refreshCounts();
  }
  const pins = (list ?? []).filter((r) => r.pinned).length;
  function pin(r: Review) {
    if (!r.pinned && pins >= MAX_PINS) return toast(tr(`أقصى عدد للتثبيت ${MAX_PINS} تقييمات. محتاجين إلغاء تثبيت واحد الأول.`, `You can pin up to ${MAX_PINS}. Unpin one first.`), "err");
    void patch(r, { pinned: !r.pinned, ...(!r.pinned ? { status: "published" as const } : {}) }, r.pinned ? tr("اتشال التثبيت", "Unpinned") : tr("اتثبّت في الرئيسية", "Pinned to the home page"));
  }
  async function sendReply() {
    if (!reply) return;
    if (text.trim().length < 2) return setErr(tr("الرد مطلوب", "A reply is required"));
    setBusy(true);
    await patch(reply, { reply: text.trim() }, tr("الرد اتنشر مع التقييم", "Reply published with the review"));
    setBusy(false);
    setReply(null);
  }
  async function remove() {
    if (!del) return;
    setBusy(true);
    const { error } = await browserClient().from("reviews").delete().eq("id", del.id);
    setBusy(false);
    if (error) return toast(tr("مقدرناش نحذف التقييم.", "Couldn't delete the review."), "err");
    toast(tr("التقييم اتحذف", "Review deleted"));
    setDel(null);
    void load();
    refreshCounts();
  }

  const all = list ?? [];
  const visible = tab === "all" ? all : all.filter((r) => r.status === tab);
  const count = (s: Review["status"]) => all.filter((r) => r.status === s).length;
  const tone: Record<Review["status"], string> = { pending: "bg-[#FBEFD5] text-[#7A5300]", published: "bg-ok-bg text-ok", hidden: "bg-soft text-muted" };
  const label: Record<Review["status"], string> = { pending: tr("مستني مراجعة", "Pending"), published: tr("منشور", "Published"), hidden: tr("مخفي", "Hidden") };

  return (
    <>
      <PageHead title={tr("التقييمات", "Reviews")} sub={tr("التقييم الجديد مش بيظهر في المتجر غير بعد النشر.", "New reviews only appear in the store once published.")} />
      {missing && <SetupNotice tr={tr} />}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Chips label={tr("فلترة التقييمات", "Filter reviews")} value={tab} onChange={setTab} items={[{ key: "pending", label: label.pending, count: count("pending") }, { key: "published", label: label.published, count: count("published") }, { key: "hidden", label: label.hidden, count: count("hidden") }, { key: "all", label: tr("الكل", "All"), count: all.length }]} />
        <span className="flex items-center gap-1.5 text-sm text-muted"><BookmarkIcon className="size-4" />{tr(`${pins} / ${MAX_PINS} مثبّتين في الرئيسية`, `${pins} / ${MAX_PINS} pinned on home`)}</span>
      </div>
      {!list ? <Skeleton rows={4} /> : visible.length === 0 ? (
        <Card><Empty icon={<StarIcon className="size-7" />} title={tab === "pending" ? tr("مفيش تقييمات مستنية مراجعة", "No reviews waiting") : tr("مفيش تقييمات هنا", "No reviews here")} text={tab === "pending" ? tr("أي تقييم جديد هيظهر هنا الأول.", "New reviews show up here first.") : undefined} /></Card>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {visible.map((r) => {
            const img = imageUrl(r.products?.images?.[0]);
            return (
              <li key={r.id}>
                <Card className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <span className="flex items-center gap-3">
                      {img && <span className="relative size-11 flex-none overflow-hidden rounded-lg bg-soft"><Image src={img} alt="" fill sizes="44px" className="object-cover" /></span>}
                      <span className="flex flex-col"><b>{r.products ? (lang === "ar" ? r.products.name_ar : r.products.name_en) : tr("تقييم عام", "General review")}</b><span className="text-sm text-muted">{r.name}{r.city ? ` · ${r.city}` : ""} · {fmtDate(r.created_at, lang, false)}</span></span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="flex text-gold" aria-label={tr(`${r.rating} من 5`, `${r.rating} out of 5`)}>{Array.from({ length: 5 }, (_, i) => (i < r.rating ? <StarSolid key={i} className="size-4" /> : <StarIcon key={i} className="size-4 text-line-2" />))}</span>
                      <Badge className={tone[r.status]}>{label[r.status]}</Badge>
                      {r.pinned && <Badge className="bg-ink text-gold-light">{tr("مثبّت", "Pinned")}</Badge>}
                    </span>
                  </div>
                  <p className="m-0 text-[15px] leading-relaxed">{r.body}</p>
                  {r.rating <= 2 && r.status === "pending" && <p className="m-0 flex items-center gap-1.5 text-sm font-semibold text-[#8A6A22]"><ExclamationTriangleIcon className="size-4" />{tr("تقييم منخفض — الرد بسرعة بيفرق", "Low rating — a quick reply helps")}</p>}
                  {r.reply && <p className="m-0 rounded-xl bg-soft p-3 text-sm"><b>{tr("ردّ المتجر: ", "Store reply: ")}</b>{r.reply}</p>}
                  <div className="flex flex-wrap gap-2">
                    {r.status !== "published" && <button type="button" onClick={() => patch(r, { status: "published" }, tr("التقييم اتنشر", "Review published"))} className={btn.primary}><CheckIcon className="size-[18px]" />{tr("نشر", "Publish")}</button>}
                    {r.status !== "hidden" && <button type="button" onClick={() => patch(r, { status: "hidden", pinned: false }, tr("التقييم اتخفى", "Review hidden"))} className={btn.secondary}><EyeSlashIcon className="size-[18px]" />{tr("إخفاء", "Hide")}</button>}
                    <button type="button" onClick={() => pin(r)} aria-pressed={r.pinned} className={btn.secondary}>{r.pinned ? <BookmarkSolid className="size-[18px]" /> : <BookmarkIcon className="size-[18px]" />}{r.pinned ? tr("إلغاء التثبيت", "Unpin") : tr("تثبيت في الرئيسية", "Pin to home")}</button>
                    <button type="button" onClick={() => { setReply(r); setText(r.reply ?? ""); setErr(""); }} className={btn.secondary}><ChatBubbleLeftIcon className="size-[18px]" />{r.reply ? tr("تعديل الرد", "Edit reply") : tr("رد", "Reply")}</button>
                    <button type="button" onClick={() => setDel(r)} aria-label={tr("حذف التقييم", "Delete review")} className={`${btn.icon} ms-auto text-sale`}><TrashIcon className="size-5" /></button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={!!reply} onClose={() => setReply(null)} busy={busy} title={tr(`رد على ${reply?.name ?? ""}`, `Reply to ${reply?.name ?? ""}`)} intro={tr("الرد بيظهر تحت التقييم في المتجر.", "The reply shows under the review in the store.")} footer={<>
        <button type="button" onClick={() => setReply(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={sendReply} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : tr("نشر الرد", "Publish reply")}</button>
      </>}>
        {reply && <blockquote className="m-0 rounded-xl bg-soft p-3 text-sm text-body">{reply.body}</blockquote>}
        <Field label={tr("الرد", "Reply")} required error={err} htmlFor="rv-reply"><textarea id="rv-reply" rows={4} maxLength={600} value={text} onChange={(e) => { setText(e.target.value); setErr(""); }} aria-invalid={!!err} className="w-full rounded-xl border-[1.5px] border-line-2 px-3.5 py-2.5 text-[15px]" /></Field>
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} busy={busy} title={tr("حذف التقييم؟", "Delete review?")} text={tr("الحذف نهائي. لو الهدف إنه مايظهرش، الإخفاء كفاية.", "Deleting is permanent. To just keep it off the store, hide it.")} confirmLabel={tr("حذف نهائي", "Delete permanently")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={remove} />
    </>
  );
}
