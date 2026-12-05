import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../../fonts";
import "../../globals.css";
import { CartProvider } from "@/components/cart";
import { StoreProviders } from "@/components/store/providers";
import { Header, type NavItem } from "@/components/store/Header";
import { Footer } from "@/components/store/Footer";
import { dirOf, isLang, langs } from "@/lib/i18n";
import { getCategories, getProducts, getSetting } from "@/lib/data";
import { imageUrl } from "@/lib/supabase";
import { pick } from "@/lib/types";
import { Analytics } from "@vercel/analytics/next";

export const revalidate = 60;

export function generateStaticParams() {
  return langs.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const ar = lang === "ar";
  return {
    title: { default: "Alnajaar Sheets", template: "%s · Alnajaar Sheets" },
    description: ar ? "مفارش وملايات وفوط بجودة تستاهل — Alnajaar Sheets" : "Bedding, sheets and towels — Alnajaar Sheets",
    alternates: { languages: { ar: "/ar", en: "/en" } },
    icons: { icon: "/logo.jpg" },
  };
}

export default async function StoreLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const [cats, products, storefront, store] = await Promise.all([getCategories(), getProducts(), getSetting("storefront"), getSetting("store")]);
  const top = cats.filter((c) => !c.parent_id);
  const nav: NavItem[] = top.map((c) => {
    const subs = cats.filter((s) => s.parent_id === c.id);
    const ids = [c.id, ...subs.map((s) => s.id)];
    const pr = products.find((p) => ids.includes(p.category_id ?? ""));
    return {
      slug: c.slug,
      name: pick(c, "name", lang),
      img: imageUrl(c.image_url),
      subs: subs.map((s) => ({ slug: s.slug, name: pick(s, "name", lang) })),
      promo: pr ? { slug: pr.slug, name: pick(pr, "name", lang), img: imageUrl(pr.images?.[0]), tag: (lang === "ar" ? pr.badge_ar : pr.badge_en) || (lang === "ar" ? "مختار بعناية" : "Picked for you") } : null,
    };
  });

  return (
    <html lang={lang} dir={dirOf(lang)} className="antialiased">
      <body className="flex min-h-dvh flex-col font-sans">
        <CartProvider>
          <StoreProviders lang={lang}>
            <Header lang={lang} nav={nav} bar={storefront.bar.on ? storefront.bar.text[lang] : null} whatsapp={store.whatsapp} />
            <main className="flex-1">{children}</main>
            <Footer lang={lang} cats={nav.map((n) => ({ slug: n.slug, name: n.name }))} store={store} />
          </StoreProviders>
        </CartProvider>
      <Analytics />
        </body>
    </html>
  );
}
