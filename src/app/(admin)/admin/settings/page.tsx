"use client";

import { useCallback, useEffect, useState } from "react";
import { PencilSquareIcon, PlusIcon, TrashIcon, UserPlusIcon } from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { Zone } from "@/lib/types";
import { DEFAULT_STORE, withDefaults, type StoreInfo } from "@/lib/settings";
import { useAdmin } from "@/components/admin/AdminShell";
import { Badge, btn, Card, Chips, Confirm, Field, inputCls, isMissingTable, Modal, PageHead, SaveBar, SetupNotice, Skeleton, Switch, TextInput, useToast } from "@/components/admin/ui";

type Tab = "store" | "delivery" | "payment" | "policies" | "team";
type Invite = { id: string; email: string; role: "admin" | "orders" | "content"; created_at: string };
type ZoneDraft = { id?: string; name_ar: string; name_en: string; fee: string; free_over: string; is_active: boolean };

export default function Settings() {
  const { tr, lang, session } = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("store");
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [saved, setSaved] = useState<StoreInfo | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [zone, setZone] = useState<ZoneDraft | null>(null);
  const [delZone, setDelZone] = useState<Zone | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [inviting, setInviting] = useState(false);
  const [inv, setInv] = useState<{ email: string; role: Invite["role"] }>({ email: "", role: "orders" });
  const [delInv, setDelInv] = useState<Invite | null>(null);

  const load = useCallback(async () => {
    const sb = browserClient();
    const [s, z, i] = await Promise.all([sb.from("store_settings").select("value").eq("key", "store").maybeSingle(), sb.from("shipping_zones").select("*").order("sort"), sb.from("team_invites").select("*").order("created_at")]);
    setMissing(isMissingTable(s.error));
    const v = withDefaults("store", (s.data as { value?: unknown } | null)?.value);
    setStore(v);
    setSaved(v);
    setZones((z.data ?? []) as Zone[]);
    setInvites((i.data ?? []) as Invite[]);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  async function saveStore() {
    if (!store) return;
    const e: Record<string, string> = {};
    if (!store.name.ar.trim() || !store.name.en.trim()) e.name = tr("اسم المتجر مطلوب باللغتين", "Store name is required in both languages");
    if (store.whatsapp && !/^01[0125][0-9]{8}$/.test(store.whatsapp.replace(/\s/g, ""))) e.whatsapp = tr("رقم موبايل مصري من 11 رقم", "An 11-digit Egyptian mobile number");
    if (store.email && !/^\S+@\S+\.\S+$/.test(store.email)) e.email = tr("الإيميل مش صحيح", "The email isn't valid");
    for (const k of ["instagram", "facebook"] as const) if (store[k] && !/^https?:\/\//.test(store[k])) e[k] = tr("الرابط لازم يبدأ بـ https://", "The link must start with https://");
    if (!(store.returnDays >= 0)) e.returnDays = tr("عدد أيام صحيح", "A valid number of days");
    setErrs(e);
    if (Object.keys(e).length) { setTab(e.returnDays ? "policies" : "store"); return; }
    setBusy(true);
    const { error } = await browserClient().from("store_settings").upsert({ key: "store", value: { ...store, whatsapp: store.whatsapp.replace(/\s/g, "") }, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("الإعدادات محتاجة تحديث قاعدة البيانات الأول.", "Settings need the database update first.") : tr("مقدرناش نحفظ الإعدادات.", "Couldn't save settings."), "err");
    setSaved(store);
    toast(tr("الإعدادات اتحفظت", "Settings saved"));
  }

  async function saveZone() {
    if (!zone) return;
    const e: Record<string, string> = {};
    if (!zone.name_ar.trim()) e.zname_ar = tr("الاسم بالعربي مطلوب", "Arabic name is required");
    if (!zone.name_en.trim()) e.zname_en = tr("الاسم بالإنجليزي مطلوب", "English name is required");
    if (!(Number(zone.fee) >= 0) || zone.fee === "") e.fee = tr("مصاريف التوصيل مطلوبة (0 = مجاني)", "Delivery fee is required (0 = free)");
    if (zone.free_over && !(Number(zone.free_over) > 0)) e.free_over = tr("مبلغ أكبر من صفر", "An amount above zero");
    if ((zones ?? []).some((z) => z.id !== zone.id && z.name_ar.trim() === zone.name_ar.trim())) e.zname_ar = tr("المحافظة دي موجودة بالفعل", "This governorate already exists");
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const { error } = await browserClient().from("shipping_zones").upsert({ ...(zone.id ? { id: zone.id } : { sort: (zones?.length ?? 0) + 1 }), name_ar: zone.name_ar.trim(), name_en: zone.name_en.trim(), fee: Number(zone.fee), free_over: zone.free_over ? Number(zone.free_over) : null, is_active: zone.is_active });
    setBusy(false);
    if (error) return toast(tr("مقدرناش نحفظ منطقة التوصيل.", "Couldn't save the delivery area."), "err");
    toast(zone.id ? tr("اتحفظت منطقة التوصيل", "Delivery area saved") : tr("منطقة التوصيل اتضافت", "Delivery area added"));
    setZone(null);
    void load();
  }
  async function toggleZone(z: Zone) {
    setZones((zs) => zs?.map((x) => (x.id === z.id ? { ...x, is_active: !z.is_active } : x)) ?? null);
    const { error } = await browserClient().from("shipping_zones").update({ is_active: !z.is_active }).eq("id", z.id);
    if (error) { toast(tr("مقدرناش نغيّر الحالة.", "Couldn't change the status."), "err"); void load(); }
  }
  async function removeZone() {
    if (!delZone) return;
    setBusy(true);
    const { error } = await browserClient().from("shipping_zones").delete().eq("id", delZone.id);
    setBusy(false);
    if (error) return toast(tr("المنطقة دي عليها طلبات. ممكن إيقافها بدل الحذف.", "This area has orders. You can turn it off instead."), "err");
    toast(tr("منطقة التوصيل اتحذفت", "Delivery area deleted"));
    setDelZone(null);
    void load();
  }

  async function invite() {
    const email = inv.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErrs({ inv: tr("الإيميل مش صحيح", "The email isn't valid") });
    if (invites.some((i) => i.email === email) || email === session?.user.email) return setErrs({ inv: tr("الإيميل ده موجود في الفريق بالفعل", "This email is already on the team") });
    setBusy(true);
    const { error } = await browserClient().from("team_invites").insert({ email, role: inv.role });
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("الفريق محتاج تحديث قاعدة البيانات الأول.", "The team needs the database update first.") : tr("مقدرناش نبعت الدعوة.", "Couldn't send the invite."), "err");
    toast(tr(`اتسجّلت دعوة ${email}`, `Invite for ${email} recorded`));
    setInviting(false);
    setInv({ email: "", role: "orders" });
    void load();
  }
  async function removeInvite() {
    if (!delInv) return;
    setBusy(true);
    await browserClient().from("team_invites").delete().eq("id", delInv.id);
    setBusy(false);
    toast(tr("اتشال من الفريق", "Removed from the team"));
    setDelInv(null);
    void load();
  }

  if (!store) return <Skeleton rows={6} />;
  const dirty = JSON.stringify(store) !== JSON.stringify(saved);
  const set = <K extends keyof StoreInfo>(k: K, v: StoreInfo[K]) => { setStore({ ...store, [k]: v }); if (errs[k as string]) setErrs((e) => ({ ...e, [k]: "" })); };
  const roleLabel = { admin: tr("مدير", "Admin"), orders: tr("الطلبات بس", "Orders only"), content: tr("المحتوى والمنتجات", "Content & products") };

  return (
    <>
      <PageHead title={tr("الإعدادات", "Settings")} />
      {missing && <SetupNotice tr={tr} />}
      <div className="mb-5"><Chips label={tr("أقسام الإعدادات", "Settings sections")} value={tab} onChange={setTab} items={[{ key: "store", label: tr("بيانات المتجر", "Store details") }, { key: "delivery", label: tr("التوصيل", "Delivery") }, { key: "payment", label: tr("الدفع", "Payment") }, { key: "policies", label: tr("السياسات", "Policies") }, { key: "team", label: tr("فريق العمل", "Team") }]} /></div>

      {tab === "store" && (
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 text-lg font-bold">{tr("بيانات المتجر", "Store details")}</h2>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label={tr("اسم المتجر بالعربي", "Store name (Arabic)")} required error={errs.name} htmlFor="s-nar"><TextInput id="s-nar" value={store.name.ar} onChange={(v) => set("name", { ...store.name, ar: v })} dir="rtl" /></Field>
            <Field label={tr("اسم المتجر بالإنجليزي", "Store name (English)")} required htmlFor="s-nen"><TextInput id="s-nen" value={store.name.en} onChange={(v) => set("name", { ...store.name, en: v })} ltr /></Field>
            <Field label={tr("رقم الواتساب", "WhatsApp number")} error={errs.whatsapp} hint={tr("بيظهر في الفوتر وزرار المحادثة", "Shown in the footer and the chat button")} htmlFor="s-wa"><TextInput id="s-wa" type="tel" inputMode="numeric" value={store.whatsapp} onChange={(v) => set("whatsapp", v)} error={errs.whatsapp} placeholder="01X XXXX XXXX" ltr /></Field>
            <Field label={tr("الإيميل", "Email")} error={errs.email} htmlFor="s-em"><TextInput id="s-em" type="email" value={store.email} onChange={(v) => set("email", v)} error={errs.email} placeholder="hello@example.com" ltr /></Field>
            <Field label={tr("لينك إنستجرام", "Instagram link")} error={errs.instagram} htmlFor="s-ig"><TextInput id="s-ig" value={store.instagram} onChange={(v) => set("instagram", v)} error={errs.instagram} placeholder="https://instagram.com/…" ltr /></Field>
            <Field label={tr("لينك فيسبوك", "Facebook link")} error={errs.facebook} htmlFor="s-fb"><TextInput id="s-fb" value={store.facebook} onChange={(v) => set("facebook", v)} error={errs.facebook} placeholder="https://facebook.com/…" ltr /></Field>
          </div>
        </Card>
      )}

      {tab === "delivery" && (
        <Card className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div><h2 className="m-0 text-lg font-bold">{tr("مناطق التوصيل", "Delivery areas")}</h2><p className="m-0 text-sm text-muted">{tr("العميل بيختار المحافظة في الدفع، والمصاريف بتتحسب لوحدها.", "Customers pick a governorate at checkout and the fee is added automatically.")}</p></div>
            <button type="button" onClick={() => { setErrs({}); setZone({ name_ar: "", name_en: "", fee: "", free_over: "", is_active: true }); }} className={btn.secondary}><PlusIcon className="size-[18px]" />{tr("منطقة جديدة", "New area")}</button>
          </div>
          {!zones ? <div className="p-5"><Skeleton rows={3} /></div> : (
            <table className="w-full border-collapse text-[15px]">
              <thead className="hidden bg-soft text-sm text-muted md:table-header-group"><tr>{[tr("المحافظة", "Governorate"), tr("مصاريف التوصيل", "Fee"), tr("مجاني فوق", "Free over"), tr("متاحة", "Available"), ""].map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id} className="grid grid-cols-[1fr_auto] gap-1 border-t border-line px-4 py-3 md:table-row md:p-0">
                    <td className="font-semibold md:px-4 md:py-3">{lang === "ar" ? z.name_ar : z.name_en}</td>
                    <td className="text-sm md:px-4 md:py-3 md:text-[15px]">{Number(z.fee) ? formatPrice(Number(z.fee), lang) : tr("مجاني", "Free")}</td>
                    <td className="text-sm text-muted md:px-4 md:py-3">{z.free_over ? formatPrice(Number(z.free_over), lang) : "—"}</td>
                    <td className="md:px-4 md:py-3"><Switch on={z.is_active} onChange={() => toggleZone(z)} label={tr(`التوصيل لـ ${z.name_ar}`, `Deliver to ${z.name_en}`)} /></td>
                    <td className="md:px-4 md:py-3"><span className="flex justify-end gap-1">
                      <button type="button" onClick={() => { setErrs({}); setZone({ id: z.id, name_ar: z.name_ar, name_en: z.name_en, fee: String(z.fee), free_over: z.free_over ? String(z.free_over) : "", is_active: z.is_active }); }} aria-label={tr(`تعديل ${z.name_ar}`, `Edit ${z.name_en}`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                      <button type="button" onClick={() => setDelZone(z)} aria-label={tr(`حذف ${z.name_ar}`, `Delete ${z.name_en}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                    </span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "payment" && (
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 text-lg font-bold">{tr("طرق الدفع", "Payment methods")}</h2>
          <div className="flex flex-col gap-4 rounded-xl border border-line p-4">
            <div className="flex items-center justify-between gap-3"><span className="flex flex-col"><b>{tr("الدفع عند الاستلام", "Cash on delivery")}</b><span className="text-sm text-muted">{tr("العميل بيدفع للمندوب لما الطلب يوصل", "The customer pays the courier on delivery")}</span></span><Switch on={store.codOn} onChange={(v) => set("codOn", v)} label={tr("الدفع عند الاستلام", "Cash on delivery")} /></div>
            <Field label={tr("أقصى قيمة للطلب بالدفع عند الاستلام (ج.م)", "Maximum order for cash on delivery (EGP)")} hint={tr("الطلبات الأكبر بتحتاج تواصل على واتساب", "Larger orders are asked to contact you on WhatsApp")} htmlFor="s-codmax"><TextInput id="s-codmax" type="number" min={0} value={store.codMax} disabled={!store.codOn} onChange={(v) => set("codMax", Number(v) || 0)} ltr /></Field>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-line-2 p-4 text-muted"><span className="flex flex-col"><b className="text-text">{tr("الكارت والتقسيط", "Cards & instalments")}</b><span className="text-sm">Paymob</span></span><Badge>{tr("قريباً", "Coming soon")}</Badge></div>
        </Card>
      )}

      {tab === "policies" && (
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 text-lg font-bold">{tr("السياسات", "Policies")}</h2>
          <Field label={tr("أيام الإرجاع", "Return window (days)")} error={errs.returnDays} hint={tr("بيظهر في مميزات الشراء وصفحة المنتج", "Shown in the shopping perks and product page")} htmlFor="s-rd"><TextInput id="s-rd" type="number" min={0} value={store.returnDays} onChange={(v) => set("returnDays", Number(v))} error={errs.returnDays} ltr className={`${inputCls} max-w-[160px]`} /></Field>
          {([["shipping", tr("الشحن والتوصيل", "Shipping & delivery")], ["returns", tr("الإرجاع والاستبدال", "Returns & exchanges")], ["privacy", tr("الخصوصية", "Privacy")]] as const).map(([k, l]) => (
            <fieldset key={k} className="m-0 grid grid-cols-1 gap-3 border-0 border-t border-line p-0 pt-4 sm:grid-cols-2">
              <legend className="float-start mb-2 w-full text-[15px] font-bold">{l}</legend>
              {(["ar", "en"] as const).map((g) => <Field key={g} label={g === "ar" ? tr("بالعربي", "Arabic") : tr("بالإنجليزي", "English")} htmlFor={`pol-${k}-${g}`}><textarea id={`pol-${k}-${g}`} rows={4} value={store.policies[k][g]} onChange={(e) => set("policies", { ...store.policies, [k]: { ...store.policies[k], [g]: e.target.value } })} dir={g === "ar" ? "rtl" : "ltr"} className="w-full rounded-xl border-[1.5px] border-line-2 px-3.5 py-2.5 text-[15px]" /></Field>)}
            </fieldset>
          ))}
          <button type="button" onClick={() => set("policies", DEFAULT_STORE.policies)} className={`${btn.ghost} self-start text-muted`}>{tr("رجوع للنص الافتراضي", "Restore default text")}</button>
        </Card>
      )}

      {tab === "team" && (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="m-0 text-lg font-bold">{tr("فريق العمل", "Team")}</h2><p className="m-0 text-sm text-muted">{tr("الناس اللي ليهم دخول على لوحة التحكم", "People who can use the admin panel")}</p></div><button type="button" onClick={() => { setErrs({}); setInviting(true); }} className={btn.secondary}><UserPlusIcon className="size-[18px]" />{tr("دعوة عضو", "Invite member")}</button></div>
          <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-xl border border-line p-0">
            <li className="flex items-center gap-3 p-3"><span className="flex size-10 items-center justify-center rounded-full bg-ink text-sm font-bold text-gold-light uppercase">{session?.user.email?.[0]}</span><span className="flex min-w-0 flex-1 flex-col"><b className="truncate" dir="ltr">{session?.user.email}</b><span className="text-xs text-muted">{tr("ده حسابك", "This is you")}</span></span><Badge className="bg-ink text-gold-light">{tr("المالك", "Owner")}</Badge></li>
            {invites.map((i) => (
              <li key={i.id} className="flex items-center gap-3 p-3"><span className="flex size-10 items-center justify-center rounded-full bg-soft text-sm font-bold uppercase">{i.email[0]}</span><span className="flex min-w-0 flex-1 flex-col"><b className="truncate" dir="ltr">{i.email}</b><span className="text-xs text-muted">{roleLabel[i.role]}</span></span><button type="button" onClick={() => setDelInv(i)} aria-label={tr(`إزالة ${i.email}`, `Remove ${i.email}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button></li>
            ))}
          </ul>
        </Card>
      )}

      {(tab === "store" || tab === "payment" || tab === "policies") && <SaveBar dirty={dirty} busy={busy} onSave={saveStore} onDiscard={() => { setStore(saved); setErrs({}); }} tr={tr} />}

      <Modal open={!!zone} onClose={() => setZone(null)} busy={busy} title={zone?.id ? tr("تعديل منطقة توصيل", "Edit delivery area") : tr("منطقة توصيل جديدة", "New delivery area")} footer={<>
        <button type="button" onClick={() => setZone(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={saveZone} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : tr("حفظ", "Save")}</button>
      </>}>
        {zone && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label={tr("المحافظة بالعربي", "Governorate (Arabic)")} required error={errs.zname_ar} htmlFor="z-ar"><TextInput id="z-ar" value={zone.name_ar} onChange={(v) => setZone({ ...zone, name_ar: v })} error={errs.zname_ar} dir="rtl" /></Field>
            <Field label={tr("المحافظة بالإنجليزي", "Governorate (English)")} required error={errs.zname_en} htmlFor="z-en"><TextInput id="z-en" value={zone.name_en} onChange={(v) => setZone({ ...zone, name_en: v })} error={errs.zname_en} ltr /></Field>
            <Field label={tr("مصاريف التوصيل (ج.م)", "Delivery fee (EGP)")} required error={errs.fee} htmlFor="z-fee"><TextInput id="z-fee" type="number" min={0} value={zone.fee} onChange={(v) => setZone({ ...zone, fee: v })} error={errs.fee} ltr /></Field>
            <Field label={tr("مجاني للطلبات فوق (ج.م)", "Free for orders over (EGP)")} error={errs.free_over} hint={tr("اختياري", "Optional")} htmlFor="z-free"><TextInput id="z-free" type="number" min={0} value={zone.free_over} onChange={(v) => setZone({ ...zone, free_over: v })} error={errs.free_over} ltr /></Field>
            <div className="flex min-h-12 items-center justify-between rounded-xl bg-soft px-3 sm:col-span-2"><span className="text-[15px] font-semibold">{tr("التوصيل متاح", "Delivery available")}</span><Switch on={zone.is_active} onChange={(v) => setZone({ ...zone, is_active: v })} label={tr("التوصيل متاح", "Delivery available")} /></div>
          </div>
        )}
      </Modal>
      <Modal open={inviting} onClose={() => setInviting(false)} busy={busy} title={tr("دعوة عضو للفريق", "Invite a team member")} footer={<>
        <button type="button" onClick={() => setInviting(false)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={invite} disabled={busy} className={btn.primary}>{busy ? tr("بنضيف…", "Adding…") : tr("إضافة للفريق", "Add to team")}</button>
      </>}>
        <Field label={tr("الإيميل", "Email")} required error={errs.inv} htmlFor="inv-email"><TextInput id="inv-email" type="email" value={inv.email} onChange={(v) => { setInv({ ...inv, email: v }); setErrs({}); }} error={errs.inv} ltr /></Field>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-sm font-semibold">{tr("الصلاحية", "Access")}</legend>
          {(["orders", "content", "admin"] as const).map((r) => (
            <label key={r} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3 ${inv.role === r ? "border-ink" : "border-line"}`}>
              <input type="radio" name="role" checked={inv.role === r} onChange={() => setInv({ ...inv, role: r })} className="size-5 accent-ink" />
              <span className="flex flex-col"><b className="text-[15px]">{roleLabel[r]}</b><span className="text-xs text-muted">{r === "orders" ? tr("بيشوف الطلبات ويغيّر حالتها", "Sees orders and updates their status") : r === "content" ? tr("المنتجات والأقسام وواجهة المتجر", "Products, categories and storefront") : tr("كل حاجة ما عدا الفريق", "Everything except the team")}</span></span>
            </label>
          ))}
        </fieldset>
      </Modal>
      <Confirm open={!!delZone} onClose={() => setDelZone(null)} busy={busy} title={tr(`حذف ${delZone?.name_ar ?? ""}؟`, `Delete ${delZone?.name_en ?? ""}?`)} text={tr("العملاء مش هيقدروا يختاروا المحافظة دي في الدفع. لو مؤقتاً، الإيقاف أحسن.", "Customers won't be able to choose this governorate. If it's temporary, turning it off is better.")} confirmLabel={tr("حذف", "Delete")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={removeZone} />
      <Confirm open={!!delInv} onClose={() => setDelInv(null)} busy={busy} title={tr("إزالة من الفريق؟", "Remove from team?")} text={tr(`دعوة ${delInv?.email ?? ""} هتتشال من الفريق.`, `The invite for ${delInv?.email ?? ""} will be removed.`)} confirmLabel={tr("إزالة", "Remove")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={removeInvite} />
    </>
  );
}
