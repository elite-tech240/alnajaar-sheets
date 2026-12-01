import Image from "next/image";
import { ChatBubbleOvalLeftIcon, CheckIcon, HandThumbUpIcon, HeartIcon, StarIcon } from "@heroicons/react/24/solid";
import type { Lang } from "@/lib/types";

export type ReviewSource = "site" | "facebook" | "instagram" | "tiktok" | "whatsapp";
export type ReviewLike = {
  name: string;
  handle?: string | null;
  city?: string | null;
  rating: number;
  body: string;
  source?: ReviewSource | null;
  created_at: string;
  reply?: string | null;
  product?: { name: string; img: string | null } | null;
};

export const SOURCE_LABEL: Record<ReviewSource, [string, string]> = {
  site: ["من الموقع", "On our site"],
  facebook: ["Facebook", "Facebook"],
  instagram: ["Instagram", "Instagram"],
  tiktok: ["TikTok", "TikTok"],
  whatsapp: ["WhatsApp", "WhatsApp"],
};

const Stars = ({ n, className = "text-gold", off = "text-line-2", size = "size-4" }: { n: number; className?: string; off?: string; size?: string }) => (
  <span className={`flex ${className}`} aria-label={`${n} / 5`}>
    {Array.from({ length: 5 }, (_, i) => <StarIcon key={i} className={`${size} ${i < n ? "" : off}`} />)}
  </span>
);

