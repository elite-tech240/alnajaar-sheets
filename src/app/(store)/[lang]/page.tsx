import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getCategories, getProducts, getRatings, getReviews, getSetting, getZones, withChildren } from "@/lib/data";
import { imageUrl } from "@/lib/supabase";
import { pick, type Category } from "@/lib/types";
import type { HomeSectionKey } from "@/lib/settings";
import { freeShipOver } from "@/lib/pricing";
import { Hero } from "@/components/store/home/Hero";
import { Bride, CategoryCircles, Compare, Craft, Perks, Reviews, Rooms } from "@/components/store/home/Sections";
import { BestSellers, FaqList, Finder, Newsletter } from "@/components/store/home/Interactive";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [cats, products, storefront, store, offers, reviews, ratings, zones] = await Promise.all([
    getCategories(), getProducts(), getSetting("storefront"), getSetting("store"), getSetting("offers"), getReviews(undefined, 40), getRatings(), getZones(),
  ]);
  const top = cats.filter((c) => !c.parent_id);
  const name = (c: Category) => pick(c, "name", lang);
  const tabs = [{ label: t("الكل", "All"), ids: null as string[] | null }, ...top.slice(0, 3).map((c) => ({ label: name(c), ids: withChildren(cats, c.id) }))];
  const types = top.slice(0, 3).map((c) => ({ label: name(c), slug: c.slug, ids: withChildren(cats, c.id) }));
  const freeOver = freeShipOver(offers) ?? zones.reduce<number | null>((m, z) => (z.free_over === null ? m : m === null ? z.free_over : Math.min(m, z.free_over)), null);
  const featured = products.find((p) => p.is_featured) ?? products[0];
  const byCat = (i: number) => (top[i] ? `/${lang}/c/${top[i].slug}` : `/${lang}/shop`);
  const kids = cats.find((c) => /kid|أطفال/i.test(c.slug + c.name_ar));
  const bath = top.find((c) => /bath|towel|حمّام|حمام/i.test(c.slug + c.name_ar));
  const rooms = [
    { title: t("أوضة النوم الرئيسية", "Main bedroom"), sub: t("أطقم مفارش، كوفرتات، ملايات", "Bedding sets, coverlets, sheets"), img: "/images/bed-beige-embroidered.jpg", href: byCat(0) },
    { title: t("أوضة الأطفال", "Kids' room"), sub: t("أطقم بألوان مبهجة ومقاسات سنجل", "Cheerful sets in single sizes"), img: "/images/bed-pink-hearts.jpg", href: kids ? `/${lang}/c/${kids.slug}` : byCat(0) },
    { title: t("أوضة الضيوف", "Guest room"), sub: t("ملايات وكفرات سادة وعملية", "Plain, practical sheets and covers"), img: "/images/bed-minimal-ivory.jpg", href: byCat(1) },
    { title: t("الحمّام", "Bathroom"), sub: t("بشاكير وفوط وش وروب", "Bath towels, face towels and robes"), img: "/images/towels-hanging.jpg", href: bath ? `/${lang}/c/${bath.slug}` : byCat(3) },
  ];

  const render: Record<HomeSectionKey, React.ReactNode> = {
    categories: <CategoryCircles lang={lang} cats={cats.filter((c) => c.image_url).map((c) => ({ slug: c.slug, name: name(c), img: imageUrl(c.image_url) }))} />,
    perks: <Perks lang={lang} freeOver={freeOver} returnDays={store.returnDays} />,
    best: <BestSellers lang={lang} products={products} tabs={tabs} ratings={ratings} />,
    finder: <Finder lang={lang} products={products} types={types} />,
    craft: <Craft lang={lang} href={featured ? `/${lang}/p/${featured.slug}` : `/${lang}/shop`} />,
    bride: <Bride lang={lang} whatsapp={store.whatsapp} />,
    compare: <Compare lang={lang} />,
    reviews: <Reviews lang={lang} reviews={reviews} />,
    rooms: <Rooms lang={lang} rooms={rooms} />,
    faq: <FaqList lang={lang} faq={storefront.faq} />,
    newsletter: offers.firstOrder.on ? <Newsletter lang={lang} percent={offers.firstOrder.percent} /> : null,
  };

  // Craft and bride sit in full-width bands; drop the extra gap when they follow each other
  return (
    <>
      <Hero lang={lang} slides={storefront.slides.filter((s) => s.active)} />
      {storefront.sections.filter((s) => s.on).map((s) => <div key={s.key} className="contents">{render[s.key]}</div>)}
    </>
  );
}
