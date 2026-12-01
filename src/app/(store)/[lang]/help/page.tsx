import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getSetting } from "@/lib/data";
import { SizeTable } from "@/components/store/ProductView";
import { FaqList } from "@/components/store/home/Interactive";
import { H2, WRAP } from "@/components/store/kit";

export async function generateMetadata({ params }: PageProps<"/[lang]/help">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "ar" ? "مساعدة" : "Help" };
}

export default async function Help({ params }: PageProps<"/[lang]/help">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [store, storefront] = await Promise.all([getSetting("store"), getSetting("storefront")]);
  const block = (id: string, title: string, body: string) => (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-6 border-t border-line pt-8">
      <h2 id={`${id}-h`} className={H2}>{title}</h2>
      <p className="m-0 mt-3 max-w-[760px] text-[17px] leading-relaxed whitespace-pre-line text-body">{body}</p>
    </section>
  );
  return (
    <div className={`${WRAP} flex flex-col gap-10 pt-6`}>
      <h1 className="m-0 text-[28px] font-bold md:text-[38px]">{t("مساعدة", "Help")}</h1>
      {block("about", t("قصتنا", "Our story"), t("النجار للمفروشات: مفارش وملايات وفوط بخامات ناعمة وخياطة متينة، بتوصل لكل مصر.", "Alnajaar Sheets: bedding, sheets and towels in soft fabrics with durable stitching, delivered across Egypt."))}
      {block("shipping", t("الشحن والتوصيل", "Shipping & delivery"), store.policies.shipping[lang])}
      {block("returns", t("الإرجاع والاستبدال", "Returns & exchanges"), store.policies.returns[lang])}
      <section id="sizes" aria-labelledby="sizes-h" className="scroll-mt-6 border-t border-line pt-8">
        <h2 id="sizes-h" className={`${H2} mb-4`}>{t("جدول المقاسات", "Size guide")}</h2>
        <SizeTable lang={lang} />
      </section>
      {block("privacy", t("الخصوصية", "Privacy"), store.policies.privacy[lang])}
      <div className="-mx-4 md:-mx-8"><FaqList lang={lang} faq={storefront.faq} /></div>
    </div>
  );
}