const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** A customer review drawn in the style of the place it was written. */
export function ReviewCard({ r, lang, className = "" }: { r: ReviewLike; lang: Lang; className?: string }) {
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const src = r.source ?? "site";
  const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short" }).format(new Date(r.created_at));
  const time = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { hour: "numeric", minute: "2-digit" }).format(new Date(r.created_at));
  const handle = r.handle ? (r.handle.startsWith("@") ? r.handle : `@${r.handle}`) : null;
  const who = (sub: string) => (
    <span className="flex min-w-0 flex-1 flex-col items-start text-start leading-tight">
      <b className="max-w-full truncate text-[15px]">{r.name}</b>
      <span className={`max-w-full truncate text-xs ${sub}`}>{handle && <><bdi>{handle}</bdi> · </>}{date}</span>
    </span>
  );
  const product = r.product && (
    <span className="flex min-w-0 items-center gap-2.5">
      {r.product.img && <span className="relative size-9 flex-none overflow-hidden rounded-md"><Image src={r.product.img} alt="" fill sizes="36px" className="object-cover" /></span>}
      <span className="truncate text-xs opacity-75">{t("المنتج: ", "Product: ")}{r.product.name}</span>
    </span>
  );
  const reply = r.reply && <p className="m-0 rounded-lg bg-black/5 p-2.5 text-[13px]"><b>{t("ردّ المتجر: ", "Store reply: ")}</b>{r.reply}</p>;

  if (src === "facebook")
    return (
      <article className={`flex flex-col gap-3 rounded-2xl border border-[#DADDE1] bg-white p-4 text-[#050505] shadow-[0_1px_2px_rgba(0,0,0,0.08)] ${className}`}>
        <header className="flex items-center gap-2.5">
          <span className="flex size-10 flex-none items-center justify-center rounded-full bg-[#1877F2] text-sm font-bold text-white">{initials(r.name)}</span>
          {who("text-[#65676B]")}
          <span className="flex-none rounded-md bg-[#E7F0FD] px-2 py-1 text-[11px] font-bold text-[#1877F2]">Facebook</span>
        </header>
        <Stars n={r.rating} />
        <p className="m-0 line-clamp-5 text-start text-[15px] leading-relaxed" dir="auto">{r.body}</p>
        {product}
        {reply}
        <footer className="mt-auto flex items-center justify-between border-t border-[#E4E6EB] pt-2.5 text-[13px] font-semibold text-[#65676B]"><span className="flex items-center gap-1"><HandThumbUpIcon className="size-[18px]" />{t("أعجبني", "Like")}</span><span className="flex items-center gap-1"><ChatBubbleOvalLeftIcon className="size-[18px]" />{t("تعليق", "Comment")}</span></footer>
      </article>
    );

  if (src === "instagram")
    return (
      <article className={`rounded-2xl bg-[linear-gradient(135deg,#FEDA75,#FA7E1E,#D62976,#962FBF,#4F5BD5)] p-[2px] ${className}`}>
        <div className="flex h-full flex-col gap-3 rounded-[14px] bg-white p-4 text-[#262626]">
          <header className="flex items-center gap-2.5">
            <span className="rounded-full bg-[linear-gradient(135deg,#FEDA75,#FA7E1E,#D62976,#962FBF)] p-[2px]"><span className="flex size-9 items-center justify-center rounded-full border-2 border-white bg-[#EFEFEF] text-xs font-bold">{initials(r.name)}</span></span>
            {who("text-[#8E8E8E]")}
            <span className="flex-none text-[11px] font-bold text-[#D62976]">Instagram</span>
          </header>
          <Stars n={r.rating} />
          <p className="m-0 line-clamp-5 text-start text-[15px] leading-relaxed" dir="auto">{r.body}</p>
          {product}
          {reply}
          <footer className="mt-auto flex items-center justify-between border-t border-[#EFEFEF] pt-2.5 text-xs font-semibold text-[#8E8E8E]"><span>{t("رد", "Reply")}</span><HeartIcon className="size-[18px] text-[#ED4956]" /></footer>
        </div>
      </article>
    );

  if (src === "tiktok")
    return (
      <article className={`flex flex-col gap-3 rounded-2xl bg-[#121212] p-4 text-white shadow-[inset_3px_0_0_#25F4EE,inset_-3px_0_0_#FE2C55] ${className}`}>
        <header className="flex items-center gap-2.5">
          <span className="flex size-10 flex-none items-center justify-center rounded-full bg-[#2F2F2F] text-sm font-bold">{initials(r.name)}</span>
          {who("text-white/55")}
          <span className="flex-none rounded-md bg-white/10 px-2 py-1 text-[11px] font-bold" dir="ltr"><span className="text-[#25F4EE]">Tik</span><span className="text-[#FE2C55]">Tok</span></span>
        </header>
        <Stars n={r.rating} className="text-[#FE2C55]" off="text-white/20" />
        <p className="m-0 line-clamp-5 text-start text-[15px] leading-relaxed text-white/90" dir="auto">{r.body}</p>
        {product}
        {r.reply && <p className="m-0 rounded-lg bg-white/10 p-2.5 text-[13px]"><b>{t("ردّ المتجر: ", "Store reply: ")}</b>{r.reply}</p>}
        <footer className="mt-auto flex items-center justify-between border-t border-white/10 pt-2.5 text-xs font-semibold text-white/55"><span>{t("رد", "Reply")}</span><span className="flex items-center gap-1"><HeartIcon className="size-[18px] text-[#FE2C55]" />{t("أعجبني", "Like")}</span></footer>
      </article>
    );

  if (src === "whatsapp")
    return (
      <article className={`flex flex-col overflow-hidden rounded-2xl border border-[#D1D7DB] ${className}`}>
        <header className="flex items-center gap-2.5 bg-[#075E54] px-4 py-2.5 text-white">
          <span className="flex size-9 flex-none items-center justify-center rounded-full bg-white/20 text-xs font-bold">{initials(r.name)}</span>
          {who("text-white/75")}
          <span className="flex-none text-[11px] font-bold" dir="ltr">WhatsApp</span>
        </header>
        <div className="flex flex-1 flex-col gap-2 bg-[#ECE5DD] p-3.5">
          <div className="relative max-w-[92%] self-start rounded-xl rounded-ss-none bg-white px-3 py-2 text-[15px] leading-relaxed text-[#111B21] shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]">
            <p className="m-0 line-clamp-6 text-start" dir="auto">{r.body}</p>
            <span className="mt-1 flex justify-end text-[11px] text-[#667781]">{time}</span>
          </div>
          {r.reply && (
            <div className="max-w-[92%] self-end rounded-xl rounded-se-none bg-[#D9FDD3] px-3 py-2 text-[14px] text-[#111B21] shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]">
              <p className="m-0">{r.reply}</p>
              <span className="mt-1 flex items-center justify-end gap-0.5 text-[11px] text-[#667781]">{time}<CheckIcon className="size-3.5 text-[#53BDEB]" /><CheckIcon className="-ms-2.5 size-3.5 text-[#53BDEB]" /></span>
            </div>
          )}
          <span className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1"><Stars n={r.rating} />{product}</span>
        </div>
      </article>
    );

  return (
    <article className={`flex flex-col gap-3 rounded-2xl border border-line bg-white p-5 md:p-6 ${className}`}>
      <Stars n={r.rating} />
      <p className="m-0 line-clamp-4 text-base leading-relaxed">{r.body}</p>
      {reply}
      <span className="mt-auto flex items-center gap-3">
        {r.product?.img && <span className="relative size-11 flex-none overflow-hidden rounded-lg"><Image src={r.product.img} alt="" fill sizes="44px" className="object-cover" /></span>}
        <span className="flex min-w-0 flex-col">
          <b className="text-sm">{r.name}{r.city ? ` · ${r.city}` : ""}</b>
          {r.product && <span className="truncate text-xs text-muted">{t("المنتج: ", "Product: ")}{r.product.name}</span>}
        </span>
      </span>
    </article>
  );
}
