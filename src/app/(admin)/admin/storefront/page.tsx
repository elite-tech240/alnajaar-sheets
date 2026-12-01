"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownIcon, ArrowTopRightOnSquareIcon, ArrowUpIcon, EyeIcon, PencilSquareIcon, PhotoIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { browserClient, imageUrl } from "@/lib/supabase";
import { DEFAULT_STOREFRONT, SECTION_LABEL, withDefaults, type Faq, type Slide, type Storefront as SF } from "@/lib/settings";
import { useAdmin } from "@/components/admin/AdminShell";
import { btn, Card, Confirm, Field, isMissingTable, Modal, PageHead, SaveBar, SetupNotice, Skeleton, Switch, TextInput, uid, useToast } from "@/components/admin/ui";

const move = <T,>(list: T[], i: number, dir: -1 | 1) => { const a = [...list]; [a[i], a[i + dir]] = [a[i + dir], a[i]]; return a; };

export default function Storefront() {
  const { tr, lang } = useAdmin();
  const toast = useToast();
  const [sf, setSf] = useState<SF | null>(null);
  const [saved, setSaved] = useState<SF | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slide, setSlide] = useState<Slide | null>(null);
  const [faq, setFaq] = useState<Faq | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [del, setDel] = useState<{ kind: "slide" | "faq"; id: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await browserClient().from("store_settings").select("value").eq("key", "storefront").maybeSingle();
    setMissing(isMissingTable(error));
    const v = withDefaults("storefront", (data as { value?: unknown } | null)?.value);
    setSf(v);
    setSaved(v);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  async function publish() {
    if (!sf) return;
    if (sf.bar.on && (!sf.bar.text.ar.trim() || !sf.bar.text.en.trim())) return toast(tr("نص شريط الإعلان مطلوب بالعربي والإنجليزي", "The announcement needs Arabic and English text"), "err");
    if (!sf.slides.some((s) => s.active)) return toast(tr("لازم شريحة واحدة على الأقل تكون ظاهرة", "At least one slide must be visible"), "err");
    setBusy(true);
    const { error } = await browserClient().from("store_settings").upsert({ key: "storefront", value: sf, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("واجهة المتجر محتاجة تحديث قاعدة البيانات الأول.", "The storefront needs the database update first.") : tr("مقدرناش ننشر التغييرات.", "Couldn't publish the changes."), "err");
    setSaved(sf);
    toast(tr("اتنشر — التغييرات هتظهر في المتجر خلال دقيقة", "Published — changes appear in the store within a minute"));
  }

  async function upload(files: FileList | null) {
    const f = files?.[0];
    if (!f || !slide) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) return toast(tr("الصورة لازم JPG أو PNG وأقل من 5 ميجا.", "Use a JPG or PNG under 5 MB."), "err");
    setUploading(true);
    const path = `banners/${crypto.randomUUID()}.${f.type.split("/")[1].replace("jpeg", "jpg")}`;
    const { error } = await browserClient().storage.from("product-images").upload(path, f, { contentType: f.type });
    setUploading(false);
    if (error) return toast(tr("مقدرناش نرفع الصورة.", "Couldn't upload the image."), "err");
    setSlide({ ...slide, img: process.env.NEXT_PUBLIC_DEMO_DATA === "1" ? URL.createObjectURL(f) : path });
    setErrs((e) => ({ ...e, img: "" }));
  }

  function saveSlide() {
    if (!slide || !sf) return;
    const e: Record<string, string> = {};
    if (!slide.img) e.img = tr("صورة الشريحة مطلوبة", "A slide image is required");
    if (!slide.title.ar.trim()) e.tar = tr("العنوان بالعربي مطلوب", "Arabic title is required");
    if (!slide.title.en.trim()) e.ten = tr("العنوان بالإنجليزي مطلوب", "English title is required");
    if (!slide.cta.ar.trim() || !slide.cta.en.trim()) e.cta = tr("نص الزرار مطلوب باللغتين", "Button text is required in both languages");
    if (!slide.href.trim()) e.href = tr("الزرار لازم يودّي لصفحة", "The button needs a link");
    setErrs(e);
    if (Object.keys(e).length) return;
    const exists = sf.slides.some((s) => s.id === slide.id);
    setSf({ ...sf, slides: exists ? sf.slides.map((s) => (s.id === slide.id ? slide : s)) : [...sf.slides, slide] });
    setSlide(null);
  }
  function saveFaq() {
    if (!faq || !sf) return;
    const e: Record<string, string> = {};
    if (!faq.q.ar.trim() || !faq.q.en.trim()) e.q = tr("السؤال مطلوب باللغتين", "The question is required in both languages");
    if (!faq.a.ar.trim() || !faq.a.en.trim()) e.a = tr("الإجابة مطلوبة باللغتين", "The answer is required in both languages");
    setErrs(e);
    if (Object.keys(e).length) return;
    const exists = sf.faq.some((f) => f.id === faq.id);
    setSf({ ...sf, faq: exists ? sf.faq.map((f) => (f.id === faq.id ? faq : f)) : [...sf.faq, faq] });
    setFaq(null);
  }

  if (!sf) return <Skeleton rows={6} />;
  const dirty = JSON.stringify(sf) !== JSON.stringify(saved);
  const L2 = (k: "ar" | "en") => (k === "ar" ? tr("بالعربي", "Arabic") : tr("بالإنجليزي", "English"));
  const linkOptions = [["/shop", tr("كل المنتجات", "All products")], ["/shop?sale=1", tr("العروض", "Offers")], ["/search", tr("البحث", "Search")], ["#finder", tr("مساعدة في الاختيار", "Help me choose")]];

  return (
    <>
      <PageHead title={tr("واجهة المتجر", "Storefront")} sub={<>{tr("كل اللي في الصفحة دي بيظهر في المتجر بعد «حفظ ونشر». ", "Everything here appears in the store after “Save & publish”. ")}<a href={`/${lang}`} target="_blank" rel="noreferrer" className="font-semibold text-gold-text underline underline-offset-4">{tr("عرض المتجر ↗", "View store ↗")}</a></>} actions={<a href={`/${lang}`} target="_blank" rel="noreferrer" className={btn.secondary}><EyeIcon className="size-[18px]" />{tr("معاينة المتجر", "Preview store")}</a>} />
      {missing && <SetupNotice tr={tr} />}
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-4">
          <div><h2 className="m-0 text-lg font-bold">{tr("شريط الإعلان", "Announcement bar")}</h2><p className="m-0 text-sm text-muted">{tr("الشريط الكحلي اللي فوق كل صفحات المتجر", "The navy strip above every store page")}</p></div>
          <div className="flex min-h-11 items-center justify-between"><span className="text-[15px] font-semibold">{tr("إظهار شريط الإعلان", "Show the announcement bar")}</span><Switch on={sf.bar.on} onChange={(on) => setSf({ ...sf, bar: { ...sf.bar, on } })} label={tr("إظهار شريط الإعلان", "Show the announcement bar")} /></div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {(["ar", "en"] as const).map((k) => <Field key={k} label={tr("النص ", "Text ") + L2(k)} htmlFor={`bar-${k}`}><TextInput id={`bar-${k}`} value={sf.bar.text[k]} onChange={(v) => setSf({ ...sf, bar: { ...sf.bar, text: { ...sf.bar.text, [k]: v } } })} disabled={!sf.bar.on} maxLength={120} dir={k === "ar" ? "rtl" : "ltr"} /></Field>)}
          </div>
          {sf.bar.on && <div aria-hidden="true" className="rounded-lg bg-ink px-4 py-2.5 text-center text-sm text-white">{sf.bar.text[lang] || "…"}</div>}
        </Card>

        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="m-0 text-lg font-bold">{tr("بانر الصفحة الرئيسية", "Home page banner")}</h2><p className="m-0 text-sm text-muted">{tr("الشرايح بتتقلب بالترتيب ده", "Slides rotate in this order")}</p></div>
            <button type="button" onClick={() => { setErrs({}); setSlide({ id: uid(), img: "", href: "/shop", active: true, tag: { ar: "", en: "" }, title: { ar: "", en: "" }, text: { ar: "", en: "" }, cta: { ar: "تسوّق دلوقتي", en: "Shop now" } }); }} className={btn.secondary}><PlusIcon className="size-[18px]" />{tr("شريحة جديدة", "New slide")}</button>
          </div>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {sf.slides.map((s, i) => {
              const img = imageUrl(s.img);
              return (
                <li key={s.id} className={`flex flex-wrap items-center gap-3 rounded-xl border border-line p-2.5 ${s.active ? "" : "opacity-60"}`}>
                  <span className="w-5 text-center text-sm font-bold text-muted">{i + 1}</span>
                  <span className="relative h-14 w-24 flex-none overflow-hidden rounded-lg bg-soft">{img && <Image src={img} alt="" fill sizes="96px" className="object-cover" unoptimized={img.startsWith("blob:")} />}</span>
                  <span className="flex min-w-0 flex-1 flex-col"><b className="truncate">{s.title[lang]}</b><span className="truncate text-xs text-muted">{tr("الزرار: ", "Button: ")}{s.cta[lang]} → {s.href}</span></span>
                  <span className="flex items-center gap-1">
                    <Switch on={s.active} onChange={(active) => setSf({ ...sf, slides: sf.slides.map((x) => (x.id === s.id ? { ...x, active } : x)) })} label={tr(`إظهار الشريحة ${i + 1}`, `Show slide ${i + 1}`)} />
                    <button type="button" disabled={i === 0} onClick={() => setSf({ ...sf, slides: move(sf.slides, i, -1) })} aria-label={tr(`تحريك الشريحة ${i + 1} لفوق`, `Move slide ${i + 1} up`)} className={btn.icon}><ArrowUpIcon className="size-[18px]" /></button>
                    <button type="button" disabled={i === sf.slides.length - 1} onClick={() => setSf({ ...sf, slides: move(sf.slides, i, 1) })} aria-label={tr(`تحريك الشريحة ${i + 1} لتحت`, `Move slide ${i + 1} down`)} className={btn.icon}><ArrowDownIcon className="size-[18px]" /></button>
                    <button type="button" onClick={() => { setErrs({}); setSlide(s); }} aria-label={tr(`تعديل الشريحة ${i + 1}`, `Edit slide ${i + 1}`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                    <button type="button" disabled={sf.slides.length < 2} onClick={() => setDel({ kind: "slide", id: s.id })} aria-label={tr(`حذف الشريحة ${i + 1}`, `Delete slide ${i + 1}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                  </span>
                </li>
              );
            })}
          </ol>
        </Card>

        <Card className="flex flex-col gap-4">
          <div><h2 className="m-0 text-lg font-bold">{tr("أقسام الصفحة الرئيسية", "Home page sections")}</h2><p className="m-0 text-sm text-muted">{tr("إظهار وإخفاء الأقسام وترتيبها تحت البانر", "Show, hide and order the sections under the banner")}</p></div>
          <ol className="m-0 flex list-none flex-col gap-1 p-0">
            {sf.sections.map((s, i) => (
              <li key={s.key} className="flex min-h-12 items-center gap-3 rounded-xl px-2 hover:bg-soft">
                <span className="w-5 text-center text-sm font-bold text-muted">{i + 1}</span>
                <span className={`flex-1 text-[15px] ${s.on ? "font-semibold" : "text-muted"}`}>{SECTION_LABEL[s.key][lang]}</span>
                <button type="button" disabled={i === 0} onClick={() => setSf({ ...sf, sections: move(sf.sections, i, -1) })} aria-label={tr(`تحريك ${SECTION_LABEL[s.key].ar} لفوق`, `Move ${SECTION_LABEL[s.key].en} up`)} className={btn.icon}><ArrowUpIcon className="size-[18px]" /></button>
                <button type="button" disabled={i === sf.sections.length - 1} onClick={() => setSf({ ...sf, sections: move(sf.sections, i, 1) })} aria-label={tr(`تحريك ${SECTION_LABEL[s.key].ar} لتحت`, `Move ${SECTION_LABEL[s.key].en} down`)} className={btn.icon}><ArrowDownIcon className="size-[18px]" /></button>
                <Switch on={s.on} onChange={(on) => setSf({ ...sf, sections: sf.sections.map((x) => (x.key === s.key ? { ...x, on } : x)) })} label={tr(`إظهار ${SECTION_LABEL[s.key].ar}`, `Show ${SECTION_LABEL[s.key].en}`)} />
              </li>
            ))}
          </ol>
        </Card>

        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="m-0 text-lg font-bold">{tr("الأسئلة المتكررة", "FAQ")}</h2><p className="m-0 text-sm text-muted">{tr("بتظهر في الرئيسية وصفحة المساعدة", "Shown on the home and help pages")}</p></div>
            <button type="button" onClick={() => { setErrs({}); setFaq({ id: uid(), q: { ar: "", en: "" }, a: { ar: "", en: "" } }); }} className={btn.secondary}><PlusIcon className="size-[18px]" />{tr("سؤال جديد", "New question")}</button>
          </div>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {sf.faq.map((f, i) => (
              <li key={f.id} className="flex items-center gap-2 rounded-xl border border-line p-3">
                <span className="flex min-w-0 flex-1 flex-col"><b className="truncate">{f.q[lang]}</b><span className="truncate text-sm text-muted">{f.a[lang]}</span></span>
                <button type="button" disabled={i === 0} onClick={() => setSf({ ...sf, faq: move(sf.faq, i, -1) })} aria-label={tr(`تحريك السؤال ${i + 1} لفوق`, `Move question ${i + 1} up`)} className={btn.icon}><ArrowUpIcon className="size-[18px]" /></button>
                <button type="button" disabled={i === sf.faq.length - 1} onClick={() => setSf({ ...sf, faq: move(sf.faq, i, 1) })} aria-label={tr(`تحريك السؤال ${i + 1} لتحت`, `Move question ${i + 1} down`)} className={btn.icon}><ArrowDownIcon className="size-[18px]" /></button>
                <button type="button" onClick={() => { setErrs({}); setFaq(f); }} aria-label={tr(`تعديل السؤال ${i + 1}`, `Edit question ${i + 1}`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                <button type="button" onClick={() => setDel({ kind: "faq", id: f.id })} aria-label={tr(`حذف السؤال ${i + 1}`, `Delete question ${i + 1}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => setSf({ ...sf, faq: DEFAULT_STOREFRONT.faq })} className={`${btn.ghost} self-start text-muted`}>{tr("رجوع للأسئلة الافتراضية", "Restore default questions")}</button>
        </Card>
      </div>
      <SaveBar dirty={dirty} busy={busy} onSave={publish} onDiscard={() => setSf(saved)} tr={tr} />

      <Modal open={!!slide} onClose={() => setSlide(null)} width={680} title={slide && sf.slides.some((s) => s.id === slide.id) ? tr("تعديل شريحة", "Edit slide") : tr("شريحة جديدة", "New slide")} intro={tr("التعديل بيتحفظ في الصفحة، وبيظهر في المتجر بعد «حفظ ونشر».", "Edits are kept on this page and go live after “Save & publish”.")} footer={<>
        <button type="button" onClick={() => setSlide(null)} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={saveSlide} disabled={uploading} className={btn.primary}>{tr("تم", "Done")}</button>
      </>}>
        {slide && (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{tr("الصورة", "Image")}<span aria-hidden="true" className="text-sale"> *</span></span>
              <button type="button" onClick={() => file.current?.click()} disabled={uploading} className="relative flex aspect-[16/7] w-full items-center justify-center overflow-hidden rounded-xl border-[1.5px] border-dashed border-line-2 bg-soft text-sm text-muted">
                {imageUrl(slide.img) ? <Image src={imageUrl(slide.img)!} alt="" fill sizes="640px" className="object-cover" unoptimized={slide.img.startsWith("blob:")} /> : <span className="flex flex-col items-center gap-1.5"><PhotoIcon className="size-7" />{uploading ? tr("بنرفع…", "Uploading…") : tr("رفع صورة — عرضية، 1600×700 أو أكبر", "Upload — landscape, 1600×700 or larger")}</span>}
                {slide.img && <span className="absolute end-2 bottom-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-text">{uploading ? tr("بنرفع…", "Uploading…") : tr("تغيير الصورة", "Change image")}</span>}
              </button>
              <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files)} />
              {errs.img && <span role="alert" className="text-[13px] font-semibold text-sale">{errs.img}</span>}
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {(["ar", "en"] as const).map((k) => (
                <div key={k} className="flex flex-col gap-3.5">
                  <Field label={tr("الشارة ", "Tag ") + L2(k)} hint={tr("كلمتين فوق العنوان", "A couple of words above the title")} htmlFor={`sl-tag-${k}`}><TextInput id={`sl-tag-${k}`} value={slide.tag[k]} onChange={(v) => setSlide({ ...slide, tag: { ...slide.tag, [k]: v } })} maxLength={30} dir={k === "ar" ? "rtl" : "ltr"} /></Field>
                  <Field label={tr("العنوان ", "Title ") + L2(k)} required error={k === "ar" ? errs.tar : errs.ten} htmlFor={`sl-title-${k}`}><TextInput id={`sl-title-${k}`} value={slide.title[k]} onChange={(v) => setSlide({ ...slide, title: { ...slide.title, [k]: v } })} maxLength={50} error={k === "ar" ? errs.tar : errs.ten} dir={k === "ar" ? "rtl" : "ltr"} /></Field>
                  <Field label={tr("الوصف ", "Text ") + L2(k)} htmlFor={`sl-text-${k}`}><TextInput id={`sl-text-${k}`} value={slide.text[k]} onChange={(v) => setSlide({ ...slide, text: { ...slide.text, [k]: v } })} maxLength={90} dir={k === "ar" ? "rtl" : "ltr"} /></Field>
                  <Field label={tr("نص الزرار ", "Button text ") + L2(k)} required error={errs.cta} htmlFor={`sl-cta-${k}`}><TextInput id={`sl-cta-${k}`} value={slide.cta[k]} onChange={(v) => setSlide({ ...slide, cta: { ...slide.cta, [k]: v } })} maxLength={24} dir={k === "ar" ? "rtl" : "ltr"} /></Field>
                </div>
              ))}
            </div>
            <Field label={tr("الزرار بيودّي على", "Button goes to")} required error={errs.href} hint={tr("صفحة من القائمة أو رابط زي /c/bedding-sets أو /p/اسم-المنتج", "A page from the list or a link like /c/bedding-sets or /p/product-name")} htmlFor="sl-href">
              <span className="flex flex-wrap gap-2">
                {linkOptions.map(([href, l]) => <button key={href} type="button" aria-pressed={slide.href === href} onClick={() => setSlide({ ...slide, href })} className={`min-h-10 rounded-full border-[1.5px] px-3.5 text-sm font-semibold ${slide.href === href ? "border-ink bg-ink text-white" : "border-line"}`}>{l}</button>)}
              </span>
              <TextInput id="sl-href" value={slide.href} onChange={(v) => setSlide({ ...slide, href: v })} error={errs.href} ltr />
            </Field>
            <a href={`/${lang}${slide.href.startsWith("/") ? slide.href : "/" + slide.href}`} target="_blank" rel="noreferrer" className={`${btn.ghost} self-start`}><ArrowTopRightOnSquareIcon className="size-4" />{tr("تجربة الرابط", "Test the link")}</a>
          </>
        )}
      </Modal>

      <Modal open={!!faq} onClose={() => setFaq(null)} width={640} title={faq && sf.faq.some((f) => f.id === faq.id) ? tr("تعديل سؤال", "Edit question") : tr("سؤال جديد", "New question")} footer={<>
        <button type="button" onClick={() => setFaq(null)} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={saveFaq} className={btn.primary}>{tr("تم", "Done")}</button>
      </>}>
        {faq && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {(["ar", "en"] as const).map((k) => (
              <div key={k} className="flex flex-col gap-3.5">
                <Field label={tr("السؤال ", "Question ") + L2(k)} required error={errs.q} htmlFor={`fq-q-${k}`}><TextInput id={`fq-q-${k}`} value={faq.q[k]} onChange={(v) => setFaq({ ...faq, q: { ...faq.q, [k]: v } })} dir={k === "ar" ? "rtl" : "ltr"} /></Field>
                <Field label={tr("الإجابة ", "Answer ") + L2(k)} required error={errs.a} htmlFor={`fq-a-${k}`}><textarea id={`fq-a-${k}`} rows={4} value={faq.a[k]} onChange={(e) => setFaq({ ...faq, a: { ...faq.a, [k]: e.target.value } })} dir={k === "ar" ? "rtl" : "ltr"} className="w-full rounded-xl border-[1.5px] border-line-2 px-3.5 py-2.5 text-[15px]" /></Field>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Confirm open={!!del} onClose={() => setDel(null)} title={del?.kind === "slide" ? tr("حذف الشريحة؟", "Delete slide?") : tr("حذف السؤال؟", "Delete question?")} text={tr("هيتشال من الصفحة، ومش هيختفي من المتجر غير بعد «حفظ ونشر».", "It's removed here and disappears from the store after “Save & publish”.")} confirmLabel={tr("حذف", "Delete")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={() => { if (!del) return; setSf(del.kind === "slide" ? { ...sf, slides: sf.slides.filter((s) => s.id !== del.id) } : { ...sf, faq: sf.faq.filter((f) => f.id !== del.id) }); setDel(null); }} />
    </>
  );
}
