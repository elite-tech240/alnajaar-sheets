"use client";

import { useCallback, useEffect, useState } from "react";
import { BookmarkIcon, ChatBubbleLeftIcon, CheckIcon, ExclamationTriangleIcon, EyeSlashIcon, PencilSquareIcon, PlusIcon, StarIcon, TrashIcon } from "@heroicons/react/24/outline";
import { BookmarkIcon as BookmarkSolid, StarIcon as StarSolid } from "@heroicons/react/24/solid";
import { browserClient, imageUrl } from "@/lib/supabase";
import type { Product, Review } from "@/lib/types";
import { useAdmin } from "@/components/admin/AdminShell";
import { ReviewCard, SOURCE_LABEL, type ReviewSource } from "@/components/ReviewCard";
import { btn, Card, Chips, Confirm, Empty, Field, fmtDate, inputCls, isMissingTable, Modal, PageHead, Pager, rowProps, Select, SetupNotice, Skeleton, Switch, TextInput, usePaged, useToast } from "@/components/admin/ui";

const MAX_PINS = 3;
const SOURCES: ReviewSource[] = ["facebook", "instagram", "tiktok", "whatsapp", "site"];
const SOURCE_TONE: Record<ReviewSource, string> = {
  site: "border-ink bg-ink text-white",
  facebook: "border-[#1877F2] bg-[#1877F2] text-white",
  instagram: "border-transparent bg-[linear-gradient(135deg,#FA7E1E,#D62976,#962FBF)] text-white",
  tiktok: "border-[#121212] bg-[#121212] text-white",
  whatsapp: "border-[#075E54] bg-[#075E54] text-white",
};
type Draft = { id?: string; source: ReviewSource; name: string; handle: string; city: string; rating: number; body: string; product_id: string; date: string; status: Review["status"]; pinned: boolean; reply: string; source_url: string };

