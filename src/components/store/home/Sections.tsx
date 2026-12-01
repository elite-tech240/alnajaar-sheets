import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeftIcon, ArrowPathIcon, ArrowRightIcon, ArrowsPointingOutIcon, BanknotesIcon, CheckIcon, TruckIcon,
} from "@heroicons/react/24/outline";
import type { Lang, Review } from "@/lib/types";
import { imageUrl } from "@/lib/supabase";
import { EYEBROW, H2, tr, WRAP } from "../kit";
import { waLink } from "../Footer";

export function CategoryCircles({ lang, cats }: { lang: Lang; cats: { slug: string; name: string; img: string | null }[] }) {
  const t = tr(lang);
  if (!cats.length) return null;
  return (
    <nav aria-label={t("تسوّق سريع", "Quick shop")} className={`${WRAP} pt-6 md:pt-7`}>
      <ul className="no-scrollbar m-0 flex list-none gap-4 overflow-x-auto p-0 pb-2 md:justify-between md:gap-5">
        {cats.map((c) => (
          <li key={c.slug} className="flex-none">
            <Link href={`/${lang}/c/${c.slug}`} className="group flex min-w-20 flex-col items-center gap-2.5 text-text md:min-w-24">
              <span className="relative block size-[72px] overflow-hidden rounded-full shadow-[0_0_0_1px_#E7E3DC] md:size-[88px]">
                {c.img && <Image src={c.img} alt="" fill sizes="88px" className="object-cover transition-transform duration-500 group-hover:scale-110" />}
              </span>
              <span className="text-[13px] font-semibold whitespace-nowrap md:text-sm">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Perks({ lang, freeOver, returnDays }: { lang: Lang; freeOver: number | null; returnDays: number }) {
  const t = tr(lang);
  const items = [
    { Icon: TruckIcon, title: t("توصيل لكل مصر", "Delivery across Egypt"), text: freeOver ? t(`مجاني فوق ${freeOver.toLocaleString("ar-EG")} ج.م`, `Free over ${freeOver.toLocaleString("en")} EGP`) : t("24–48 ساعة في القاهرة والجيزة", "24–48 hours in Cairo and Giza") },
    { Icon: BanknotesIcon, title: t("الدفع عند الاستلام", "Cash on delivery"), text: t("الدفع لما الطلب يوصلك", "Pay when your order arrives") },
    { Icon: ArrowPathIcon, title: t(`إرجاع خلال ${returnDays} يوم`, `${returnDays}-day returns`), text: t("في التغليف الأصلي", "In original packaging") },
    { Icon: ArrowsPointingOutIcon, title: t("كل المقاسات", "Every size"), text: t("سنجل لحد سوبر كينج", "Single to Super King") },
  ];
  return (
    <section aria-label={t("مميزات الشراء", "Why shop with us")} className={`${WRAP} pt-6 md:pt-8`}>
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
        {items.map(({ Icon, title, text }) => (
          <li key={title} className="flex items-center gap-3.5 rounded-[20px] bg-soft p-4 md:rounded-[28px] md:p-[18px]">
            <span className="flex size-12 flex-none items-center justify-center rounded-full bg-white text-text"><Icon className="size-[22px]" /></span>
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-semibold">{title}</span>
              <span className="text-sm text-muted">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Craft({ lang, href }: { lang: Lang; href: string }) {
  const t = tr(lang);
  const pins = [["30%", "32%"], ["60%", "48%"], ["76%", "74%"], ["20%", "76%"]];
  const items = [
    [t("تطريز متين", "Durable embroidery"), t("خيوط دهبي ماتفكّش مع الغسيل.", "Gold thread that holds up in the wash.")],
    [t("قطن ناعم", "Soft cotton"), t("قطن 100٪ بيتنفّس وناعم على الجلد.", "100% breathable cotton, soft on the skin.")],
    [t("خياطة مزدوجة", "Double stitching"), t("عشان الطقم يعيش سنين.", "So the set lasts for years.")],
    [t("أستك من كل الجهات", "Elastic all around"), t("لمراتب لحد 30 سم.", "Fits mattresses up to 30 cm.")],
  ];
  const num = (i: number) => (lang === "ar" ? (i + 1).toLocaleString("ar-EG") : String(i + 1));
  return (
    <div className="mt-14 bg-soft md:mt-24">
      <section aria-labelledby="cr-h" className={`${WRAP} py-14 md:py-[88px]`}>
        <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-[5fr_7fr] md:gap-12">
          <div className="relative aspect-[16/10] overflow-hidden rounded-[20px] shadow-[0_18px_40px_rgba(22,33,42,0.12)] md:aspect-auto md:min-h-[280px]">
            <Image src="/images/bed-beige-embroidered.jpg" alt={t("تفاصيل طقم «ليالي»", "Details of the Layali set")} fill sizes="(min-width: 768px) 520px, 100vw" className="object-cover" />
            {pins.map(([x, y], i) => (
              <span key={i} aria-hidden="true" className="absolute flex size-9 items-center justify-center rounded-full border-2 border-white bg-ink text-sm font-bold text-gold-light shadow-[0_0_0_6px_rgba(255,255,255,0.3),0_6px_16px_rgba(22,33,42,0.25)]" style={{ insetInlineStart: x, top: y }}>{num(i)}</span>
            ))}
          </div>
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1.5">
              <span className={EYEBROW}>{t("الجودة في التفاصيل", "Quality in the details")}</span>
              <h2 id="cr-h" className={H2}>{t("التفاصيل اللي بتفرق", "The details that make the difference")}</h2>
            </div>
            <ol className="m-0 grid list-none grid-cols-2 gap-3 p-0">
              {items.map(([title, text], i) => (
                <li key={title} className="flex flex-col items-start gap-2.5 rounded-[14px] border border-line bg-white px-3 py-3.5 md:flex-row md:gap-3.5 md:px-4 md:py-[18px]">
                  <span className="flex size-9 flex-none items-center justify-center rounded-full bg-ink text-sm font-bold text-gold-light">{num(i)}</span>
                  <span className="flex flex-col gap-1">
                    <b className="text-[15px] md:text-base">{title}</b>
                    <span className="text-[13px] leading-relaxed text-muted md:text-sm">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
            <Link href={href} className="inline-flex min-h-12 items-center self-start rounded-full border-[1.5px] border-text px-6 font-semibold">{t("طقم «ليالي» ←", "See the Layali set →")}</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export function Bride({ lang, whatsapp }: { lang: Lang; whatsapp: string }) {
  const t = tr(lang);
  const wa = waLink(whatsapp);
  const msg = (s: string) => (wa ? `${wa}?text=${encodeURIComponent(s)}` : `/${lang}/shop`);
  const items = [t("طقمين مفرش مطرّز", "2 embroidered bedding sets"), t("٤ ملايات بالأستك", "4 fitted sheets"), t("كوفرتة صيفي وشتوي", "Summer and winter coverlets"), t("طقمين بشاكير", "2 towel sets"), t("٢ روب حمّام", "2 bathrobes"), t("علبة هدية فاخرة", "A luxury gift box")];
  return (
    <div className="bg-ink">
      <section id="bride" aria-labelledby="br-h" className={`${WRAP} py-14 md:py-[88px]`}>
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-ink-2 md:grid-cols-2">
          <div className="flex flex-col gap-5 p-6 md:p-11">
            <span className="self-start rounded-full bg-[rgba(226,194,122,0.16)] px-3.5 py-1.5 text-[13px] font-bold text-gold-light">{t("باقة جاهزة", "Ready-made bundle")}</span>
            <h2 id="br-h" className="m-0 text-[26px] font-bold text-white md:text-[30px]">{t("جهاز العروسة، كامل ومتنسّق", "The complete, coordinated bridal bundle")}</h2>
            <p className="m-0 text-base leading-[1.7] text-[#C7CED4]">{t("كل احتياجات أوضة النوم والحمّام في طلب واحد، بألوان متناسقة، وتغليف هدية مجاني.", "Everything for the bedroom and bathroom in one order, in matching colours, with free gift wrapping.")}</p>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-3 p-0">
              {items.map((x) => (
                <li key={x} className="flex items-center gap-2 text-[15px] text-white"><CheckIcon className="size-[18px] flex-none text-gold-light" />{x}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <a href={msg(t("السلام عليكم، بخصوص طلب باقة جهاز العروسة", "Hello, I'd like to order the bridal bundle"))} target={wa ? "_blank" : undefined} rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full bg-gold px-6 font-semibold text-ink">{t("طلب الباقة", "Order the bundle")}</a>
              <a href={msg(t("السلام عليكم، بخصوص تخصيص باقة جهاز العروسة", "Hello, I'd like to customise the bridal bundle"))} target={wa ? "_blank" : undefined} rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full border-[1.5px] border-white px-[22px] font-semibold text-white">{t("تخصيص الباقة على ذوقك", "Customise your bundle")}</a>
            </div>
          </div>
          <div className="relative min-h-[260px] md:min-h-[420px]">
            <Image src="/images/satin-detail.jpg" alt="" fill sizes="(min-width: 768px) 600px, 100vw" className="object-cover" />
          </div>
        </div>
      </section>
    </div>
  );
}

export function Compare({ lang }: { lang: Lang }) {
  const t = tr(lang);
  const rows = [t("بيتنفّس في الصيف", "Breathes in summer"), t("ناعم جداً", "Very soft"), t("بيتحسّن مع الغسيل", "Gets better with washing"), t("لمعة خفيفة", "Light sheen")];
  const cards = [
    { name: t("قطن", "Cotton"), sub: t("للاستخدام اليومي", "For everyday use"), img: "/images/bed-minimal-ivory.jpg", yes: [true, true, true, false], q: t("قطن", "cotton"), cta: t("منتجات القطن", "Cotton products"), top: false },
    { name: t("ساتان", "Satin"), sub: t("لإحساس فندقي", "For a hotel feel"), img: "/images/satin-detail.jpg", yes: [false, true, false, true], q: t("ساتان", "satin"), cta: t("منتجات الساتان", "Satin products"), top: true },
    { name: t("شاش قطن", "Cotton gauze"), sub: t("للمظهر الطبيعي", "For a natural look"), img: "/images/bed-beige-gauze.jpg", yes: [true, false, true, false], q: t("شاش", "gauze"), cta: t("منتجات الشاش القطن", "Cotton gauze products"), top: false },
  ];
  return (
    <section id="compare" aria-labelledby="cm-h" className={`${WRAP} flex flex-col gap-7 pt-14 md:pt-24`}>
      <div className="flex flex-col gap-1.5">
        <span className={EYEBROW}>{t("مقارنة قبل الاختيار", "Compare before you choose")}</span>
        <h2 id="cm-h" className={H2}>{t("أنهي خامة تناسبك؟", "Which fabric suits you?")}</h2>
      </div>
      <ul className="no-scrollbar m-0 -mx-4 flex list-none snap-x gap-3 overflow-x-auto px-4 pt-3 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0">
        {cards.map((c) => (
          <li key={c.name} className={`relative flex w-[78%] flex-none snap-start flex-col gap-4 rounded-2xl bg-white p-5 md:w-auto md:gap-[18px] md:p-6 ${c.top ? "border-2 border-ink" : "border border-line"}`}>
            {c.top && <span className="absolute -top-3 start-5 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white">{t("الأكتر طلباً", "Most popular")}</span>}
            <span className="flex items-center gap-3.5">
              <span className="relative size-14 flex-none overflow-hidden rounded-full md:size-16"><Image src={c.img} alt="" fill sizes="64px" className="object-cover" /></span>
              <span className="flex flex-col"><b className="text-lg md:text-xl">{c.name}</b><span className="text-sm text-muted">{c.sub}</span></span>
            </span>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {rows.map((r, i) => (
                <li key={r} className={`flex items-center gap-2.5 text-[15px] ${c.yes[i] ? "text-text" : "text-muted"}`}>
                  {c.yes[i] ? <CheckIcon aria-hidden="true" className="size-[18px] flex-none text-ok" /> : <span aria-hidden="true" className="w-[18px] flex-none text-center text-line-2">—</span>}
                  <span>{r}<span className="sr-only">{c.yes[i] ? t(": نعم", ": yes") : t(": لا", ": no")}</span></span>
                </li>
              ))}
            </ul>
            <Link href={`/${lang}/search?q=${encodeURIComponent(c.q)}`} className={`mt-auto inline-flex min-h-12 items-center justify-center rounded-full font-semibold ${c.top ? "bg-ink text-white" : "border-[1.5px] border-text"}`}>{c.cta}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Reviews({ lang, reviews }: { lang: Lang; reviews: Review[] }) {
  const t = tr(lang);
  if (!reviews.length) return null;
  const avg = reviews.reduce((a, r) => a + r.rating, 0) / reviews.length;
  return (
    <section aria-labelledby="rev-h" className={`${WRAP} flex flex-col gap-6 pt-14 md:pt-24`}>
      <div className="flex flex-col gap-1">
        <h2 id="rev-h" className={H2}>{t("عملاؤنا بيقولوا إيه", "What our customers say")}</h2>
        <span className="text-sm text-muted"><b className="text-lg text-text">{avg.toFixed(1)}</b> {t(`من 5 · ${reviews.length} تقييم حقيقي`, `out of 5 · ${reviews.length} verified reviews`)}</span>
      </div>
      <ul className="no-scrollbar m-0 -mx-4 flex list-none snap-x gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:px-0">
        {reviews.slice(0, 6).map((r) => {
          const img = imageUrl(r.products?.images?.[0]);
          return (
            <li key={r.id} className="flex w-[82%] flex-none snap-start flex-col gap-3 rounded-2xl border border-line p-5 md:w-auto md:p-6">
              <span className="text-gold" aria-label={t(`${r.rating} من 5`, `${r.rating} out of 5`)}>{"★".repeat(r.rating)}<span className="text-line-2">{"★".repeat(5 - r.rating)}</span></span>
              <p className="m-0 line-clamp-4 text-base leading-relaxed">{r.body}</p>
              <span className="mt-auto flex items-center gap-3">
                {img && <span className="relative size-11 flex-none overflow-hidden rounded-lg"><Image src={img} alt="" fill sizes="44px" className="object-cover" /></span>}
                <span className="flex min-w-0 flex-col">
                  <b className="text-sm">{r.name}{r.city ? ` · ${r.city}` : ""}</b>
                  {r.products && <span className="truncate text-xs text-muted">{t("المنتج: ", "Product: ")}{lang === "ar" ? r.products.name_ar : r.products.name_en}</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Rooms({ lang, rooms }: { lang: Lang; rooms: { title: string; sub: string; img: string; href: string }[] }) {
  const t = tr(lang);
  const Arrow = lang === "ar" ? ArrowLeftIcon : ArrowRightIcon;
  return (
    <section aria-labelledby="room-h" className={`${WRAP} flex flex-col gap-6 pt-14 md:pt-24`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className={EYEBROW}>{t("لكل أوضة في البيت", "For every room")}</span>
          <h2 id="room-h" className={H2}>{t("التسوّق حسب الأوضة", "Shop by room")}</h2>
        </div>
        <Link href={`/${lang}/shop`} className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">{t("كل المنتجات ←", "All products →")}</Link>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4 md:gap-5">
        {rooms.map((r) => (
          <li key={r.title}>
            <Link href={r.href} className="group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-soft">
              <Image src={r.img} alt="" fill sizes="(min-width: 768px) 300px, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
              <span className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 md:inset-x-3 md:bottom-3 md:px-4 md:py-3">
                <span className="flex min-w-0 flex-col">
                  <b className="text-sm md:text-base">{r.title}</b>
                  <span className="text-xs text-muted md:text-[13px]">{r.sub}</span>
                </span>
                <span className="hidden size-8 flex-none items-center justify-center rounded-full border border-line md:flex"><Arrow className="size-4" /></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

