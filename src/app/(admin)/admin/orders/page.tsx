"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownTrayIcon, ArrowUturnLeftIcon, BanknotesIcon, MinusIcon, CheckBadgeIcon, CheckIcon, ChatBubbleOvalLeftIcon, ClipboardDocumentListIcon, ClockIcon, DocumentTextIcon, PencilSquareIcon, PhoneIcon, PlusIcon, PrinterIcon, TrashIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { OrderStatus, Product, Zone } from "@/lib/types";
import { DEFAULT_STORE, fillMessage, withDefaults, type MessageKey, type StoreInfo } from "@/lib/settings";
import { useAdmin } from "@/components/admin/AdminShell";
import { Invoice, downloadInvoice, printInvoice, type InvoiceItem, type InvoiceOrder } from "@/components/admin/Invoice";
import { ORDER_SOURCES, SOURCE_NAME, SourceChip, SourceMark, type OrderSource } from "@/components/admin/OrderSource";
import { Badge, btn, Card, Confirm, downloadCsv, Empty, Field, FilterBar, fmtDate, inputCls, Modal, PageHead, Pager, SearchBox, Select, Skeleton, STATUSES, statusLabel, statusTone, Tabs, TextInput, usePaged, useToast } from "@/components/admin/ui";

const FLOW: OrderStatus[] = ["new", "packed", "shipped", "delivered"];
const PHONE_RE = /^01[0125][0-9]{8}$/;
type Item = InvoiceItem & { id?: string; variant_id?: string | null; product_id?: string | null };
type FullOrder = InvoiceOrder & { order_items?: Item[]; zone_id?: string | null; confirmed_at?: string | null; edited_at?: string | null; lang?: string };
const PAY_LABEL: Record<string, [string, string]> = { cod: ["عند الاستلام", "Cash on delivery"], instapay: ["InstaPay", "InstaPay"], wallet: ["محفظة", "Wallet"] };
const RETURN_REASONS: [string, string][] = [["المقاس مش مناسب", "Wrong size"], ["عيب في المنتج", "Defective item"], ["اللون مختلف عن الصور", "Color differs from photos"], ["العميل غيّر رأيه", "Customer changed their mind"], ["العميل رفض الاستلام", "Refused at delivery"]];
const left = (i: { qty: number; returned_qty?: number }) => i.qty - (i.returned_qty ?? 0);
const REASONS: [string, string][] = [["العميل غيّر رأيه", "Customer changed their mind"], ["مفيش رد على الموبايل", "No answer on the phone"], ["المنتج خلص", "Out of stock"], ["عنوان غلط", "Wrong address"]];

/** Values for the WhatsApp templates, in the language the customer ordered in. */
function orderVars(o: FullOrder, storeName: string) {
  const ar = (o.lang ?? "ar") !== "en";
  const money = (n: number) => formatPrice(n, ar ? "ar" : "en");
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return {
    name: o.customer_name, order: String(o.order_number), store: storeName,
    items: (o.order_items ?? []).map((i) => `• ${ar ? i.name_ar : i.name_en} (${i.variant_label}) × ${i.qty} — ${money(Number(i.line_total))}`).join("\n"),
    discount: Number(o.discount) ? `${ar ? "الخصم" : "Discount"}: −${money(Number(o.discount))}${o.coupon_code ? ` (${o.coupon_code})` : ""}` : "",
    shipping: Number(o.shipping) ? money(Number(o.shipping)) : ar ? "مجاني" : "Free",
    total: money(Number(o.total)),
    payment: (PAY_LABEL[o.payment_method ?? "cod"] ?? PAY_LABEL.cod)[ar ? 0 : 1],
    address: ar ? `${o.address}، ${o.area}، ${o.governorate}` : `${o.address}, ${o.area}, ${o.governorate}`,
    phone: o.phone,
    track: `${origin}/${ar ? "ar" : "en"}/account?track=1&order=${o.order_number}`,
    review: (() => { const slug = (o.order_items ?? []).map((i) => (i as { products?: { slug?: string } | null }).products?.slug).find(Boolean); return slug ? `${origin}/${ar ? "ar" : "en"}/p/${slug}?review=${o.order_number}` : `${origin}/${ar ? "ar" : "en"}`; })(),
    due: (() => { const d = (o.payment_method ?? "cod") === "cod" ? Number(o.total) - (o.deposit_paid_at ? Number(o.deposit_amount ?? 0) : 0) : 0; return d > 0 ? money(d) : ar ? "مدفوع بالكامل ✅" : "Fully paid ✅"; })(),
    deposit: Number(o.deposit_amount) > 0 ? (ar ? `العربون: ${money(Number(o.deposit_amount))} — الباقي عند الاستلام: ${money(Number(o.total) - Number(o.deposit_amount))}` : `Deposit: ${money(Number(o.deposit_amount))} — due on delivery: ${money(Number(o.total) - Number(o.deposit_amount))}`) : "",
  };
}

