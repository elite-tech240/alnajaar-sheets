"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A row of cards that keeps drifting sideways and loops forever.
 * People can still swipe or scroll it by hand; it pauses while they do, on hover and on focus.
 * With reduced motion it is just a normal scrollable row.
 */
export function ReviewsMarquee({ items, label, pauseLabel, playLabel }: { items: ReactNode[]; label: string; pauseLabel: string; playLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const hold = useRef(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const loop = items.length > 2;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the motion preference once on mount
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || !loop || still) return;
    let raf = 0, last = performance.now(), pos = el.scrollLeft;
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const half = el.scrollWidth / 2;
      if (!paused && Date.now() > hold.current) {
        pos += dt * 0.04;
        if (pos >= half) pos -= half;
        el.scrollLeft = pos;
      } else {
        pos = el.scrollLeft;
        if (pos >= half) { pos -= half; el.scrollLeft = pos; }
        if (pos <= 0) { pos += half; el.scrollLeft = pos; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, loop, still]);

  const touch = () => { hold.current = Date.now() + 2500; };
  const list = loop ? [...items, ...items] : items;

  return (
    <div className="relative">
      {/* scroll in LTR so the loop maths is the same in both languages; each card keeps the page direction */}
      <div
        ref={box}
        dir="ltr"
        role="region"
        aria-label={label}
        tabIndex={0}
        onPointerDown={touch}
        onWheel={touch}
        onTouchStart={touch}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 focus-visible:outline-2 focus-visible:outline-offset-4 md:mx-0 md:gap-5 md:px-0 [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]"
      >
        {list.map((node, i) => (
          <div key={i} aria-hidden={i >= items.length || undefined} inert={i >= items.length || undefined} className="flex w-[82vw] max-w-[360px] flex-none sm:w-[340px]">{node}</div>
        ))}
      </div>
      {loop && !still && (
        <button type="button" onClick={() => setPaused((p) => !p)} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted hover:bg-soft hover:text-text" aria-pressed={paused}>
          <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>{paused ? playLabel : pauseLabel}
        </button>
      )}
    </div>
  );
}
