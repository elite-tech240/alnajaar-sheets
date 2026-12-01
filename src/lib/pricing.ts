import type { AutoOffers } from "./settings";
import type { Zone } from "./types";

export type CouponResult = { ok: true; code: string; kind: "percent" | "fixed" | "free_ship"; value: number; discount: number } | { ok: false; reason: string; min_total?: number };

/** Order totals shown to the customer. The server recomputes on placing the order. */
export function totals(opts: { subtotal: number; count: number; offers: AutoOffers; coupon: CouponResult | null; zone?: Zone | null }) {
  const { subtotal, count, offers, coupon, zone } = opts;
  const bundle = offers.bundle.on && count >= offers.bundle.min ? Math.round((subtotal * offers.bundle.percent) / 100) : 0;
  let couponOff = 0;
  if (coupon?.ok) {
    couponOff = coupon.kind === "percent" ? Math.round((subtotal * Math.min(coupon.value, 100)) / 100) : coupon.kind === "fixed" ? Math.min(coupon.value, subtotal) : 0;
  }
  // the bigger of the automatic bundle discount and the coupon applies, not both
  const discount = Math.max(bundle, couponOff);
  const discountLabel = discount === 0 ? null : couponOff >= bundle ? "coupon" : "bundle";
  const freeByOffer = offers.freeShipOver.on && subtotal >= offers.freeShipOver.value;
  const freeByZone = !!zone && zone.free_over !== null && subtotal >= Number(zone.free_over);
  const freeByCoupon = coupon?.ok && coupon.kind === "free_ship";
  const shipping = zone ? (freeByOffer || freeByZone || freeByCoupon ? 0 : Number(zone.fee)) : null;
  return { bundle, couponOff, discount, discountLabel, shipping, total: subtotal - discount + (shipping ?? 0) };
}
