"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownTrayIcon, CheckIcon, ChatBubbleOvalLeftIcon, ClipboardDocumentListIcon, PhoneIcon, PlusIcon, PrinterIcon, TrashIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { Order, OrderStatus, Product, Zone } from "@/lib/types";
import { useAdmin } from "@/components/admin/AdminShell";
import { Badge, btn, Card, Chips, downloadCsv, Empty, Field, fmtDate, inputCls, Modal, PageHead, SearchBox, Skeleton, STATUSES, statusLabel, statusTone, TextInput, useToast } from "@/components/admin/ui";

const FLOW: OrderStatus[] = ["new", "packed", "shipped", "delivered"];
const PHONE_RE = /^01[0125][0-9]{8}$/;
type Item = { id?: string; variant_id?: string | null; name_ar: string; name_en: string; variant_label: string; unit_price: number; qty: number; line_total: number };
type FullOrder = Order & { order_items?: Item[] };

function OrdersInner() {
  const { lang, tr, refreshCounts } = useAdmin();
  const toast = useToast();
  const params = useSearchParams();
  const [orders, setOrders] = useState<FullOrder[] | null>(null);
  const [tab, setTab] = useState<OrderStatus | "all">((params.get("status") as OrderStatus) || "all");
  const [q, setQ] = useState("");
  const [selId, setSelId] = useState<string | null>(params.get("id"));
  const [saving, setSaving] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState("");
  const [restock, setRestock] = useState(true);
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [mobileDetail, setMobileDetail] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await browserClient().from("orders").select("*, order_items(*)").order("created_at", { ascending: false }).limit(500);
    if (error) toast(tr("مقدرناش نحمّل الطلبات.", "Couldn't load orders."), "err");
    setOrders((data ?? []) as FullOrder[]);
  }, [toast, tr]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, (orders ?? []).filter((o) => o.status === s).length])) as Record<OrderStatus, number>, [orders]);
  const visible = (orders ?? []).filter((o) => {
    if (tab !== "all" && o.status !== tab) return false;
    const s = q.trim().replace(/^#/, "").toLowerCase();
    return !s || String(o.order_number).includes(s) || o.phone.includes(s) || o.customer_name.toLowerCase().includes(s);
  });
  const sel = (orders ?? []).find((o) => o.id === selId) ?? visible[0] ?? null;

  async function update(patch: Partial<Order>, msg: string) {
    if (!sel) return false;
    setSaving(true);
    const { data, error } = await browserClient().from("orders").update(patch).eq("id", sel.id).select("*, order_items(*)").single();
    setSaving(false);
    if (error) { toast(tr("مقدرناش نحفظ التغيير. ممكن المحاولة تاني.", "Couldn't save the change. Please try again."), "err"); return false; }
    setOrders((prev) => prev?.map((o) => (o.id === sel.id ? (data as FullOrder) : o)) ?? null);
    toast(msg);
    refreshCounts();
    return true;
  }

  async function doCancel() {
    if (reason.trim().length < 3) return setReasonErr(tr("سبب الإلغاء مطلوب", "A reason is required"));
    if (!sel) return;
    let ok = await update({ status: "cancelled", cancel_reason: reason.trim() } as Partial<Order>, tr(`طلب ${sel.order_number} اتلغى`, `Order ${sel.order_number} cancelled`));
    // before the database update the cancel_reason column doesn't exist; cancel without it
    if (!ok) ok = await update({ status: "cancelled" }, tr(`طلب ${sel.order_number} اتلغى`, `Order ${sel.order_number} cancelled`));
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
    const rows: (string | number)[][] = [["order", "date", "name", "phone", "governorate", "area", "address", "status", "subtotal", "discount", "shipping", "total"]];
    visible.forEach((o) => rows.push([o.order_number, o.created_at, o.customer_name, o.phone, o.governorate, o.area, o.address, o.status, o.subtotal, o.discount ?? 0, o.shipping, o.total]));
    downloadCsv(`orders-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  function print(list: FullOrder[]) {
    const w = window.open("", "_blank", "width=800,height=900");
    if (!w) return toast(tr("المتصفح منع فتح نافذة الطباعة.", "The browser blocked the print window."), "err");
    const rows = list.map((o) => `<section style="page-break-after:always;padding:24px;font-family:system-ui,'IBM Plex Sans Arabic',sans-serif;direction:${lang === "ar" ? "rtl" : "ltr"}">
      <h1 style="margin:0 0 4px">Alnajaar Sheets — ${tr("طلب", "Order")} #${o.order_number}</h1><p style="margin:0 0 16px;color:#555">${new Date(o.created_at).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB")}</p>
      <p style="margin:0"><b>${o.customer_name}</b> · <span dir="ltr">${o.phone}</span></p><p style="margin:0 0 16px">${o.address}، ${o.area}، ${o.governorate}</p>
      <table style="width:100%;border-collapse:collapse">${(o.order_items ?? []).map((i) => `<tr><td style="border-bottom:1px solid #ddd;padding:6px 0">${lang === "ar" ? i.name_ar : i.name_en} · ${i.variant_label} × ${i.qty}</td><td style="border-bottom:1px solid #ddd;text-align:end">${formatPrice(Number(i.line_total), lang)}</td></tr>`).join("")}</table>
      <p style="text-align:end">${tr("التوصيل", "Delivery")}: ${formatPrice(Number(o.shipping), lang)}${o.discount ? ` · ${tr("الخصم", "Discount")}: −${formatPrice(Number(o.discount), lang)}` : ""}<br><b style="font-size:20px">${tr("الإجمالي", "Total")}: ${formatPrice(Number(o.total), lang)}</b> — ${tr("الدفع عند الاستلام", "Cash on delivery")}</p>
      ${o.notes ? `<p><b>${tr("ملاحظات", "Notes")}:</b> ${o.notes}</p>` : ""}${o.gift_wrap ? `<p><b>🎁 ${tr("تغليف هدية", "Gift wrap")}</b></p>` : ""}</section>`).join("");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Orders</title></head><body style="margin:0">${rows}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  const step = sel ? FLOW.indexOf(sel.status) : -1;
  const next = sel && step >= 0 && step < FLOW.length - 1 ? FLOW[step + 1] : null;
  const nextLabel: Partial<Record<OrderStatus, string>> = { packed: tr("تعليم كـ «اتجهّز»", "Mark as packed"), shipped: tr("تعليم كـ «اتشحن»", "Mark as shipped"), delivered: tr("تعليم كـ «اتسلّم»", "Mark as delivered") };
  const stepLabel: Record<string, string> = { new: tr("الطلب اتعمل", "Order placed"), packed: tr("اتجهّز واتغلّف", "Packed"), shipped: tr("اتسلّم لشركة الشحن", "Handed to courier"), delivered: tr("وصل للعميل", "Delivered") };
  const wa = (p: string) => `https://wa.me/2${p.replace(/\D/g, "")}`;

  const detail = sel && (
    <Card className="flex flex-col gap-4 lg:sticky lg:top-24">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col"><h2 className="m-0 text-xl font-bold">{tr(`طلب #${sel.order_number}`, `Order #${sel.order_number}`)}</h2><span className="text-sm text-muted">{fmtDate(sel.created_at, lang)} · {tr(`${(sel.order_items ?? []).length} منتج`, `${(sel.order_items ?? []).length} items`)}</span></div>
        <div className="flex items-center gap-2"><Badge className={statusTone[sel.status]}>{statusLabel(sel.status, tr)}</Badge><button type="button" onClick={() => setMobileDetail(false)} aria-label={tr("إغلاق التفاصيل", "Close details")} className={`${btn.icon} lg:hidden`}><XMarkIcon className="size-5" /></button></div>
      </div>
      <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5 text-[15px]">
        <b>{sel.customer_name}</b>
        <span className="flex flex-wrap items-center gap-2"><span dir="ltr">{sel.phone}</span>
          <a href={`tel:${sel.phone}`} aria-label={tr("اتصال", "Call")} className="flex size-8 items-center justify-center rounded-full bg-white"><PhoneIcon className="size-4" /></a>
          <a href={wa(sel.phone)} target="_blank" rel="noreferrer" aria-label={tr("واتساب", "WhatsApp")} className="flex size-8 items-center justify-center rounded-full bg-white"><ChatBubbleOvalLeftIcon className="size-4" /></a>
        </span>
        <span className="text-body">{sel.address}، {sel.area}، {sel.governorate}</span>
        {sel.notes && <span className="mt-1 text-sm"><b>{tr("ملاحظات: ", "Notes: ")}</b>{sel.notes}</span>}
        {sel.gift_wrap && <span className="mt-1 text-sm font-semibold text-gold-text">🎁 {tr("تغليف هدية", "Gift wrap")}</span>}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {(sel.order_items ?? []).map((i, k) => (
          <li key={i.id ?? k} className="flex justify-between gap-3 text-[15px]"><span className="flex flex-col"><b>{lang === "ar" ? i.name_ar : i.name_en}</b><span className="text-sm text-muted">{i.variant_label} · ×{i.qty}</span></span><span className="flex-none font-semibold">{formatPrice(Number(i.line_total), lang)}</span></li>
        ))}
      </ul>
      <dl className="m-0 flex flex-col gap-1.5 border-t border-line pt-3 text-[15px]">
        <div className="flex justify-between"><dt>{tr("المجموع", "Subtotal")}</dt><dd className="m-0">{formatPrice(Number(sel.subtotal), lang)}</dd></div>
        {!!sel.discount && <div className="flex justify-between text-ok"><dt>{tr("الخصم", "Discount")}{sel.coupon_code ? ` (${sel.coupon_code})` : ""}</dt><dd className="m-0">−{formatPrice(Number(sel.discount), lang)}</dd></div>}
        <div className="flex justify-between"><dt>{tr("التوصيل", "Delivery")}</dt><dd className="m-0">{Number(sel.shipping) ? formatPrice(Number(sel.shipping), lang) : tr("مجاني", "Free")}</dd></div>
        <div className="flex justify-between"><dt>{tr("الدفع", "Payment")}</dt><dd className="m-0">{tr("عند الاستلام", "Cash on delivery")}</dd></div>
        <div className="flex justify-between text-lg font-bold"><dt>{tr("الإجمالي", "Total")}</dt><dd className="m-0">{formatPrice(Number(sel.total), lang)}</dd></div>
      </dl>
      {sel.status === "cancelled" ? (
        <p className="m-0 rounded-xl bg-[#F8E3DD] p-3 text-sm text-[#8E3420]"><b>{tr("اتلغى", "Cancelled")}</b>{sel.cancel_reason ? ` — ${sel.cancel_reason}` : ""}</p>
      ) : (
        <>
          <div>
            <h3 className="m-0 mb-2 text-[15px] font-bold">{tr("مراحل الطلب", "Order progress")}</h3>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {FLOW.map((s, i) => (
                <li key={s} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-2.5 text-[15px] ${i <= step ? "font-semibold" : "text-muted"}`}>
                  <span className={`flex size-6 items-center justify-center rounded-full ${i <= step ? "bg-ok text-white" : "border border-line-2"}`}>{i <= step && <CheckIcon className="size-3.5" strokeWidth={2.5} />}</span>{stepLabel[s]}
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-wrap gap-2">
            {next && <button type="button" disabled={saving} onClick={() => update({ status: next, ...(next === "delivered" ? { payment_status: "paid" } : {}) }, tr(`طلب ${sel.order_number}: ${statusLabel(next, tr)}`, `Order ${sel.order_number}: ${statusLabel(next, tr)}`))} className={`${btn.primary} flex-1`}>{saving ? tr("بنحفظ…", "Saving…") : nextLabel[next]}</button>}
            <button type="button" onClick={() => print([sel])} className={btn.secondary}><PrinterIcon className="size-[18px]" />{tr("الفاتورة", "Invoice")}</button>
            {sel.status !== "delivered" && <button type="button" onClick={() => { setReason(""); setReasonErr(""); setCancel(true); }} className={`${btn.ghost} text-sale`}>{tr("إلغاء الطلب", "Cancel order")}</button>}
          </div>
        </>
      )}
    </Card>
  );

  return (
    <>
      <PageHead title={tr("الطلبات", "Orders")} actions={<>
        <button type="button" onClick={exportCsv} className={btn.secondary}><ArrowDownTrayIcon className="size-[18px]" />{tr("تصدير CSV", "Export CSV")}</button>
        <button type="button" onClick={() => print(visible.filter((o) => o.status === "packed" || o.status === "new"))} className={btn.secondary}><PrinterIcon className="size-[18px]" />{tr("طباعة بوالص الشحن", "Print shipping slips")}</button>
        <button type="button" onClick={() => setCreating(true)} className={btn.primary}><PlusIcon className="size-[18px]" />{tr("طلب جديد", "New order")}</button>
      </>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder={tr("بحث برقم الطلب أو اسم العميل…", "Search by order number or customer…")} label={tr("بحث في الطلبات", "Search orders")} />
        <Chips label={tr("فلترة حسب الحالة", "Filter by status")} value={tab} onChange={setTab} items={[{ key: "all" as const, label: tr("الكل", "All"), count: orders?.length ?? 0 }, ...STATUSES.map((s) => ({ key: s, label: statusLabel(s, tr), count: counts[s] ?? 0 }))]} />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="!p-0 overflow-hidden">
          {!orders ? <div className="p-5"><Skeleton /></div> : visible.length === 0 ? (
            <Empty icon={<ClipboardDocumentListIcon className="size-7" />} title={orders.length ? tr("مفيش طلبات بالفلتر ده", "No orders match this filter") : tr("لسه مفيش طلبات", "No orders yet")} text={orders.length ? undefined : tr("أول ما حد يطلب من المتجر، الطلب هيظهر هنا.", "As soon as someone orders, it shows up here.")} />
          ) : (
            <table className="w-full border-collapse text-[15px]">
              <thead className="hidden bg-soft text-sm text-muted md:table-header-group"><tr>{[tr("الطلب", "Order"), tr("التاريخ", "Date"), tr("العميل", "Customer"), tr("الدفع", "Payment"), tr("الحالة", "Status"), tr("الإجمالي", "Total")].map((h) => <th key={h} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {visible.map((o) => (
                  <tr key={o.id} onClick={() => { setSelId(o.id); setMobileDetail(true); }} aria-selected={sel?.id === o.id} className={`grid cursor-pointer grid-cols-[1fr_auto] gap-1 border-t border-line px-4 py-3 md:table-row md:p-0 ${sel?.id === o.id ? "bg-gold-pale/40" : "hover:bg-soft/60"}`}>
                    <td className="md:px-4 md:py-3.5"><button type="button" onClick={(e) => { e.stopPropagation(); setSelId(o.id); setMobileDetail(true); }} className="font-bold underline underline-offset-2">#{o.order_number}</button></td>
                    <td className="order-3 text-sm text-muted md:order-none md:px-4 md:py-3.5 md:text-[15px] md:text-text">{fmtDate(o.created_at, lang)}</td>
                    <td className="order-4 col-span-2 md:order-none md:px-4 md:py-3.5"><span className="block truncate">{o.customer_name}</span></td>
                    <td className="hidden md:table-cell md:px-4 md:py-3.5"><Badge className={o.payment_status === "paid" ? "bg-ok-bg text-ok" : "bg-[#FBEFD5] text-[#7A5300]"}>{o.payment_status === "paid" ? tr("اتدفع", "Paid") : tr("عند الاستلام", "COD")}</Badge></td>
                    <td className="order-2 justify-self-end md:order-none md:px-4 md:py-3.5"><Badge className={statusTone[o.status]}>{statusLabel(o.status, tr)}</Badge></td>
                    <td className="order-5 justify-self-end font-semibold md:order-none md:px-4 md:py-3.5">{formatPrice(Number(o.total), lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <div className="hidden lg:block">{detail}</div>
      </div>
      {mobileDetail && sel && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F7F6F3] p-4 lg:hidden" role="dialog" aria-modal="true" aria-label={tr(`تفاصيل طلب ${sel.order_number}`, `Order ${sel.order_number} details`)}>{detail}</div>
      )}

      <Modal open={cancel} onClose={() => setCancel(false)} busy={saving} width={480} title={tr(`إلغاء طلب #${sel?.order_number ?? ""}؟`, `Cancel order #${sel?.order_number ?? ""}?`)} intro={tr("الإلغاء مش بيترجع فيه. السبب بيتحفظ مع الطلب.", "Cancelling can't be undone. The reason is saved with the order.")} footer={<>
        <button type="button" onClick={() => setCancel(false)} disabled={saving} className={btn.secondary}>{tr("رجوع", "Back")}</button>
        <button type="button" onClick={doCancel} disabled={saving} className={btn.danger}>{saving ? tr("بنلغي…", "Cancelling…") : tr("إلغاء الطلب", "Cancel order")}</button>
      </>}>
        <Field label={tr("سبب الإلغاء", "Reason")} required error={reasonErr} htmlFor="c-reason">
          <select id="c-reason" value={["العميل غيّر رأيه", "مفيش رد على الموبايل", "المنتج خلص", "عنوان غلط"].includes(reason) ? reason : reason ? "other" : ""} onChange={(e) => { setReason(e.target.value === "other" ? " " : e.target.value); setReasonErr(""); }} aria-invalid={!!reasonErr} className={inputCls}>
            <option value="">{tr("اختيار السبب", "Choose a reason")}</option>
            {[["العميل غيّر رأيه", "Customer changed their mind"], ["مفيش رد على الموبايل", "No answer on the phone"], ["المنتج خلص", "Out of stock"], ["عنوان غلط", "Wrong address"]].map(([ar, en]) => <option key={ar} value={ar}>{lang === "ar" ? ar : en}</option>)}
            <option value="other">{tr("سبب تاني", "Other reason")}</option>
          </select>
        </Field>
        {reason && !["العميل غيّر رأيه", "مفيش رد على الموبايل", "المنتج خلص", "عنوان غلط"].includes(reason) && (
          <Field label={tr("السبب بالتفصيل", "Details")} htmlFor="c-other"><TextInput id="c-other" value={reason.trimStart()} onChange={(v) => { setReason(v || " "); setReasonErr(""); }} /></Field>
        )}
        <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="size-5 accent-ink" />{tr("رجوع الكمية للمخزون", "Return the items to stock")}</label>
      </Modal>

      <NewOrder open={creating} onClose={() => setCreating(false)} onDone={(num) => { setCreating(false); toast(tr(`طلب #${num} اتسجّل`, `Order #${num} placed`)); void load(); refreshCounts(); }} />
    </>
  );
}

type Line = { key: string; product_id: string; variant_id: string; qty: number };

function NewOrder({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (num: number) => void }) {
  const { tr, lang } = useAdmin();
  const toast = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [f, setF] = useState({ name: "", phone: "", zone: "", area: "", address: "", notes: "" });
  const [lines, setLines] = useState<Line[]>([]);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const sb = browserClient();
    void Promise.all([sb.from("products").select("*, variants(*)").eq("is_active", true).order("name_ar"), sb.from("shipping_zones").select("*").eq("is_active", true).order("sort")]).then(([p, z]) => {
      setProducts((p.data ?? []) as Product[]);
      setZones((z.data ?? []) as Zone[]);
      setF((x) => ({ ...x, zone: x.zone || (z.data?.[0] as Zone | undefined)?.id || "" }));
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start a fresh form each time the dialog opens
    setLines([{ key: Math.random().toString(36), product_id: "", variant_id: "", qty: 1 }]);
    setErrs({});
  }, [open]);

  const set = (k: keyof typeof f, v: string) => { setF((x) => ({ ...x, [k]: v })); if (errs[k]) setErrs((e) => ({ ...e, [k]: "" })); };
  const variantOf = (l: Line) => products.find((p) => p.id === l.product_id)?.variants?.find((v) => v.id === l.variant_id);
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
    else if (valid.some((l) => (variantOf(l)?.stock ?? 0) < l.qty)) e.lines = tr("في منتج الكمية المطلوبة منه أكتر من المخزون", "An item exceeds the available stock");
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const sb = browserClient();
    const payload = { p_customer: { name: f.name.trim(), phone: f.phone.replace(/\s/g, ""), email: "", zone_id: f.zone, area: f.area.trim(), address: f.address.trim(), notes: f.notes.trim(), gift_wrap: false, lang }, p_items: valid.map((l) => ({ variant_id: l.variant_id, qty: l.qty })) };
    let res = await sb.rpc("place_order_v2", { ...payload, p_coupon: null });
    if (res.error && /place_order_v2|PGRST202|function/i.test(res.error.message + (res.error.code ?? ""))) res = await sb.rpc("place_order", payload);
    setBusy(false);
    if (res.error) return toast(res.error.message.includes("out_of_stock") ? tr("في منتج مش متوفر بالكمية دي.", "An item isn't available in that quantity.") : tr("مقدرناش نسجّل الطلب.", "Couldn't place the order."), "err");
    setF({ name: "", phone: "", zone: f.zone, area: "", address: "", notes: "" });
    onDone((res.data as { order_number: number }).order_number);
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} width={720} title={tr("طلب جديد (تليفون أو واتساب)", "New order (phone or WhatsApp)")} footer={<>
      <span className="me-auto text-[15px]">{tr("الإجمالي: ", "Total: ")}<b>{formatPrice(subtotal + ship, lang)}</b>{zone && <span className="text-sm text-muted"> · {tr("شامل التوصيل", "incl. delivery")}</span>}</span>
      <button type="button" onClick={onClose} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
      <button type="button" onClick={submit} disabled={busy} className={btn.primary}>{busy ? tr("بنسجّل…", "Placing…") : tr("تسجيل الطلب", "Place order")}</button>
    </>}>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <Field label={tr("اسم العميل", "Customer name")} required error={errs.name} htmlFor="n-name"><TextInput id="n-name" value={f.name} onChange={(v) => set("name", v)} error={errs.name} autoComplete="off" /></Field>
        <Field label={tr("الموبايل", "Mobile")} required error={errs.phone} htmlFor="n-phone"><TextInput id="n-phone" type="tel" inputMode="numeric" value={f.phone} onChange={(v) => set("phone", v)} error={errs.phone} placeholder="01X XXXX XXXX" ltr /></Field>
        <Field label={tr("المحافظة", "Governorate")} required error={errs.zone} htmlFor="n-zone"><select id="n-zone" value={f.zone} onChange={(e) => set("zone", e.target.value)} className={inputCls}>{zones.map((z) => <option key={z.id} value={z.id}>{lang === "ar" ? z.name_ar : z.name_en} — {formatPrice(Number(z.fee), lang)}</option>)}</select></Field>
        <Field label={tr("المنطقة", "Area")} required error={errs.area} htmlFor="n-area"><TextInput id="n-area" value={f.area} onChange={(v) => set("area", v)} error={errs.area} /></Field>
        <Field label={tr("العنوان بالتفصيل", "Full address")} required error={errs.address} span htmlFor="n-addr"><TextInput id="n-addr" value={f.address} onChange={(v) => set("address", v)} error={errs.address} /></Field>
      </div>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-[15px] font-bold">{tr("المنتجات", "Products")} <span aria-hidden="true" className="text-sale">*</span></legend>
        {lines.map((l, i) => {
          const p = products.find((x) => x.id === l.product_id);
          const v = variantOf(l);
          return (
            <div key={l.key} className="grid grid-cols-1 gap-2 rounded-xl border border-line p-2.5 sm:grid-cols-[1.4fr_1fr_90px_auto]">
              <select value={l.product_id} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, product_id: e.target.value, variant_id: "" } : x)))} aria-label={tr(`المنتج ${i + 1}`, `Product ${i + 1}`)} className={inputCls}>
                <option value="">{tr("اختيار المنتج", "Choose a product")}</option>
                {products.map((x) => <option key={x.id} value={x.id}>{lang === "ar" ? x.name_ar : x.name_en}</option>)}
              </select>
              <select value={l.variant_id} disabled={!p} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, variant_id: e.target.value } : x)))} aria-label={tr(`المقاس واللون ${i + 1}`, `Size and colour ${i + 1}`)} className={inputCls}>
                <option value="">{tr("المقاس واللون", "Size and colour")}</option>
                {(p?.variants ?? []).map((x) => <option key={x.id} value={x.id} disabled={x.stock < 1}>{lang === "ar" ? `${x.size_ar} · ${x.color_ar}` : `${x.size_en} · ${x.color_en}`} ({x.stock < 1 ? tr("خلصان", "sold out") : x.stock})</option>)}
              </select>
              <input type="number" min={1} max={v?.stock ?? 20} value={l.qty} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} aria-label={tr(`الكمية ${i + 1}`, `Quantity ${i + 1}`)} dir="ltr" className={`${inputCls} text-center`} />
              <button type="button" onClick={() => setLines(lines.filter((x) => x.key !== l.key))} disabled={lines.length < 2} aria-label={tr(`حذف السطر ${i + 1}`, `Remove line ${i + 1}`)} className={`${btn.icon} justify-self-end text-sale`}><TrashIcon className="size-5" /></button>
            </div>
          );
        })}
        <button type="button" onClick={() => setLines([...lines, { key: Math.random().toString(36), product_id: "", variant_id: "", qty: 1 }])} className={`${btn.ghost} self-start`}><PlusIcon className="size-4" />{tr("إضافة منتج", "Add product")}</button>
        {errs.lines && <span role="alert" className="text-[13px] font-semibold text-sale">{errs.lines}</span>}
      </fieldset>
      <Field label={tr("ملاحظات (اختياري)", "Notes (optional)")} htmlFor="n-notes"><TextInput id="n-notes" value={f.notes} onChange={(v) => set("notes", v)} /></Field>
    </Modal>
  );
}

export default function Orders() {
  return <Suspense><OrdersInner /></Suspense>;
}
