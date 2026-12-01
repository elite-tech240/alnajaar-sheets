"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowPathIcon, MegaphoneIcon, PencilSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { Coupon } from "@/lib/types";
import { DEFAULT_OFFERS, withDefaults, type AutoOffers } from "@/lib/settings";
import { useAdmin } from "@/components/admin/AdminShell";
import { btn, Card, Chips, Confirm, Empty, Field, isMissingTable, Modal, PageHead, SaveBar, SetupNotice, Skeleton, Switch, TextInput, useToast } from "@/components/admin/ui";

type Draft = { id?: string; code: string; kind: Coupon["kind"]; value: string; min_total: string; starts_at: string; ends_at: string; max_uses: string; is_active: boolean };

export default function Offers() {
  const { tr, lang } = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<"coupons" | "auto">("coupons");
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Coupon | null>(null);
  const [offers, setOffers] = useState<AutoOffers>(DEFAULT_OFFERS);
  const [saved, setSaved] = useState<AutoOffers>(DEFAULT_OFFERS);

  const load = useCallback(async () => {
    const sb = browserClient();
    const [c, s] = await Promise.all([sb.from("coupons").select("*").order("created_at", { ascending: false }), sb.from("store_settings").select("value").eq("key", "offers").maybeSingle()]);
    setMissing(isMissingTable(c.error) || isMissingTable(s.error));
    setCoupons((c.data ?? []) as Coupon[]);
    const o = withDefaults("offers", (s.data as { value?: unknown } | null)?.value);
    setOffers(o);
    setSaved(o);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  const open = (c?: Coupon) => {
    setErrs({});
    setDraft(c ? { id: c.id, code: c.code, kind: c.kind, value: String(c.value), min_total: c.min_total ? String(c.min_total) : "", starts_at: c.starts_at ?? "", ends_at: c.ends_at ?? "", max_uses: c.max_uses ? String(c.max_uses) : "", is_active: c.is_active } : { code: "", kind: "percent", value: "10", min_total: "", starts_at: "", ends_at: "", max_uses: "", is_active: true });
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setDraft((d) => (d ? { ...d, [k]: v } : d)); if (errs[k]) setErrs((e) => ({ ...e, [k]: "" })); };
  const gen = () => set("code", "ALN" + Math.random().toString(36).slice(2, 7).toUpperCase().replace(/[^A-Z0-9]/g, "7"));

  async function save() {
    if (!draft) return;
    const e: Record<string, string> = {};
    const code = draft.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(code)) e.code = tr("من 4 لـ 16 حرف إنجليزي أو رقم، من غير مسافات", "4–16 English letters or digits, no spaces");
    else if ((coupons ?? []).some((c) => c.code === code && c.id !== draft.id)) e.code = tr("الكود ده مستخدم قبل كده", "This code already exists");
    const v = Number(draft.value);
    if (draft.kind === "percent" && !(v >= 1 && v <= 90)) e.value = tr("النسبة من 1 لـ 90٪", "Between 1% and 90%");
    if (draft.kind === "fixed" && !(v > 0)) e.value = tr("المبلغ لازم يكون أكبر من صفر", "Amount must be more than zero");
    if (draft.starts_at && draft.ends_at && draft.ends_at < draft.starts_at) e.ends_at = tr("تاريخ النهاية قبل البداية", "End date is before the start");
    if (draft.max_uses && !(Number(draft.max_uses) >= 1)) e.max_uses = tr("رقم صحيح أكبر من صفر", "A whole number above zero");
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const row = { ...(draft.id ? { id: draft.id } : {}), code, kind: draft.kind, value: draft.kind === "free_ship" ? 0 : v, min_total: Number(draft.min_total) || 0, starts_at: draft.starts_at || null, ends_at: draft.ends_at || null, max_uses: draft.max_uses ? Number(draft.max_uses) : null, is_active: draft.is_active };
    const { error } = await browserClient().from("coupons").upsert(row);
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("الكوبونات محتاجة تحديث قاعدة البيانات الأول.", "Coupons need the database update first.") : error.code === "23505" ? tr("الكود ده مستخدم قبل كده.", "This code already exists.") : tr("مقدرناش نحفظ الكوبون.", "Couldn't save the coupon."), "err");
    toast(draft.id ? tr("اتحفظ الكوبون", "Coupon saved") : tr(`الكوبون ${code} جاهز`, `Coupon ${code} is ready`));
    setDraft(null);
    void load();
  }

  async function toggle(c: Coupon) {
    setCoupons((cs) => cs?.map((x) => (x.id === c.id ? { ...x, is_active: !c.is_active } : x)) ?? null);
    const { error } = await browserClient().from("coupons").update({ is_active: !c.is_active }).eq("id", c.id);
    if (error) { toast(tr("مقدرناش نغيّر الحالة.", "Couldn't change the status."), "err"); void load(); }
  }
  async function remove() {
    if (!del) return;
    setBusy(true);
    const { error } = await browserClient().from("coupons").delete().eq("id", del.id);
    setBusy(false);
    if (error) return toast(tr("مقدرناش نحذف الكوبون.", "Couldn't delete the coupon."), "err");
    toast(tr("الكوبون اتحذف", "Coupon deleted"));
    setDel(null);
    void load();
  }

  async function saveOffers() {
    setBusy(true);
    const { error } = await browserClient().from("store_settings").upsert({ key: "offers", value: offers, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("العروض التلقائية محتاجة تحديث قاعدة البيانات الأول.", "Automatic offers need the database update first.") : tr("مقدرناش نحفظ.", "Couldn't save."), "err");
    setSaved(offers);
    toast(tr("العروض اتحفظت واتنشرت في المتجر", "Offers saved and live in the store"));
  }

  const discount = (c: Coupon) => (c.kind === "percent" ? `${c.value}٪` : c.kind === "fixed" ? formatPrice(Number(c.value), lang) : tr("توصيل مجاني", "Free delivery"));
  const validity = (c: Coupon) => (c.starts_at || c.ends_at ? `${c.starts_at ?? "…"} → ${c.ends_at ?? "…"}` : tr("مفتوح", "Open-ended"));
  const d = draft;
  const dirty = JSON.stringify(offers) !== JSON.stringify(saved);

  return (
    <>
      <PageHead title={tr("العروض والكوبونات", "Offers & coupons")} actions={tab === "coupons" ? <button type="button" onClick={() => open()} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("كوبون جديد", "New coupon")}</button> : undefined} />
      {missing && <SetupNotice tr={tr} />}
      <div className="mb-4"><Chips label={tr("نوع العروض", "Offer type")} value={tab} onChange={setTab} items={[{ key: "coupons", label: tr("الكوبونات", "Coupons") }, { key: "auto", label: tr("العروض التلقائية", "Automatic offers") }]} /></div>

      {tab === "coupons" ? (
        <Card className="!p-0 overflow-hidden">
          {!coupons ? <div className="p-5"><Skeleton rows={3} /></div> : coupons.length === 0 ? (
            <Empty icon={<MegaphoneIcon className="size-7" />} title={tr("لسه مفيش كوبونات", "No coupons yet")} text={tr("الكوبون بيكتبه العميل في السلة عشان ياخد الخصم.", "Customers enter a coupon in the cart to get the discount.")} action={<button type="button" onClick={() => open()} className={btn.primary}>{tr("كوبون جديد", "New coupon")}</button>} />
          ) : (
            <table className="w-full border-collapse text-[15px]">
              <thead className="hidden bg-soft text-sm text-muted md:table-header-group"><tr>{[tr("الكود", "Code"), tr("الخصم", "Discount"), tr("الشروط", "Conditions"), tr("الاستخدام", "Usage"), tr("الصلاحية", "Validity"), tr("شغّال", "Active"), ""].map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="grid grid-cols-[1fr_auto] gap-1 border-t border-line px-4 py-3 md:table-row md:p-0">
                    <td className="md:px-4 md:py-3"><code className="rounded-md bg-soft px-2 py-1 font-mono text-sm font-bold" dir="ltr">{c.code}</code></td>
                    <td className="font-bold md:px-4 md:py-3">{discount(c)}</td>
                    <td className="text-sm md:px-4 md:py-3">{c.min_total ? tr(`طلب فوق ${formatPrice(Number(c.min_total), lang)}`, `Orders over ${formatPrice(Number(c.min_total), lang)}`) : tr("أي طلب", "Any order")}</td>
                    <td className="text-sm text-muted md:px-4 md:py-3">{c.used}{c.max_uses ? ` / ${c.max_uses}` : tr(" · من غير حد", " · no limit")}</td>
                    <td className="text-sm text-muted md:px-4 md:py-3" dir="ltr">{validity(c)}</td>
                    <td className="md:px-4 md:py-3"><Switch on={c.is_active} onChange={() => toggle(c)} label={tr(`تشغيل ${c.code}`, `Activate ${c.code}`)} /></td>
                    <td className="md:px-4 md:py-3"><span className="flex justify-end gap-1">
                      <button type="button" onClick={() => open(c)} aria-label={tr(`تعديل ${c.code}`, `Edit ${c.code}`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                      <button type="button" onClick={() => setDel(c)} aria-label={tr(`حذف ${c.code}`, `Delete ${c.code}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                    </span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3"><div><h2 className="m-0 text-lg font-bold">{tr("توصيل مجاني", "Free delivery")}</h2><p className="m-0 text-sm text-muted">{tr("لكل الطلبات فوق مبلغ معيّن", "For every order above an amount")}</p></div><Switch on={offers.freeShipOver.on} onChange={(on) => setOffers({ ...offers, freeShipOver: { ...offers.freeShipOver, on } })} label={tr("توصيل مجاني", "Free delivery")} /></div>
              <Field label={tr("للطلبات فوق (ج.م)", "For orders over (EGP)")} htmlFor="o-fs"><TextInput id="o-fs" type="number" min={0} value={offers.freeShipOver.value} disabled={!offers.freeShipOver.on} onChange={(v) => setOffers({ ...offers, freeShipOver: { ...offers.freeShipOver, value: Number(v) || 0 } })} ltr /></Field>
            </Card>
            <Card className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3"><div><h2 className="m-0 text-lg font-bold">{tr("خصم أول طلب", "First-order discount")}</h2><p className="m-0 text-sm text-muted">{tr("بيظهر في خانة الاشتراك في الرئيسية", "Shown in the home sign-up box")}</p></div><Switch on={offers.firstOrder.on} onChange={(on) => setOffers({ ...offers, firstOrder: { ...offers.firstOrder, on } })} label={tr("خصم أول طلب", "First-order discount")} /></div>
              <Field label={tr("نسبة الخصم ٪", "Discount %")} htmlFor="o-fo"><TextInput id="o-fo" type="number" min={1} max={50} value={offers.firstOrder.percent} disabled={!offers.firstOrder.on} onChange={(v) => setOffers({ ...offers, firstOrder: { ...offers.firstOrder, percent: Math.min(50, Number(v) || 0) } })} ltr /></Field>
            </Card>
            <Card className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3"><div><h2 className="m-0 text-lg font-bold">{tr("خصم الكمية", "Quantity discount")}</h2><p className="m-0 text-sm text-muted">{tr("بيتحسب لوحده في السلة", "Applied automatically in the cart")}</p></div><Switch on={offers.bundle.on} onChange={(on) => setOffers({ ...offers, bundle: { ...offers.bundle, on } })} label={tr("خصم الكمية", "Quantity discount")} /></div>
              <div className="grid grid-cols-2 gap-3">
                <Field label={tr("من كام قطعة", "From pieces")} htmlFor="o-bm"><TextInput id="o-bm" type="number" min={2} value={offers.bundle.min} disabled={!offers.bundle.on} onChange={(v) => setOffers({ ...offers, bundle: { ...offers.bundle, min: Math.max(2, Number(v) || 2) } })} ltr /></Field>
                <Field label={tr("الخصم ٪", "Discount %")} htmlFor="o-bp"><TextInput id="o-bp" type="number" min={1} max={50} value={offers.bundle.percent} disabled={!offers.bundle.on} onChange={(v) => setOffers({ ...offers, bundle: { ...offers.bundle, percent: Math.min(50, Number(v) || 0) } })} ltr /></Field>
              </div>
            </Card>
          </div>
          <p className="m-0 mt-4 text-sm text-muted">{tr("لو العميل عنده كوبون وخصم كمية، بياخد الأكبر فيهم بس.", "If a customer has both a coupon and a quantity discount, only the bigger one applies.")}</p>
          <SaveBar dirty={dirty} busy={busy} onSave={saveOffers} onDiscard={() => setOffers(saved)} tr={tr} />
        </>
      )}

      <Modal open={!!d} onClose={() => setDraft(null)} busy={busy} title={d?.id ? tr("تعديل كوبون", "Edit coupon") : tr("كوبون جديد", "New coupon")} footer={<>
        <button type="button" onClick={() => setDraft(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={save} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : d?.id ? tr("حفظ", "Save") : tr("إنشاء الكوبون", "Create coupon")}</button>
      </>}>
        {d && (
          <>
            <Field label={tr("الكود", "Code")} required error={errs.code} hint={tr("حروف إنجليزي وأرقام — العميل بيكتبه في السلة", "English letters and digits — typed by the customer in the cart")} htmlFor="cp-code">
              <span className="flex gap-2"><TextInput id="cp-code" value={d.code} onChange={(v) => set("code", v.toUpperCase().replace(/\s/g, ""))} error={errs.code} placeholder="SUMMER15" maxLength={16} ltr /><button type="button" onClick={gen} className={`${btn.secondary} flex-none`}><ArrowPathIcon className="size-[18px]" />{tr("توليد", "Generate")}</button></span>
            </Field>
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 text-sm font-semibold">{tr("نوع الخصم", "Discount type")}</legend>
              <div className="flex flex-wrap gap-2">{([["percent", tr("نسبة ٪", "Percent %")], ["fixed", tr("مبلغ ثابت", "Fixed amount")], ["free_ship", tr("توصيل مجاني", "Free delivery")]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={d.kind === k} onClick={() => set("kind", k)} className={`min-h-11 rounded-full border-[1.5px] px-4 text-sm font-semibold ${d.kind === k ? "border-ink bg-ink text-white" : "border-line"}`}>{l}</button>)}</div>
            </fieldset>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {d.kind !== "free_ship" && <Field label={d.kind === "percent" ? tr("النسبة ٪", "Percent %") : tr("المبلغ (ج.م)", "Amount (EGP)")} required error={errs.value} htmlFor="cp-v"><TextInput id="cp-v" type="number" min={1} value={d.value} onChange={(v) => set("value", v)} error={errs.value} ltr /></Field>}
              <Field label={tr("أقل قيمة للطلب (ج.م)", "Minimum order (EGP)")} hint={tr("فاضي = أي طلب", "Empty = any order")} htmlFor="cp-min"><TextInput id="cp-min" type="number" min={0} value={d.min_total} onChange={(v) => set("min_total", v)} ltr /></Field>
              <Field label={tr("يبدأ من", "Starts")} htmlFor="cp-s"><TextInput id="cp-s" type="date" value={d.starts_at} onChange={(v) => set("starts_at", v)} ltr /></Field>
              <Field label={tr("ينتهي في", "Ends")} error={errs.ends_at} htmlFor="cp-e"><TextInput id="cp-e" type="date" value={d.ends_at} onChange={(v) => set("ends_at", v)} error={errs.ends_at} ltr /></Field>
              <Field label={tr("أقصى عدد استخدام", "Usage limit")} error={errs.max_uses} hint={tr("فاضي = من غير حد", "Empty = no limit")} htmlFor="cp-m"><TextInput id="cp-m" type="number" min={1} value={d.max_uses} onChange={(v) => set("max_uses", v)} error={errs.max_uses} ltr /></Field>
            </div>
            <div className="flex min-h-12 items-center justify-between rounded-xl bg-soft px-3"><span className="text-[15px] font-semibold">{tr("الكوبون شغّال", "Coupon active")}</span><Switch on={d.is_active} onChange={(v) => set("is_active", v)} label={tr("الكوبون شغّال", "Coupon active")} /></div>
          </>
        )}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} busy={busy} title={tr(`حذف ${del?.code ?? ""}؟`, `Delete ${del?.code ?? ""}?`)} text={tr("الكود هيبطل يشتغل في السلة على طول. الطلبات القديمة اللي استخدمته مش هتتأثر.", "The code stops working in the cart right away. Past orders aren't affected.")} confirmLabel={tr("حذف الكوبون", "Delete coupon")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={remove} />
    </>
  );
}
