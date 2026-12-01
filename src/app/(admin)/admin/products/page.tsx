"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownTrayIcon, CubeIcon, DocumentDuplicateIcon, EyeSlashIcon, PencilSquareIcon, PhotoIcon, PlusIcon, TrashIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { browserClient, imageUrl } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { Category, Product, Variant } from "@/lib/types";
import { useAdmin } from "@/components/admin/AdminShell";
import { Badge, btn, Card, Chips, Confirm, downloadCsv, Empty, Field, inputCls, Modal, PageHead, Pager, rowProps, SearchBox, Select, Skeleton, Switch, TextInput, type Opt, uid, usePaged, useToast } from "@/components/admin/ui";

type SizeRow = { key: string; ar: string; en: string; dims: string; price: string };
type ColorRow = { key: string; ar: string; en: string; hex: string };
type Draft = {
  id?: string; slug?: string; name_ar: string; name_en: string; category_id: string; price: string; compare_price: string; cost: string;
  desc_ar: string; desc_en: string; material_ar: string; material_en: string; badge_ar: string; badge_en: string;
  images: string[]; is_active: boolean; is_featured: boolean; is_new: boolean; keywords: string;
  sizes: SizeRow[]; colors: ColorRow[]; stock: Record<string, string>; variantIds: Record<string, string>;
};

const PALETTE = ["#FFFFFF", "#F4EEDF", "#E6D8BF", "#CDB79A", "#C8CED3", "#7C8466", "#5E7A73", "#F1D3D3", "#F2C7B4", "#16212A"];
const PRESET_SIZES: [string, string, string][] = [["سنجل", "Single", "120×200"], ["دبل", "Double", "160×200"], ["كينج", "King", "180×200"], ["سوبر كينج", "Super King", "200×200"]];
const cell = (s: string, c: string) => `${s}|${c}`;
const total = (p: Product) => (p.variants ?? []).reduce((a, v) => a + v.stock, 0);
const LOW = 3;

function toDraft(p?: Product, catId = ""): Draft {
  if (!p) return { name_ar: "", name_en: "", category_id: catId, price: "", compare_price: "", cost: "", desc_ar: "", desc_en: "", material_ar: "", material_en: "", badge_ar: "", badge_en: "", images: [], is_active: true, is_featured: false, is_new: true, keywords: "", sizes: PRESET_SIZES.map(([ar, en, dims]) => ({ key: uid(), ar, en, dims, price: "" })), colors: [{ key: uid(), ar: "", en: "", hex: "#F4EEDF" }], stock: {}, variantIds: {} };
  const vs = [...(p.variants ?? [])].sort((a, b) => a.sort - b.sort);
  const sizes: SizeRow[] = [];
  const colors: ColorRow[] = [];
  const stock: Record<string, string> = {};
  const variantIds: Record<string, string> = {};
  for (const v of vs) {
    let s = sizes.find((x) => x.en === v.size_en);
    if (!s) sizes.push((s = { key: uid(), ar: v.size_ar, en: v.size_en, dims: v.dims ?? "", price: v.price && Number(v.price) !== Number(p.price) ? String(v.price) : "" }));
    let c = colors.find((x) => x.en === v.color_en);
    if (!c) colors.push((c = { key: uid(), ar: v.color_ar, en: v.color_en, hex: v.color_hex }));
    stock[cell(s.key, c.key)] = String(v.stock);
    variantIds[cell(s.key, c.key)] = v.id;
  }
  return {
    id: p.id, slug: p.slug, name_ar: p.name_ar, name_en: p.name_en, category_id: p.category_id ?? "", price: String(p.price), compare_price: p.compare_price ? String(p.compare_price) : "", cost: "",
    desc_ar: p.desc_ar ?? "", desc_en: p.desc_en ?? "", material_ar: p.material_ar ?? "", material_en: p.material_en ?? "", badge_ar: p.badge_ar ?? "", badge_en: p.badge_en ?? "",
    images: p.images ?? [], is_active: p.is_active, is_featured: p.is_featured, is_new: !!p.is_new, keywords: (p.keywords ?? []).join("، "),
    sizes: sizes.length ? sizes : [{ key: uid(), ar: "", en: "", dims: "", price: "" }], colors: colors.length ? colors : [{ key: uid(), ar: "", en: "", hex: "#F4EEDF" }], stock, variantIds,
  };
}

