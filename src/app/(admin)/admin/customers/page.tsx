"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownTrayIcon, ChatBubbleOvalLeftIcon, ChevronLeftIcon, ChevronRightIcon, PhoneIcon, UserGroupIcon, UserPlusIcon } from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { formatPrice } from "@/lib/i18n";
import type { Customer, Order } from "@/lib/types";
import { useAdmin } from "@/components/admin/AdminShell";
import { Badge, btn, Card, Chips, downloadCsv, Empty, Field, fmtDate, isMissingTable, Modal, PageHead, Pager, rowProps, SearchBox, SetupNotice, Skeleton, statusLabel, statusTone, Switch, TextInput, usePaged, useToast } from "@/components/admin/ui";

type Row = { phone: string; name: string; governorate: string; orders: Order[]; spent: number; last: string | null; info: Customer | null };
const PHONE_RE = /^01[0125][0-9]{8}$/;

export default function Customers() {
  const { tr, lang } = useAdmin();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [info, setInfo] = useState<Customer[]>([]);
  const [missing, setMissing] = useState(false);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"all" | "new" | "repeat" | "blocked">("all");
  const [view, setView] = useState<Row | null>(null);
  const [notes, setNotes] = useState("");
  const [block, setBlock] = useState(false);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", phone: "", email: "", notes: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = browserClient();
    const [o, c] = await Promise.all([sb.from("orders").select("*").order("created_at", { ascending: false }).limit(2000), sb.from("customers").select("*")]);
    setOrders((o.data ?? []) as Order[]);
    setMissing(isMissingTable(c.error));
    setInfo((c.data ?? []) as Customer[]);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo<Row[]>(() => {
    const m = new Map<string, Row>();
    for (const o of orders ?? []) {
      const r = m.get(o.phone) ?? { phone: o.phone, name: o.customer_name, governorate: o.governorate, orders: [], spent: 0, last: o.created_at, info: null };
      r.orders.push(o);
      if (o.status !== "cancelled") r.spent += Number(o.total);
      m.set(o.phone, r);
    }
    for (const c of info) {
      const r = m.get(c.phone) ?? { phone: c.phone, name: c.name ?? "—", governorate: "—", orders: [], spent: 0, last: null, info: null };
      r.info = c;
      if (c.name) r.name = c.name;
      m.set(c.phone, r);
    }
    return [...m.values()].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  }, [orders, info]);

  const isNew = (r: Row) => r.orders.length <= 1;
  const counts = { all: rows.length, new: rows.filter(isNew).length, repeat: rows.filter((r) => r.orders.length > 1).length, blocked: rows.filter((r) => r.info?.block_cod).length };
  const visible = rows.filter((r) => {
    if (tab === "new" && !isNew(r)) return false;
    if (tab === "repeat" && r.orders.length < 2) return false;
    if (tab === "blocked" && !r.info?.block_cod) return false;
    const s = q.trim().toLowerCase();
    return !s || r.name.toLowerCase().includes(s) || r.phone.includes(s);
  });

  function openView(r: Row) { setView(r); setNotes(r.info?.notes ?? ""); setBlock(!!r.info?.block_cod); }

  async function saveView() {
    if (!view) return;
    setBusy(true);
    const { error } = await browserClient().from("customers").upsert({ phone: view.phone, name: view.name, notes: notes.trim() || null, block_cod: block });
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("الملاحظات محتاجة تحديث قاعدة البيانات الأول.", "Notes need the database update first.") : tr("مقدرناش نحفظ.", "Couldn't save."), "err");
    toast(tr("اتحفظت بيانات العميل", "Customer saved"));
    setView(null);
    void load();
  }

  async function add() {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = tr("الاسم مطلوب", "Name is required");
    const phone = f.phone.replace(/\s/g, "");
    if (!PHONE_RE.test(phone)) e.phone = tr("رقم موبايل مصري من 11 رقم", "An 11-digit Egyptian mobile number");
    else if (rows.some((r) => r.phone === phone)) e.phone = tr("العميل ده موجود بالفعل", "This customer already exists");
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = tr("الإيميل مش صحيح", "The email isn't valid");
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const { error } = await browserClient().from("customers").insert({ phone, name: f.name.trim(), email: f.email.trim() || null, notes: f.notes.trim() || null });
    setBusy(false);
    if (error) return toast(isMissingTable(error) ? tr("إضافة العملاء محتاجة تحديث قاعدة البيانات الأول.", "Adding customers needs the database update first.") : tr("مقدرناش نضيف العميل.", "Couldn't add the customer."), "err");
    toast(tr("العميل اتضاف", "Customer added"));
    setAdding(false);
    setF({ name: "", phone: "", email: "", notes: "" });
    void load();
  }

  function exportCsv() {
    const out: (string | number)[][] = [["name", "phone", "governorate", "orders", "spent", "last_order", "cod_blocked"]];
    visible.forEach((r) => out.push([r.name, r.phone, r.governorate, r.orders.length, r.spent, r.last ?? "", r.info?.block_cod ? "yes" : "no"]));
    downloadCsv(`customers-${new Date().toISOString().slice(0, 10)}.csv`, out);
  }

  const paged = usePaged(visible, `${q}|${tab}`);
  const ChevronIcon = lang === "ar" ? ChevronLeftIcon : ChevronRightIcon;
  const status = (r: Row) => (r.info?.block_cod ? <Badge className="bg-[#F8E3DD] text-[#8E3420]">{tr("ممنوع من الدفع عند الاستلام", "COD blocked")}</Badge> : isNew(r) ? <Badge className="bg-[#E4ECFA] text-[#20408F]">{tr("جديد", "New")}</Badge> : <Badge className="bg-ok-bg text-ok">{tr("نشط", "Active")}</Badge>);

  return (
    <>
      <PageHead title={tr("العملاء", "Customers")} actions={<>
        <button type="button" onClick={exportCsv} className={btn.secondary}><ArrowDownTrayIcon className="size-[18px]" />{tr("تصدير CSV", "Export CSV")}</button>
        <button type="button" onClick={() => { setErrs({}); setAdding(true); }} className={btn.primary}><UserPlusIcon className="size-[18px]" />{tr("عميل جديد", "New customer")}</button>
      </>} />
      {missing && <SetupNotice tr={tr} />}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder={tr("بحث بالاسم أو الموبايل…", "Search by name or mobile…")} label={tr("بحث في العملاء", "Search customers")} />
        <Chips label={tr("فلترة العملاء", "Filter customers")} value={tab} onChange={setTab} items={[{ key: "all", label: tr("الكل", "All"), count: counts.all }, { key: "new", label: tr("جداد", "New"), count: counts.new }, { key: "repeat", label: tr("متكررين", "Repeat"), count: counts.repeat }, { key: "blocked", label: tr("ممنوعين من الدفع عند الاستلام", "COD blocked"), count: counts.blocked }]} />
      </div>
      <Card className="!p-0 overflow-hidden">
        {!orders ? <div className="p-5"><Skeleton /></div> : visible.length === 0 ? <Empty icon={<UserGroupIcon className="size-7" />} title={rows.length ? tr("مفيش عملاء بالفلتر ده", "No customers match") : tr("لسه مفيش عملاء", "No customers yet")} /> : (
          <table className="w-full border-collapse text-[15px]">
            <thead className="hidden bg-soft text-sm text-muted md:table-header-group"><tr>{[tr("العميل", "Customer"), tr("المحافظة", "Governorate"), tr("الطلبات", "Orders"), tr("إجمالي الشراء", "Spent"), tr("آخر طلب", "Last order"), tr("الحالة", "Status"), ""].map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {paged.slice.map((r) => (
                <tr key={r.phone} {...rowProps(() => openView(r), tr(`عرض ${r.name}`, `View ${r.name}`), "grid grid-cols-[1fr_auto] gap-1 border-t border-line px-4 py-3 md:table-row md:p-0")}>
                  <td className="md:px-4 md:py-3"><span className="flex flex-col"><b>{r.name}</b><span className="text-sm text-muted" dir="ltr">{r.phone}</span></span></td>
                  <td className="hidden md:table-cell md:px-4 md:py-3">{r.governorate}</td>
                  <td className="text-sm md:px-4 md:py-3 md:text-[15px]">{tr(`${r.orders.length} طلب`, `${r.orders.length} orders`)}</td>
                  <td className="hidden md:table-cell md:px-4 md:py-3">{formatPrice(r.spent, lang)}</td>
                  <td className="hidden text-muted md:table-cell md:px-4 md:py-3">{r.last ? fmtDate(r.last, lang, false) : "—"}</td>
                  <td className="md:px-4 md:py-3">{status(r)}</td>
                  <td className="justify-self-end text-muted md:px-4 md:py-3"><ChevronIcon className="size-5" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {orders && <Pager {...paged} onPage={paged.setPage} tr={tr} />}
      </Card>

      <Modal open={!!view} onClose={() => setView(null)} busy={busy} width={620} title={view?.name ?? ""} footer={<>
        <button type="button" onClick={() => setView(null)} disabled={busy} className={btn.secondary}>{tr("إغلاق", "Close")}</button>
        <button type="button" onClick={saveView} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : tr("حفظ", "Save")}</button>
      </>}>
        {view && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[15px]">
              <span dir="ltr">{view.phone}</span>
              <a href={`tel:${view.phone}`} className={btn.secondary}><PhoneIcon className="size-4" />{tr("اتصال", "Call")}</a>
              <a href={`https://wa.me/2${view.phone}`} target="_blank" rel="noreferrer" className={btn.secondary}><ChatBubbleOvalLeftIcon className="size-4" />{tr("واتساب", "WhatsApp")}</a>
            </div>
            <dl className="m-0 grid grid-cols-3 gap-2 text-center">
              {[[tr("الطلبات", "Orders"), String(view.orders.length)], [tr("إجمالي الشراء", "Spent"), formatPrice(view.spent, lang)], [tr("المحافظة", "Governorate"), view.governorate]].map(([k, v]) => <div key={k} className="rounded-xl bg-soft p-3"><dt className="text-xs text-muted">{k}</dt><dd className="m-0 mt-1 font-bold">{v}</dd></div>)}
            </dl>
            {view.orders.length > 0 && (
              <div>
                <h3 className="m-0 mb-2 text-[15px] font-bold">{tr("الطلبات", "Orders")}</h3>
                <ul className="m-0 flex list-none flex-col divide-y divide-line rounded-xl border border-line p-0">
                  {view.orders.slice(0, 8).map((o) => (
                    <li key={o.id}><Link href={`/admin/orders?id=${o.id}`} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-soft"><b>#{o.order_number}</b><span className="text-muted">{fmtDate(o.created_at, lang, false)}</span><Badge className={statusTone[o.status]}>{statusLabel(o.status, tr)}</Badge><span className="font-semibold">{formatPrice(Number(o.total), lang)}</span></Link></li>
                  ))}
                </ul>
              </div>
            )}
            <Field label={tr("ملاحظات داخلية", "Internal notes")} hint={tr("بتظهر لفريق المتجر بس", "Only visible to the store team")} htmlFor="cv-notes"><textarea id="cv-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border-[1.5px] border-line-2 px-3.5 py-2.5 text-[15px]" /></Field>
            <div className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-soft px-3">
              <span className="flex flex-col"><span className="text-[15px] font-semibold">{tr("منع الدفع عند الاستلام", "Block cash on delivery")}</span><span className="text-xs text-muted">{tr("مفيد لو العميل رفض استلام طلبات قبل كده", "Useful if they refused deliveries before")}</span></span>
              <Switch on={block} onChange={setBlock} label={tr("منع الدفع عند الاستلام", "Block cash on delivery")} />
            </div>
          </>
        )}
      </Modal>

      <Modal open={adding} onClose={() => setAdding(false)} busy={busy} title={tr("عميل جديد", "New customer")} footer={<>
        <button type="button" onClick={() => setAdding(false)} disabled={busy} className={btn.secondary}>{tr("إلغاء", "Cancel")}</button>
        <button type="button" onClick={add} disabled={busy} className={btn.primary}>{busy ? tr("بنضيف…", "Adding…") : tr("إضافة العميل", "Add customer")}</button>
      </>}>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label={tr("الاسم", "Name")} required error={errs.name} htmlFor="na-name"><TextInput id="na-name" value={f.name} onChange={(v) => setF({ ...f, name: v })} error={errs.name} /></Field>
          <Field label={tr("الموبايل", "Mobile")} required error={errs.phone} htmlFor="na-phone"><TextInput id="na-phone" type="tel" inputMode="numeric" value={f.phone} onChange={(v) => setF({ ...f, phone: v })} error={errs.phone} placeholder="01X XXXX XXXX" ltr /></Field>
          <Field label={tr("الإيميل (اختياري)", "Email (optional)")} error={errs.email} span htmlFor="na-email"><TextInput id="na-email" type="email" value={f.email} onChange={(v) => setF({ ...f, email: v })} error={errs.email} ltr /></Field>
          <Field label={tr("ملاحظات (اختياري)", "Notes (optional)")} span htmlFor="na-notes"><TextInput id="na-notes" value={f.notes} onChange={(v) => setF({ ...f, notes: v })} /></Field>
        </div>
      </Modal>
    </>
  );
}
