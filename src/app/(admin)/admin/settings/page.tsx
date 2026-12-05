"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowPathIcon, ArrowUturnLeftIcon, ChatBubbleLeftRightIcon, CheckBadgeIcon, StarIcon, PencilIcon, ReceiptPercentIcon, BanknotesIcon, BuildingLibraryIcon, DevicePhoneMobileIcon, EyeIcon, EyeSlashIcon, LockClosedIcon, PencilSquareIcon, PlusIcon, ShieldCheckIcon, TrashIcon, TruckIcon, UserPlusIcon,
} from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { Zone } from "@/lib/types";
import { DEFAULT_STORE, fillMessage, withDefaults, type MessageKey, type L2, type PaymentKind, type PaymentMethod, type StoreInfo } from "@/lib/settings";
import { useAdmin, type Role } from "@/components/admin/AdminShell";
import { Badge, btn, Card, Confirm, Empty, Field, fmtDate, inputCls, isMissingTable, Modal, PageHead, rowProps, SaveBar, SetupNotice, Skeleton, Switch, Tabs, TextInput, uid, useToast } from "@/components/admin/ui";

type Tab = "store" | "delivery" | "payment" | "policies" | "messages" | "team";
type Member = { user_id: string; role: Role; username: string | null; name: string | null; email: string; created_at: string; last_sign_in_at: string | null };
type ZoneDraft = { id?: string; name_ar: string; name_en: string; fee: string; free_over: string; is_active: boolean };
type MemberDraft = { user_id?: string; name: string; username: string; password: string; role: Role };

const PAY_ICON: Record<PaymentKind, typeof BanknotesIcon> = { cod: BanknotesIcon, instapay: BuildingLibraryIcon, wallet: DevicePhoneMobileIcon };
const PAY_DEFAULT_NAME: Record<PaymentKind, L2> = { cod: { ar: "الدفع عند الاستلام", en: "Cash on delivery" }, instapay: { ar: "InstaPay", en: "InstaPay" }, wallet: { ar: "محفظة إلكترونية", en: "Mobile wallet" } };

/** Textarea that grows with its content. */
function AutoText({ id, value, onChange, dir }: { id: string; value: string; onChange: (v: string) => void; dir: "rtl" | "ltr" }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = `${Math.max(120, el.scrollHeight)}px`; } }, [value]);
  return <textarea ref={ref} id={id} value={value} onChange={(e) => onChange(e.target.value)} dir={dir} rows={4} className="w-full resize-none rounded-xl border-[1.5px] border-line bg-[#FCFBF9] px-4 py-3.5 text-[15px] leading-[1.8] text-text transition-colors focus:border-ink focus:bg-white focus:outline-none" />;
}

