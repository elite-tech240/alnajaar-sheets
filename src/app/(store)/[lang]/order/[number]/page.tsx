import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowTopRightOnSquareIcon, CheckIcon } from "@heroicons/react/24/outline";
import { isLang } from "@/lib/i18n";
import { Steps } from "@/components/store/CartView";
import { BTN_P, WRAP } from "@/components/store/kit";
import { getSetting } from "@/lib/data";
import { fillMessage } from "@/lib/settings";
import { waLink } from "@/components/store/Footer";

export const metadata = { robots: { index: false } };

export default async function OrderDone({ params, searchParams }: PageProps<"/[lang]/order/[number]">) {
  const { lang, number } = await params;
  const { pay } = await searchParams;
  if (!isLang(lang) || !/^\d{1,10}$/.test(number)) notFound();
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const store = await getSetting("store");
  const method = typeof pay === "string" ? store.payments.find((m) => m.id === pay && m.kind !== "cod") : undefined;
  const wa = waLink(store.whatsapp);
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
          {wa && <a href={`${wa}?text=${encodeURIComponent(fillMessage(store.messages.receipt[lang], { order: number, store: store.name[lang] }))}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-12 items-center justify-center rounded-full bg-ok px-5 font-semibold text-white">{t("إرسال الإيصال على واتساب", "Send receipt on WhatsApp")}</a>}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/${lang}/account?track=1&order=${number}`} className={BTN_P}>{t("تتبّع الطلب", "Track your order")}</Link>
        <Link href={`/${lang}`} className="inline-flex min-h-[52px] items-center rounded-full border-[1.5px] border-text px-6 font-semibold">{t("متابعة التسوّق", "Continue shopping")}</Link>
      </div>
    </div>
  );
}