export default function Products() {
  const { tr, lang, refreshCounts } = useAdmin();
  const toast = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [costs, setCosts] = useState<Map<string, number>>(new Map());
  const [cats, setCats] = useState<Category[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [filter, setFilter] = useState<"all" | "live" | "hidden" | "low" | "out">("all");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [del, setDel] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [initial, setInitial] = useState("");

  const load = useCallback(async () => {
    const sb = browserClient();
    const [p, c, k] = await Promise.all([sb.from("products").select("*, variants(*)").order("created_at", { ascending: false }), sb.from("categories").select("*").order("sort"), sb.from("product_costs").select("product_id,cost")]);
    setCosts(new Map(((k.data ?? []) as { product_id: string; cost: number }[]).map((x) => [x.product_id, Number(x.cost)])));
    if (p.error) toast(tr("مقدرناش نحمّل المنتجات.", "Couldn't load products."), "err");
    setProducts((p.data ?? []) as Product[]);
    setCats((c.data ?? []) as Category[]);
  }, [toast, tr]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  // main categories as groups, each followed by its sub-categories
  const cn = (c: Category) => (lang === "ar" ? c.name_ar : c.name_en);
  const catOptions: Opt[] = cats.filter((c) => !c.parent_id).flatMap((m) => {
    const subs = cats.filter((c) => c.parent_id === m.id);
    return subs.length
      ? [{ value: m.id, label: cn(m), hint: tr("القسم كله", "Whole category"), group: cn(m) }, ...subs.map((c) => ({ value: c.id, label: cn(c), group: cn(m), indent: true }))]
      : [{ value: m.id, label: cn(m) }];
  });
  const catName = (id: string | null) => { const c = cats.find((x) => x.id === id); if (!c) return tr("من غير قسم", "No category"); const p = cats.find((x) => x.id === c.parent_id); return p ? `${cn(p)} › ${cn(c)}` : cn(c); };
  const counts = useMemo(() => {
    const ps = products ?? [];
    return { all: ps.length, live: ps.filter((p) => p.is_active).length, hidden: ps.filter((p) => !p.is_active).length, low: ps.filter((p) => total(p) > 0 && (p.variants ?? []).some((v) => v.stock > 0 && v.stock <= LOW)).length, out: ps.filter((p) => total(p) === 0).length };
  }, [products]);
  const visible = (products ?? []).filter((p) => {
    if (cat && p.category_id !== cat && cats.find((c) => c.id === p.category_id)?.parent_id !== cat) return false;
    if (filter === "live" && !p.is_active) return false;
    if (filter === "hidden" && p.is_active) return false;
    if (filter === "low" && !(total(p) > 0 && (p.variants ?? []).some((v) => v.stock > 0 && v.stock <= LOW))) return false;
    if (filter === "out" && total(p) > 0) return false;
    const s = q.trim().toLowerCase();
    return !s || [p.name_ar, p.name_en, catName(p.category_id), ...(p.variants ?? []).map((v) => v.sku ?? "")].join(" ").toLowerCase().includes(s);
  });
  const paged = usePaged(visible, `${q}|${cat}|${filter}`);

  function open(p?: Product, copy = false) {
    const d = toDraft(p, cats[0]?.id ?? "");
    if (p && costs.has(p.id)) d.cost = String(costs.get(p.id));
    if (copy) { delete d.id; delete d.slug; d.variantIds = {}; d.name_ar += tr(" (نسخة)", " (copy)"); d.name_en += " (copy)"; d.is_active = false; }
    setInitial(JSON.stringify(d));
    setErrs({});
    setDraft(d);
  }
  const dirty = !!draft && JSON.stringify(draft) !== initial;
  function close() {
    if (dirty && !confirm(tr("في تغييرات ما اتحفظتش. الخروج من غير حفظ؟", "You have unsaved changes. Close without saving?"))) return;
    setDraft(null);
  }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setDraft((d) => (d ? { ...d, [k]: v } : d)); if (errs[k as string]) setErrs((e) => ({ ...e, [k]: "" })); };

  async function upload(files: FileList | null) {
    if (!files?.length || !draft) return;
    const room = 6 - draft.images.length;
    setUploading(true);
    const sb = browserClient();
    const added: string[] = [];
    let skipped = 0;
    for (const file of Array.from(files).slice(0, room)) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) { skipped++; continue; }
      const ext = file.type.split("/")[1].replace("jpeg", "jpg");
      const path = `products/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from("product-images").upload(path, file, { contentType: file.type });
      if (error) skipped++; else added.push(process.env.NEXT_PUBLIC_DEMO_DATA === "1" ? URL.createObjectURL(file) : path);
    }
    setUploading(false);
    if (added.length) set("images", [...draft.images, ...added]);
    if (skipped || files.length > room) toast(tr("في صور مترفعتش: لازم JPG أو PNG أقل من 5 ميجا، ولحد 6 صور.", "Some images weren't uploaded: use JPG or PNG under 5 MB, up to 6 images."), "err");
    if (fileRef.current) fileRef.current.value = "";
  }

  function validate(d: Draft) {
    const e: Record<string, string> = {};
    if (!d.images.length) e.images = tr("صورة واحدة على الأقل", "At least one image");
    if (d.name_ar.trim().length < 3) e.name_ar = tr("الاسم بالعربي مطلوب", "Arabic name is required");
    if (d.name_en.trim().length < 3) e.name_en = tr("الاسم بالإنجليزي مطلوب", "English name is required");
    if (!d.category_id) e.category_id = tr("اختيار القسم مطلوب", "Choose a category");
    if (!(Number(d.price) > 0)) e.price = tr("السعر لازم يكون أكبر من صفر", "Price must be more than zero");
    if (d.cost !== "" && !(Number(d.cost) >= 0)) e.cost = tr("تكلفة صحيحة", "A valid cost");
    if (d.compare_price && !(Number(d.compare_price) > Number(d.price))) e.compare_price = tr("السعر قبل الخصم لازم يكون أكبر من السعر", "The before-discount price must be higher than the price");
    if (d.sizes.some((s) => !s.ar.trim() || !s.en.trim())) e.sizes = tr("كل مقاس محتاج اسم بالعربي والإنجليزي", "Every size needs an Arabic and English name");
    if (new Set(d.sizes.map((s) => s.en.trim().toLowerCase())).size !== d.sizes.length) e.sizes = tr("في مقاسين بنفس الاسم", "Two sizes have the same name");
    if (d.colors.some((c) => !c.ar.trim() || !c.en.trim())) e.colors = tr("كل لون محتاج اسم بالعربي والإنجليزي", "Every colour needs an Arabic and English name");
    if (new Set(d.colors.map((c) => c.en.trim().toLowerCase())).size !== d.colors.length) e.colors = tr("في لونين بنفس الاسم", "Two colours have the same name");
    return e;
  }

  async function save() {
    if (!draft) return;
    const e = validate(draft);
    setErrs(e);
    if (Object.keys(e).length) {
      document.querySelector<HTMLElement>(`[data-err="${Object.keys(e)[0]}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSaving(true);
    const sb = browserClient();
    const slugBase = draft.name_en.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "product";
    const payload: Record<string, unknown> = {
      ...(draft.id ? { id: draft.id } : {}),
      slug: draft.slug || `${slugBase}-${Math.random().toString(36).slice(2, 6)}`,
      name_ar: draft.name_ar.trim(), name_en: draft.name_en.trim(), category_id: draft.category_id || null,
      price: Number(draft.price), compare_price: draft.compare_price ? Number(draft.compare_price) : null,
      desc_ar: draft.desc_ar.trim() || null, desc_en: draft.desc_en.trim() || null, material_ar: draft.material_ar.trim() || null, material_en: draft.material_en.trim() || null,
      badge_ar: draft.badge_ar.trim() || null, badge_en: draft.badge_en.trim() || null, images: draft.images, is_active: draft.is_active, is_featured: draft.is_featured,
    };
    const extra = { is_new: draft.is_new, keywords: draft.keywords.split(/[,،]/).map((s) => s.trim()).filter(Boolean) };
    let res = await sb.from("products").upsert({ ...payload, ...extra }).select().single();
    // before the database update, the new columns don't exist yet — save without them
    if (res.error && /is_new|keywords/.test(res.error.message)) res = await sb.from("products").upsert(payload).select().single();
    if (res.error || !res.data) {
      setSaving(false);
      return toast(res.error?.code === "23505" ? tr("في منتج تاني بنفس الرابط.", "Another product already uses this link.") : tr("مقدرناش نحفظ المنتج. ممكن المحاولة تاني.", "Couldn't save the product. Try again."), "err");
    }
    const pid = (res.data as Product).id;
    if (draft.cost !== "") await sb.from("product_costs").upsert({ product_id: pid, cost: Number(draft.cost), updated_at: new Date().toISOString() });
    else if (draft.id && costs.has(draft.id)) await sb.from("product_costs").delete().eq("product_id", pid);
    const rows: Partial<Variant>[] = [];
    draft.sizes.forEach((s, si) => draft.colors.forEach((c, ci) => {
      const k = cell(s.key, c.key);
      rows.push({ ...(draft.variantIds[k] ? { id: draft.variantIds[k] } : {}), product_id: pid, size_ar: s.ar.trim(), size_en: s.en.trim(), dims: s.dims.trim() || null, color_ar: c.ar.trim(), color_en: c.en.trim(), color_hex: c.hex, stock: Math.max(0, Math.floor(Number(draft.stock[k]) || 0)), price: s.price ? Number(s.price) : null, sort: ci * 10 + si });
    }));
    const keep = new Set(rows.map((r) => r.id).filter(Boolean));
    const removed = Object.values(draft.variantIds).filter((id) => !keep.has(id));
    const ops: PromiseLike<{ error: unknown }>[] = [];
    if (removed.length) ops.push(sb.from("variants").delete().in("id", removed));
    const existing = rows.filter((r) => r.id);
    const fresh = rows.filter((r) => !r.id);
    if (existing.length) ops.push(sb.from("variants").upsert(existing));
    if (fresh.length) ops.push(sb.from("variants").insert(fresh));
    const out = await Promise.all(ops);
    setSaving(false);
    if (out.some((r) => r.error)) toast(tr("المنتج اتحفظ، بس المخزون ما اتحفظش كله. محتاجين مراجعة المقاسات والألوان.", "The product was saved, but not all stock was. Check sizes and colours."), "err");
    else toast(draft.id ? tr("اتحفظت التعديلات", "Changes saved") : tr("المنتج اتضاف", "Product added"));
    setDraft(null);
    await load();
    refreshCounts();
  }

  async function toggle(p: Product) {
    setProducts((ps) => ps?.map((x) => (x.id === p.id ? { ...x, is_active: !p.is_active } : x)) ?? null);
    const { error } = await browserClient().from("products").update({ is_active: !p.is_active }).eq("id", p.id);
    if (error) { toast(tr("مقدرناش نغيّر الحالة.", "Couldn't change the status."), "err"); void load(); }
    else toast(!p.is_active ? tr(`«${p.name_ar}» بقى معروض`, `“${p.name_en}” is now live`) : tr(`«${p.name_ar}» اتخفى من المتجر`, `“${p.name_en}” is hidden`));
  }

  async function remove(hideInstead: boolean) {
    if (!del) return;
    setBusy(true);
    const sb = browserClient();
    if (hideInstead) {
      await sb.from("products").update({ is_active: false }).eq("id", del.id);
      toast(tr("المنتج اتخفى بدل ما يتحذف", "The product was hidden instead of deleted"));
    } else {
      const { error } = await sb.from("products").delete().eq("id", del.id);
      if (error) { setBusy(false); return toast(tr("المنتج ده عليه طلبات، فمينفعش يتحذف. الإخفاء متاح بدل الحذف.", "This product has orders and can't be deleted. You can hide it instead."), "err"); }
      const files = (del.images ?? []).filter((x) => !x.startsWith("http") && !x.startsWith("/") && !x.startsWith("blob:"));
      if (files.length) await sb.storage.from("product-images").remove(files);
      toast(tr("المنتج اتحذف", "Product deleted"));
    }
    setBusy(false);
    setDel(null);
    void load();
  }

  function exportCsv() {
    const rows: (string | number | null)[][] = [["name_ar", "name_en", "category", "price", "compare_price", "size", "color", "stock", "sku", "status"]];
    (products ?? []).forEach((p) => (p.variants ?? []).forEach((v) => rows.push([p.name_ar, p.name_en, catName(p.category_id), v.price ?? p.price, p.compare_price, v.size_en, v.color_en, v.stock, v.sku, p.is_active ? "live" : "hidden"])));
    downloadCsv(`products-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  const d = draft;
  const sizeTxt = (n: number) => tr(`${n} مقاس`, `${n} sizes`);
  const colorTxt = (n: number) => tr(n === 1 ? "لون واحد" : `${n} لون`, n === 1 ? "1 colour" : `${n} colours`);

  return (
    <>
      <PageHead
        title={tr("المنتجات والمخزون", "Products & stock")}
        actions={<>
          <button type="button" onClick={exportCsv} className={btn.secondary}><ArrowDownTrayIcon className="size-[18px]" />{tr("تصدير CSV", "Export CSV")}</button>
          <button type="button" onClick={() => open()} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("منتج جديد", "New product")}</button>
        </>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder={tr("بحث بالاسم أو القسم…", "Search by name or category…")} label={tr("بحث في المنتجات", "Search products")} />
        <Select pill value={cat} onChange={setCat} label={tr("القسم", "Category")} searchPlaceholder={tr("بحث عن قسم…", "Search categories…")} empty={tr("مفيش نتايج", "No results")} options={[{ value: "", label: tr("كل الأقسام", "All categories") }, ...catOptions]} />
        <Chips label={tr("فلترة المنتجات", "Filter products")} value={filter} onChange={setFilter} items={[
          { key: "all", label: tr("الكل", "All"), count: counts.all }, { key: "live", label: tr("معروض", "Live"), count: counts.live }, { key: "hidden", label: tr("مخفي", "Hidden"), count: counts.hidden },
          { key: "low", label: tr("قرب يخلص", "Running low"), count: counts.low }, { key: "out", label: tr("خلصان", "Sold out"), count: counts.out },
        ]} />
      </div>

      <Card className="!p-0 overflow-hidden">
        {!products ? <div className="p-5"><Skeleton /></div> : visible.length === 0 ? (
          <Empty icon={<CubeIcon className="size-7" />} title={products.length ? tr("مفيش منتجات بالفلتر ده", "No products match this filter") : tr("لسه مفيش منتجات", "No products yet")} text={products.length ? undefined : tr("أول منتج بيظهر في المتجر على طول بعد الحفظ.", "Your first product appears in the store as soon as it's saved.")} action={!products.length ? <button type="button" onClick={() => open()} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("منتج جديد", "New product")}</button> : <button type="button" onClick={() => { setQ(""); setFilter("all"); setCat(""); }} className={btn.secondary}>{tr("مسح الفلاتر", "Clear filters")}</button>} />
        ) : (
          <table className="w-full border-collapse text-[15px]">
            <thead className="hidden bg-soft text-sm text-muted md:table-header-group">
              <tr>{[tr("المنتج", "Product"), tr("القسم", "Category"), tr("السعر", "Price"), tr("المخزون", "Stock"), tr("الحالة", "Status"), ""].map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {paged.slice.map((p) => {
                const st = total(p);
                const low = (p.variants ?? []).some((v) => v.stock > 0 && v.stock <= LOW);
                const img = imageUrl(p.images?.[0]);
                const sizes = new Set((p.variants ?? []).map((v) => v.size_en)).size;
                const colors = new Set((p.variants ?? []).map((v) => v.color_en)).size;
                return (
                  <tr key={p.id} {...rowProps(() => open(p), tr(`تعديل ${p.name_ar}`, `Edit ${p.name_en}`), "grid grid-cols-[56px_1fr_auto] items-center gap-x-3 gap-y-1 border-t border-line px-4 py-3 md:table-row md:p-0")}>
                    <td className="row-span-3 md:px-4 md:py-3">
                      <span className="flex items-center gap-3">
                        <span className="relative size-14 flex-none overflow-hidden rounded-lg bg-soft md:size-12">{img && <Image src={img} alt="" fill sizes="56px" className="object-cover" />}</span>
                        <span className="hidden min-w-0 flex-col md:flex"><b className="truncate">{lang === "ar" ? p.name_ar : p.name_en}</b><span className="text-xs text-muted">{sizeTxt(sizes)} · {colorTxt(colors)}</span></span>
                      </span>
                    </td>
                    <td className="min-w-0 md:hidden"><b className="block truncate">{lang === "ar" ? p.name_ar : p.name_en}</b></td>
                    <td className="text-sm text-muted md:px-4 md:py-3 md:text-[15px] md:text-text">{catName(p.category_id)}</td>
                    <td className="font-semibold md:px-4 md:py-3 md:font-normal">{formatPrice(Number(p.price), lang)}{p.compare_price ? <s className="ms-2 text-xs text-muted">{formatPrice(Number(p.compare_price), lang)}</s> : null}</td>
                    <td className={`text-sm font-semibold md:px-4 md:py-3 ${st === 0 ? "text-sale" : low ? "text-[#8A6A22]" : ""}`}>{st === 0 ? tr("خلصان", "Sold out") : tr(`${st} قطعة`, `${st} pcs`) + (low ? tr(" · قليل", " · low") : "")}</td>
                    <td className="md:px-4 md:py-3"><Badge className={p.is_active ? "bg-ok-bg text-ok" : "bg-soft text-muted"}>{p.is_active ? tr("معروض", "Live") : tr("مخفي", "Hidden")}</Badge></td>
                    <td className="col-span-3 md:px-4 md:py-3">
                      <span className="flex items-center justify-end gap-1">
                        <Switch on={p.is_active} onChange={() => toggle(p)} label={tr(`إظهار ${p.name_ar} في المتجر`, `Show ${p.name_en} in store`)} />
                        <button type="button" onClick={() => open(p)} aria-label={tr(`تعديل ${p.name_ar}`, `Edit ${p.name_en}`)} title={tr("تعديل", "Edit")} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                        <button type="button" onClick={() => open(p, true)} aria-label={tr(`نسخ ${p.name_ar}`, `Duplicate ${p.name_en}`)} title={tr("نسخ", "Duplicate")} className={btn.icon}><DocumentDuplicateIcon className="size-5" /></button>
                        <button type="button" onClick={() => setDel(p)} aria-label={tr(`حذف ${p.name_ar}`, `Delete ${p.name_en}`)} title={tr("حذف", "Delete")} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {products && <Pager {...paged} onPage={paged.setPage} tr={tr} />}
        {products && visible.length > 0 && <p className="m-0 border-t border-line px-4 py-3 text-sm text-muted">{tr(`${visible.length} من ${products.length} منتج`, `${visible.length} of ${products.length} products`)}</p>}
      </Card>

      <Modal open={!!d} onClose={close} busy={saving} width={780} title={d?.id ? tr("تعديل منتج", "Edit product") : tr("منتج جديد", "New product")} footer={<>
        <button type="button" onClick={close} disabled={saving} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={save} disabled={saving || uploading} className={btn.primary}>{saving ? tr("بنحفظ…", "Saving…") : d?.id ? tr("حفظ التعديلات", "Save changes") : tr("إضافة المنتج", "Add product")}</button>
      </>}>
        {d && (
          <>
            <fieldset data-err="images" className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 text-[15px] font-bold">{tr("الصور", "Images")} <span aria-hidden="true" className="text-sale">*</span></legend>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
                {d.images.map((src, i) => (
                  <span key={src + i} className="relative aspect-[4/5] overflow-hidden rounded-xl bg-soft">
                    {imageUrl(src) && <Image src={imageUrl(src)!} alt="" fill sizes="100px" className="object-cover" unoptimized={src.startsWith("blob:")} />}
                    {i === 0 ? <span className="absolute start-1.5 bottom-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold">{tr("الأساسية", "Main")}</span> : (
                      <button type="button" onClick={() => set("images", [d.images[i], ...d.images.filter((_, k) => k !== i)])} className="absolute start-1.5 bottom-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold">{tr("تعيين كأساسية", "Make main")}</button>
                    )}
                    <button type="button" onClick={() => set("images", d.images.filter((_, k) => k !== i))} aria-label={tr(`إزالة الصورة ${i + 1}`, `Remove image ${i + 1}`)} className="absolute end-1 top-1 flex size-8 items-center justify-center rounded-full bg-white/95"><XMarkIcon className="size-4" /></button>
                  </span>
                ))}
                {d.images.length < 6 && (
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="flex aspect-[4/5] flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-line-2 bg-white text-[13px] text-muted disabled:opacity-60">
                    <PhotoIcon className="size-6" />{uploading ? tr("بنرفع…", "Uploading…") : tr("إضافة صورة", "Add image")}
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
              <span className="text-xs text-muted">{tr("JPG أو PNG · لحد 6 صور · أول صورة هي اللي بتظهر في الكارت", "JPG or PNG · up to 6 images · the first one shows on the product card")}</span>
              {errs.images && <span role="alert" className="text-[13px] font-semibold text-sale">{errs.images}</span>}
            </fieldset>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div data-err="name_ar"><Field label={tr("الاسم بالعربي", "Arabic name")} required error={errs.name_ar} htmlFor="p-nar"><TextInput id="p-nar" value={d.name_ar} onChange={(v) => set("name_ar", v)} error={errs.name_ar} placeholder={tr("مثلاً: طقم قطن مطرّز", "e.g. طقم قطن مطرّز")} dir="rtl" /></Field></div>
              <div data-err="name_en"><Field label={tr("الاسم بالإنجليزي", "English name")} required error={errs.name_en} htmlFor="p-nen"><TextInput id="p-nen" value={d.name_en} onChange={(v) => set("name_en", v)} error={errs.name_en} placeholder="e.g. Embroidered cotton set" ltr /></Field></div>
              <div data-err="category_id"><Field label={tr("القسم", "Category")} required error={errs.category_id} htmlFor="p-cat">
                <Select id="p-cat" value={d.category_id} onChange={(v) => set("category_id", v)} invalid={!!errs.category_id} placeholder={tr("اختيار القسم", "Choose a category")} searchPlaceholder={tr("بحث عن قسم…", "Search categories…")} empty={tr("مفيش نتايج", "No results")} options={catOptions} />
              </Field></div>
              <div className="grid grid-cols-3 gap-3">
                <div data-err="price"><Field label={tr("السعر (ج.م)", "Price (EGP)")} required error={errs.price} htmlFor="p-pr"><TextInput id="p-pr" type="number" inputMode="decimal" min={0} value={d.price} onChange={(v) => set("price", v)} error={errs.price} ltr /></Field></div>
                <div data-err="compare_price"><Field label={tr("قبل الخصم", "Before discount")} error={errs.compare_price} hint={tr("اختياري", "Optional")} htmlFor="p-cp"><TextInput id="p-cp" type="number" inputMode="decimal" min={0} value={d.compare_price} onChange={(v) => set("compare_price", v)} error={errs.compare_price} ltr /></Field></div>
                <div data-err="cost"><Field label={tr("تكلفة القطعة", "Unit cost")} error={errs.cost} hint={tr("للتقارير بس — مش بتظهر للعميل", "For reports only — never shown to customers")} htmlFor="p-cost"><TextInput id="p-cost" type="number" inputMode="decimal" min={0} value={d.cost} onChange={(v) => set("cost", v)} error={errs.cost} ltr /></Field></div>
              </div>
              <Field label={tr("الوصف بالعربي", "Arabic description")} htmlFor="p-dar"><textarea id="p-dar" rows={3} value={d.desc_ar} onChange={(e) => set("desc_ar", e.target.value)} dir="rtl" className={`${inputCls} h-auto py-2.5`} /></Field>
              <Field label={tr("الوصف بالإنجليزي", "English description")} htmlFor="p-den"><textarea id="p-den" rows={3} value={d.desc_en} onChange={(e) => set("desc_en", e.target.value)} dir="ltr" className={`${inputCls} h-auto py-2.5`} /></Field>
              <Field label={tr("الخامة بالعربي", "Material (Arabic)")} htmlFor="p-mar"><TextInput id="p-mar" value={d.material_ar} onChange={(v) => set("material_ar", v)} placeholder="قطن 100٪" dir="rtl" /></Field>
              <Field label={tr("الخامة بالإنجليزي", "Material (English)")} htmlFor="p-men"><TextInput id="p-men" value={d.material_en} onChange={(v) => set("material_en", v)} placeholder="100% cotton" ltr /></Field>
            </div>

            <fieldset data-err="sizes" className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 text-[15px] font-bold">{tr("المقاسات", "Sizes")}</legend>
              {d.sizes.map((s, i) => (
                <div key={s.key} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_110px_auto]">
                  <input value={s.ar} onChange={(e) => set("sizes", d.sizes.map((x) => (x.key === s.key ? { ...x, ar: e.target.value } : x)))} placeholder={tr("بالعربي", "Arabic")} aria-label={tr(`اسم المقاس ${i + 1} بالعربي`, `Size ${i + 1} Arabic name`)} dir="rtl" className={inputCls} />
                  <input value={s.en} onChange={(e) => set("sizes", d.sizes.map((x) => (x.key === s.key ? { ...x, en: e.target.value } : x)))} placeholder={tr("بالإنجليزي", "English")} aria-label={tr(`اسم المقاس ${i + 1} بالإنجليزي`, `Size ${i + 1} English name`)} dir="ltr" className={inputCls} />
                  <input value={s.dims} onChange={(e) => set("sizes", d.sizes.map((x) => (x.key === s.key ? { ...x, dims: e.target.value } : x)))} placeholder="160×200" aria-label={tr(`أبعاد المقاس ${i + 1}`, `Size ${i + 1} dimensions`)} dir="ltr" className={inputCls} />
                  <input value={s.price} onChange={(e) => set("sizes", d.sizes.map((x) => (x.key === s.key ? { ...x, price: e.target.value } : x)))} type="number" inputMode="decimal" placeholder={tr("سعر خاص", "Own price")} aria-label={tr(`سعر المقاس ${i + 1} (اختياري)`, `Size ${i + 1} price (optional)`)} dir="ltr" className={inputCls} />
                  <button type="button" disabled={d.sizes.length < 2} onClick={() => set("sizes", d.sizes.filter((x) => x.key !== s.key))} aria-label={tr(`حذف المقاس ${i + 1}`, `Remove size ${i + 1}`)} className={`${btn.icon} justify-self-end text-sale`}><TrashIcon className="size-5" /></button>
                </div>
              ))}
              <button type="button" onClick={() => set("sizes", [...d.sizes, { key: uid(), ar: "", en: "", dims: "", price: "" }])} className={`${btn.ghost} self-start`}><PlusIcon className="size-4" />{tr("إضافة مقاس", "Add size")}</button>
              <span className="text-xs text-muted">{tr("السعر الخاص اختياري — لو فاضي بيتاخد سعر المنتج.", "Own price is optional — if empty, the product price is used.")}</span>
              {errs.sizes && <span role="alert" className="text-[13px] font-semibold text-sale">{errs.sizes}</span>}
            </fieldset>

            <fieldset data-err="colors" className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 text-[15px] font-bold">{tr("الألوان", "Colours")}</legend>
              {d.colors.map((c, i) => (
                <div key={c.key} className="flex flex-col gap-2 rounded-xl border border-line p-3">
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <input value={c.ar} onChange={(e) => set("colors", d.colors.map((x) => (x.key === c.key ? { ...x, ar: e.target.value } : x)))} placeholder={tr("بالعربي — مثلاً: بيج", "Arabic — e.g. بيج")} aria-label={tr(`اسم اللون ${i + 1} بالعربي`, `Colour ${i + 1} Arabic name`)} dir="rtl" className={inputCls} />
                    <input value={c.en} onChange={(e) => set("colors", d.colors.map((x) => (x.key === c.key ? { ...x, en: e.target.value } : x)))} placeholder="English — e.g. Beige" aria-label={tr(`اسم اللون ${i + 1} بالإنجليزي`, `Colour ${i + 1} English name`)} dir="ltr" className={inputCls} />
                    <button type="button" disabled={d.colors.length < 2} onClick={() => set("colors", d.colors.filter((x) => x.key !== c.key))} aria-label={tr(`حذف اللون ${i + 1}`, `Remove colour ${i + 1}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={tr(`درجة اللون ${i + 1}`, `Colour ${i + 1} swatch`)}>
                    {PALETTE.map((hex) => <button key={hex} type="button" role="radio" aria-checked={c.hex.toUpperCase() === hex} aria-label={hex} onClick={() => set("colors", d.colors.map((x) => (x.key === c.key ? { ...x, hex } : x)))} className="size-8 rounded-full" style={{ background: hex, border: c.hex.toUpperCase() === hex ? "3px solid #fff" : "1px solid #E7E3DC", boxShadow: c.hex.toUpperCase() === hex ? "0 0 0 2px #1C1C1C" : undefined }} />)}
                    <label className="flex items-center gap-1.5 text-xs text-muted">{tr("لون تاني", "Other")}<input type="color" value={c.hex} onChange={(e) => set("colors", d.colors.map((x) => (x.key === c.key ? { ...x, hex: e.target.value.toUpperCase() } : x)))} className="size-8 cursor-pointer rounded-full border border-line" /></label>
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => set("colors", [...d.colors, { key: uid(), ar: "", en: "", hex: "#E6D8BF" }])} className={`${btn.ghost} self-start`}><PlusIcon className="size-4" />{tr("إضافة لون", "Add colour")}</button>
              {errs.colors && <span role="alert" className="text-[13px] font-semibold text-sale">{errs.colors}</span>}
            </fieldset>

            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 text-[15px] font-bold">{tr("المخزون", "Stock")}</legend>
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full border-collapse text-sm">
                  <thead className="bg-soft"><tr><th scope="col" className="px-3 py-2.5 text-start font-semibold">{tr("المقاس \\ اللون", "Size \\ colour")}</th>{d.colors.map((c) => <th key={c.key} scope="col" className="px-3 py-2.5 text-start font-semibold"><span className="flex items-center gap-1.5"><span className="size-3.5 rounded-full border border-line" style={{ background: c.hex }} />{(lang === "ar" ? c.ar : c.en) || "—"}</span></th>)}</tr></thead>
                  <tbody>
                    {d.sizes.map((s) => (
                      <tr key={s.key} className="border-t border-line">
                        <th scope="row" className="px-3 py-2 text-start font-semibold whitespace-nowrap">{(lang === "ar" ? s.ar : s.en) || "—"}</th>
                        {d.colors.map((c) => {
                          const k = cell(s.key, c.key);
                          return <td key={c.key} className="px-2 py-1.5"><input type="number" min={0} inputMode="numeric" value={d.stock[k] ?? ""} placeholder="0" onChange={(e) => set("stock", { ...d.stock, [k]: e.target.value })} aria-label={tr(`مخزون ${s.ar} ${c.ar}`, `Stock for ${s.en} ${c.en}`)} dir="ltr" className={`${inputCls} h-10 w-20 text-center`} /></td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <span className="text-xs text-muted">{tr("المقاس اللي مخزونه صفر بيظهر في المتجر «خلصان».", "Sizes with zero stock show as “Sold out” in the store.")}</span>
            </fieldset>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label={tr("شارة بالعربي", "Badge (Arabic)")} hint={tr("بتظهر على صورة المنتج، زي «الأكتر مبيعاً»", "Shows on the product image, e.g. “Best seller”")} htmlFor="p-bar"><TextInput id="p-bar" value={d.badge_ar} onChange={(v) => set("badge_ar", v)} dir="rtl" /></Field>
              <Field label={tr("شارة بالإنجليزي", "Badge (English)")} htmlFor="p-ben"><TextInput id="p-ben" value={d.badge_en} onChange={(v) => set("badge_en", v)} ltr /></Field>
              <Field label={tr("كلمات بحث إضافية", "Extra search words")} hint={tr("مفصولة بفاصلة — بتساعد العميل يلاقي المنتج", "Comma separated — help customers find it")} span htmlFor="p-kw"><TextInput id="p-kw" value={d.keywords} onChange={(v) => set("keywords", v)} placeholder={tr("مثلاً: عروسة، فندقي", "e.g. bridal, hotel")} /></Field>
            </div>
            <div className="flex flex-col gap-1 rounded-xl bg-soft p-2">
              {([["is_active", tr("معروض في المتجر", "Live in the store"), tr("لو مقفول، المنتج مش هيظهر للعملاء", "When off, customers won't see it")], ["is_new", tr("علامة «جديد»", "“New” label"), ""], ["is_featured", tr("يظهر في الأكتر مبيعاً", "Show in best sellers"), ""]] as const).map(([k, l, h]) => (
                <div key={k} className="flex min-h-12 items-center justify-between gap-3 px-2">
                  <span className="flex flex-col"><span className="text-[15px] font-semibold">{l}</span>{h && <span className="text-xs text-muted">{h}</span>}</span>
                  <Switch on={d[k]} onChange={(v) => set(k, v)} label={l} />
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>

      <Confirm
        open={!!del} onClose={() => setDel(null)} busy={busy}
        title={tr("حذف المنتج؟", "Delete product?")}
        text={tr(`«${del?.name_ar ?? ""}» هيتشال من المتجر نهائياً ومش هيرجع. ولو الهدف إيقاف مؤقت، الإخفاء أحسن.`, `“${del?.name_en ?? ""}” will be removed permanently. To pause it, hiding is better.`)}
        confirmLabel={tr("حذف نهائي", "Delete permanently")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={() => remove(false)}
        extra={<button type="button" onClick={() => remove(true)} disabled={busy} className={btn.secondary}><EyeSlashIcon className="size-[18px]" />{tr("إخفاء بدل الحذف", "Hide instead")}</button>}
      />
    </>
  );
}