function confirmText(o: FullOrder, edited: boolean, store: StoreInfo) {
  return messageText(o, edited ? "edited" : "confirm", store);
}
function messageText(o: FullOrder, key: MessageKey, store: StoreInfo) {
  const l = (o.lang ?? "ar") === "en" ? "en" : "ar";
  return fillMessage(store.messages[key][l], orderVars(o, store.name[l]));
}
const waUrl = (phone: string, text: string) => `https://wa.me/2${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

function OrdersInner() {
  const { lang, tr, refreshCounts } = useAdmin();
  const toast = useToast();
  const params = useSearchParams();
  const [orders, setOrders] = useState<FullOrder[] | null>(null);
  const [store, setStore] = useState<StoreInfo>(DEFAULT_STORE);
  const [tab, setTab] = useState<OrderStatus | "all">((params.get("status") as OrderStatus) || "all");
  const [q, setQ] = useState("");
  const [src, setSrc] = useState<string>(params.get("source") ?? "");
  const [selId, setSelId] = useState<string | null>(params.get("id"));
  const [saving, setSaving] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState("");
  const [restock, setRestock] = useState(true);
  const [ret, setRet] = useState<null | { lines: Record<string, { qty: number; restock: boolean }>; reason: string; refund: string; refundTouched: boolean; err: string }>(null);
  const [form, setForm] = useState<null | { mode: "new" } | { mode: "edit"; order: FullOrder }>(params.get("new") === "1" ? { mode: "new" } : null);
  const [mobileDetail, setMobileDetail] = useState(!!params.get("id"));
  const [back, setBack] = useState<OrderStatus | null>(null);
  const [bill, setBill] = useState<FullOrder | null>(null);
  const [resend, setResend] = useState<FullOrder | null>(null);
  const [downloading, setDownloading] = useState(false);
  const billRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const sb = browserClient();
    const [o, s] = await Promise.all([sb.from("orders").select("*, order_items(*, products(slug))").order("created_at", { ascending: false }).limit(500), sb.from("store_settings").select("value").eq("key", "store").maybeSingle()]);
    if (o.error) toast(tr("مقدرناش نحمّل الطلبات.", "Couldn't load orders."), "err");
    setOrders((o.data ?? []) as FullOrder[]);
    setStore(withDefaults("store", (s.data as { value?: unknown } | null)?.value));
    return (o.data ?? []) as FullOrder[];
  }, [toast, tr]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, (orders ?? []).filter((o) => o.status === s).length])) as Record<OrderStatus, number>, [orders]);
  const visible = (orders ?? []).filter((o) => {
    if (tab !== "all" && o.status !== tab) return false;
    if (src && (o.source ?? "website") !== src) return false;
    const s = q.trim().replace(/^#/, "").toLowerCase();
    return !s || String(o.order_number).includes(s) || o.phone.includes(s) || o.customer_name.toLowerCase().includes(s);
  });
  const paged = usePaged(visible, `${tab}|${src}|${q}`);
  const sel = (orders ?? []).find((o) => o.id === selId) ?? paged.slice[0] ?? null;

  async function update(patch: Record<string, unknown>, msg: string, id = sel?.id) {
    if (!id) return false;
    setSaving(true);
    const { data, error } = await browserClient().from("orders").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select("*, order_items(*, products(slug))").single();
    setSaving(false);
    if (error) { toast(tr("مقدرناش نحفظ التغيير. ممكن المحاولة تاني.", "Couldn't save the change. Please try again."), "err"); return false; }
    setOrders((prev) => prev?.map((o) => (o.id === id ? (data as FullOrder) : o)) ?? null);
    if (msg) toast(msg);
    refreshCounts();
    return true;
  }

  function setStatus(s: OrderStatus) {
    if (!sel) return;
    void update({ status: s, ...(s === "delivered" ? { payment_status: "paid" } : {}) }, tr(`طلب ${sel.order_number}: ${statusLabel(s, tr)}`, `Order ${sel.order_number}: ${statusLabel(s, tr)}`));
  }

  function sendConfirm(o: FullOrder, edited = false) {
    window.open(waUrl(o.phone, confirmText(o, edited, store)), "_blank", "noopener");
    void update({ confirmed_at: new Date().toISOString() }, edited ? tr("اتبعت التأكيد بالتعديل على واتساب", "Updated confirmation sent on WhatsApp") : tr("اتبعت التأكيد على واتساب", "Confirmation sent on WhatsApp"), o.id);
  }

  function openReturn() {
    if (!sel) return;
    const lines: Record<string, { qty: number; restock: boolean }> = {};
    (sel.order_items ?? []).forEach((i) => { if (left(i) > 0) lines[i.id] = { qty: 0, restock: true }; });
    setRet({ lines, reason: "", refund: "0", refundTouched: false, err: "" });
  }

  function retValue(lines: Record<string, { qty: number }>) {
    return (sel?.order_items ?? []).reduce((a, i) => a + (lines[i.id]?.qty ?? 0) * Number(i.unit_price), 0);
  }

  function setRetLine(id: string, patch: Partial<{ qty: number; restock: boolean }>) {
    setRet((r) => {
      if (!r) return r;
      const lines = { ...r.lines, [id]: { ...r.lines[id], ...patch } };
      return { ...r, lines, err: "", refund: r.refundTouched ? r.refund : String(retValue(lines)) };
    });
  }

  async function doReturn() {
    if (!sel || !ret) return;
    const items = Object.entries(ret.lines).filter(([, l]) => l.qty > 0).map(([id, l]) => ({ id, qty: l.qty, restock: l.restock }));
    if (!items.length) return setRet({ ...ret, err: tr("اختيار قطعة واحدة على الأقل رجعت", "Pick at least one returned item") });
    if (ret.reason.trim().length < 2) return setRet({ ...ret, err: tr("سبب الإرجاع مطلوب", "A reason is required") });
    const refund = Number(ret.refund || 0);
    const maxRefund = Number(sel.total) - Number(sel.refund_amount ?? 0);
    if (!(refund >= 0) || refund > maxRefund) return setRet({ ...ret, err: tr(`المبلغ المرتجع لازم يكون بين 0 و ${maxRefund}`, `Refund must be between 0 and ${maxRefund}`) });
    setSaving(true);
    const { error } = await browserClient().rpc("admin_record_return", { p_order: sel.id, p_items: items, p_refund: refund, p_reason: ret.reason.trim() });
    setSaving(false);
    if (error) return toast(tr("مقدرناش نسجّل المرتجع.", "Couldn't record the return."), "err");
    setRet(null);
    await load();
    refreshCounts();
    toast(tr(`اتسجّل مرتجع لطلب ${sel.order_number}`, `Return recorded for order ${sel.order_number}`));
  }

  async function doCancel() {
    if (reason.trim().length < 3) return setReasonErr(tr("سبب الإلغاء مطلوب", "A reason is required"));
    if (!sel) return;
    const ok = await update({ status: "cancelled", cancel_reason: reason.trim() }, tr(`طلب ${sel.order_number} اتلغى`, `Order ${sel.order_number} cancelled`));
    if (ok && restock) {
      const sb = browserClient();
      for (const it of sel.order_items ?? []) {
        if (!it.variant_id) continue;
        const { data } = await sb.from("variants").select("stock").eq("id", it.variant_id).maybeSingle();
        if (data) await sb.from("variants").update({ stock: (data as { stock: number }).stock + it.qty }).eq("id", it.variant_id);
      }
    }
    if (ok) { setCancel(false); setReason(""); }
  }

  function exportCsv() {
    const rows: (string | number)[][] = [["order", "date", "name", "phone", "governorate", "area", "address", "status", "payment", "subtotal", "discount", "shipping", "total"]];
    visible.forEach((o) => rows.push([o.order_number, o.created_at, o.customer_name, o.phone, o.governorate, o.area, o.address, o.status, o.payment_method ?? "cod", o.subtotal, o.discount ?? 0, o.shipping, o.total]));
    downloadCsv(`orders-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  async function download() {
    if (!billRef.current || !bill) return;
    setDownloading(true);
    try {
      await downloadInvoice(billRef.current, `invoice-${bill.order_number}.pdf`);
    } catch {
      toast(tr("مقدرناش نجهّز ملف الـ PDF. ممكن استخدام «طباعة» واختيار «حفظ كـ PDF».", "Couldn't create the PDF. Use Print and choose “Save as PDF”."), "err");
    }
    setDownloading(false);
  }

  const step = sel ? FLOW.indexOf(sel.status) : -1;
  const next = sel && step >= 0 && step < FLOW.length - 1 ? FLOW[step + 1] : null;
  const nextLabel: Partial<Record<OrderStatus, string>> = { packed: tr("تعليم كـ «اتجهّز»", "Mark as packed"), shipped: tr("تعليم كـ «اتشحن»", "Mark as shipped"), delivered: tr("تعليم كـ «اتسلّم»", "Mark as delivered") };
  const stepLabel: Record<string, string> = { new: tr("الطلب اتعمل", "Order placed"), packed: tr("اتجهّز واتغلّف", "Packed"), shipped: tr("اتسلّم لشركة الشحن", "Handed to courier"), delivered: tr("وصل للعميل", "Delivered") };
  const locked = sel ? sel.status === "delivered" || sel.status === "cancelled" || sel.status === "returned" : true;
  const returnable = !!sel && ["shipped", "delivered"].includes(sel.status) && (sel.order_items ?? []).some((i) => left(i) > 0);
  const depPending = !!sel && Number(sel.deposit_amount) > 0 && !sel.deposit_paid_at && !["cancelled", "returned", "delivered"].includes(sel.status);
  const anyReturned = !!sel && (sel.order_items ?? []).some((i) => (i.returned_qty ?? 0) > 0);

  const detail = sel && (
    <Card className="flex flex-col gap-4 !rounded-none sm:!rounded-2xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col"><h2 className="m-0 text-xl font-bold">{tr(`طلب #${sel.order_number}`, `Order #${sel.order_number}`)}</h2><span className="mt-1 mb-0.5"><SourceChip s={sel.source ?? "website"} lang={lang} /></span><span className="text-sm text-muted">{fmtDate(sel.created_at, lang)} · {tr(`${(sel.order_items ?? []).length} منتج`, `${(sel.order_items ?? []).length} items`)}{sel.edited_at ? tr(" · اتعدّل", " · edited") : ""}</span></div>
        <div className="flex items-center gap-2"><Badge className={statusTone[sel.status]}>{statusLabel(sel.status, tr)}</Badge><button type="button" onClick={() => setMobileDetail(false)} aria-label={tr("إغلاق التفاصيل", "Close details")} className={btn.icon}><XMarkIcon className="size-5" /></button></div>
      </div>

      {depPending && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#EDE4F5] p-3">
          <BanknotesIcon className="size-6 flex-none text-[#5B2A9D]" />
          <span className="flex min-w-0 flex-1 flex-col text-sm"><b className="text-[#5B2A9D]">{tr(`مستني عربون ${formatPrice(Number(sel.deposit_amount), lang)}`, `Waiting for a ${formatPrice(Number(sel.deposit_amount), lang)} deposit`)}</b><span className="text-muted">{tr("الطلب ما يتجهّزش غير لما العربون يوصل", "Don't prepare the order until the deposit arrives")}</span></span>
          <button type="button" disabled={saving} onClick={() => update({ deposit_paid_at: new Date().toISOString() }, tr("اتسجّل إن العربون وصل", "Deposit marked as received"))} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#5B2A9D] px-4 text-sm font-semibold text-white"><CheckIcon className="size-[18px]" />{tr("العربون وصل", "Deposit received")}</button>
        </div>
      )}
      {sel.status !== "cancelled" && sel.status !== "returned" && (
        <div className={`flex flex-wrap items-center gap-3 rounded-xl p-3 ${sel.confirmed_at ? "bg-ok-bg" : "bg-[#FBEFD5]"}`}>
          {sel.confirmed_at ? <CheckBadgeIcon className="size-6 flex-none text-ok" /> : <ClockIcon className="size-6 flex-none text-[#7A5300]" />}
          <span className="flex min-w-0 flex-1 flex-col text-sm">
            <b className={sel.confirmed_at ? "text-ok" : "text-[#7A5300]"}>{sel.confirmed_at ? tr("اتبعت التأكيد على واتساب", "Confirmation sent on WhatsApp") : sel.edited_at ? tr("الطلب اتعدّل — محتاج تأكيد جديد", "Order edited — needs a new confirmation") : tr("لسه ما اتبعتش تأكيد", "Not confirmed yet")}</b>
            {sel.confirmed_at && <span className="text-muted">{fmtDate(sel.confirmed_at, lang)}</span>}
          </span>
          <button type="button" onClick={() => sendConfirm(sel, !!sel.edited_at)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-wa px-4 text-sm font-semibold text-white"><ChatBubbleOvalLeftIcon className="size-[18px]" />{sel.confirmed_at ? tr("إرسال تاني", "Send again") : tr("تأكيد على واتساب", "Confirm on WhatsApp")}</button>
        </div>
      )}

      <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5 text-[15px]">
        <b>{sel.customer_name}</b>
        <span className="flex flex-wrap items-center gap-2"><span dir="ltr">{sel.phone}</span>
          <a href={`tel:${sel.phone}`} aria-label={tr("اتصال", "Call")} className="flex size-8 items-center justify-center rounded-full bg-white"><PhoneIcon className="size-4" /></a>
          <a href={`https://wa.me/2${sel.phone}`} target="_blank" rel="noreferrer" aria-label={tr("واتساب", "WhatsApp")} className="flex size-8 items-center justify-center rounded-full bg-white"><ChatBubbleOvalLeftIcon className="size-4" /></a>
        </span>
        <span className="text-body">{sel.address}، {sel.area}، {sel.governorate}</span>
        {sel.notes && <span className="mt-1 text-sm"><b>{tr("ملاحظات: ", "Notes: ")}</b>{sel.notes}</span>}
        {sel.gift_wrap && <span className="mt-1 text-sm font-semibold text-gold-text">🎁 {tr("تغليف هدية", "Gift wrap")}</span>}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {(sel.order_items ?? []).map((i, k) => (
          <li key={i.id ?? k} className="flex justify-between gap-3 text-[15px]"><span className="flex flex-col"><b>{lang === "ar" ? i.name_ar : i.name_en}</b><span className="text-sm text-muted">{i.variant_label} · ×{i.qty}</span>{!!i.returned_qty && <span className="mt-0.5 w-fit rounded-full bg-[#EDE4F5] px-2 py-0.5 text-xs font-semibold text-[#5B2A9D]">{tr(`رجع ×${i.returned_qty}`, `Returned ×${i.returned_qty}`)}</span>}</span><span className="flex-none font-semibold">{formatPrice(Number(i.line_total), lang)}</span></li>
        ))}
      </ul>
      <dl className="m-0 flex flex-col gap-1.5 border-t border-line pt-3 text-[15px]">
        <div className="flex justify-between"><dt>{tr("المجموع", "Subtotal")}</dt><dd className="m-0">{formatPrice(Number(sel.subtotal), lang)}</dd></div>
        {!!Number(sel.discount) && <div className="flex justify-between text-ok"><dt>{tr("الخصم", "Discount")}{sel.coupon_code ? ` (${sel.coupon_code})` : ""}</dt><dd className="m-0">−{formatPrice(Number(sel.discount), lang)}</dd></div>}
        <div className="flex justify-between"><dt>{tr("التوصيل", "Delivery")}</dt><dd className="m-0">{Number(sel.shipping) ? formatPrice(Number(sel.shipping), lang) : tr("مجاني", "Free")}</dd></div>
        <div className="flex justify-between"><dt>{tr("الدفع", "Payment")}</dt><dd className="m-0 flex items-center gap-2">{(PAY_LABEL[sel.payment_method ?? "cod"] ?? PAY_LABEL.cod)[lang === "ar" ? 0 : 1]}<Badge className={sel.payment_status === "refunded" ? "bg-[#EDE4F5] text-[#5B2A9D]" : sel.payment_status === "paid" ? "bg-ok-bg text-ok" : "bg-[#FBEFD5] text-[#7A5300]"}>{sel.payment_status === "refunded" ? tr("اترد", "Refunded") : sel.payment_status === "paid" ? tr("اتدفع", "Paid") : tr("لسه", "Unpaid")}</Badge></dd></div>
        <div className="flex justify-between text-lg font-bold"><dt>{tr("الإجمالي", "Total")}</dt><dd className="m-0">{formatPrice(Number(sel.total), lang)}</dd></div>
        {Number(sel.deposit_amount) > 0 && <>
          <div className="flex justify-between"><dt>{tr("العربون", "Deposit")}</dt><dd className="m-0 flex items-center gap-2">{formatPrice(Number(sel.deposit_amount), lang)}<Badge className={sel.deposit_paid_at ? "bg-ok-bg text-ok" : "bg-[#FBEFD5] text-[#7A5300]"}>{sel.deposit_paid_at ? tr("وصل", "Received") : tr("مستني", "Waiting")}</Badge></dd></div>
          <div className="flex justify-between font-semibold"><dt>{tr("الباقي عند الاستلام", "Due on delivery")}</dt><dd className="m-0">{formatPrice(Number(sel.total) - Number(sel.deposit_amount), lang)}</dd></div>
        </>}
        {!!Number(sel.refund_amount) && <><div className="flex justify-between text-[#5B2A9D]"><dt>{tr("اترد للعميل", "Refunded")}</dt><dd className="m-0">−{formatPrice(Number(sel.refund_amount), lang)}</dd></div>
        <div className="flex justify-between font-bold"><dt>{tr("الصافي", "Net")}</dt><dd className="m-0">{formatPrice(Number(sel.total) - Number(sel.refund_amount), lang)}</dd></div></>}
      </dl>
      {sel.payment_status !== "paid" && sel.payment_method && sel.payment_method !== "cod" && sel.status !== "cancelled" && (
        <button type="button" onClick={() => update({ payment_status: "paid" }, tr("اتسجّل إن التحويل وصل", "Payment marked as received"))} className={btn.secondary}><CheckIcon className="size-[18px]" />{tr("التحويل وصل", "Transfer received")}</button>
      )}

      {(sel.status === "shipped" || sel.status === "delivered") && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
          <ChatBubbleOvalLeftIcon className="size-6 flex-none text-wa" />
          <span className="flex min-w-0 flex-1 flex-col text-sm"><b>{sel.status === "shipped" ? tr("بلّغ العميل إن الطلب اتشحن", "Tell the customer it's shipped") : tr("رسالة شكر + طلب تقييم", "Thank-you + review request")}</b><span className="text-muted">{sel.status === "shipped" ? tr("فيها لينك التتبّع والمبلغ المطلوب عند الاستلام", "Includes the tracking link and the amount due") : tr("فيها لينك يفتح صفحة التقييم جاهزة برقم الطلب", "Includes a link that opens the review form filled in")}</span></span>
          <button type="button" onClick={() => window.open(waUrl(sel.phone, messageText(sel, sel.status === "shipped" ? "shipped" : "thanks", store)), "_blank", "noopener")} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-wa px-4 text-sm font-semibold text-white"><ChatBubbleOvalLeftIcon className="size-[18px]" />{tr("إرسال على واتساب", "Send on WhatsApp")}</button>
        </div>
      )}
      {anyReturned && (
        <p className="m-0 rounded-xl bg-[#EDE4F5] p-3 text-sm text-[#5B2A9D]"><b>{sel.status === "returned" ? tr("مرتجع بالكامل", "Fully returned") : tr("مرتجع جزئي", "Partly returned")}</b>{sel.return_reason ? ` — ${sel.return_reason}` : ""}{sel.returned_at ? <span className="block text-xs opacity-80">{fmtDate(sel.returned_at, lang)}</span> : null}</p>
      )}
      {sel.status === "returned" ? null : sel.status === "cancelled" ? (
        <p className="m-0 rounded-xl bg-[#F8E3DD] p-3 text-sm text-[#8E3420]"><b>{tr("اتلغى", "Cancelled")}</b>{sel.cancel_reason ? ` — ${sel.cancel_reason}` : ""}</p>
      ) : (
        <div>
          <h3 className="m-0 mb-2 text-[15px] font-bold">{tr("مراحل الطلب", "Order progress")}</h3>
          <ol className="m-0 flex list-none flex-col gap-1 p-0">
            {FLOW.map((s, i) => {
              const done = i <= step;
              return (
                <li key={s}>
                  <button
                    type="button"
                    disabled={saving || i === step}
                    aria-current={i === step ? "step" : undefined}
                    onClick={() => (i < step ? setBack(s) : setStatus(s))}
                    title={i < step ? tr("رجوع الحالة للمرحلة دي", "Move back to this step") : i > step ? tr("نقل الطلب للمرحلة دي", "Move to this step") : undefined}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 text-start text-[15px] transition-colors enabled:hover:bg-soft disabled:cursor-default ${done ? "font-semibold" : "text-muted"} ${i === step ? "bg-soft" : ""}`}
                  >
                    <span className={`flex size-7 flex-none items-center justify-center rounded-full ${done ? "bg-ok text-white" : "border-[1.5px] border-dashed border-line-2"}`}>{done ? <CheckIcon className="size-4" strokeWidth={2.5} /> : <span className="text-xs">{i + 1}</span>}</span>
                    <span className="flex-1">{stepLabel[s]}</span>
                    {i > step && <span className="text-xs font-semibold text-gold-text">{tr("نقل هنا", "Move here")}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {next && !locked && <button type="button" disabled={saving} onClick={() => setStatus(next)} className={`${btn.primary} flex-1`}>{saving ? tr("بنحفظ…", "Saving…") : nextLabel[next]}</button>}
        {!locked && <button type="button" onClick={() => setForm({ mode: "edit", order: sel })} className={btn.secondary}><PencilSquareIcon className="size-[18px]" />{tr("تعديل الطلب", "Edit order")}</button>}
        <button type="button" onClick={() => setBill(sel)} className={btn.secondary}><DocumentTextIcon className="size-[18px]" />{tr("الفاتورة", "Invoice")}</button>
        {returnable && <button type="button" onClick={openReturn} className={btn.secondary}><ArrowUturnLeftIcon className="size-[18px]" />{anyReturned ? tr("مرتجع تاني", "Another return") : tr("تسجيل مرتجع", "Record a return")}</button>}
        {!locked && <button type="button" onClick={() => { setReason(""); setReasonErr(""); setCancel(true); }} className={`${btn.ghost} text-sale`}>{tr("إلغاء الطلب", "Cancel order")}</button>}
      </div>
    </Card>
  );

  const isPreset = REASONS.some(([ar]) => ar === reason);

  return (
    <>
      <PageHead title={tr("الطلبات", "Orders")} actions={<>
        <button type="button" onClick={exportCsv} className={btn.secondary}><ArrowDownTrayIcon className="size-[18px]" />{tr("تصدير CSV", "Export CSV")}</button>
        <button type="button" onClick={() => setForm({ mode: "new" })} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("طلب جديد", "New order")}</button>
      </>} />
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder={tr("بحث برقم الطلب أو الاسم أو الموبايل…", "Search by order number, name or mobile…")} label={tr("بحث في الطلبات", "Search orders")} count={tr(`${visible.length} نتيجة`, `${visible.length} results`)} />
        <Select pill value={src} onChange={setSrc} label={tr("المنصة", "Platform")} searchable={false} options={[{ value: "", label: tr("كل المنصات", "All platforms") }, ...ORDER_SOURCES.map((x) => ({ value: x, label: SOURCE_NAME[x][lang === "ar" ? 0 : 1], hint: String((orders ?? []).filter((o) => (o.source ?? "website") === x).length) }))]} />
      </FilterBar>
      <Tabs label={tr("فلترة حسب الحالة", "Filter by status")} value={tab} onChange={setTab} items={[{ key: "all" as const, label: tr("الكل", "All"), count: orders?.length ?? 0 }, ...STATUSES.map((s) => ({ key: s, label: statusLabel(s, tr), count: counts[s] ?? 0 }))]} />
      <div>
        <Card className="!p-0 overflow-hidden">
          {!orders ? <div className="p-5"><Skeleton /></div> : visible.length === 0 ? (
            <Empty icon={<ClipboardDocumentListIcon className="size-7" />} title={orders.length ? tr("مفيش طلبات بالفلتر ده", "No orders match this filter") : tr("لسه مفيش طلبات", "No orders yet")} text={orders.length ? undefined : tr("أول ما حد يطلب من المتجر، الطلب هيظهر هنا.", "As soon as someone orders, it shows up here.")} />
          ) : (
            <table className="w-full border-collapse text-[15px]">
              <thead className="hidden bg-soft text-sm text-muted md:table-header-group"><tr>{[tr("الطلب", "Order"), tr("التاريخ", "Date"), tr("العميل", "Customer"), tr("المنصة", "Platform"), tr("التأكيد", "Confirmed"), tr("الحالة", "Status"), tr("الإجمالي", "Total")].map((h) => <th key={h} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {paged.slice.map((o) => (
                  <tr key={o.id} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) { setSelId(o.id); setMobileDetail(true); } }} onClick={() => { setSelId(o.id); setMobileDetail(true); }} aria-selected={sel?.id === o.id} className={`grid cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink grid-cols-[1fr_auto] gap-1 border-t border-line px-4 py-3 md:table-row md:p-0 ${sel?.id === o.id ? "bg-gold-pale/40" : "hover:bg-soft/60"}`}>
                    <td className="md:px-4 md:py-3.5"><span className="flex items-center gap-2"><span className="md:hidden"><SourceMark s={o.source ?? "website"} size="size-6" /></span><b>#{o.order_number}</b></span></td>
                    <td className="order-3 text-sm text-muted md:order-none md:px-4 md:py-3.5 md:text-[15px] md:text-text">{fmtDate(o.created_at, lang)}</td>
                    <td className="order-4 col-span-2 md:order-none md:px-4 md:py-3.5"><span className="block truncate">{o.customer_name}</span></td>
                    <td className="hidden md:table-cell md:px-4 md:py-3.5"><span className="flex items-center gap-2 text-sm" title={SOURCE_NAME[o.source ?? "website"][lang === "ar" ? 0 : 1]}><SourceMark s={o.source ?? "website"} />{SOURCE_NAME[o.source ?? "website"][lang === "ar" ? 0 : 1]}</span></td>
                    <td className="hidden md:table-cell md:px-4 md:py-3.5">{o.status === "cancelled" ? <span className="text-muted">—</span> : o.confirmed_at ? <span className="inline-flex items-center gap-1 text-sm font-semibold text-ok"><CheckBadgeIcon className="size-[18px]" />{tr("اتبعت", "Sent")}</span> : <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#7A5300]"><ClockIcon className="size-[18px]" />{tr("مستني", "Pending")}</span>}</td>
                    <td className="order-2 justify-self-end md:order-none md:px-4 md:py-3.5"><span className="inline-flex flex-wrap items-center justify-end gap-1.5"><Badge className={statusTone[o.status]}>{statusLabel(o.status, tr)}</Badge>{Number(o.deposit_amount) > 0 && !o.deposit_paid_at && !["cancelled", "returned", "delivered"].includes(o.status) && <Badge className="bg-[#EDE4F5] text-[#5B2A9D]">{tr("مستني عربون", "Deposit due")}</Badge>}</span></td>
                    <td className="order-5 justify-self-end font-semibold md:order-none md:px-4 md:py-3.5">{formatPrice(Number(o.total), lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Pager {...paged} onPage={paged.setPage} tr={tr} />
        </Card>
      </div>
      {mobileDetail && sel && (
        <OrderPopup label={tr(`تفاصيل طلب ${sel.order_number}`, `Order ${sel.order_number} details`)} closeLabel={tr("إغلاق", "Close")} onClose={() => setMobileDetail(false)} blocked={!!(cancel || ret || bill || back || form || resend)}>{detail}</OrderPopup>
      )}

      <Confirm open={!!back} onClose={() => setBack(null)} busy={saving} danger={false} title={tr("رجوع حالة الطلب؟", "Move the order back?")} text={tr(`الطلب هيرجع لمرحلة «${back ? stepLabel[back] : ""}».`, `The order will move back to “${back ? stepLabel[back] : ""}”.`)} confirmLabel={tr("رجوع الحالة", "Move back")} cancelLabel={tr("إلغاء", "Cancel")} onConfirm={() => { if (back) { setStatus(back); setBack(null); } }} />

      <Modal open={cancel} onClose={() => setCancel(false)} busy={saving} width={480} title={tr(`إلغاء طلب #${sel?.order_number ?? ""}؟`, `Cancel order #${sel?.order_number ?? ""}?`)} intro={tr("الإلغاء مش بيترجع فيه. السبب بيتحفظ مع الطلب.", "Cancelling can't be undone. The reason is saved with the order.")} footer={<>
        <button type="button" onClick={() => setCancel(false)} disabled={saving} className={btn.secondary}>{tr("رجوع", "Back")}</button>
        <button type="button" onClick={doCancel} disabled={saving} className={btn.danger}>{saving ? tr("بنلغي…", "Cancelling…") : tr("إلغاء الطلب", "Cancel order")}</button>
      </>}>
        <Field label={tr("سبب الإلغاء", "Reason")} required error={reasonErr} htmlFor="c-reason">
          <Select id="c-reason" value={isPreset ? reason : reason ? "other" : ""} onChange={(v) => { setReason(v === "other" ? " " : v); setReasonErr(""); }} invalid={!!reasonErr} placeholder={tr("اختيار السبب", "Choose a reason")} searchable={false}
            options={[...REASONS.map(([ar, en]) => ({ value: ar, label: lang === "ar" ? ar : en })), { value: "other", label: tr("سبب تاني", "Other reason") }]} />
        </Field>
        {reason && !isPreset && <Field label={tr("السبب بالتفصيل", "Details")} htmlFor="c-other"><TextInput id="c-other" value={reason.trimStart()} onChange={(v) => { setReason(v || " "); setReasonErr(""); }} /></Field>}
        <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="size-5 accent-ink" />{tr("رجوع الكمية للمخزون", "Return the items to stock")}</label>
      </Modal>

      <Modal open={!!ret} onClose={() => setRet(null)} busy={saving} width={560} title={tr(`مرتجع طلب #${sel?.order_number ?? ""}`, `Return for order #${sel?.order_number ?? ""}`)} intro={tr("اختيار القطع اللي رجعت وكميتها. لو كل القطع رجعت، الطلب بيبقى «مرتجع».", "Pick the items that came back. If everything comes back, the order becomes “Returned”.")} footer={<>
        <button type="button" onClick={() => setRet(null)} disabled={saving} className={btn.secondary}>{tr("رجوع", "Back")}</button>
        <button type="button" onClick={doReturn} disabled={saving} className={btn.primary}>{saving ? tr("بنسجّل…", "Saving…") : tr("تسجيل المرتجع", "Record return")}</button>
      </>}>
        {ret && sel && <div className="flex flex-col gap-4">
          <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-xl border border-line p-0">
            {(sel.order_items ?? []).filter((i) => ret.lines[i.id]).map((i) => {
              const l = ret.lines[i.id], max = left(i);
              return (
                <li key={i.id} className="flex flex-col gap-2 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 flex-col"><b className="truncate">{lang === "ar" ? i.name_ar : i.name_en}</b><span className="text-sm text-muted">{i.variant_label} · {tr(`متاح يرجع ${max}`, `${max} returnable`)}</span></span>
                    <span className="flex flex-none items-center gap-1 rounded-full border border-line">
                      <button type="button" aria-label={tr("أقل", "Fewer")} disabled={l.qty <= 0} onClick={() => setRetLine(i.id, { qty: l.qty - 1 })} className="flex size-10 items-center justify-center rounded-full disabled:opacity-30"><MinusIcon className="size-4" /></button>
                      <b className="w-6 text-center" aria-live="polite">{l.qty}</b>
                      <button type="button" aria-label={tr("أكتر", "More")} disabled={l.qty >= max} onClick={() => setRetLine(i.id, { qty: l.qty + 1 })} className="flex size-10 items-center justify-center rounded-full disabled:opacity-30"><PlusIcon className="size-4" /></button>
                    </span>
                  </div>
                  {l.qty > 0 && <label className="flex min-h-10 items-center gap-3 text-sm"><input type="checkbox" checked={l.restock} onChange={(e) => setRetLine(i.id, { restock: e.target.checked })} className="size-5 accent-ink" />{l.restock ? tr("ترجع المخزون", "Goes back to stock") : tr("تالفة — مش هترجع المخزون", "Damaged — not restocked")}</label>}
                </li>
              );
            })}
          </ul>
          <Field label={tr("سبب الإرجاع", "Reason")} required htmlFor="r-reason">
            <Select id="r-reason" value={RETURN_REASONS.some(([a]) => a === ret.reason) ? ret.reason : ret.reason ? "other" : ""} onChange={(v) => setRet({ ...ret, reason: v === "other" ? " " : v, err: "" })} placeholder={tr("اختيار السبب", "Choose a reason")} searchable={false}
              options={[...RETURN_REASONS.map(([ar, en]) => ({ value: ar, label: lang === "ar" ? ar : en })), { value: "other", label: tr("سبب تاني", "Other reason") }]} />
          </Field>
          {ret.reason && !RETURN_REASONS.some(([a]) => a === ret.reason) && <Field label={tr("السبب بالتفصيل", "Details")} htmlFor="r-other"><TextInput id="r-other" value={ret.reason.trimStart()} onChange={(v) => setRet({ ...ret, reason: v || " ", err: "" })} /></Field>}
          <Field label={tr("المبلغ اللي اترد للعميل (ج.م)", "Amount refunded (EGP)")} hint={tr("بيتحسب من أسعار القطع، وممكن تغييره لو هتخصمي الشحن مثلاً.", "Worked out from item prices; change it if you keep the shipping fee, for example.")} htmlFor="r-refund">
            <TextInput id="r-refund" ltr inputMode="decimal" value={ret.refund} onChange={(v) => setRet({ ...ret, refund: v.replace(/[^\d.]/g, ""), refundTouched: true, err: "" })} />
          </Field>
          {ret.err && <p role="alert" className="m-0 text-sm font-semibold text-sale">{ret.err}</p>}
        </div>}
      </Modal>

      <Modal open={!!bill} onClose={() => setBill(null)} width={880} busy={downloading} title={tr(`فاتورة طلب #${bill?.order_number ?? ""}`, `Invoice for order #${bill?.order_number ?? ""}`)} footer={<>
        <button type="button" onClick={() => setBill(null)} disabled={downloading} className={btn.secondary}>{tr("إغلاق", "Close")}</button>
        <button type="button" onClick={() => billRef.current && printInvoice(billRef.current)} disabled={downloading} className={btn.secondary}><PrinterIcon className="size-[18px]" />{tr("طباعة", "Print")}</button>
        <button type="button" onClick={download} disabled={downloading} className={btn.primary}><ArrowDownTrayIcon className="size-[18px]" />{downloading ? tr("بنجهّز الملف…", "Preparing…") : tr("تحميل PDF", "Download PDF")}</button>
      </>}>
        {bill && (
          <div className="-mx-6 -my-5 overflow-x-auto bg-[#E9E6E0] p-4 sm:p-6">
            <div className="mx-auto w-[794px] shadow-[0_8px_30px_rgba(0,0,0,0.12)]"><Invoice ref={billRef} order={bill} store={store} lang={bill.lang === "en" ? "en" : "ar"} /></div>
          </div>
        )}
      </Modal>

      <Modal open={!!resend} onClose={() => setResend(null)} width={480} title={tr("الطلب اتعدّل", "Order updated")} intro={tr("العميل محتاج يعرف بالتعديل. رسالة التأكيد الجديدة فيها المنتجات والإجمالي بعد التعديل.", "The customer needs to know about the change. The new confirmation lists the updated items and total.")} footer={<>
        <button type="button" onClick={() => setResend(null)} className={btn.secondary}>{tr("بعدين", "Later")}</button>
        <button type="button" onClick={() => { if (resend) sendConfirm(resend, true); setResend(null); }} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-wa px-5 text-sm font-semibold text-white"><ChatBubbleOvalLeftIcon className="size-[18px]" />{tr("إرسال التأكيد على واتساب", "Send confirmation on WhatsApp")}</button>
      </>}>
        {resend && <pre className="m-0 max-h-60 overflow-y-auto rounded-xl bg-[#E7F5EC] p-3.5 font-sans text-sm leading-relaxed whitespace-pre-wrap">{confirmText(resend, true, store)}</pre>}
      </Modal>

      <OrderForm
        state={form}
        onClose={() => setForm(null)}
        onDone={async (num, editedId) => {
          setForm(null);
          const fresh = await load();
          refreshCounts();
          const o = fresh.find((x) => (editedId ? x.id === editedId : x.order_number === num));
          if (o) setSelId(o.id);
          if (editedId) {
            toast(tr(`طلب #${num} اتعدّل`, `Order #${num} updated`));
            if (o) setResend(o);
          } else toast(tr(`طلب #${num} اتسجّل`, `Order #${num} placed`));
        }}
      />
    </>
  );
}

type Line = { key: string; product_id: string; variant_id: string; qty: number };
const newLine = (): Line => ({ key: Math.random().toString(36), product_id: "", variant_id: "", qty: 1 });

function OrderForm({ state, onClose, onDone }: { state: null | { mode: "new" } | { mode: "edit"; order: FullOrder }; onClose: () => void; onDone: (num: number, editedId?: string) => void }) {
  const { tr, lang } = useAdmin();
  const toast = useToast();
  const editing = state?.mode === "edit" ? state.order : null;
  const [products, setProducts] = useState<Product[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [f, setF] = useState({ name: "", phone: "", zone: "", area: "", address: "", notes: "", source: "phone" as OrderSource });
  const [lines, setLines] = useState<Line[]>([]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!state) return;
    const sb = browserClient();
    void Promise.all([sb.from("products").select("*, variants(*)").order("name_ar"), sb.from("shipping_zones").select("*").order("sort")]).then(([p, z]) => {
      const ps = (p.data ?? []) as Product[];
      const zs = (z.data ?? []) as Zone[];
      setProducts(ps);
      setZones(zs);
      if (state.mode === "edit") {
        const o = state.order;
        setF({ name: o.customer_name, phone: o.phone, zone: o.zone_id ?? zs.find((x) => x.name_ar === o.governorate)?.id ?? zs[0]?.id ?? "", area: o.area, address: o.address, notes: o.notes ?? "", source: o.source ?? "website" });
        setLines((o.order_items ?? []).map((i) => ({ key: Math.random().toString(36), product_id: i.product_id ?? ps.find((x) => x.variants?.some((v) => v.id === i.variant_id))?.id ?? "", variant_id: i.variant_id ?? "", qty: i.qty })));
      } else {
        setF({ name: "", phone: "", zone: zs.find((x) => x.is_active)?.id ?? "", area: "", address: "", notes: "", source: "phone" });
        setLines([newLine()]);
      }
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start fresh each time the dialog opens
    setErrs({});
  }, [state]);

  const set = (k: Exclude<keyof typeof f, "source">, v: string) => { setF((x) => ({ ...x, [k]: v })); if (errs[k]) setErrs((e) => ({ ...e, [k]: "" })); };
  const variantOf = (l: Line) => products.find((p) => p.id === l.product_id)?.variants?.find((v) => v.id === l.variant_id);
  // when editing, the items already in the order count as available stock
  const held = (variantId: string) => (editing?.order_items ?? []).filter((i) => i.variant_id === variantId).reduce((a, i) => a + i.qty, 0);
  const avail = (variantId: string, stock: number) => stock + held(variantId);
  const priceOf = (l: Line) => { const p = products.find((x) => x.id === l.product_id); const v = variantOf(l); return v ? Number(v.price ?? p?.price ?? 0) : 0; };
  const subtotal = lines.reduce((a, l) => a + priceOf(l) * l.qty, 0);
  const zone = zones.find((z) => z.id === f.zone);
  const ship = zone ? (zone.free_over !== null && subtotal >= Number(zone.free_over) ? 0 : Number(zone.fee)) : 0;

  async function submit() {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 3) e.name = tr("اسم العميل مطلوب", "Customer name is required");
    if (!PHONE_RE.test(f.phone.replace(/\s/g, ""))) e.phone = tr("رقم موبايل مصري من 11 رقم", "An 11-digit Egyptian mobile number");
    if (!f.zone) e.zone = tr("المحافظة مطلوبة", "Governorate is required");
    if (f.area.trim().length < 2) e.area = tr("المنطقة مطلوبة", "Area is required");
    if (f.address.trim().length < 6) e.address = tr("العنوان بالتفصيل مطلوب", "Full address is required");
    const valid = lines.filter((l) => l.variant_id);
    if (!valid.length) e.lines = tr("منتج واحد على الأقل", "At least one product");
    else {
      const per = new Map<string, number>();
      valid.forEach((l) => per.set(l.variant_id, (per.get(l.variant_id) ?? 0) + l.qty));
      const all = products.flatMap((p) => p.variants ?? []);
      if ([...per].some(([id, q]) => { const v = all.find((x) => x.id === id); return !v || q > avail(id, v.stock); })) e.lines = tr("في منتج الكمية المطلوبة منه أكتر من المخزون", "An item exceeds the available stock");
    }
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const sb = browserClient();
    const customer = { name: f.name.trim(), phone: f.phone.replace(/\s/g, ""), email: "", zone_id: f.zone, area: f.area.trim(), address: f.address.trim(), notes: f.notes.trim(), gift_wrap: editing?.gift_wrap ?? false, lang: editing?.lang ?? lang, payment: "cod", source: f.source };
    const items = valid.map((l) => ({ variant_id: l.variant_id, qty: l.qty }));
    const res = editing
      ? await sb.rpc("admin_update_order", { p_order: editing.id, p_customer: customer, p_items: items })
      : await sb.rpc("place_order_v2", { p_customer: customer, p_items: items, p_coupon: null });
    setBusy(false);
    if (res.error) {
      const m = res.error.message;
      return toast(m.includes("out_of_stock") ? tr("في منتج مش متوفر بالكمية دي.", "An item isn't available in that quantity.") : m.includes("locked") ? tr("الطلب ده اتسلّم أو اتلغى، فمينفعش يتعدّل.", "This order is delivered or cancelled and can't be edited.") : m.includes("payment_unavailable") ? tr("الدفع عند الاستلام مقفول من الإعدادات.", "Cash on delivery is turned off in settings.") : tr("مقدرناش نحفظ الطلب.", "Couldn't save the order."), "err");
    }
    onDone((res.data as { order_number: number }).order_number, editing?.id);
  }

  return (
    <Modal open={!!state} onClose={onClose} busy={busy} width={780} title={editing ? tr(`تعديل طلب #${editing.order_number}`, `Edit order #${editing.order_number}`) : tr("طلب جديد", "New order")} intro={editing ? tr("بعد الحفظ، المخزون والإجمالي بيتحسبوا من جديد، وهيظهر اختيار إرسال تأكيد جديد للعميل على واتساب.", "After saving, stock and totals are recalculated and you'll be offered to send the customer a new WhatsApp confirmation.") : undefined} footer={<>
      <span className="me-auto text-[15px]">{tr("الإجمالي التقريبي: ", "Estimated total: ")}<b>{formatPrice(subtotal + ship, lang)}</b></span>
      <button type="button" onClick={onClose} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
      <button type="button" onClick={submit} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : editing ? tr("حفظ التعديل", "Save changes") : tr("تسجيل الطلب", "Place order")}</button>
    </>}>
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-[15px] font-bold">{tr("الطلب جه منين؟", "Where did the order come from?")}</legend>
        <div role="radiogroup" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {ORDER_SOURCES.map((x) => (
            <button key={x} type="button" role="radio" aria-checked={f.source === x} onClick={() => setF((v) => ({ ...v, source: x }))} className={`flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] text-xs font-semibold transition-colors ${f.source === x ? "border-ink bg-soft" : "border-line hover:border-line-2"}`}>
              <SourceMark s={x} size="size-8" />{SOURCE_NAME[x][lang === "ar" ? 0 : 1]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <Field label={tr("اسم العميل", "Customer name")} required error={errs.name} htmlFor="n-name"><TextInput id="n-name" value={f.name} onChange={(v) => set("name", v)} error={errs.name} autoComplete="off" /></Field>
        <Field label={tr("الموبايل", "Mobile")} required error={errs.phone} htmlFor="n-phone"><TextInput id="n-phone" type="tel" inputMode="numeric" value={f.phone} onChange={(v) => set("phone", v)} error={errs.phone} placeholder="01X XXXX XXXX" ltr /></Field>
        <Field label={tr("المحافظة", "Governorate")} required error={errs.zone} htmlFor="n-zone"><Select id="n-zone" value={f.zone} onChange={(v) => set("zone", v)} invalid={!!errs.zone} placeholder={tr("اختيار المحافظة", "Choose a governorate")} searchPlaceholder={tr("بحث عن محافظة…", "Search governorates…")} empty={tr("مفيش نتايج", "No results")} options={zones.map((z) => ({ value: z.id, label: lang === "ar" ? z.name_ar : z.name_en, hint: Number(z.fee) ? formatPrice(Number(z.fee), lang) : tr("مجاني", "Free") }))} /></Field>
        <Field label={tr("المنطقة", "Area")} required error={errs.area} htmlFor="n-area"><TextInput id="n-area" value={f.area} onChange={(v) => set("area", v)} error={errs.area} /></Field>
        <Field label={tr("العنوان بالتفصيل", "Full address")} required error={errs.address} span htmlFor="n-addr"><TextInput id="n-addr" value={f.address} onChange={(v) => set("address", v)} error={errs.address} /></Field>
      </div>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-[15px] font-bold">{tr("المنتجات", "Products")} <span aria-hidden="true" className="text-sale">*</span></legend>
        {lines.map((l, i) => {
          const p = products.find((x) => x.id === l.product_id);
          const v = variantOf(l);
          return (
            <div key={l.key} className="grid grid-cols-1 items-center gap-2 rounded-xl border border-line p-2.5 sm:grid-cols-[1.4fr_1.2fr_80px_auto_auto]">
              <Select value={l.product_id} onChange={(val) => setLines(lines.map((x) => (x.key === l.key ? { ...x, product_id: val, variant_id: "" } : x)))} label={tr(`المنتج ${i + 1}`, `Product ${i + 1}`)} placeholder={tr("اختيار المنتج", "Choose a product")} searchable searchPlaceholder={tr("بحث عن منتج…", "Search products…")} empty={tr("مفيش نتايج", "No results")}
                options={products.map((x) => ({ value: x.id, label: lang === "ar" ? x.name_ar : x.name_en, hint: formatPrice(Number(x.price), lang) }))} />
              <Select value={l.variant_id} disabled={!p} onChange={(val) => setLines(lines.map((x) => (x.key === l.key ? { ...x, variant_id: val } : x)))} label={tr(`المقاس واللون ${i + 1}`, `Size and colour ${i + 1}`)} placeholder={tr("المقاس واللون", "Size and colour")} searchable={false}
                options={(p?.variants ?? []).map((x) => { const a = avail(x.id, x.stock); return { value: x.id, label: lang === "ar" ? `${x.size_ar} · ${x.color_ar}` : `${x.size_en} · ${x.color_en}`, hint: a < 1 ? tr("خلصان", "Sold out") : tr(`${a} متاح`, `${a} left`), disabled: a < 1 }; })} />
              <input type="number" min={1} max={v ? avail(v.id, v.stock) : 20} value={l.qty} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} aria-label={tr(`الكمية ${i + 1}`, `Quantity ${i + 1}`)} dir="ltr" className={`${inputCls} text-center`} />
              <span className="text-sm font-semibold whitespace-nowrap sm:text-end">{v ? formatPrice(priceOf(l) * l.qty, lang) : "—"}</span>
              <button type="button" onClick={() => setLines(lines.filter((x) => x.key !== l.key))} disabled={lines.length < 2} aria-label={tr(`حذف السطر ${i + 1}`, `Remove line ${i + 1}`)} className={`${btn.icon} justify-self-end text-sale`}><TrashIcon className="size-5" /></button>
            </div>
          );
        })}
        <button type="button" onClick={() => setLines([...lines, newLine()])} className={`${btn.ghost} self-start`}><PlusIcon className="size-4" />{tr("إضافة منتج", "Add product")}</button>
        {errs.lines && <span role="alert" className="text-[13px] font-semibold text-sale">{errs.lines}</span>}
      </fieldset>
      <Field label={tr("ملاحظات (اختياري)", "Notes (optional)")} htmlFor="n-notes"><TextInput id="n-notes" value={f.notes} onChange={(v) => set("notes", v)} /></Field>
    </Modal>
  );
}

export default function Orders() {
  return <Suspense><OrdersInner /></Suspense>;
}

/** Order details as a popup over the list: centred on desktop, full screen on phones. Esc and the backdrop close it, unless another dialog is open on top. */
function OrderPopup({ label, closeLabel, onClose, blocked, children }: { label: string; closeLabel: string; onClose: () => void; blocked: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useRef({ onClose, blocked });
  useEffect(() => { state.current = { onClose, blocked }; });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !state.current.blocked) state.current.onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; opener?.focus?.(); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" tabIndex={-1} aria-label={closeLabel} onClick={() => { if (!state.current.blocked) onClose(); }} className="absolute inset-0 cursor-default bg-[rgba(15,23,29,0.55)]" />
      <div ref={ref} className="relative w-full overflow-y-auto bg-white sm:max-h-[calc(100dvh-32px)] sm:max-w-[560px] sm:rounded-2xl sm:shadow-[0_24px_60px_rgba(0,0,0,0.25)]">{children}</div>
    </div>
  );
}
