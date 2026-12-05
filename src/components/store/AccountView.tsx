"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CheckIcon, TruckIcon } from "@heroicons/react/24/outline";
import type { Lang, OrderStatus } from "@/lib/types";
import { formatPrice } from "@/lib/i18n";
import { browserClient } from "@/lib/supabase";
import { BTN_P, BTN_S, INPUT, normPhone, PHONE_RE, tr, WRAP } from "./kit";

type Tracked = {
  order_number: number; status: OrderStatus; created_at: string; total: number; shipping: number; discount?: number;
  governorate: string; area: string; customer_name: string; items: { name_ar: string; name_en: string; variant_label: string; qty: number; line_total: number }[];
};

const FLOW: OrderStatus[] = ["new", "packed", "shipped", "delivered"];

export function statusLabel(lang: Lang, s: OrderStatus) {
  const ar = { new: "اتسجّل", packed: "بيتجهّز", shipped: "في الطريق", delivered: "اتسلّم", cancelled: "اتلغى", returned: "اترجع" };
  const en = { new: "Placed", packed: "Being prepared", shipped: "On the way", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
  return (lang === "ar" ? ar : en)[s];
}

function Timeline({ lang, status }: { lang: Lang; status: OrderStatus }) {
  if (status === "cancelled") return <p className="m-0 rounded-xl bg-[#F8E3DD] px-4 py-3 font-semibold text-[#8E3420]">{statusLabel(lang, status)}</p>;
  if (status === "returned") return <p className="m-0 rounded-xl bg-[#EDE4F5] px-4 py-3 font-semibold text-[#5B2A9D]">{statusLabel(lang, status)}</p>;
  const at = FLOW.indexOf(status);
  return (
    <ol className="m-0 grid list-none grid-cols-4 gap-1 p-0">
      {FLOW.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined} className="flex flex-col items-center gap-2 text-center text-[13px]">
          <span className="relative flex w-full items-center justify-center">
            {i > 0 && <span className={`absolute end-1/2 top-1/2 h-0.5 w-full -translate-y-1/2 ${i <= at ? "bg-ok" : "bg-line"}`} aria-hidden="true" />}
            <span className={`relative flex size-8 items-center justify-center rounded-full ${i <= at ? "bg-ok text-white" : "border border-line-2 bg-white text-muted"}`}>{i <= at ? <CheckIcon className="size-4" /> : i + 1}</span>
          </span>
          <span className={i === at ? "font-semibold" : "text-muted"}>{statusLabel(lang, s)}</span>
        </li>
      ))}
    </ol>
  );
}

