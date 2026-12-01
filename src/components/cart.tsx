"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

export type CartLine = {
  variantId: string;
  productSlug: string;
  name_ar: string;
  name_en: string;
  label_ar: string;
  label_en: string;
  price: number;
  image: string | null;
  qty: number;
  maxQty: number;
};

type CartCtx = {
  lines: CartLine[];
  saved: CartLine[];
  count: number;
  subtotal: number;
  ready: boolean;
  giftWrap: boolean;
  coupon: string | null;
  add: (line: CartLine) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  restore: (line: CartLine, at: number) => void;
  swap: (variantId: string, next: CartLine) => void;
  saveForLater: (variantId: string) => void;
  moveToCart: (variantId: string) => void;
  removeSaved: (variantId: string) => void;
  setGiftWrap: (v: boolean) => void;
  setCoupon: (code: string | null) => void;
  clear: () => void;
};

const Ctx = createContext<CartCtx | null>(null);
const KEY = "alnajaar-cart-v2";
const MAX = 20;

type Stored = { lines: CartLine[]; saved: CartLine[]; giftWrap: boolean; coupon: string | null };

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Stored>({ lines: [], saved: [], giftWrap: false, coupon: null });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      const old = localStorage.getItem("alnajaar-cart-v1");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage once on mount
      if (raw) setState({ lines: [], saved: [], giftWrap: false, coupon: null, ...JSON.parse(raw) });
      else if (old) setState((s) => ({ ...s, lines: JSON.parse(old) }));
    } catch {
      /* storage unavailable */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable */
    }
  }, [state, ready]);

  const clamp = (q: number, max: number) => Math.max(1, Math.min(q, max, MAX));

  const add = useCallback((line: CartLine) => {
    setState((s) => {
      const found = s.lines.find((l) => l.variantId === line.variantId);
      const lines = found
        ? s.lines.map((l) => (l.variantId === line.variantId ? { ...l, qty: clamp(l.qty + line.qty, line.maxQty), maxQty: line.maxQty } : l))
        : [...s.lines, { ...line, qty: clamp(line.qty, line.maxQty) }];
      return { ...s, lines, saved: s.saved.filter((l) => l.variantId !== line.variantId) };
    });
  }, []);

  const setQty = useCallback((id: string, qty: number) => {
    setState((s) => ({ ...s, lines: s.lines.map((l) => (l.variantId === id ? { ...l, qty: clamp(qty, l.maxQty) } : l)) }));
  }, []);

  const remove = useCallback((id: string) => setState((s) => ({ ...s, lines: s.lines.filter((l) => l.variantId !== id) })), []);

  const restore = useCallback((line: CartLine, at: number) => {
    setState((s) => (s.lines.some((l) => l.variantId === line.variantId) ? s : { ...s, lines: [...s.lines.slice(0, at), line, ...s.lines.slice(at)] }));
  }, []);

  const swap = useCallback((id: string, next: CartLine) => {
    setState((s) => {
      const dup = s.lines.find((l) => l.variantId === next.variantId && l.variantId !== id);
      if (dup) {
        const moving = s.lines.find((l) => l.variantId === id);
        return { ...s, lines: s.lines.filter((l) => l.variantId !== id).map((l) => (l.variantId === dup.variantId ? { ...l, qty: clamp(l.qty + (moving?.qty ?? 1), next.maxQty) } : l)) };
      }
      return { ...s, lines: s.lines.map((l) => (l.variantId === id ? { ...next, qty: clamp(l.qty, next.maxQty) } : l)) };
    });
  }, []);

  const saveForLater = useCallback((id: string) => {
    setState((s) => {
      const line = s.lines.find((l) => l.variantId === id);
      if (!line) return s;
      return { ...s, lines: s.lines.filter((l) => l.variantId !== id), saved: [line, ...s.saved.filter((l) => l.variantId !== id)] };
    });
  }, []);

  const moveToCart = useCallback((id: string) => {
    setState((s) => {
      const line = s.saved.find((l) => l.variantId === id);
      if (!line) return s;
      return { ...s, saved: s.saved.filter((l) => l.variantId !== id), lines: [...s.lines.filter((l) => l.variantId !== id), line] };
    });
  }, []);

  const removeSaved = useCallback((id: string) => setState((s) => ({ ...s, saved: s.saved.filter((l) => l.variantId !== id) })), []);
  const setGiftWrap = useCallback((v: boolean) => setState((s) => ({ ...s, giftWrap: v })), []);
  const setCoupon = useCallback((c: string | null) => setState((s) => ({ ...s, coupon: c })), []);
  const clear = useCallback(() => setState((s) => ({ ...s, lines: [], giftWrap: false, coupon: null })), []);

  const value = useMemo<CartCtx>(
    () => ({
      ...state,
      ready,
      count: state.lines.reduce((a, l) => a + l.qty, 0),
      subtotal: state.lines.reduce((a, l) => a + l.qty * l.price, 0),
      add, setQty, remove, restore, swap, saveForLater, moveToCart, removeSaved, setGiftWrap, setCoupon, clear,
    }),
    [state, ready, add, setQty, remove, restore, swap, saveForLater, moveToCart, removeSaved, setGiftWrap, setCoupon, clear],
  );

  return <Ctx value={value}>{children}</Ctx>;
}

export function useCart() {
  const c = use(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