export default function Reviews() {
  const { tr, lang, refreshCounts } = useAdmin();
  const toast = useToast();
  const [list, setList] = useState<Review[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<"pending" | "published" | "hidden" | "all">("pending");
  const [src, setSrc] = useState<ReviewSource | "all">("all");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<Review | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Review | null>(null);

  const load = useCallback(async () => {
    const sb = browserClient();
    const [r, p] = await Promise.all([sb.from("reviews").select("*, products(name_ar,name_en,slug,images)").order("created_at", { ascending: false }), sb.from("products").select("id,name_ar,name_en,images").order("name_ar")]);
    setMissing(isMissingTable(r.error));
    setList((r.data ?? []) as Review[]);
    setProducts((p.data ?? []) as Product[]);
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

  function open(r?: Review, source: ReviewSource = "facebook") {
    setErrs({});
    setDraft(r
      ? { id: r.id, source: r.source ?? "site", name: r.name, handle: r.handle ?? "", city: r.city ?? "", rating: r.rating, body: r.body, product_id: r.product_id ?? "", date: r.created_at.slice(0, 10), status: r.status, pinned: r.pinned, reply: r.reply ?? "", source_url: r.source_url ?? "" }
      : { source, name: "", handle: "", city: "", rating: 5, body: "", product_id: "", date: new Date().toISOString().slice(0, 10), status: "published", pinned: false, reply: "", source_url: "" });
  }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setDraft((d) => (d ? { ...d, [k]: v } : d)); if (errs[k as string]) setErrs((e) => ({ ...e, [k]: "" })); };

  async function save() {
    if (!draft) return;
    const e: Record<string, string> = {};
    if (draft.name.trim().length < 2) e.name = tr("اسم العميل مطلوب", "Customer name is required");
    if ((draft.source === "instagram" || draft.source === "tiktok") && !/^@?[A-Za-z0-9._]{2,30}$/.test(draft.handle.trim())) e.handle = tr("اسم الحساب مطلوب، زي @nour.home", "The account name is required, like @nour.home");
    if (draft.body.trim().length < 5) e.body = tr("نص التقييم مطلوب (5 حروف على الأقل)", "Review text is required (at least 5 characters)");
    if (draft.source_url && !/^https?:\/\//.test(draft.source_url)) e.source_url = tr("الرابط لازم يبدأ بـ https://", "The link must start with https://");
    if (draft.pinned && !list?.find((x) => x.id === draft.id)?.pinned && pins >= MAX_PINS) e.pinned = tr(`أقصى عدد للتثبيت ${MAX_PINS}`, `Up to ${MAX_PINS} pinned`);
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const row = {
      ...(draft.id ? { id: draft.id } : {}),
      source: draft.source, name: draft.name.trim(), handle: draft.handle.trim().replace(/^@/, "") || null, city: draft.city.trim() || null, rating: draft.rating, body: draft.body.trim(),
      product_id: draft.product_id || null, created_at: new Date(`${draft.date}T12:00:00`).toISOString(), status: draft.status, pinned: draft.status === "published" && draft.pinned,
      reply: draft.reply.trim() || null, source_url: draft.source_url.trim() || null,
    };
    const { error } = await browserClient().from("reviews").upsert(row);
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("التقييمات محتاجة تحديث قاعدة البيانات الأول.", "Reviews need the database update first.") : tr("مقدرناش نحفظ التقييم.", "Couldn't save the review."), "err");
    toast(draft.id ? tr("التقييم اتحفظ", "Review saved") : tr("التقييم اتضاف", "Review added"));
    setDraft(null);
    void load();
    refreshCounts();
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
  const bySrc = src === "all" ? all : all.filter((r) => (r.source ?? "site") === src);
  const visible = tab === "all" ? bySrc : bySrc.filter((r) => r.status === tab);
  const paged = usePaged(visible, `${tab}|${src}`);
  const count = (s: Review["status"]) => bySrc.filter((r) => r.status === s).length;
  const tone: Record<Review["status"], string> = { pending: "bg-[#FBEFD5] text-[#7A5300]", published: "bg-ok-bg text-ok", hidden: "bg-soft text-muted" };
  const label: Record<Review["status"], string> = { pending: tr("مستني مراجعة", "Pending"), published: tr("منشور", "Published"), hidden: tr("مخفي", "Hidden") };
  const productOf = (id: string | null | undefined) => { const p = products.find((x) => x.id === id); return p ? { name: lang === "ar" ? p.name_ar : p.name_en, img: imageUrl(p.images?.[0]) } : null; };
  const d = draft;

  return (
    <>
      <PageHead title={tr("التقييمات", "Reviews")} sub={tr("تقييمات الموقع بتستنى المراجعة. تقييمات فيسبوك وإنستجرام وتيك توك وواتساب بتتضاف من هنا وبتظهر بشكل المنصة بتاعتها.", "Site reviews wait for approval. Facebook, Instagram, TikTok and WhatsApp reviews are added here and shown in their platform's style.")} actions={<button type="button" onClick={() => open()} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("إضافة تقييم", "Add review")}</button>} />
      {missing && <SetupNotice tr={tr} />}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Chips label={tr("حالة التقييم", "Review status")} value={tab} onChange={setTab} items={[{ key: "pending", label: label.pending, count: count("pending") }, { key: "published", label: label.published, count: count("published") }, { key: "hidden", label: label.hidden, count: count("hidden") }, { key: "all", label: tr("الكل", "All"), count: bySrc.length }]} />
        <span className="flex items-center gap-1.5 text-sm text-muted"><BookmarkIcon className="size-4" />{tr(`${pins} / ${MAX_PINS} مثبّتين في الرئيسية`, `${pins} / ${MAX_PINS} pinned on home`)}</span>
      </div>
      <div className="mb-5"><Chips label={tr("المنصة", "Platform")} value={src} onChange={setSrc} items={[{ key: "all" as const, label: tr("كل المنصات", "All platforms") }, ...SOURCES.map((s) => ({ key: s, label: lang === "ar" ? SOURCE_LABEL[s][0] : SOURCE_LABEL[s][1], count: all.filter((r) => (r.source ?? "site") === s).length }))]} /></div>

      {!list ? <Skeleton rows={4} /> : visible.length === 0 ? (
        <Card><Empty icon={<StarIcon className="size-7" />} title={tab === "pending" ? tr("مفيش تقييمات مستنية مراجعة", "No reviews waiting") : tr("مفيش تقييمات هنا", "No reviews here")} action={<button type="button" onClick={() => open(undefined, src === "all" ? "facebook" : src)} className={btn.secondary}><PlusIcon className="size-[18px]" />{tr("إضافة تقييم", "Add review")}</button>} /></Card>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 lg:grid-cols-2 2xl:grid-cols-3">
          {paged.slice.map((r) => (
            <li key={r.id} {...rowProps(() => open(r), tr(`تعديل تقييم ${r.name}`, `Edit ${r.name}'s review`), "flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-3 hover:!bg-white hover:border-line-2")}>
              <div className="flex flex-wrap items-center gap-2 px-1 text-xs">
                <span className={`rounded-full px-2.5 py-1 font-semibold ${tone[r.status]}`}>{label[r.status]}</span>
                {r.pinned && <span className="rounded-full bg-ink px-2.5 py-1 font-semibold text-gold-light">{tr("مثبّت", "Pinned")}</span>}
                <span className="text-muted">{fmtDate(r.created_at, lang, false)}</span>
                {r.source_url && <a href={r.source_url} target="_blank" rel="noreferrer" className="ms-auto font-semibold text-gold-text underline underline-offset-2">{tr("المصدر ↗", "Source ↗")}</a>}
              </div>
              <ReviewCard lang={lang} r={{ ...r, product: r.products ? { name: lang === "ar" ? r.products.name_ar : r.products.name_en, img: imageUrl(r.products.images?.[0]) } : null }} className="flex-1" />
              {r.rating <= 2 && r.status === "pending" && <p className="m-0 flex items-center gap-1.5 px-1 text-sm font-semibold text-[#8A6A22]"><ExclamationTriangleIcon className="size-4" />{tr("تقييم منخفض — الرد بسرعة بيفرق", "Low rating — a quick reply helps")}</p>}
              <div className="flex flex-wrap items-center gap-1.5">
                {r.status !== "published" && <button type="button" onClick={() => patch(r, { status: "published" }, tr("التقييم اتنشر", "Review published"))} className={btn.primary}><CheckIcon className="size-[18px]" />{tr("نشر", "Publish")}</button>}
                {r.status !== "hidden" && <button type="button" onClick={() => patch(r, { status: "hidden", pinned: false }, tr("التقييم اتخفى", "Review hidden"))} className={btn.ghost}><EyeSlashIcon className="size-[18px]" />{tr("إخفاء", "Hide")}</button>}
                <button type="button" onClick={() => pin(r)} aria-pressed={r.pinned} className={btn.ghost}>{r.pinned ? <BookmarkSolid className="size-[18px]" /> : <BookmarkIcon className="size-[18px]" />}{r.pinned ? tr("إلغاء التثبيت", "Unpin") : tr("تثبيت", "Pin")}</button>
                <button type="button" onClick={() => { setReply(r); setText(r.reply ?? ""); setErr(""); }} className={btn.ghost}><ChatBubbleLeftIcon className="size-[18px]" />{r.reply ? tr("تعديل الرد", "Edit reply") : tr("رد", "Reply")}</button>
                <span className="ms-auto flex">
                  <button type="button" onClick={() => open(r)} aria-label={tr(`تعديل تقييم ${r.name}`, `Edit ${r.name}'s review`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                  <button type="button" onClick={() => setDel(r)} aria-label={tr(`حذف تقييم ${r.name}`, `Delete ${r.name}'s review`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {list && <div className="mt-4 overflow-hidden rounded-2xl bg-white empty:hidden"><Pager {...paged} onPage={paged.setPage} tr={tr} /></div>}

      <Modal open={!!d} onClose={() => setDraft(null)} busy={busy} width={900} title={d?.id ? tr("تعديل تقييم", "Edit review") : tr("إضافة تقييم", "Add review")} footer={<>
        <button type="button" onClick={() => setDraft(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={save} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : d?.id ? tr("حفظ التعديل", "Save changes") : tr("إضافة التقييم", "Add review")}</button>
      </>}>
        {d && (
          <>
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 text-sm font-semibold">{tr("التقييم جاي منين؟", "Where is the review from?")}</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup">
                {SOURCES.map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={d.source === s} onClick={() => set("source", s)} className={`min-h-11 rounded-full border-[1.5px] px-4 text-sm font-semibold transition-colors ${d.source === s ? SOURCE_TONE[s] : "border-line bg-white text-text hover:border-line-2"}`}>
                    {lang === "ar" ? SOURCE_LABEL[s][0] : SOURCE_LABEL[s][1]}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field label={d.source === "whatsapp" ? tr("اسم العميل زي ما هو في الشات", "Customer name as in the chat") : tr("اسم العميل", "Customer name")} required error={errs.name} htmlFor="rv-name"><TextInput id="rv-name" value={d.name} onChange={(v) => set("name", v)} error={errs.name} /></Field>
                {(d.source === "instagram" || d.source === "tiktok") ? (
                  <Field label={tr("اسم الحساب", "Account name")} required error={errs.handle} htmlFor="rv-handle"><TextInput id="rv-handle" value={d.handle} onChange={(v) => set("handle", v)} error={errs.handle} placeholder="@nour.home" ltr /></Field>
                ) : (
                  <Field label={tr("المدينة (اختياري)", "City (optional)")} htmlFor="rv-city"><TextInput id="rv-city" value={d.city} onChange={(v) => set("city", v)} /></Field>
                )}
                <fieldset className="m-0 border-0 p-0 sm:col-span-2">
                  <legend className="mb-1.5 text-sm font-semibold">{tr("التقييم", "Rating")}</legend>
                  <div className="flex">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={d.rating === n} aria-label={tr(`${n} من 5`, `${n} out of 5`)} onClick={() => set("rating", n)} className="flex size-11 items-center justify-center"><StarSolid className={`size-7 ${n <= d.rating ? "text-gold" : "text-line-2"}`} /></button>)}</div>
                </fieldset>
                <Field label={d.source === "whatsapp" ? tr("نص الرسالة", "Message text") : d.source === "site" ? tr("نص التقييم", "Review text") : tr("نص التعليق", "Comment text")} required error={errs.body} span htmlFor="rv-body"><textarea id="rv-body" rows={4} maxLength={1000} value={d.body} onChange={(e) => set("body", e.target.value)} aria-invalid={!!errs.body} className={`${inputCls} h-auto py-2.5`} /></Field>
                <Field label={tr("المنتج (اختياري)", "Product (optional)")} htmlFor="rv-prod"><Select id="rv-prod" value={d.product_id} onChange={(v) => set("product_id", v)} searchPlaceholder={tr("بحث عن منتج…", "Search products…")} empty={tr("مفيش نتايج", "No results")} options={[{ value: "", label: tr("تقييم عام", "General review") }, ...products.map((p) => ({ value: p.id, label: lang === "ar" ? p.name_ar : p.name_en }))]} /></Field>
                <Field label={tr("التاريخ", "Date")} htmlFor="rv-date"><TextInput id="rv-date" type="date" value={d.date} onChange={(v) => set("date", v)} ltr /></Field>
                {d.source !== "site" && d.source !== "whatsapp" && <Field label={tr("رابط البوست أو الفيديو (اختياري)", "Post or video link (optional)")} error={errs.source_url} span htmlFor="rv-url"><TextInput id="rv-url" value={d.source_url} onChange={(v) => set("source_url", v)} error={errs.source_url} placeholder="https://" ltr /></Field>}
                <Field label={d.source === "whatsapp" ? tr("ردّكم في الشات (اختياري)", "Your reply in the chat (optional)") : tr("ردّ المتجر (اختياري)", "Store reply (optional)")} span htmlFor="rv-reply"><TextInput id="rv-reply" value={d.reply} onChange={(v) => set("reply", v)} /></Field>
                <div className="flex flex-col gap-1 rounded-xl bg-soft p-2 sm:col-span-2">
                  <div className="flex min-h-11 items-center justify-between px-2"><span className="text-[15px] font-semibold">{tr("منشور في المتجر", "Published in the store")}</span><Switch on={d.status === "published"} onChange={(on) => set("status", on ? "published" : "hidden")} label={tr("منشور في المتجر", "Published in the store")} /></div>
                  <div className="flex min-h-11 items-center justify-between px-2"><span className="flex flex-col"><span className="text-[15px] font-semibold">{tr("تثبيت في الرئيسية", "Pin to the home page")}</span>{errs.pinned && <span className="text-xs font-semibold text-sale">{errs.pinned}</span>}</span><Switch on={d.pinned} disabled={d.status !== "published"} onChange={(v) => set("pinned", v)} label={tr("تثبيت في الرئيسية", "Pin to the home page")} /></div>
                </div>
              </div>
              <div className="flex flex-col gap-2 md:sticky md:top-0">
                <span className="text-sm font-semibold text-muted">{tr("هيظهر كده في المتجر", "How it will look in the store")}</span>
                <ReviewCard lang={lang} r={{ name: d.name || tr("اسم العميل", "Customer name"), handle: d.handle || (d.source === "instagram" || d.source === "tiktok" ? "username" : null), city: d.city || null, rating: d.rating, body: d.body || tr("نص التقييم هيظهر هنا…", "The review text appears here…"), source: d.source, created_at: new Date(`${d.date}T12:00:00`).toISOString(), reply: d.reply || null, product: productOf(d.product_id) }} />
              </div>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!reply} onClose={() => setReply(null)} busy={busy} title={tr(`رد على ${reply?.name ?? ""}`, `Reply to ${reply?.name ?? ""}`)} intro={tr("الرد بيظهر مع التقييم في المتجر.", "The reply shows with the review in the store.")} footer={<>
        <button type="button" onClick={() => setReply(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={sendReply} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : tr("نشر الرد", "Publish reply")}</button>
      </>}>
        {reply && <blockquote className="m-0 rounded-xl bg-soft p-3 text-sm text-body">{reply.body}</blockquote>}
        <Field label={tr("الرد", "Reply")} required error={err} htmlFor="rv-r"><textarea id="rv-r" rows={4} maxLength={600} value={text} onChange={(e) => { setText(e.target.value); setErr(""); }} aria-invalid={!!err} className={`${inputCls} h-auto py-2.5`} /></Field>
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} busy={busy} title={tr("حذف التقييم؟", "Delete review?")} text={tr("الحذف نهائي. لو الهدف إنه مايظهرش، الإخفاء كفاية.", "Deleting is permanent. To just keep it off the store, hide it.")} confirmLabel={tr("حذف نهائي", "Delete permanently")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={remove} />
    </>
  );
}
