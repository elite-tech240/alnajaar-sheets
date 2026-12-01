import type { Lang } from "@/lib/types";

/** Pick Arabic or English copy inline. */
export const tr = (lang: Lang) => (ar: string, en: string) => (lang === "ar" ? ar : en);

export const WRAP = "mx-auto w-full max-w-[1344px] px-4 md:px-8";

export const BTN_P =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-ink px-7 text-base font-semibold text-white transition-colors hover:bg-ink-2 disabled:opacity-60";
export const BTN_S =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border-[1.5px] border-text bg-transparent px-[26px] text-base font-semibold text-text transition-colors hover:bg-soft disabled:opacity-60";
export const BTN_GOLD =
  "inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-gold-text px-7 text-base font-semibold text-white transition-colors hover:bg-[#765a1c]";
export const ICON_BTN = "flex size-11 items-center justify-center rounded-full text-text transition-colors hover:bg-soft";
export const CHIP = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] px-[18px] text-[15px] font-medium transition-colors ${
    on ? "border-ink bg-ink text-white" : "border-line bg-white text-text hover:border-line-2"
  }`;
export const INPUT =
  "h-[52px] w-full rounded-xl border border-line-2 bg-white px-4 text-base text-text placeholder:text-[#8A8A8A] aria-invalid:border-sale focus:border-ink focus:outline-none";
export const EYEBROW = "text-sm font-semibold text-gold-text";
export const H2 = "m-0 text-[26px] font-bold text-text md:text-[30px]";

export const PHONE_RE = /^01[0125][0-9]{8}$/;
export const normPhone = (v: string) =>
  v.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s-]/g, "");

/** Search normaliser: Arabic letter variants, diacritics, digits. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[«»"'—\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
