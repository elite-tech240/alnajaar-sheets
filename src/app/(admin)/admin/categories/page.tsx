"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, PencilSquareIcon, PhotoIcon, PlusIcon, TagIcon, TrashIcon } from "@heroicons/react/24/outline";
import { browserClient, imageUrl } from "@/lib/supabase";
import type { Category } from "@/lib/types";
import { useAdmin } from "@/components/admin/AdminShell";
import { btn, Card, Empty, Field, inputCls, Modal, PageHead, Skeleton, Switch, TextInput, useToast } from "@/components/admin/ui";

type Draft = { id?: string; name_ar: string; name_en: string; slug: string; parent_id: string; image_url: string; is_active: boolean };

export default function Categories() {
  const { tr, lang } = useAdmin();
  const toast = useToast();
  const [cats, setCats] = useState<Category[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Category | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const sb = browserClient();
    const [c, p] = await Promise.all([sb.from("categories").select("*").order("sort"), sb.from("products").select("id,category_id")]);
    if (c.error) toast(tr("مقدرناش نحمّل الأقسام.", "Couldn't load categories."), "err");
    setCats((c.data ?? []) as Category[]);
    const m: Record<string, number> = {};
    for (const r of (p.data ?? []) as { category_id: string | null }[]) if (r.category_id) m[r.category_id] = (m[r.category_id] ?? 0) + 1;
    setCounts(m);
  }, [toast, tr]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  // main categories followed by their sub-categories
  const ordered = (cats ?? []).filter((c) => !c.parent_id).flatMap((c) => [c, ...(cats ?? []).filter((s) => s.parent_id === c.id)]);
  const orphans = (cats ?? []).filter((c) => c.parent_id && !(cats ?? []).some((p) => p.id === c.parent_id));
  const rows = [...ordered, ...orphans];
  const name = (c: Category) => (lang === "ar" ? c.name_ar : c.name_en);

  function open(c?: Category) {
    setErrs({});
    setDraft(c ? { id: c.id, name_ar: c.name_ar, name_en: c.name_en, slug: c.slug, parent_id: c.parent_id ?? "", image_url: c.image_url ?? "", is_active: c.is_active } : { name_ar: "", name_en: "", slug: "", parent_id: "", image_url: "", is_active: true });
  }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setDraft((d) => (d ? { ...d, [k]: v } : d)); if (errs[k]) setErrs((e) => ({ ...e, [k]: "" })); };

  async function upload(files: FileList | null) {
    const f = files?.[0];
    if (!f || !draft) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) return toast(tr("الصورة لازم JPG أو PNG وأقل من 5 ميجا.", "Use a JPG or PNG under 5 MB."), "err");
    setUploading(true);
    const path = `categories/${crypto.randomUUID()}.${f.type.split("/")[1].replace("jpeg", "jpg")}`;
    const { error } = await browserClient().storage.from("product-images").upload(path, f, { contentType: f.type });
    setUploading(false);
    if (error) return toast(tr("مقدرناش نرفع الصورة.", "Couldn't upload the image."), "err");
    set("image_url", process.env.NEXT_PUBLIC_DEMO_DATA === "1" ? URL.createObjectURL(f) : path);
  }

  async function save() {
    if (!draft) return;
    const e: Record<string, string> = {};
    if (draft.name_ar.trim().length < 2) e.name_ar = tr("الاسم بالعربي مطلوب", "Arabic name is required");
    if (draft.name_en.trim().length < 2) e.name_en = tr("الاسم بالإنجليزي مطلوب", "English name is required");
    const dup = (cats ?? []).find((c) => c.id !== draft.id && (c.name_ar.trim() === draft.name_ar.trim() || c.name_en.trim().toLowerCase() === draft.name_en.trim().toLowerCase()));
    if (dup) e.name_ar = tr("في قسم تاني بنفس الاسم", "Another category has this name");
    if (!draft.parent_id && !draft.image_url) e.image_url = tr("القسم الرئيسي محتاج صورة (بتظهر في دواير الأقسام)", "Main categories need an image (shown in the category circles)");
    if (draft.parent_id && draft.parent_id === draft.id) e.parent_id = tr("القسم مينفعش يكون تحت نفسه", "A category can't be under itself");
    if (draft.id && draft.parent_id && (cats ?? []).some((c) => c.parent_id === draft.id)) e.parent_id = tr("القسم ده تحته أقسام فرعية، فمينفعش يبقى فرعي", "This category has sub-categories, so it can't become one");
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const slug = draft.slug || draft.name_en.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `cat-${Date.now().toString(36)}`;
    const base: Record<string, unknown> = { ...(draft.id ? { id: draft.id } : { sort: (cats?.length ?? 0) + 1 }), name_ar: draft.name_ar.trim(), name_en: draft.name_en.trim(), slug, image_url: draft.image_url || null, is_active: draft.is_active };
    let res = await browserClient().from("categories").upsert({ ...base, parent_id: draft.parent_id || null }).select().single();
    if (res.error && /parent_id/.test(res.error.message)) {
      res = await browserClient().from("categories").upsert(base).select().single();
      if (!res.error && draft.parent_id) toast(tr("القسم اتحفظ كرئيسي — الأقسام الفرعية محتاجة تحديث قاعدة البيانات.", "Saved as a main category — sub-categories need the database update."), "err");
    }
    setBusy(false);
    if (res.error) return toast(res.error.code === "23505" ? tr("في قسم تاني بنفس الرابط.", "Another category uses this link.") : tr("مقدرناش نحفظ القسم.", "Couldn't save the category."), "err");
    toast(draft.id ? tr("اتحفظ القسم", "Category saved") : tr("القسم اتضاف", "Category added"));
    setDraft(null);
    void load();
  }

  async function toggle(c: Category) {
    setCats((cs) => cs?.map((x) => (x.id === c.id ? { ...x, is_active: !c.is_active } : x)) ?? null);
    const { error } = await browserClient().from("categories").update({ is_active: !c.is_active }).eq("id", c.id);
    if (error) { toast(tr("مقدرناش نغيّر الحالة.", "Couldn't change the status."), "err"); void load(); }
  }

  async function move(c: Category, dir: -1 | 1) {
    const siblings = (cats ?? []).filter((x) => (x.parent_id ?? null) === (c.parent_id ?? null)).sort((a, b) => a.sort - b.sort);
    const i = siblings.findIndex((x) => x.id === c.id);
    const other = siblings[i + dir];
    if (!other) return;
    const sb = browserClient();
    const a = c.sort === other.sort ? i + 1 : c.sort;
    const b = c.sort === other.sort ? i + 1 + dir : other.sort;
    setCats((cs) => cs?.map((x) => (x.id === c.id ? { ...x, sort: b } : x.id === other.id ? { ...x, sort: a } : x)).sort((p, q) => p.sort - q.sort) ?? null);
    const r = await Promise.all([sb.from("categories").update({ sort: b }).eq("id", c.id), sb.from("categories").update({ sort: a }).eq("id", other.id)]);
    if (r.some((x) => x.error)) { toast(tr("مقدرناش نغيّر الترتيب.", "Couldn't reorder."), "err"); void load(); }
  }

  async function remove() {
    if (!del) return;
    const n = counts[del.id] ?? 0;
    const subs = (cats ?? []).filter((c) => c.parent_id === del.id);
    if (n && !moveTo) return toast(tr("اختيار القسم اللي المنتجات هتتنقل له مطلوب", "Choose where to move the products"), "err");
    setBusy(true);
    const sb = browserClient();
    if (n) await sb.from("products").update({ category_id: moveTo }).eq("category_id", del.id);
    if (subs.length) await sb.from("categories").update({ parent_id: null }).eq("parent_id", del.id);
    const { error } = await sb.from("categories").delete().eq("id", del.id);
    setBusy(false);
    if (error) return toast(tr("مقدرناش نحذف القسم.", "Couldn't delete the category."), "err");
    toast(tr("القسم اتحذف", "Category deleted"));
    setDel(null);
    void load();
  }

  const d = draft;
  const delCount = del ? counts[del.id] ?? 0 : 0;
  return (
    <>
      <PageHead title={tr("الأقسام", "Categories")} sub={tr("الأقسام دي هي اللي بتظهر في قائمة المتجر وفي الفلاتر. الترتيب هنا هو ترتيبها في القائمة.", "These appear in the store menu and filters, in this order.")} actions={<button type="button" onClick={() => open()} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("قسم جديد", "New category")}</button>} />
      <Card className="!p-0 overflow-hidden">
        {!cats ? <div className="p-5"><Skeleton /></div> : rows.length === 0 ? (
          <Empty icon={<TagIcon className="size-7" />} title={tr("لسه مفيش أقسام", "No categories yet")} action={<button type="button" onClick={() => open()} className={btn.primary}>{tr("قسم جديد", "New category")}</button>} />
        ) : (
          <table className="w-full border-collapse text-[15px]">
            <thead className="hidden bg-soft text-sm text-muted md:table-header-group"><tr>{[tr("القسم", "Category"), tr("المنتجات", "Products"), tr("في القائمة", "In menu"), tr("الترتيب", "Order"), ""].map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((c) => {
                const sub = !!c.parent_id;
                const sibs = (cats ?? []).filter((x) => (x.parent_id ?? null) === (c.parent_id ?? null)).sort((a, b) => a.sort - b.sort);
                const i = sibs.findIndex((x) => x.id === c.id);
                const img = imageUrl(c.image_url);
                const subCount = (cats ?? []).filter((x) => x.parent_id === c.id).length;
                return (
                  <tr key={c.id} className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-line px-4 py-3 md:table-row md:p-0">
                    <td className="md:px-4 md:py-3">
                      <span className={`flex items-center gap-3 ${sub ? "ps-6 md:ps-8" : ""}`}>
                        {sub ? <span aria-hidden="true" className="text-line-2">↳</span> : <span className="relative size-11 flex-none overflow-hidden rounded-lg bg-soft">{img && <Image src={img} alt="" fill sizes="44px" className="object-cover" unoptimized={img.startsWith("blob:")} />}</span>}
                        <span className="flex min-w-0 flex-col"><b className="truncate">{name(c)}</b><span className="truncate text-xs text-muted" dir="ltr">{lang === "ar" ? c.name_en : c.name_ar}</span></span>
                      </span>
                    </td>
                    <td className="text-sm md:px-4 md:py-3 md:text-[15px]">{tr(`${counts[c.id] ?? 0} منتج`, `${counts[c.id] ?? 0} products`)}{subCount ? <span className="text-xs text-muted"> · {tr(`${subCount} فرعي`, `${subCount} sub`)}</span> : null}</td>
                    <td className="md:px-4 md:py-3"><Switch on={c.is_active} onChange={() => toggle(c)} label={tr(`إظهار ${c.name_ar} في القائمة`, `Show ${c.name_en} in the menu`)} /></td>
                    <td className="md:px-4 md:py-3">
                      <span className="flex gap-1">
                        <button type="button" onClick={() => move(c, -1)} disabled={i <= 0} aria-label={tr(`تحريك ${c.name_ar} لفوق`, `Move ${c.name_en} up`)} className={btn.icon}><ArrowUpIcon className="size-[18px]" /></button>
                        <button type="button" onClick={() => move(c, 1)} disabled={i >= sibs.length - 1} aria-label={tr(`تحريك ${c.name_ar} لتحت`, `Move ${c.name_en} down`)} className={btn.icon}><ArrowDownIcon className="size-[18px]" /></button>
                      </span>
                    </td>
                    <td className="md:px-4 md:py-3">
                      <span className="flex justify-end gap-1">
                        <button type="button" onClick={() => open(c)} aria-label={tr(`تعديل ${c.name_ar}`, `Edit ${c.name_en}`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                        <button type="button" onClick={() => { setMoveTo(""); setDel(c); }} aria-label={tr(`حذف ${c.name_ar}`, `Delete ${c.name_en}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={!!d} onClose={() => setDraft(null)} busy={busy} title={d?.id ? tr("تعديل قسم", "Edit category") : tr("قسم جديد", "New category")} footer={<>
        <button type="button" onClick={() => setDraft(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={save} disabled={busy || uploading} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : d?.id ? tr("حفظ", "Save") : tr("إضافة القسم", "Add category")}</button>
      </>}>
        {d && (
          <>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label={tr("الاسم بالعربي", "Arabic name")} required error={errs.name_ar} htmlFor="c-ar"><TextInput id="c-ar" value={d.name_ar} onChange={(v) => set("name_ar", v)} error={errs.name_ar} placeholder="مثلاً: أطقم أطفال" dir="rtl" /></Field>
              <Field label={tr("الاسم بالإنجليزي", "English name")} required error={errs.name_en} htmlFor="c-en"><TextInput id="c-en" value={d.name_en} onChange={(v) => set("name_en", v)} error={errs.name_en} placeholder="e.g. Kids' sets" ltr /></Field>
              <Field label={tr("تحت قسم", "Under")} error={errs.parent_id} hint={tr("«قسم رئيسي» بيظهر في القائمة الأساسية", "Leave as “Main category” to show it in the main menu")} span htmlFor="c-parent">
                <select id="c-parent" value={d.parent_id} onChange={(e) => set("parent_id", e.target.value)} className={inputCls}>
                  <option value="">{tr("قسم رئيسي", "Main category")}</option>
                  {(cats ?? []).filter((c) => !c.parent_id && c.id !== d.id).map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}
                </select>
              </Field>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{tr("الصورة", "Image")}{!d.parent_id && <span aria-hidden="true" className="text-sale"> *</span>}</span>
              <div className="flex items-center gap-3">
                <span className="relative size-20 flex-none overflow-hidden rounded-full bg-soft shadow-[0_0_0_1px_#E7E3DC]">{imageUrl(d.image_url) && <Image src={imageUrl(d.image_url)!} alt="" fill sizes="80px" className="object-cover" unoptimized={d.image_url.startsWith("blob:")} />}</span>
                <button type="button" onClick={() => file.current?.click()} disabled={uploading} className={btn.secondary}><PhotoIcon className="size-[18px]" />{uploading ? tr("بنرفع…", "Uploading…") : d.image_url ? tr("تغيير الصورة", "Change image") : tr("رفع صورة", "Upload image")}</button>
                <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files)} />
              </div>
              {errs.image_url && <span role="alert" className="text-[13px] font-semibold text-sale">{errs.image_url}</span>}
            </div>
            <div className="flex min-h-12 items-center justify-between rounded-xl bg-soft px-3"><span className="text-[15px] font-semibold">{tr("يظهر في القائمة", "Show in menu")}</span><Switch on={d.is_active} onChange={(v) => set("is_active", v)} label={tr("يظهر في القائمة", "Show in menu")} /></div>
          </>
        )}
      </Modal>

      <Modal open={!!del} onClose={() => setDel(null)} busy={busy} width={480} title={tr(`حذف «${del?.name_ar ?? ""}»؟`, `Delete “${del?.name_en ?? ""}”?`)} footer={<>
        <button type="button" onClick={() => setDel(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={remove} disabled={busy || (delCount > 0 && !moveTo)} className={btn.danger}>{busy ? tr("بنحذف…", "Deleting…") : tr("حذف القسم", "Delete category")}</button>
      </>}>
        {delCount > 0 ? (
          <>
            <p className="m-0 text-[15px] text-body">{tr(`القسم ده فيه ${delCount} منتج. المنتجات لازم تتنقل لقسم تاني الأول.`, `This category has ${delCount} products. They need to move to another category first.`)}</p>
            <Field label={tr("نقل المنتجات لـ", "Move products to")} required htmlFor="c-move">
              <select id="c-move" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className={inputCls}>
                <option value="">{tr("اختيار القسم", "Choose a category")}</option>
                {(cats ?? []).filter((c) => c.id !== del?.id).map((c) => <option key={c.id} value={c.id}>{c.parent_id ? "— " : ""}{name(c)}</option>)}
              </select>
            </Field>
          </>
        ) : <p className="m-0 text-[15px] text-body">{tr("القسم فاضي وهيتشال من قائمة المتجر.", "The category is empty and will be removed from the store menu.")}</p>}
      </Modal>
    </>
  );
}
