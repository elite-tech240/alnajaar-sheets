import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLang } from "@/lib/i18n";
import { getCategories, getProduct, getProducts, getRatings, getReviews, getSetting } from "@/lib/data";
import { imageUrl } from "@/lib/supabase";
import { pick } from "@/lib/types";
import { ProductView, ReviewForm, SizeTable } from "@/components/store/ProductView";
import { ProductCard } from "@/components/store/ProductCard";
import { Reviews } from "@/components/store/home/Sections";
import { EYEBROW, H2, WRAP } from "@/components/store/kit";

export async function generateMetadata({ params }: PageProps<"/[lang]/p/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const p = await getProduct(slug);
  if (!p || !isLang(lang)) return {};
  const img = imageUrl(p.images?.[0]);
  return { title: pick(p, "name", lang), description: pick(p, "desc", lang) || undefined, openGraph: img ? { images: [img] } : undefined };
}

export default async function ProductPage({ params }: PageProps<"/[lang]/p/[slug]">) {
  const { lang, slug } = await params;
  if (!isLang(lang)) notFound();
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const p = await getProduct(slug);
  if (!p) notFound();
  const [cats, all, ratings, reviews, store] = await Promise.all([getCategories(), getProducts(), getRatings(), getReviews(p.id, 6), getSetting("store")]);
  const cat = cats.find((c) => c.id === p.category_id) ?? null;
  const related = [...all.filter((x) => x.id !== p.id && x.category_id === p.category_id), ...all.filter((x) => x.id !== p.id && x.category_id !== p.category_id)].slice(0, 4);
  const name = pick(p, "name", lang);

  return (
    <>
      <div className={`${WRAP} pt-4 md:pt-5`}>
        <nav aria-label={t("مسار الصفحة", "Breadcrumb")} className="mb-4 text-sm text-muted">
          <ol className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
            <li className="flex items-center gap-2"><Link href={`/${lang}`} className="underline underline-offset-2">{t("الرئيسية", "Home")}</Link><span aria-hidden="true">/</span></li>
            {cat && <li className="flex items-center gap-2"><Link href={`/${lang}/c/${cat.slug}`} className="underline underline-offset-2">{pick(cat, "name", lang)}</Link><span aria-hidden="true">/</span></li>}
            <li aria-current="page" className="max-w-[60vw] truncate text-text">{name}</li>
          </ol>
        </nav>
        <ProductView lang={lang} product={p} rating={ratings[p.id]} catName={cat ? pick(cat, "name", lang) : null} returnDays={store.returnDays} />
      </div>

      <section aria-labelledby="sizes-h" className={`${WRAP} flex flex-col gap-4 pt-14 md:pt-24`}>
        <h2 id="sizes-h" className={H2}>{t("جدول المقاسات", "Size guide")}</h2>
        <SizeTable lang={lang} />
        <p className="m-0 text-sm text-muted">{t("كل المقاسات بالسنتيمتر · الملاية بتناسب مراتب لحد 30 سم ارتفاع", "All sizes in centimetres · Fitted sheets suit mattresses up to 30 cm deep")}</p>
      </section>

      <div id="reviews" className="scroll-mt-6">
        {reviews.length ? <Reviews lang={lang} reviews={reviews} /> : (
          <section aria-labelledby="rev-h" className={`${WRAP} flex flex-col gap-2 pt-14 md:pt-24`}>
            <h2 id="rev-h" className={H2}>{t("آراء العملاء", "Customer reviews")}</h2>
            <p className="m-0 text-muted">{t("لسه مفيش تقييمات للمنتج ده.", "No reviews for this product yet.")}</p>
          </section>
        )}
        <div className={`${WRAP} pt-5`}><ReviewForm lang={lang} productId={p.id} /></div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="rel-h" className={`${WRAP} flex flex-col gap-6 pt-14 md:pt-24`}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <span className={EYEBROW}>{t("المفضّل عند عملائنا", "Our customers' favourites")}</span>
              <h2 id="rel-h" className={H2}>{t("ممكن يعجبك كمان", "You may also like")}</h2>
            </div>
            <Link href={`/${lang}/shop`} className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">{t("كل المنتجات ←", "All products →")}</Link>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-6">
            {related.map((x) => <ProductCard key={x.id} product={x} lang={lang} rating={ratings[x.id]} />)}
          </div>
        </section>
      )}
    </>
  );
}