export function AccountView({ lang }: { lang: Lang }) {
  const t = tr(lang);
  const sp = useSearchParams();
  const [num, setNum] = useState(sp.get("order") ?? "");
  const [phone, setPhone] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<Tracked | null>(null);
  const [notFound, setNotFound] = useState(false);

  // login with a one-time code
  const [lPhone, setLPhone] = useState("");
  const [lErr, setLErr] = useState("");
  const [step, setStep] = useState<"phone" | "code" | "in">("phone");
  const [code, setCode] = useState("");
  const [lBusy, setLBusy] = useState(false);

  useEffect(() => {
    if (sp.get("track")) document.getElementById("tr-num")?.focus();
  }, [sp]);

  useEffect(() => {
    browserClient().auth.getSession().then(({ data }) => { if (data.session?.user?.phone) setStep("in"); });
  }, []);

  async function track(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!/^\d{1,10}$/.test(num.trim())) er.num = t("رقم الطلب لازم يكون أرقام بس", "Enter the order number in digits");
    if (!PHONE_RE.test(normPhone(phone))) er.phone = t("محتاجين رقم الموبايل اللي اتعمل بيه الطلب", "Enter the mobile number you ordered with");
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setNotFound(false);
    const { data, error } = await browserClient().rpc("track_order", { p_number: Number(num), p_phone: normPhone(phone) });
    setBusy(false);
    if (error) return setErrs({ form: t("مقدرناش نجيب حالة الطلب دلوقتي. ممكن المحاولة تاني بعد شوية.", "We couldn't load the order right now. Please try again shortly.") });
    if (!data) { setOrder(null); return setNotFound(true); }
    setOrder(data as Tracked);
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    const p = normPhone(lPhone);
    if (!PHONE_RE.test(p)) return setLErr(t("رقم الموبايل لازم يكون مصري من 11 رقم، يبدأ بـ 01", "Enter an 11-digit Egyptian mobile number starting with 01"));
    setLErr("");
    setLBusy(true);
    const { error } = await browserClient().auth.signInWithOtp({ phone: "+2" + p });
    setLBusy(false);
    if (error) return setLErr(t("الدخول برقم الموبايل مش متاح دلوقتي. متابعة الطلب متاحة من الخانة اللي جنبها.", "Signing in by phone isn't available right now. You can track your order in the next box."));
    setStep("code");
  }
  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setLErr(t("الكود 6 أرقام", "The code is 6 digits"));
    setLBusy(true);
    const { error } = await browserClient().auth.verifyOtp({ phone: "+2" + normPhone(lPhone), token: code, type: "sms" });
    setLBusy(false);
    if (error) return setLErr(t("الكود مش صحيح أو انتهى. ممكن طلب كود جديد.", "The code is wrong or has expired. Request a new one."));
    setLErr("");
    setStep("in");
  }

  const card = "flex flex-col gap-4 rounded-2xl p-5 md:p-7";
  return (
    <div className={`${WRAP} pt-4 md:pt-5`}>
      <nav aria-label={t("مسار الصفحة", "Breadcrumb")} className="text-sm text-muted">
        <Link href={`/${lang}`} className="underline underline-offset-2">{t("الرئيسية", "Home")}</Link> / <span className="text-text">{t("حسابي", "My account")}</span>
      </nav>
      <div className="mt-5 grid grid-cols-1 items-start gap-5 md:grid-cols-2 md:gap-6">
        <section aria-labelledby="in-h" className={`${card} border border-line`}>
          {step === "in" ? (
            <>
              <h1 id="in-h" className="m-0 text-2xl font-bold md:text-[30px]">{t("أهلاً وسهلاً", "Welcome back")}</h1>
              <p className="m-0 text-muted">{t("متابعة أي طلب برقمه متاحة من الخانة اللي جنبها.", "You can track any order by its number in the next box.")}</p>
              <button type="button" onClick={async () => { await browserClient().auth.signOut(); setStep("phone"); }} className={BTN_S}>{t("تسجيل الخروج", "Sign out")}</button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <h1 id="in-h" className="m-0 text-2xl font-bold md:text-[30px]">{t("الدخول للحساب", "Sign in")}</h1>
                <p className="m-0 text-muted">{t("برقم موبايلك بس — من غير باسورد. هنبعتلك كود في رسالة.", "Just your mobile number — no password. We'll text you a code.")}</p>
              </div>
              {step === "phone" ? (
                <form onSubmit={sendCode} noValidate className="flex flex-col gap-4">
                  <label htmlFor="l-phone" className="flex flex-col gap-1.5 text-sm font-semibold">
                    {t("رقم الموبايل", "Mobile number")}
                    <input id="l-phone" type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" placeholder="01X XXXX XXXX" value={lPhone} onChange={(e) => { setLPhone(e.target.value); setLErr(""); }} aria-invalid={!!lErr} aria-describedby={lErr ? "l-err" : undefined} className={`${INPUT} rtl:text-right`} />
                  </label>
                  {lErr && <p id="l-err" role="alert" className="m-0 text-sm text-sale">{lErr}</p>}
                  <button type="submit" disabled={lBusy} className={BTN_P}>{lBusy ? t("بنبعت…", "Sending…") : t("إرسال الكود", "Send code")}</button>
                  <p className="m-0 text-sm text-muted">{t("أول مرة؟ هنعملك حساب تلقائي بنفس الرقم.", "First time? We'll create an account with this number automatically.")}</p>
                </form>
              ) : (
                <form onSubmit={verify} noValidate className="flex flex-col gap-4">
                  <label htmlFor="l-code" className="flex flex-col gap-1.5 text-sm font-semibold">
                    {t(`الكود اللي وصلك على ${lPhone}`, `The code sent to ${lPhone}`)}
                    <input id="l-code" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setLErr(""); }} aria-invalid={!!lErr} className={`${INPUT} text-center text-xl tracking-[0.5em]`} />
                  </label>
                  {lErr && <p role="alert" className="m-0 text-sm text-sale">{lErr}</p>}
                  <button type="submit" disabled={lBusy} className={BTN_P}>{lBusy ? t("بنتأكد…", "Checking…") : t("دخول", "Sign in")}</button>
                  <button type="button" onClick={() => { setStep("phone"); setCode(""); }} className="min-h-11 text-sm font-semibold underline underline-offset-2">{t("تغيير الرقم أو طلب كود جديد", "Change number or request a new code")}</button>
                </form>
              )}
            </>
          )}
        </section>

        <section aria-labelledby="tr-h" className={`${card} bg-soft`}>
          <div className="flex flex-col gap-1.5">
            <h2 id="tr-h" className="m-0 flex items-center gap-2 text-xl font-bold md:text-2xl"><TruckIcon className="size-6" />{t("تتبّع طلب من غير حساب", "Track an order without an account")}</h2>
            <p className="m-0 text-muted">{t("رقم الطلب موجود في رسالة التأكيد اللي وصلتك.", "The order number is in your confirmation message.")}</p>
          </div>
          <form onSubmit={track} noValidate className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label htmlFor="tr-num" className="flex flex-col gap-1.5 text-sm font-semibold">
                {t("رقم الطلب", "Order number")}
                <input id="tr-num" inputMode="numeric" dir="ltr" placeholder="1048" value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, ""))} aria-invalid={!!errs.num} className={`${INPUT} rtl:text-right`} />
                {errs.num && <span className="font-medium text-sale">{errs.num}</span>}
              </label>
              <label htmlFor="tr-phone" className="flex flex-col gap-1.5 text-sm font-semibold">
                {t("رقم الموبايل", "Mobile number")}
                <input id="tr-phone" type="tel" inputMode="numeric" autoComplete="tel" dir="ltr" placeholder="01X XXXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errs.phone} className={`${INPUT} rtl:text-right`} />
                {errs.phone && <span className="font-medium text-sale">{errs.phone}</span>}
              </label>
            </div>
            {errs.form && <p role="alert" className="m-0 text-sm text-sale">{errs.form}</p>}
            <button type="submit" disabled={busy} className={BTN_S}>{busy ? t("بندوّر…", "Searching…") : t("تتبّع الطلب", "Track order")}</button>
          </form>
          {notFound && <p role="status" className="m-0 rounded-xl bg-white px-4 py-3 text-sm">{t("مفيش طلب بالرقم ده والموبايل ده. الأرقام محتاجة مراجعة، أو التواصل معانا على واتساب.", "No order matches this number and mobile. Check the details or message us on WhatsApp.")}</p>}
          {order && (
            <div className="animate-fade-up flex flex-col gap-4 rounded-2xl bg-white p-4 md:p-5" aria-live="polite">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <b className="text-lg">{t(`طلب رقم ${order.order_number}`, `Order #${order.order_number}`)}</b>
                <span className="text-sm text-muted">{new Date(order.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long" })}</span>
              </div>
              <Timeline lang={lang} status={order.status} />
              <ul className="m-0 flex list-none flex-col gap-2 border-t border-line p-0 pt-3 text-sm">
                {order.items.map((i, k) => (
                  <li key={k} className="flex justify-between gap-3"><span>{lang === "ar" ? i.name_ar : i.name_en} <span className="text-muted">· {i.variant_label} · ×{i.qty}</span></span><span className="flex-none">{formatPrice(Number(i.line_total), lang)}</span></li>
                ))}
              </ul>
              <div className="flex justify-between border-t border-line pt-3 font-bold"><span>{t("الإجمالي", "Total")}</span><span>{formatPrice(Number(order.total), lang)}</span></div>
              <p className="m-0 text-sm text-muted">{t("التوصيل لـ: ", "Delivering to: ")}{order.area}، {order.governorate}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
