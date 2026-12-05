import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowTopRightOnSquareIcon, CheckIcon } from "@heroicons/react/24/outline";
import { formatPrice, isLang } from "@/lib/i18n";
import { Steps } from "@/components/store/CartView";
import { BTN_P, WRAP } from "@/components/store/kit";
import { getSetting } from "@/lib/data";
import { fillMessage } from "@/lib/settings";
import { waLink } from "@/components/store/Footer";

export const metadata = { robots: { index: false } };

export default async function OrderDone({ params, searchParams }: PageProps<"/[lang]/order/[number]">) {
  const { lang, number } = await params;
  const { pay, dep } = await searchParams;
  if (!isLang(lang) || !/^\d{1,10}$/.test(number)) notFound();
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const store = await getSetting("store");
  const method = typeof pay === "string" ? store.payments.find((m) => m.id === pay && m.kind !== "cod") : undefined;
  const wa = waLink(store.whatsapp);
  const deposit = !method && typeof dep === "string" && /^\d{1,7}$/.test(dep) ? Number(dep) : 0;
  const transfer = store.payments.filter((m) => m.on && m.kind !== "cod" && m.account);
  const receipt = wa && <a href={`${wa}?text=${encodeURIComponent(fillMessage(store.messages.receipt[lang], { order: number, store: store.name[lang] }))}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-12 items-center justify-center rounded-full bg-ok px-5 font-semibold text-white">{t("إرسال الإيصال على واتساب", "Send receipt on WhatsApp")}</a>;
  return (
    <div className={`${WRAP} flex flex-col items-center gap-5 py-14 text-center md:py-20`}>
      <Steps lang={lang} step={3} />
      <span className="mt-4 flex size-[76px] items-center justify-center rounded-full bg-ok text-white">
        <CheckIcon className="size-9 [stroke-dasharray:30] [stroke-dashoffset:30] animate-[draw_0.6s_0.35s_ease-out_forwards]" />
      </span>
      <h1 className="m-0 text-3xl font-bold md:text-4xl">{t("طلبك اتسجّل!", "Your order is placed!")}</h1>
      <p className="m-0 max-w-[520px] text-[17px] leading-relaxed text-body">
        {t(`رقم طلبك ${number}. هنكلّمك على الموبايل نأكد العنوان، والطلب هيوصلك خلال 24–48 ساعة في القاهرة والجيزة.`, `Your order number is ${number}. We'll call to confirm your address; delivery takes 24–48 hours in Cairo and Giza.`)}
      </p>
      {method && (
        <div className="flex w-full max-w-[460px] flex-col gap-2 rounded-2xl border-2 border-ink p-5 text-start">
          <b className="text-lg">{t("آخر خطوة: التحويل", "Last step: the transfer")}</b>
          <span className="text-muted">{method.kind === "instapay" ? t("التحويل على InstaPay لـ", "Transfer on InstaPay to") : t("التحويل على رقم المحفظة", "Transfer to the wallet number")}</span>
          <b className="text-xl" dir="ltr">{method.account}</b>
          {method.holder && <span className="text-muted">{t("باسم: ", "Name: ")}{method.holder}</span>}
          <span className="text-sm text-muted">{t(`بعد التحويل، صورة الإيصال مع رقم الطلب ${number} بتتبعت على واتساب.`, `After transferring, send the receipt with order number ${number} on WhatsApp.`)}</span>
{method.kind === "instapay" && method.link && <a href={method.link} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#5B2A9D] px-5 font-semibold text-white">{t("ادفع على تطبيق InstaPay", "Pay in the InstaPay app")}<ArrowTopRightOnSquareIcon className="size-[18px]" /></a>}
          {receipt}
        </div>
      )}
      {deposit > 0 && (
        <div className="flex w-full max-w-[460px] flex-col gap-3 rounded-2xl border-2 border-ink p-5 text-start">
          <b className="text-lg">{t("آخر خطوة: العربون", "Last step: the deposit")}</b>
          <span className="text-body">{t(`عشان الطلب يتأكد، بيتحوّل عربون `, `To confirm the order, transfer a deposit of `)}<b className="text-xl text-text">{formatPrice(deposit, lang)}</b>{t("، والباقي بيتدفع عند الاستلام.", "; the rest is paid on delivery.")}</span>
          {transfer.map((m) => (
            <div key={m.id} className="flex flex-col gap-1 rounded-xl bg-soft p-3.5">
              <span className="text-sm text-muted">{m.kind === "instapay" ? t("على InstaPay", "On InstaPay") : t("على المحفظة", "To the wallet")}</span>
              <b className="text-lg" dir="ltr">{m.account}</b>
              {m.holder && <span className="text-sm text-muted">{t("باسم: ", "Name: ")}{m.holder}</span>}
              {m.kind === "instapay" && m.link && <a href={m.link} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#5B2A9D] px-5 text-sm font-semibold text-white">{t("ادفع على تطبيق InstaPay", "Pay in the InstaPay app")}<ArrowTopRightOnSquareIcon className="size-[18px]" /></a>}
            </div>
          ))}
          <span className="text-sm text-muted">{t(`بعد التحويل، صورة الإيصال مع رقم الطلب ${number} بتتبعت على واتساب، والطلب بيتجهّز بعد مراجعتها.`, `After transferring, send the receipt with order number ${number} on WhatsApp; we prepare the order once it's checked.`)}</span>
          {receipt}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/${lang}/account?track=1&order=${number}`} className={BTN_P}>{t("تتبّع الطلب", "Track your order")}</Link>
        <Link href={`/${lang}`} className="inline-flex min-h-[52px] items-center rounded-full border-[1.5px] border-text px-6 font-semibold">{t("متابعة التسوّق", "Continue shopping")}</Link>
      </div>
    </div>
  );
}
