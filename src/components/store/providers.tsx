"use client";

import Link from "next/link";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import type { Lang } from "@/lib/types";

/* ---------------- Wishlist (saved on this device) ---------------- */

type WishCtx = { slugs: string[]; ready: boolean; has: (slug: string) => boolean; toggle: (slug: string) => boolean; remove: (slug: string) => void; restore: (slug: string, at: number) => void };
const Wish = createContext<WishCtx | null>(null);
const WISH_KEY = "alnajaar-wishlist-v1";

/* ---------------- Toast ---------------- */

type ToastMsg = { id: number; text: string; href?: string; hrefLabel?: string; action?: { label: string; run: () => void } };
type ToastCtx = { show: (m: Omit<ToastMsg, "id">) => void };
const Toast = createContext<ToastCtx | null>(null);

export function StoreProviders({ lang, children }: { lang: Lang; children: ReactNode }) {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(WISH_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage once on mount
      if (raw) setSlugs(JSON.parse(raw));
    } catch {
      /* storage unavailable */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(WISH_KEY, JSON.stringify(slugs));
    } catch {
      /* storage unavailable */
    }
  }, [slugs, ready]);

  const has = useCallback((s: string) => slugs.includes(s), [slugs]);
  const toggle = useCallback(
    (s: string) => {
      const adding = !slugs.includes(s);
      setSlugs((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
      return adding;
    },
    [slugs],
  );
  const remove = useCallback((s: string) => setSlugs((prev) => prev.filter((x) => x !== s)), []);
  const restore = useCallback((s: string, at: number) => setSlugs((prev) => (prev.includes(s) ? prev : [...prev.slice(0, at), s, ...prev.slice(at)])), []);

  const show = useCallback((m: Omit<ToastMsg, "id">) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ ...m, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), m.action ? 6000 : 4000);
  }, []);

  const wish = useMemo(() => ({ slugs, ready, has, toggle, remove, restore }), [slugs, ready, has, toggle, remove, restore]);
  const toastValue = useMemo(() => ({ show }), [show]);
  const close = lang === "ar" ? "إغلاق الرسالة" : "Close message";

  return (
    <Wish value={wish}>
      <Toast value={toastValue}>
        {children}
        <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center md:inset-x-auto md:end-6 md:bottom-6">
          {toast && (
            <div key={toast.id} role="status" className="animate-slide-up pointer-events-auto flex max-w-[480px] items-center gap-4 rounded-2xl bg-text py-2 ps-5 pe-2 text-[15px] text-white shadow-xl">
              <span className="py-2">{toast.text}</span>
              {toast.href && (
                <Link href={toast.href} onClick={() => setToast(null)} className="inline-flex min-h-11 shrink-0 items-center font-semibold text-gold-light">
                  {toast.hrefLabel}
                </Link>
              )}
              {toast.action && (
                <button type="button" onClick={() => { toast.action!.run(); setToast(null); }} className="inline-flex min-h-11 shrink-0 items-center font-semibold text-gold-light">
                  {toast.action.label}
                </button>
              )}
              <button type="button" onClick={() => setToast(null)} aria-label={close} className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10">
                <XMarkIcon className="size-[18px]" />
              </button>
            </div>
          )}
        </div>
      </Toast>
    </Wish>
  );
}

export function useWishlist() {
  const c = use(Wish);
  if (!c) throw new Error("useWishlist must be used inside StoreProviders");
  return c;
}

export function useToast() {
  const c = use(Toast);
  if (!c) throw new Error("useToast must be used inside StoreProviders");
  return c;
}
