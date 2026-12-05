"use client";

import { forwardRef } from "react";
import type { Order } from "@/lib/types";
import type { StoreInfo } from "@/lib/settings";
import { formatPrice } from "@/lib/i18n";

export type InvoiceItem = { name_ar: string; name_en: string; variant_label: string; unit_price: number; qty: number; line_total: number };
export type InvoiceOrder = Order & { order_items?: InvoiceItem[]; payment_method?: string };

const PAY: Record<string, [string, string]> = { cod: ["الدفع عند الاستلام", "Cash on delivery"], instapay: ["InstaPay", "InstaPay"], wallet: ["محفظة إلكترونية", "Mobile wallet"] };

/** The printable bill, in the store's design system. Fixed 794px width (A4 at 96dpi) so print and PDF match. */
export const Invoice = forwardRef<HTMLDivElement, { order: InvoiceOrder; store: StoreInfo; lang: "ar" | "en" }>(function Invoice({ order: o, store, lang }, ref) {
  const dep = Number(o.deposit_amount ?? 0);
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(o.created_at));
  const pay = PAY[o.payment_method ?? "cod"] ?? PAY.cod;
  const items = o.order_items ?? [];
  const contact = [store.whatsapp && `${t("واتساب", "WhatsApp")} ${store.whatsapp}`, store.email, store.instagram?.replace(/^https?:\/\/(www\.)?/, "")].filter(Boolean);

  return (
    <div ref={ref} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} className="invoice-sheet flex w-[794px] flex-col bg-white font-sans text-[13px] leading-normal text-text" style={{ minHeight: 1123 }}>
      <div className="flex items-center justify-between bg-ink px-12 py-9 text-white">
        <div className="flex items-center gap-3.5" dir="ltr">
          <svg aria-hidden="true" width="40" height="46" viewBox="0 0 40 46" fill="none">
            <path d="M20 2L37 8v14c0 11-7.5 18.5-17 22C10.5 40.5 3 33 3 22V8z" stroke="#B8913F" strokeWidth="2" />
            <path d="M20 7l12 4.3V22c0 8-5.2 13.6-12 16.4C13.2 35.6 8 30 8 22V11.3z" stroke="#B8913F" strokeWidth="1" />
            <text x="20" y="27" textAnchor="middle" fontFamily="Marcellus, serif" fontSize="12" fill="#B8913F">AR</text>
          </svg>
          <span className="flex flex-col leading-none">
            <span className="font-display text-[22px] tracking-[0.18em] text-gold-light">ALNAJAAR</span>
            <span className="mt-1.5 text-[9px] tracking-[0.62em] text-gold">SHEETS</span>
          </span>
        </div>
        <div className="flex flex-col items-end gap-1 text-end">
          <span className="text-[26px] font-bold text-gold-light">{t("فاتورة", "Invoice")}</span>
          <span className="text-[13px] text-[#C7CED4]">#{o.order_number} · {date}</span>
        </div>
      </div>
      <div className="h-1 bg-gold" />

      <div className="grid grid-cols-2 gap-8 px-12 pt-9">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold tracking-wide text-gold-text uppercase">{t("الفاتورة لـ", "Billed to")}</span>
          <b className="text-[16px]">{o.customer_name}</b>
          <span dir="ltr" className="text-muted" style={{ textAlign: lang === "ar" ? "right" : "left" }}>{o.phone}</span>
          <span className="text-body">{o.address}، {o.area}، {o.governorate}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold tracking-wide text-gold-text uppercase">{t("تفاصيل الطلب", "Order details")}</span>
          <span className="flex justify-between"><span className="text-muted">{t("رقم الطلب", "Order")}</span><b>#{o.order_number}</b></span>
          <span className="flex justify-between"><span className="text-muted">{t("التاريخ", "Date")}</span><span>{date}</span></span>
          <span className="flex justify-between"><span className="text-muted">{t("طريقة الدفع", "Payment")}</span><span>{pay[lang === "ar" ? 0 : 1]}</span></span>
          <span className="flex justify-between"><span className="text-muted">{t("حالة الدفع", "Payment status")}</span><span className={o.payment_status === "paid" ? "font-semibold text-ok" : ""}>{o.payment_status === "paid" ? t("مدفوع", "Paid") : t("لسه ما اتدفعش", "Unpaid")}</span></span>
        </div>
      </div>

      <div className="px-12 pt-8">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-soft text-[12px] text-muted">
              <th className="rounded-s-lg px-4 py-3 text-start font-semibold">{t("المنتج", "Item")}</th>
              <th className="px-4 py-3 text-center font-semibold">{t("الكمية", "Qty")}</th>
              <th className="px-4 py-3 text-end font-semibold">{t("السعر", "Price")}</th>
              <th className="rounded-e-lg px-4 py-3 text-end font-semibold">{t("الإجمالي", "Total")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, k) => (
              <tr key={k} className="border-b border-line">
                <td className="px-4 py-3.5"><b className="block">{lang === "ar" ? i.name_ar : i.name_en}</b><span className="text-[12px] text-muted">{i.variant_label}</span></td>
                <td className="px-4 py-3.5 text-center">{i.qty}</td>
                <td className="px-4 py-3.5 text-end whitespace-nowrap">{formatPrice(Number(i.unit_price), lang)}</td>
                <td className="px-4 py-3.5 text-end font-semibold whitespace-nowrap">{formatPrice(Number(i.line_total), lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-6 flex justify-end">
          <dl className="m-0 flex w-[300px] flex-col gap-2 text-[13px]">
            <div className="flex justify-between"><dt className="text-muted">{t("المجموع", "Subtotal")}</dt><dd className="m-0">{formatPrice(Number(o.subtotal), lang)}</dd></div>
            {!!Number(o.discount) && <div className="flex justify-between text-ok"><dt>{t("الخصم", "Discount")}{o.coupon_code ? ` (${o.coupon_code})` : ""}</dt><dd className="m-0">−{formatPrice(Number(o.discount), lang)}</dd></div>}
            <div className="flex justify-between"><dt className="text-muted">{t("التوصيل", "Delivery")}</dt><dd className="m-0">{Number(o.shipping) ? formatPrice(Number(o.shipping), lang) : t("مجاني", "Free")}</dd></div>
            {dep > 0 && <div className="flex justify-between"><dt className="text-muted">{t("الإجمالي", "Total")}</dt><dd className="m-0">{formatPrice(Number(o.total), lang)}</dd></div>}
            {dep > 0 && <div className="flex justify-between"><dt className="text-muted">{o.deposit_paid_at ? t("العربون (اتدفع)", "Deposit (paid)") : t("العربون", "Deposit")}</dt><dd className="m-0">−{formatPrice(dep, lang)}</dd></div>}
            <div className="mt-1 flex items-center justify-between rounded-xl bg-ink px-4 py-3 text-white"><dt className="font-semibold">{dep > 0 ? t("المطلوب عند الاستلام", "Due on delivery") : t("المطلوب", "Amount due")}</dt><dd className="m-0 text-[18px] font-bold text-gold-light">{formatPrice(Number(o.total) - dep, lang)}</dd></div>
          </dl>
        </div>
        {(o.notes || o.gift_wrap) && (
          <div className="mt-6 rounded-xl border border-line p-4 text-[12px]">
            {o.gift_wrap && <p className="m-0 font-semibold text-gold-text">{t("تغليف هدية", "Gift wrapped")}</p>}
            {o.notes && <p className="m-0"><b>{t("ملاحظات: ", "Notes: ")}</b>{o.notes}</p>}
          </div>
        )}
      </div>

      <div className="mt-auto px-12 pb-10">
        <div className="flex items-end justify-between gap-6 border-t border-line pt-6">
          <div className="flex flex-col gap-1">
            <b className="text-[15px]">{t("شكراً لاختيارك النجار للمفروشات", "Thank you for choosing Alnajaar Sheets")}</b>
            <span className="text-[12px] text-muted">{store.policies.returns[lang]}</span>
          </div>
          <span className="text-[11px] text-muted" dir="ltr">{contact.join("  ·  ")}</span>
        </div>
      </div>
    </div>
  );
});

/** Print only the bill: a temporary print root that hides the rest of the page. */
export function printInvoice(el: HTMLElement) {
  const root = document.createElement("div");
  root.id = "print-root";
  root.appendChild(el.cloneNode(true));
  const style = document.createElement("style");
  style.textContent = "@page{size:A4;margin:0}@media print{body>*:not(#print-root){display:none!important}#print-root{display:block!important}#print-root .invoice-sheet{width:210mm!important;min-height:297mm!important}}#print-root{display:none}";
  document.body.append(root, style);
  const done = () => { root.remove(); style.remove(); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  window.print();
  setTimeout(done, 60_000);
}

/** Download the bill as a PDF (rendered as an image so Arabic letters stay joined). */
export async function downloadInvoice(el: HTMLElement, name: string) {
  const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const png = await toPng(el, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true });
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
  const w = pdf.internal.pageSize.getWidth();
  const h = (el.offsetHeight / el.offsetWidth) * w;
  pdf.addImage(png, "PNG", 0, 0, w, Math.min(h, pdf.internal.pageSize.getHeight()));
  pdf.save(name);
}
