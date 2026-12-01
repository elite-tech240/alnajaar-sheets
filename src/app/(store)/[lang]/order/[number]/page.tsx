import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckIcon } from "@heroicons/react/24/outline";
import { isLang } from "@/lib/i18n";
import { Steps } from "@/components/store/CartView";
import { BTN_P, WRAP } from "@/components/store/kit";

export const metadata = { robots: { index: false } };

export default async function OrderDone({ params }: PageProps<"/[lang]/order/[number]">) {
  const { lang, number } = await params;
  if (!isLang(lang) || !/^\d{1,10}$/.test(number)) notFound();
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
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
      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/${lang}/account?track=1&order=${number}`} className={BTN_P}>{t("تتبّع الطلب", "Track your order")}</Link>
        <Link href={`/${lang}`} className="inline-flex min-h-[52px] items-center rounded-full border-[1.5px] border-text px-6 font-semibold">{t("متابعة التسوّق", "Continue shopping")}</Link>
      </div>
    </div>
  );
}
