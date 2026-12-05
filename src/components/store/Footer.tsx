import Link from "next/link";
import { ChatBubbleOvalLeftIcon } from "@heroicons/react/24/outline";
import type { Lang } from "@/lib/types";
import type { StoreInfo } from "@/lib/settings";
import { Logo } from "./Header";
import { tr, WRAP } from "./kit";

export function waLink(num: string) {
  const d = num.replace(/\D/g, "");
  return d ? `https://wa.me/${d.startsWith("0") ? "2" + d : d}` : null;
}

export function Footer({ lang, cats, store }: { lang: Lang; cats: { slug: string; name: string }[]; store: StoreInfo }) {
  const t = tr(lang);
  const L = (p: string) => `/${lang}${p}`;
  const wa = waLink(store.whatsapp);
  const col = "flex flex-col gap-3";
  const head = "mb-1 font-semibold text-gold-light";
  const link = "w-fit hover:text-white";

  return (
    <>
      <footer className="mt-16 bg-ink-3 text-[#C7CED4] md:mt-24">
        <div className={`${WRAP} grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-10 py-14 text-[15px] md:py-16`}>
          <div className="flex flex-col gap-4">
            <Logo lang={lang} light />
            <p className="m-0 leading-relaxed">{t("مفارش وملايات وفوط بجودة تستاهل، بتوصلك لحد البيت.", "Bedding, sheets and towels worth having, delivered to your door.")}</p>
            {wa && <a href={wa} target="_blank" rel="noreferrer" className={link}>{t("واتساب: ", "WhatsApp: ")}<span dir="ltr">{store.whatsapp}</span></a>}
          </div>
          <div className={col}>
            <span className={head}>{t("التسوّق", "Shop")}</span>
            {cats.map((c) => <Link key={c.slug} href={L(`/c/${c.slug}`)} className={link}>{c.name}</Link>)}
            <Link href={L("/shop?sale=1")} className={link}>{t("العروض", "Offers")}</Link>
          </div>
          <div className={col}>
            <span className={head}>{t("مساعدة", "Help")}</span>
            <Link href={L("/account?track=1")} className={link}>{t("تتبّع الطلب", "Track an order")}</Link>
            <Link href={L("/help#shipping")} className={link}>{t("الشحن والتوصيل", "Shipping & delivery")}</Link>
            <Link href={L("/help#returns")} className={link}>{t("الإرجاع والاستبدال", "Returns & exchanges")}</Link>
            <Link href={L("/help#sizes")} className={link}>{t("جدول المقاسات", "Size guide")}</Link>
            <Link href={L("/help#faq")} className={link}>{t("الأسئلة المتكررة", "FAQ")}</Link>
          </div>
          <div className={col}>
            <span className={head}>{t("عن Alnajaar", "About Alnajaar")}</span>
            <Link href={L("/help#about")} className={link}>{t("قصتنا", "Our story")}</Link>
            {wa && <a href={wa} target="_blank" rel="noreferrer" className={link}>{t("التواصل معانا", "Contact us")}</a>}
            {store.instagram && <a href={store.instagram} target="_blank" rel="noreferrer" className={link}>{t("إنستجرام", "Instagram")}</a>}
            {store.facebook && <a href={store.facebook} target="_blank" rel="noreferrer" className={link}>{t("فيسبوك", "Facebook")}</a>}
            {store.tiktok && <a href={store.tiktok} target="_blank" rel="noreferrer" className={link}>{t("تيك توك", "TikTok")}</a>}
            <Link href={L("/help#privacy")} className={link}>{t("الخصوصية", "Privacy")}</Link>
          </div>
        </div>
        <div className="border-t border-[#25313B]">
          <div className={`${WRAP} flex flex-wrap justify-between gap-3 py-5 text-[13px]`}>
            <span>© {new Date().getFullYear()} Alnajaar Sheets</span>
            <span dir="ltr">Powered by <a href="https://elitetechegy.com" target="_blank" rel="noreferrer" className="font-semibold text-gold-light hover:text-white">elitetechegy.com</a></span>
          </div>
        </div>
      </footer>
      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" aria-label={t("خدمة العملاء على واتساب", "Customer service on WhatsApp")} className="fixed bottom-20 start-6 z-30 flex size-14 items-center justify-center rounded-full bg-ok text-white shadow-[0_8px_24px_rgba(0,0,0,0.2)] md:size-[60px]">
          <ChatBubbleOvalLeftIcon className="size-[26px]" />
        </a>
      )}
    </>
  );
}
