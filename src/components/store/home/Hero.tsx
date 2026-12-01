"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import type { Lang } from "@/lib/types";
import type { Slide } from "@/lib/settings";
import { imageUrl } from "@/lib/supabase";
import { tr, WRAP } from "../kit";

export function Hero({ lang, slides }: { lang: Lang; slides: Slide[] }) {
  const t = tr(lang);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;

  useEffect(() => {
    if (n < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((x) => (x + 1) % n), 7000);
    return () => clearInterval(id);
  }, [n, paused]);

  if (!n) return null;
  const s = slides[i % n];
  const href = (h: string) => (h.startsWith("http") ? h : `/${lang}${h.startsWith("/") ? h : "/" + h}`);
  // "previous" points to the reading start side; arrows follow the reading direction
  const Prev = lang === "ar" ? ChevronRightIcon : ChevronLeftIcon;
  const Next = lang === "ar" ? ChevronLeftIcon : ChevronRightIcon;

  return (
    <section aria-roledescription="carousel" aria-label={t("عروض", "Offers")} className={`${WRAP} pt-4 md:pt-6`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative h-[440px] overflow-hidden rounded-2xl bg-soft md:h-[560px]">
        {slides.map((x, k) => {
          const src = imageUrl(x.img);
          return src ? (
            <Image key={x.id} src={src} alt="" fill priority={k === 0} sizes="(min-width: 1280px) 1216px, 100vw" className={`object-cover transition-opacity duration-700 ${k === i % n ? "opacity-100" : "opacity-0"}`} />
          ) : null;
        })}
        <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(18,18,18,0.7),rgba(18,18,18,0.05)_70%)] md:rtl:bg-[linear-gradient(to_left,rgba(18,18,18,0.6),rgba(18,18,18,0)_60%)] md:ltr:bg-[linear-gradient(to_right,rgba(18,18,18,0.6),rgba(18,18,18,0)_60%)]" />
        <div key={s.id} aria-live="polite" className="animate-fade-up absolute inset-x-5 bottom-20 flex max-w-[520px] flex-col items-start gap-3.5 text-white md:start-14 md:end-auto md:top-1/2 md:bottom-auto md:-translate-y-1/2 md:gap-[18px]">
          <span className="rounded-full bg-white px-3.5 py-[7px] text-[13px] font-bold text-text">{s.tag[lang]}</span>
          <h1 className="m-0 text-[32px] leading-[1.15] font-bold md:text-[56px] md:leading-[1.12]">{s.title[lang]}</h1>
          <p className="m-0 text-base leading-relaxed opacity-95 md:text-[19px]">{s.text[lang]}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={href(s.href)} className="inline-flex min-h-[52px] items-center rounded-full bg-white px-7 font-bold text-text">{s.cta[lang]}</Link>
            <Link href="#finder" className="inline-flex min-h-[52px] items-center rounded-full border-[1.5px] border-white px-6 font-semibold text-white">{t("مساعدة في الاختيار", "Help me choose")}</Link>
          </div>
        </div>
        {n > 1 && (
          <div className="absolute start-5 bottom-5 flex items-center gap-2.5 md:start-14 md:bottom-6">
            <button type="button" onClick={() => setI((i - 1 + n) % n)} aria-label={t("العرض اللي قبله", "Previous slide")} className="flex size-11 items-center justify-center rounded-full bg-white/90 text-text">
              <Prev className="size-5" />
            </button>
            {slides.map((x, k) => (
              <button key={x.id} type="button" onClick={() => setI(k)} aria-label={t(`العرض ${k + 1}`, `Slide ${k + 1}`)} aria-current={k === i % n} className={`h-2.5 rounded-full transition-all ${k === i % n ? "w-7 bg-white" : "w-2.5 bg-white/55"}`} />
            ))}
            <button type="button" onClick={() => setI((i + 1) % n)} aria-label={t("العرض اللي بعده", "Next slide")} className="flex size-11 items-center justify-center rounded-full bg-white/90 text-text">
              <Next className="size-5" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