export default function Settings() {
  const { tr, lang, session, role } = useAdmin();
  const toast = useToast();
  const canTeam = role === "owner" || role === "admin";
  const [tab, setTab] = useState<Tab>("store");
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [saved, setSaved] = useState<StoreInfo | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [zone, setZone] = useState<ZoneDraft | null>(null);
  const [delZone, setDelZone] = useState<Zone | null>(null);
  const [pay, setPay] = useState<PaymentMethod | null>(null);
  const [delPay, setDelPay] = useState<PaymentMethod | null>(null);
  const [polLang, setPolLang] = useState<Record<string, "ar" | "en">>({});
  const [members, setMembers] = useState<Member[] | null>(null);
  const [member, setMember] = useState<MemberDraft | null>(null);
  const [delMember, setDelMember] = useState<Member | null>(null);
  const [showPw, setShowPw] = useState(false);

  const loadTeam = useCallback(async () => {
    const { data, error } = await browserClient().rpc("team_members");
    setMembers(error ? [] : ((data ?? []) as Member[]));
  }, []);
  const load = useCallback(async () => {
    const sb = browserClient();
    const [s, z] = await Promise.all([sb.from("store_settings").select("value").eq("key", "store").maybeSingle(), sb.from("shipping_zones").select("*").order("sort")]);
    setMissing(isMissingTable(s.error));
    const v = withDefaults("store", (s.data as { value?: unknown } | null)?.value);
    setStore(v);
    setSaved(v);
    setZones((z.data ?? []) as Zone[]);
    void loadTeam();
  }, [loadTeam]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  async function writeStore(next: StoreInfo) {
    const { error } = await browserClient().from("store_settings").upsert({ key: "store", value: next, updated_at: new Date().toISOString() });
    if (error) toast(isMissingTable(error) ? tr("الإعدادات محتاجة تحديث قاعدة البيانات الأول.", "Settings need the database update first.") : tr("مقدرناش نحفظ الإعدادات.", "Couldn't save settings."), "err");
    return !error;
  }

  async function saveStore() {
    if (!store) return;
    const e: Record<string, string> = {};
    if (!store.name.ar.trim() || !store.name.en.trim()) e.name = tr("اسم المتجر مطلوب باللغتين", "Store name is required in both languages");
    if (store.whatsapp && !/^01[0125][0-9]{8}$/.test(store.whatsapp.replace(/\s/g, ""))) e.whatsapp = tr("رقم موبايل مصري من 11 رقم", "An 11-digit Egyptian mobile number");
    if (store.email && !/^\S+@\S+\.\S+$/.test(store.email)) e.email = tr("الإيميل مش صحيح", "The email isn't valid");
    for (const k of ["instagram", "facebook", "tiktok"] as const) if (store[k] && !/^https?:\/\//.test(store[k])) e[k] = tr("الرابط لازم يبدأ بـ https://", "The link must start with https://");
    if (!(store.returnDays >= 0)) e.returnDays = tr("عدد أيام صحيح", "A valid number of days");
    setErrs(e);
    if (Object.keys(e).length) { setTab(e.returnDays ? "policies" : "store"); return; }
    setBusy(true);
    const next = { ...store, whatsapp: store.whatsapp.replace(/\s/g, ""), payments: saved?.payments ?? store.payments };
    const ok = await writeStore(next);
    setBusy(false);
    if (!ok) return;
    setStore(next);
    setSaved(next);
    toast(tr("الإعدادات اتحفظت", "Settings saved"));
  }

  /* ---------- payments (saved right away) ---------- */
  async function savePayments(list: PaymentMethod[], msg: string) {
    if (!saved || !store) return false;
    setBusy(true);
    const ok = await writeStore({ ...saved, payments: list });
    setBusy(false);
    if (!ok) return false;
    setSaved({ ...saved, payments: list });
    setStore({ ...store, payments: list });
    toast(msg);
    return true;
  }
  function openPay(m?: PaymentMethod, kind: PaymentKind = "instapay") {
    setErrs({});
    setPay(m ? { ...m } : { id: uid(), kind, on: true, name: PAY_DEFAULT_NAME[kind], account: "", holder: "", note: { ar: "", en: "" }, max: 0 });
  }
  async function submitPay() {
    if (!pay || !store) return;
    const e: Record<string, string> = {};
    if (!pay.name.ar.trim() || !pay.name.en.trim()) e.pname = tr("الاسم مطلوب باللغتين", "The name is required in both languages");
    if (pay.kind === "wallet" && !/^01[0125][0-9]{8}$/.test(pay.account.replace(/\s/g, ""))) e.account = tr("رقم المحفظة لازم يكون 11 رقم يبدأ بـ 01", "The wallet number must be 11 digits starting with 01");
    if (pay.kind === "instapay" && pay.account.trim().length < 4) e.account = tr("عنوان InstaPay أو الرقم مطلوب", "The InstaPay address or number is required");
    if (pay.kind === "instapay" && pay.link && !/^https:\/\/(ipn\.eg|.*instapay)/i.test(pay.link.trim())) e.link = tr("الصقي لينك الدفع من تطبيق InstaPay (بيبدأ بـ https://ipn.eg)", "Paste the payment link from the InstaPay app (starts with https://ipn.eg)");
    if (pay.max < 0) e.max = tr("مبلغ صحيح", "A valid amount");
    if (pay.kind === "cod" && pay.deposit?.on) {
      if (!(pay.deposit.percent >= 1 && pay.deposit.percent <= 100)) e.dpct = tr("النسبة لازم تكون من 1 لـ 100", "The percentage must be 1 to 100");
      if (pay.deposit.min < 0) e.dmin = tr("مبلغ صحيح", "A valid amount");
    }
    setErrs(e);
    if (Object.keys(e).length) return;
    const clean = { ...pay, account: pay.account.trim(), holder: pay.holder.trim(), link: pay.kind === "instapay" ? (pay.link ?? "").trim() : "" };
    const exists = store.payments.some((m) => m.id === clean.id);
    const ok = await savePayments(exists ? store.payments.map((m) => (m.id === clean.id ? clean : m)) : [...store.payments, clean], exists ? tr("طريقة الدفع اتحفظت", "Payment method saved") : tr("طريقة الدفع اتضافت وظاهرة في الدفع", "Payment method added and shown at checkout"));
    if (ok) setPay(null);
  }
  function togglePay(m: PaymentMethod, on: boolean) {
    if (!store) return;
    if (!on && store.payments.filter((x) => x.on).length === 1) return toast(tr("لازم طريقة دفع واحدة على الأقل تفضل شغّالة", "At least one payment method must stay on"), "err");
    void savePayments(store.payments.map((x) => (x.id === m.id ? { ...x, on } : x)), on ? tr(`${m.name.ar} اشتغلت`, `${m.name.en} is on`) : tr(`${m.name.ar} اتقفلت`, `${m.name.en} is off`));
  }

  /* ---------- delivery areas ---------- */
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

  /* ---------- team ---------- */
  const genPassword = () => {
    const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const arr = new Uint32Array(12);
    crypto.getRandomValues(arr);
    return [...arr].map((n) => a[n % a.length]).join("");
  };
  async function submitMember() {
    if (!member) return;
    const e: Record<string, string> = {};
    const uname = member.username.trim().toLowerCase();
    if (!member.user_id && !/^[a-z0-9._-]{3,30}$/.test(uname)) e.username = tr("من 3 لـ 30 حرف إنجليزي صغير أو رقم أو . _ -", "3–30 lowercase English letters, digits or . _ -");
    if (!member.user_id && (members ?? []).some((m) => m.username === uname)) e.username = tr("اسم المستخدم ده موجود", "This username is taken");
    if ((!member.user_id || member.password) && member.password.length < 8) e.password = tr("8 حروف على الأقل", "At least 8 characters");
    if (member.name.trim().length < 2) e.mname = tr("الاسم مطلوب", "Name is required");
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const sb = browserClient();
    const res = member.user_id
      ? await sb.rpc("admin_update_member", { p_user: member.user_id, p_role: member.role, p_name: member.name.trim(), p_password: member.password || null })
      : await sb.rpc("admin_create_member", { p_username: uname, p_password: member.password, p_name: member.name.trim(), p_role: member.role });
    setBusy(false);
    if (res.error) {
      const m = res.error.message;
      return toast(m.includes("username_taken") ? tr("اسم المستخدم ده موجود", "This username is taken") : m.includes("not_allowed") ? tr("الصلاحية دي مش متاحة لحسابك", "Your account can't do this") : m.includes("weak_password") ? tr("الباسورد لازم 8 حروف على الأقل", "The password must be at least 8 characters") : tr("مقدرناش نحفظ العضو.", "Couldn't save the member."), "err");
    }
    toast(member.user_id ? tr("بيانات العضو اتحفظت", "Member saved") : tr(`العضو اتضاف — الدخول باسم المستخدم «${uname}»`, `Member added — they sign in as “${uname}”`));
    setMember(null);
    void loadTeam();
  }
  async function removeMember() {
    if (!delMember) return;
    setBusy(true);
    const { error } = await browserClient().rpc("admin_delete_member", { p_user: delMember.user_id });
    setBusy(false);
    if (error) return toast(tr("مقدرناش نشيل العضو.", "Couldn't remove the member."), "err");
    toast(tr("العضو اتشال من الفريق", "Member removed"));
    setDelMember(null);
    void loadTeam();
  }

  if (!store) return <Skeleton rows={6} />;
  const dirty = JSON.stringify({ ...store, payments: [] }) !== JSON.stringify({ ...saved, payments: [] });
  const set = <K extends keyof StoreInfo>(k: K, v: StoreInfo[K]) => { setStore({ ...store, [k]: v }); if (errs[k as string]) setErrs((e) => ({ ...e, [k]: "" })); };
  const roleInfo: Record<Role, [string, string]> = {
    owner: [tr("المالك", "Owner"), tr("كل الصلاحيات", "Full access")],
    admin: [tr("مدير", "Admin"), tr("كل حاجة، ومنها إضافة أعضاء الطلبات والمحتوى", "Everything, including adding orders and content members")],
    orders: [tr("الطلبات", "Orders"), tr("الرئيسية والطلبات والعملاء", "Dashboard, orders and customers")],
    content: [tr("المحتوى", "Content"), tr("المنتجات والأقسام والعروض وواجهة المتجر والتقييمات", "Products, categories, offers, storefront and reviews")],
  };
  const assignable: Role[] = role === "owner" ? ["admin", "orders", "content"] : ["orders", "content"];
  const display = (m: Member) => m.username ?? m.email;
  const meId = session?.user.id;

  return (
    <>
      <PageHead title={tr("الإعدادات", "Settings")} />
      {missing && <SetupNotice tr={tr} />}
      <Tabs label={tr("أقسام الإعدادات", "Settings sections")} value={tab} onChange={setTab} items={[{ key: "store", label: tr("بيانات المتجر", "Store details") }, { key: "delivery", label: tr("التوصيل", "Delivery") }, { key: "payment", label: tr("الدفع", "Payment") }, { key: "policies", label: tr("السياسات", "Policies") }, { key: "messages", label: tr("رسائل واتساب", "WhatsApp messages") }, ...(canTeam ? [{ key: "team" as const, label: tr("فريق العمل", "Team") }] : [])]} />

      {tab === "store" && (
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 text-lg font-bold">{tr("بيانات المتجر", "Store details")}</h2>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label={tr("اسم المتجر بالعربي", "Store name (Arabic)")} required error={errs.name} htmlFor="s-nar"><TextInput id="s-nar" value={store.name.ar} onChange={(v) => set("name", { ...store.name, ar: v })} dir="rtl" /></Field>
            <Field label={tr("اسم المتجر بالإنجليزي", "Store name (English)")} required htmlFor="s-nen"><TextInput id="s-nen" value={store.name.en} onChange={(v) => set("name", { ...store.name, en: v })} ltr /></Field>
            <Field label={tr("رقم الواتساب", "WhatsApp number")} error={errs.whatsapp} hint={tr("بيظهر في الفوتر وزرار المحادثة", "Shown in the footer and the chat button")} htmlFor="s-wa"><TextInput id="s-wa" type="tel" inputMode="numeric" value={store.whatsapp} onChange={(v) => set("whatsapp", v)} error={errs.whatsapp} placeholder="01X XXXX XXXX" ltr /></Field>
            <Field label={tr("الإيميل", "Email")} error={errs.email} htmlFor="s-em"><TextInput id="s-em" type="email" value={store.email} onChange={(v) => set("email", v)} error={errs.email} placeholder="hello@example.com" ltr /></Field>
          </div>
          <h3 className="m-0 mt-2 text-[15px] font-bold">{tr("السوشيال ميديا", "Social media")}</h3>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <Field label={tr("لينك فيسبوك", "Facebook link")} error={errs.facebook} htmlFor="s-fb"><TextInput id="s-fb" value={store.facebook} onChange={(v) => set("facebook", v)} error={errs.facebook} placeholder="https://facebook.com/…" ltr /></Field>
            <Field label={tr("لينك إنستجرام", "Instagram link")} error={errs.instagram} htmlFor="s-ig"><TextInput id="s-ig" value={store.instagram} onChange={(v) => set("instagram", v)} error={errs.instagram} placeholder="https://instagram.com/…" ltr /></Field>
            <Field label={tr("لينك تيك توك", "TikTok link")} error={errs.tiktok} htmlFor="s-tt"><TextInput id="s-tt" value={store.tiktok} onChange={(v) => set("tiktok", v)} error={errs.tiktok} placeholder="https://tiktok.com/@…" ltr /></Field>
          </div>
        </Card>
      )}

      {tab === "delivery" && (
        <Card className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div><h2 className="m-0 text-lg font-bold">{tr("مناطق التوصيل", "Delivery areas")}</h2><p className="m-0 text-sm text-muted">{tr("العميل بيختار المحافظة في الدفع، والمصاريف بتتحسب لوحدها.", "Customers pick a governorate at checkout and the fee is added automatically.")}</p></div>
            <button type="button" onClick={() => { setErrs({}); setZone({ name_ar: "", name_en: "", fee: "", free_over: "", is_active: true }); }} className={btn.secondary}><PlusIcon className="size-[18px]" />{tr("منطقة جديدة", "New area")}</button>
          </div>
          {!zones ? <div className="p-5"><Skeleton rows={3} /></div> : zones.length === 0 ? <Empty icon={<TruckIcon className="size-7" />} title={tr("مفيش مناطق توصيل", "No delivery areas")} /> : (
            <table className="w-full border-collapse text-[15px]">
              <thead className="hidden bg-soft text-sm text-muted md:table-header-group"><tr>{[tr("المحافظة", "Governorate"), tr("مصاريف التوصيل", "Fee"), tr("مجاني فوق", "Free over"), tr("متاحة", "Available"), ""].map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id} {...rowProps(() => { setErrs({}); setZone({ id: z.id, name_ar: z.name_ar, name_en: z.name_en, fee: String(z.fee), free_over: z.free_over ? String(z.free_over) : "", is_active: z.is_active }); }, tr(`تعديل ${z.name_ar}`, `Edit ${z.name_en}`), "grid grid-cols-[1fr_auto] gap-1 border-t border-line px-4 py-3 md:table-row md:p-0")}>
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="m-0 text-lg font-bold">{tr("طرق الدفع", "Payment methods")}</h2><p className="m-0 text-sm text-muted">{tr("الطرق الشغّالة بتظهر للعميل في صفحة الدفع بنفس الترتيب.", "Active methods appear at checkout in this order.")}</p></div>
            <button type="button" onClick={() => openPay()} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("طريقة دفع", "Payment method")}</button>
          </div>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {store.payments.map((m) => {
              const Icon = PAY_ICON[m.kind];
              return (
                <li key={m.id} className={`flex flex-wrap items-center gap-4 rounded-2xl border p-4 ${m.on ? "border-line" : "border-dashed border-line-2 opacity-70"}`}>
                  <span className={`flex size-12 flex-none items-center justify-center rounded-full ${m.kind === "cod" ? "bg-ok-bg text-ok" : m.kind === "instapay" ? "bg-[#EEE7FA] text-[#5B2A9D]" : "bg-[#FDE8E8] text-[#B4232A]"}`}><Icon className="size-6" /></span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2"><b className="text-[16px]">{m.name[lang]}</b><Badge>{m.kind === "cod" ? tr("عند الاستلام", "On delivery") : m.kind === "instapay" ? "InstaPay" : tr("محفظة", "Wallet")}</Badge>{m.kind === "cod" && m.deposit?.on && <Badge className="bg-[#EDE4F5] text-[#5B2A9D]">{tr(`عربون ${m.deposit.percent}%`, `${m.deposit.percent}% deposit`)}</Badge>}</span>
                    {m.account && <span className="text-sm" dir="ltr" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{m.account}{m.holder ? ` · ${m.holder}` : ""}</span>}
                    <span className="text-xs text-muted">{m.max ? tr(`للطلبات لحد ${formatPrice(m.max, lang)}`, `Orders up to ${formatPrice(m.max, lang)}`) : tr("لأي قيمة طلب", "Any order value")}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Switch on={m.on} disabled={busy} onChange={(on) => togglePay(m, on)} label={tr(`تشغيل ${m.name.ar}`, `Turn on ${m.name.en}`)} />
                    <button type="button" onClick={() => openPay(m)} aria-label={tr(`تعديل ${m.name.ar}`, `Edit ${m.name.en}`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                    <button type="button" onClick={() => setDelPay(m)} disabled={store.payments.length < 2} aria-label={tr(`حذف ${m.name.ar}`, `Delete ${m.name.en}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="m-0 text-sm text-muted">{tr("في InstaPay والمحافظ، العميل بيشوف الرقم بعد الطلب ويبعت صورة التحويل على واتساب. من صفحة الطلب في الأدمن بتعلّم إن «التحويل وصل».", "With InstaPay and wallets, customers see the account after ordering and send the receipt on WhatsApp. Mark “Transfer received” on the order in the admin.")}</p>
        </Card>
      )}

      {tab === "policies" && (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <span className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-full bg-soft"><ArrowUturnLeftIcon className="size-5" /></span><span className="flex flex-col"><b>{tr("مدة الإرجاع", "Return window")}</b><span className="text-sm text-muted">{tr("بتظهر في مميزات الشراء وصفحة المنتج", "Shown in the shopping perks and product page")}</span></span></span>
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="number" min={0} value={store.returnDays} onChange={(e) => set("returnDays", Number(e.target.value))} aria-invalid={!!errs.returnDays} aria-label={tr("أيام الإرجاع", "Return days")} dir="ltr" className={`${inputCls} w-24 text-center`} />{tr("يوم", "days")}</label>
          </Card>
          {([["shipping", TruckIcon, tr("الشحن والتوصيل", "Shipping & delivery")], ["returns", ArrowUturnLeftIcon, tr("الإرجاع والاستبدال", "Returns & exchanges")], ["privacy", ShieldCheckIcon, tr("الخصوصية", "Privacy")]] as const).map(([k, Icon, l]) => {
            const g = polLang[k] ?? lang;
            const val = store.policies[k][g];
            const changed = store.policies[k].ar !== DEFAULT_STORE.policies[k].ar || store.policies[k].en !== DEFAULT_STORE.policies[k].en;
            return (
              <Card key={k} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-full bg-soft"><Icon className="size-5" /></span><span className="flex flex-col"><b className="text-[16px]">{l}</b><span className="text-sm text-muted">{tr("بتظهر في صفحة المساعدة", "Shown on the help page")}</span></span></span>
                  <div role="tablist" aria-label={tr("اللغة", "Language")} className="flex rounded-full bg-soft p-1">
                    {(["ar", "en"] as const).map((x) => (
                      <button key={x} type="button" role="tab" aria-selected={g === x} onClick={() => setPolLang({ ...polLang, [k]: x })} className={`min-h-9 rounded-full px-4 text-sm font-semibold ${g === x ? "bg-white shadow-sm" : "text-muted"}`}>{x === "ar" ? "العربي" : "English"}</button>
                    ))}
                  </div>
                </div>
                <label htmlFor={`pol-${k}`} className="sr-only">{l} — {g === "ar" ? tr("بالعربي", "Arabic") : tr("بالإنجليزي", "English")}</label>
                <AutoText id={`pol-${k}`} value={val} dir={g === "ar" ? "rtl" : "ltr"} onChange={(v) => set("policies", { ...store.policies, [k]: { ...store.policies[k], [g]: v } })} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>{tr(`${val.trim().split(/\s+/).filter(Boolean).length} كلمة`, `${val.trim().split(/\s+/).filter(Boolean).length} words`)}{!store.policies[k][g === "ar" ? "en" : "ar"].trim() && <span className="ms-2 font-semibold text-sale">{g === "ar" ? tr("النسخة الإنجليزي فاضية", "English version is empty") : tr("النسخة العربي فاضية", "Arabic version is empty")}</span>}</span>
                  {changed && <button type="button" onClick={() => set("policies", { ...store.policies, [k]: DEFAULT_STORE.policies[k] })} className="inline-flex min-h-9 items-center gap-1 font-semibold text-text underline underline-offset-2"><ArrowPathIcon className="size-3.5" />{tr("رجوع للنص الافتراضي", "Restore default")}</button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === "messages" && <MessagesTab store={store} lang={lang} tr={tr} onChange={(m) => set("messages", m)} />}

      {tab === "team" && canTeam && (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="m-0 text-lg font-bold">{tr("فريق العمل", "Team")}</h2><p className="m-0 text-sm text-muted">{tr("كل عضو بيدخل لوحة التحكم باسم المستخدم والباسورد، وبيشوف الأقسام اللي في صلاحيته بس.", "Each member signs in with a username and password and sees only the sections their role allows.")}</p></div><button type="button" onClick={() => { setErrs({}); setShowPw(true); setMember({ name: "", username: "", password: genPassword(), role: assignable[assignable.length - 1] }); }} className={btn.primary}><UserPlusIcon className="size-[18px]" />{tr("إضافة عضو", "Add member")}</button></div>
          {!members ? <Skeleton rows={3} /> : (
            <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-2xl border border-line p-0">
              {members.map((m) => {
                const protectedRow = m.role === "owner" || m.user_id === meId || (role === "admin" && m.role === "admin");
                return (
                  <li key={m.user_id} className="flex flex-wrap items-center gap-3 p-3.5">
                    <span className={`flex size-11 flex-none items-center justify-center rounded-full text-sm font-bold uppercase ${m.role === "owner" ? "bg-ink text-gold-light" : "bg-soft"}`}>{(m.name ?? display(m))[0]}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex flex-wrap items-center gap-2"><b className="truncate">{m.name ?? display(m)}</b>{m.user_id === meId && <span className="text-xs text-muted">{tr("(ده حسابك)", "(you)")}</span>}</span>
                      <span className="truncate text-sm text-muted" dir="ltr" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{display(m)}</span>
                      <span className="text-xs text-muted">{m.last_sign_in_at ? tr(`آخر دخول ${fmtDate(m.last_sign_in_at, lang)}`, `Last sign-in ${fmtDate(m.last_sign_in_at, lang)}`) : tr("لسه ما دخلش", "Hasn't signed in yet")}</span>
                    </span>
                    <Badge className={m.role === "owner" ? "bg-ink text-gold-light" : m.role === "admin" ? "bg-gold-pale text-gold-text" : "bg-soft text-text"}>{roleInfo[m.role][0]}</Badge>
                    <span className="flex">
                      <button type="button" disabled={m.role === "owner" || (role === "admin" && m.role === "admin" && m.user_id !== meId)} onClick={() => { setErrs({}); setShowPw(false); setMember({ user_id: m.user_id, name: m.name ?? "", username: m.username ?? "", password: "", role: m.role }); }} aria-label={tr(`تعديل ${m.name ?? display(m)}`, `Edit ${m.name ?? display(m)}`)} className={btn.icon}><PencilSquareIcon className="size-5" /></button>
                      <button type="button" disabled={protectedRow} onClick={() => setDelMember(m)} aria-label={tr(`إزالة ${m.name ?? display(m)}`, `Remove ${m.name ?? display(m)}`)} className={`${btn.icon} text-sale`}><TrashIcon className="size-5" /></button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {(tab === "store" || tab === "policies" || tab === "messages") && <SaveBar dirty={dirty} busy={busy} onSave={saveStore} onDiscard={() => { if (saved) setStore({ ...saved }); setErrs({}); }} tr={tr} />}

      <Modal open={!!pay} onClose={() => setPay(null)} busy={busy} width={600} title={pay && store.payments.some((m) => m.id === pay.id) ? tr("تعديل طريقة دفع", "Edit payment method") : tr("طريقة دفع جديدة", "New payment method")} footer={<>
        <button type="button" onClick={() => setPay(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={submitPay} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : tr("حفظ", "Save")}</button>
      </>}>
        {pay && (
          <>
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 text-sm font-semibold">{tr("النوع", "Type")}</legend>
              <div className="grid grid-cols-3 gap-2">
                {(["instapay", "wallet", "cod"] as PaymentKind[]).map((k) => {
                  const Icon = PAY_ICON[k];
                  return <button key={k} type="button" aria-pressed={pay.kind === k} onClick={() => setPay({ ...pay, kind: k, name: store.payments.some((m) => m.id === pay.id) ? pay.name : PAY_DEFAULT_NAME[k] })} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] text-sm font-semibold ${pay.kind === k ? "border-ink bg-soft" : "border-line"}`}><Icon className="size-6" />{k === "cod" ? tr("عند الاستلام", "On delivery") : k === "instapay" ? "InstaPay" : tr("محفظة", "Wallet")}</button>;
                })}
              </div>
            </fieldset>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label={tr("الاسم بالعربي", "Arabic name")} required error={errs.pname} htmlFor="pm-ar"><TextInput id="pm-ar" value={pay.name.ar} onChange={(v) => setPay({ ...pay, name: { ...pay.name, ar: v } })} placeholder={pay.kind === "wallet" ? "فودافون كاش" : ""} dir="rtl" /></Field>
              <Field label={tr("الاسم بالإنجليزي", "English name")} required htmlFor="pm-en"><TextInput id="pm-en" value={pay.name.en} onChange={(v) => setPay({ ...pay, name: { ...pay.name, en: v } })} placeholder={pay.kind === "wallet" ? "Vodafone Cash" : ""} ltr /></Field>
              {pay.kind !== "cod" && (
                <>
                  <Field label={pay.kind === "instapay" ? tr("عنوان InstaPay أو الرقم", "InstaPay address or number") : tr("رقم المحفظة", "Wallet number")} required error={errs.account} htmlFor="pm-acc"><TextInput id="pm-acc" value={pay.account} onChange={(v) => setPay({ ...pay, account: v })} error={errs.account} placeholder={pay.kind === "instapay" ? "name@instapay" : "01X XXXX XXXX"} ltr /></Field>
                  {pay.kind === "instapay" && <Field label={tr("لينك الدفع على InstaPay (اختياري)", "InstaPay payment link (optional)")} error={errs.link} hint={tr("من التطبيق: استلام فلوس ← لينك دفع. العميل بيضغط عليه فيفتح تطبيق InstaPay على طول.", "In the app: Receive money → Payment link. Customers tap it and the InstaPay app opens.")} span htmlFor="pm-link"><TextInput id="pm-link" type="url" value={pay.link ?? ""} onChange={(v) => setPay({ ...pay, link: v })} error={errs.link} placeholder="https://ipn.eg/S/…" ltr /></Field>}
                  <Field label={tr("اسم صاحب الحساب", "Account holder")} hint={tr("بيظهر للعميل عشان يتأكد قبل التحويل", "Shown so customers can check before transferring")} htmlFor="pm-holder"><TextInput id="pm-holder" value={pay.holder} onChange={(v) => setPay({ ...pay, holder: v })} /></Field>
                </>
              )}
              <Field label={tr("وصف قصير بالعربي (اختياري)", "Short note in Arabic (optional)")} htmlFor="pm-nar"><TextInput id="pm-nar" value={pay.note.ar} onChange={(v) => setPay({ ...pay, note: { ...pay.note, ar: v } })} dir="rtl" /></Field>
              <Field label={tr("وصف قصير بالإنجليزي (اختياري)", "Short note in English (optional)")} htmlFor="pm-nen"><TextInput id="pm-nen" value={pay.note.en} onChange={(v) => setPay({ ...pay, note: { ...pay.note, en: v } })} ltr /></Field>
              <Field label={tr("أقصى قيمة للطلب (ج.م)", "Maximum order (EGP)")} error={errs.max} hint={tr("0 = من غير حد", "0 = no limit")} htmlFor="pm-max"><TextInput id="pm-max" type="number" min={0} value={pay.max} onChange={(v) => setPay({ ...pay, max: Number(v) || 0 })} ltr /></Field>
            </div>
            {pay.kind === "cod" && (() => {
              const d = pay.deposit ?? { on: false, percent: 20, min: 0 };
              const setD = (p: Partial<typeof d>) => setPay({ ...pay, deposit: { ...d, ...p } });
              const noTransfer = !store.payments.some((m) => m.on && m.kind !== "cod" && m.account);
              return (
                <div className="flex flex-col gap-3 rounded-xl border border-line p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex flex-col"><b className="text-[15px]">{tr("عربون لتأكيد الطلب", "Deposit to confirm the order")}</b><span className="text-sm text-muted">{tr("العميل بيحوّل نسبة من الإجمالي، والباقي عند الاستلام", "The customer transfers a share of the total; the rest is paid on delivery")}</span></span>
                    <Switch on={d.on} onChange={(on) => setD({ on })} label={tr("عربون لتأكيد الطلب", "Deposit to confirm the order")} />
                  </div>
                  {d.on && <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label={tr("نسبة العربون (%)", "Deposit (%)")} required error={errs.dpct} htmlFor="pm-dpct"><TextInput id="pm-dpct" type="number" min={1} max={100} value={d.percent} onChange={(v) => setD({ percent: Number(v) || 0 })} ltr /></Field>
                      <Field label={tr("للطلبات من (ج.م)", "For orders from (EGP)")} error={errs.dmin} hint={tr("0 = كل الطلبات", "0 = every order")} htmlFor="pm-dmin"><TextInput id="pm-dmin" type="number" min={0} value={d.min} onChange={(v) => setD({ min: Number(v) || 0 })} ltr /></Field>
                    </div>
                    <p className="m-0 rounded-lg bg-soft p-3 text-sm text-body">{tr(`مثال: طلب بـ 2,000 ج.م → عربون ${formatPrice(Math.ceil(2000 * (d.percent || 0) / 100), lang)} والباقي ${formatPrice(2000 - Math.ceil(2000 * (d.percent || 0) / 100), lang)} عند الاستلام.`, `Example: a 2,000 EGP order → ${formatPrice(Math.ceil(2000 * (d.percent || 0) / 100), lang)} deposit and ${formatPrice(2000 - Math.ceil(2000 * (d.percent || 0) / 100), lang)} on delivery.`)}</p>
                    {noTransfer && <p role="alert" className="m-0 text-sm font-semibold text-sale">{tr("لازم يكون فيه InstaPay أو محفظة شغالة عشان العميل يعرف يحوّل العربون.", "Turn on InstaPay or a wallet so customers can transfer the deposit.")}</p>}
                  </>}
                </div>
              );
            })()}
            <div className="flex min-h-12 items-center justify-between rounded-xl bg-soft px-3"><span className="text-[15px] font-semibold">{tr("ظاهرة في الدفع", "Shown at checkout")}</span><Switch on={pay.on} onChange={(on) => setPay({ ...pay, on })} label={tr("ظاهرة في الدفع", "Shown at checkout")} /></div>
          </>
        )}
      </Modal>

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

      <Modal open={!!member} onClose={() => setMember(null)} busy={busy} width={560} title={member?.user_id ? tr("تعديل عضو", "Edit member") : tr("إضافة عضو للفريق", "Add a team member")} footer={<>
        <button type="button" onClick={() => setMember(null)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={submitMember} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : member?.user_id ? tr("حفظ", "Save") : tr("إضافة العضو", "Add member")}</button>
      </>}>
        {member && (
          <>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label={tr("الاسم", "Name")} required error={errs.mname} htmlFor="m-name"><TextInput id="m-name" value={member.name} onChange={(v) => setMember({ ...member, name: v })} error={errs.mname} autoComplete="off" /></Field>
              <Field label={tr("اسم المستخدم", "Username")} required={!member.user_id} error={errs.username} hint={member.user_id ? tr("اسم المستخدم مش بيتغيّر", "The username can't be changed") : tr("بالإنجليزي، زي ahmed.orders", "In English, like ahmed.orders")} htmlFor="m-user"><TextInput id="m-user" value={member.username} onChange={(v) => setMember({ ...member, username: v.toLowerCase().replace(/\s/g, "") })} error={errs.username} disabled={!!member.user_id} autoComplete="off" ltr /></Field>
              <Field label={member.user_id ? tr("باسورد جديد (اختياري)", "New password (optional)") : tr("الباسورد", "Password")} required={!member.user_id} error={errs.password} hint={tr("8 حروف على الأقل — ابعته للعضو بطريقة آمنة", "At least 8 characters — share it with the member securely")} span htmlFor="m-pw">
                <span className="flex gap-2">
                  <span className="relative min-w-0 flex-1">
                    <TextInput id="m-pw" type={showPw ? "text" : "password"} value={member.password} onChange={(v) => setMember({ ...member, password: v })} error={errs.password} autoComplete="new-password" ltr />
                    <button type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? tr("إخفاء الباسورد", "Hide password") : tr("إظهار الباسورد", "Show password")} className="absolute end-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full hover:bg-soft">{showPw ? <EyeSlashIcon className="size-5" /> : <EyeIcon className="size-5" />}</button>
                  </span>
                  <button type="button" onClick={() => { setMember({ ...member, password: genPassword() }); setShowPw(true); }} className={`${btn.secondary} flex-none`}><LockClosedIcon className="size-[18px]" />{tr("توليد", "Generate")}</button>
                </span>
              </Field>
            </div>
            {member.role !== "owner" ? (
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-2 text-sm font-semibold">{tr("الصلاحية", "Role")}</legend>
                {assignable.map((r) => (
                  <label key={r} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3 py-2 ${member.role === r ? "border-ink bg-soft" : "border-line"}`}>
                    <input type="radio" name="role" checked={member.role === r} onChange={() => setMember({ ...member, role: r })} className="size-5 accent-ink" />
                    <span className="flex flex-col"><b className="text-[15px]">{roleInfo[r][0]}</b><span className="text-xs text-muted">{roleInfo[r][1]}</span></span>
                  </label>
                ))}
              </fieldset>
            ) : <p className="m-0 rounded-xl bg-soft p-3 text-sm">{tr("صلاحية المالك مش بتتغيّر.", "The owner's role can't be changed.")}</p>}
            {!member.user_id && <p className="m-0 text-sm text-muted">{tr("العضو بيدخل من صفحة دخول الأدمن بكتابة اسم المستخدم بدل الإيميل.", "The member signs in on the admin sign-in page by typing the username instead of an email.")}</p>}
          </>
        )}
      </Modal>

      <Confirm open={!!delZone} onClose={() => setDelZone(null)} busy={busy} title={tr(`حذف ${delZone?.name_ar ?? ""}؟`, `Delete ${delZone?.name_en ?? ""}?`)} text={tr("العملاء مش هيقدروا يختاروا المحافظة دي في الدفع. لو مؤقتاً، الإيقاف أحسن.", "Customers won't be able to choose this governorate. If it's temporary, turning it off is better.")} confirmLabel={tr("حذف", "Delete")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={removeZone} />
      <Confirm open={!!delPay} onClose={() => setDelPay(null)} busy={busy} title={tr(`حذف ${delPay?.name.ar ?? ""}؟`, `Delete ${delPay?.name.en ?? ""}?`)} text={tr("طريقة الدفع دي هتختفي من صفحة الدفع. الطلبات القديمة مش هتتأثر.", "This method disappears from checkout. Past orders aren't affected.")} confirmLabel={tr("حذف", "Delete")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={async () => { if (delPay && store && (await savePayments(store.payments.filter((m) => m.id !== delPay.id), tr("طريقة الدفع اتحذفت", "Payment method deleted")))) setDelPay(null); }} />
      <Confirm open={!!delMember} onClose={() => setDelMember(null)} busy={busy} title={tr("إزالة من الفريق؟", "Remove from team?")} text={tr(`الدخول على لوحة التحكم هيتقفل لـ ${delMember?.name ?? delMember?.username ?? ""}.`, `${delMember?.name ?? delMember?.username ?? ""} will no longer be able to sign in to the admin.`)} confirmLabel={tr("إزالة", "Remove")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={removeMember} />
    </>
  );
}

const MSG_VARS: Record<MessageKey, [string, string, string][]> = {
  confirm: [["name", "اسم العميل", "Customer name"], ["order", "رقم الطلب", "Order number"], ["store", "اسم المتجر", "Store name"], ["items", "المنتجات", "Items"], ["discount", "سطر الخصم", "Discount line"], ["shipping", "التوصيل", "Delivery"], ["total", "الإجمالي", "Total"], ["payment", "طريقة الدفع", "Payment"], ["deposit", "سطر العربون", "Deposit line"], ["address", "العنوان", "Address"], ["phone", "الموبايل", "Phone"]],
  edited: [],
  receipt: [["order", "رقم الطلب", "Order number"], ["store", "اسم المتجر", "Store name"]],
  shipped: [["name", "اسم العميل", "Customer name"], ["order", "رقم الطلب", "Order number"], ["store", "اسم المتجر", "Store name"], ["due", "المطلوب عند الاستلام", "Due on delivery"], ["total", "الإجمالي", "Total"], ["track", "لينك التتبّع", "Tracking link"], ["address", "العنوان", "Address"]],
  thanks: [["name", "اسم العميل", "Customer name"], ["order", "رقم الطلب", "Order number"], ["store", "اسم المتجر", "Store name"], ["review", "لينك التقييم", "Review link"]],
};
MSG_VARS.edited = MSG_VARS.confirm;

const SAMPLE: Record<"ar" | "en", Record<string, string>> = {
  ar: { name: "منى أحمد", order: "1024", store: "", items: "• طقم مفرش «ليالي» (King · Beige) × 1 — ١٬٨٥٠ ج.م\n• ملاية بالأستك (Queen · White) × 2 — ١٬٣٠٠ ج.م", discount: "الخصم: −٣١٥ ج.م (WELCOME10)", shipping: "مجاني", total: "٢٬٨٣٥ ج.م", payment: "عند الاستلام", deposit: "العربون: ٥٦٧ ج.م — الباقي عند الاستلام: ٢٬٢٦٨ ج.م", address: "١٢ شارع مكرم عبيد، مدينة نصر، القاهرة", phone: "01012345678", due: "٢٬٢٦٨ ج.م", track: "alnajaar-sheets.vercel.app/ar/account?track=1&order=1024", review: "alnajaar-sheets.vercel.app/ar/p/layali-set?review=1024" },
  en: { name: "Mona Ahmed", order: "1024", store: "", items: "• “Layali” bedding set (King · Beige) × 1 — EGP 1,850\n• Fitted sheet (Queen · White) × 2 — EGP 1,300", discount: "Discount: −EGP 315 (WELCOME10)", shipping: "Free", total: "EGP 2,835", payment: "Cash on delivery", deposit: "Deposit: EGP 567 — due on delivery: EGP 2,268", address: "12 Makram Ebeid St, Nasr City, Cairo", phone: "01012345678", due: "EGP 2,268", track: "alnajaar-sheets.vercel.app/en/account?track=1&order=1024", review: "alnajaar-sheets.vercel.app/en/p/layali-set?review=1024" },
};

/** Edit the WhatsApp templates: pick a message and a language, insert {placeholders} at the cursor, see a live preview with a sample order. */
function MessagesTab({ store, lang, tr, onChange }: { store: StoreInfo; lang: "ar" | "en"; tr: (a: string, e: string) => string; onChange: (m: StoreInfo["messages"]) => void }) {
  const [g, setG] = useState<Record<string, "ar" | "en">>({});
  const refs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const list: [MessageKey, typeof CheckBadgeIcon, string, string][] = [
    ["confirm", CheckBadgeIcon, tr("تأكيد الطلب", "Order confirmation"), tr("بتتبعت للعميل من زرار «تأكيد على واتساب» في الطلب", "Sent to the customer from “Confirm on WhatsApp” on an order")],
    ["edited", PencilIcon, tr("تأكيد بعد التعديل", "Confirmation after an edit"), tr("بتتبعت لما الطلب يتعدّل", "Sent when an order has been edited")],
    ["shipped", TruckIcon, tr("الطلب اتشحن", "Order shipped"), tr("بتتبعت من الأوردر لما يبقى «اتشحن»", "Sent from an order once it's “Shipped”")],
    ["thanks", StarIcon, tr("شكر + طلب تقييم", "Thank-you + review request"), tr("بتتبعت من الأوردر بعد ما يتسلّم، واللينك بيفتح التقييم جاهز", "Sent from an order once delivered; the link opens the review form filled in")],
    ["receipt", ReceiptPercentIcon, tr("إيصال التحويل", "Transfer receipt"), tr("العميل بيبعتها ليكم بعد التحويل من صفحة تأكيد الطلب", "The customer sends this to you after transferring, from the order confirmation page")],
  ];
  function insert(k: MessageKey, l: "ar" | "en", v: string) {
    const el = refs.current[k];
    const cur = store.messages[k][l];
    const at = el ? el.selectionStart : cur.length, end = el ? el.selectionEnd : cur.length;
    const next = cur.slice(0, at) + `{${v}}` + cur.slice(end);
    onChange({ ...store.messages, [k]: { ...store.messages[k], [l]: next } });
    requestAnimationFrame(() => { if (el) { el.focus(); const p = at + v.length + 2; el.setSelectionRange(p, p); } });
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 flex items-start gap-2 rounded-xl bg-soft p-3.5 text-sm text-body"><ChatBubbleLeftRightIcon className="size-5 flex-none" />{tr("الكلام اللي بين { } بيتغيّر لوحده ببيانات الطلب. الرسالة بتتبعت بلغة العميل اللي طلب بيها.", "Words inside { } are replaced with the order's details. Each message goes out in the language the customer ordered in.")}</p>
      {list.map(([k, Icon, title, hint]) => {
        const l = g[k] ?? lang;
        const val = store.messages[k][l];
        const changed = store.messages[k].ar !== DEFAULT_STORE.messages[k].ar || store.messages[k].en !== DEFAULT_STORE.messages[k].en;
        const preview = fillMessage(val, { ...SAMPLE[l], store: store.name[l] });
        return (
          <Card key={k} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-full bg-soft"><Icon className="size-5" /></span><span className="flex flex-col"><b className="text-[16px]">{title}</b><span className="text-sm text-muted">{hint}</span></span></span>
              <div role="tablist" aria-label={tr("اللغة", "Language")} className="flex rounded-full bg-soft p-1">
                {(["ar", "en"] as const).map((x) => <button key={x} type="button" role="tab" aria-selected={l === x} onClick={() => setG({ ...g, [k]: x })} className={`min-h-9 rounded-full px-4 text-sm font-semibold ${l === x ? "bg-white shadow-sm" : "text-muted"}`}>{x === "ar" ? "العربي" : "English"}</button>)}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <label htmlFor={`msg-${k}`} className="text-sm font-semibold">{tr("نص الرسالة", "Message")}</label>
                <textarea ref={(el) => { refs.current[k] = el; }} id={`msg-${k}`} value={val} onChange={(e) => onChange({ ...store.messages, [k]: { ...store.messages[k], [l]: e.target.value } })} dir={l === "ar" ? "rtl" : "ltr"} rows={k === "receipt" ? 3 : 12} className="w-full resize-y rounded-xl border-[1.5px] border-line bg-[#FCFBF9] px-4 py-3.5 text-[15px] leading-[1.8] text-text focus:border-ink focus:bg-white focus:outline-none" />
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-muted">{tr("إضافة بيانات من الطلب:", "Insert order details:")}</span>
                  <div className="flex flex-wrap gap-1.5">{MSG_VARS[k].map(([v, ar, en]) => <button key={v} type="button" onClick={() => insert(k, l, v)} className="inline-flex min-h-9 items-center rounded-full border border-line bg-white px-3 text-sm hover:bg-soft">{lang === "ar" ? ar : en}</button>)}</div>
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <span className="text-sm font-semibold">{tr("هتوصل كده (طلب تجريبي)", "How it will look (sample order)")}</span>
                <div className="flex-1 rounded-xl bg-[#E5DDD5] p-3"><p dir={l === "ar" ? "rtl" : "ltr"} className="m-0 w-fit max-w-full whitespace-pre-wrap rounded-xl rounded-ss-sm bg-[#DCF8C6] px-3.5 py-2.5 text-sm leading-relaxed text-[#111B21] shadow-sm">{preview || tr("الرسالة فاضية", "Empty message")}</p></div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>{!store.messages[k][l === "ar" ? "en" : "ar"].trim() && <span className="font-semibold text-sale">{l === "ar" ? tr("النسخة الإنجليزي فاضية", "English version is empty") : tr("النسخة العربي فاضية", "Arabic version is empty")}</span>}</span>
              {changed && <button type="button" onClick={() => onChange({ ...store.messages, [k]: DEFAULT_STORE.messages[k] })} className="inline-flex min-h-9 items-center gap-1 font-semibold text-text underline underline-offset-2"><ArrowPathIcon className="size-3.5" />{tr("رجوع للنص الافتراضي", "Restore default")}</button>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
