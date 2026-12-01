"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowPathIcon, ClockIcon, MinusCircleIcon, PencilSquareIcon, PlusCircleIcon } from "@heroicons/react/24/outline";
import { browserClient } from "@/lib/supabase";
import { useAdmin } from "@/components/admin/AdminShell";
import { btn, Card, Chips, Empty, fmtDate, isMissingTable, Modal, PAGE_SIZE, PageHead, Pager, rowProps, SearchBox, Select, SetupNotice, Skeleton, statusLabel } from "@/components/admin/ui";
import { SOURCE_NAME, type OrderSource } from "@/components/admin/OrderSource";
import type { OrderStatus } from "@/lib/types";

type Log = { id: number; created_at: string; actor: string | null; actor_label: string | null; action: "insert" | "update" | "delete"; entity: string; entity_id: string | null; label: string | null; changes: Record<string, unknown> | null };
type Action = "all" | "insert" | "update" | "delete";

const ENTITY: Record<string, [string, string]> = {
  orders: ["الطلبات", "Orders"], products: ["المنتجات", "Products"], categories: ["الأقسام", "Categories"], reviews: ["التقييمات", "Reviews"], coupons: ["الكوبونات", "Coupons"],
  shipping_zones: ["مناطق التوصيل", "Delivery areas"], store_settings: ["الإعدادات", "Settings"], admins: ["فريق العمل", "Team"], customers: ["العملاء", "Customers"],
};
const SETTING: Record<string, [string, string]> = { store: ["بيانات المتجر", "Store details"], storefront: ["واجهة المتجر", "Storefront"], offers: ["العروض التلقائية", "Automatic offers"] };
const FIELD: Record<string, [string, string]> = {
  status: ["الحالة", "Status"], customer_name: ["اسم العميل", "Customer name"], phone: ["الموبايل", "Mobile"], address: ["العنوان", "Address"], area: ["المنطقة", "Area"], governorate: ["المحافظة", "Governorate"], zone_id: ["منطقة التوصيل", "Delivery area"],
  notes: ["ملاحظات", "Notes"], total: ["الإجمالي", "Total"], subtotal: ["المجموع", "Subtotal"], shipping: ["التوصيل", "Delivery"], discount: ["الخصم", "Discount"], payment_status: ["حالة الدفع", "Payment status"], confirmed_at: ["التأكيد", "Confirmation"], edited_at: ["آخر تعديل", "Last edit"],
  cancel_reason: ["سبب الإلغاء", "Cancel reason"], source: ["المنصة", "Platform"], name_ar: ["الاسم بالعربي", "Arabic name"], name_en: ["الاسم بالإنجليزي", "English name"], price: ["السعر", "Price"], compare_price: ["السعر قبل الخصم", "Compare price"], is_active: ["ظاهر", "Visible"],
  is_featured: ["مميز", "Featured"], is_new: ["جديد", "New"], category_id: ["القسم", "Category"], parent_id: ["القسم الأب", "Parent"], sort: ["الترتيب", "Order"], pinned: ["مثبّت", "Pinned"], reply: ["الرد", "Reply"], rating: ["التقييم", "Rating"], body: ["النص", "Text"],
  code: ["الكود", "Code"], value: ["القيمة", "Value"], fee: ["مصاريف التوصيل", "Fee"], free_over: ["مجاني فوق", "Free over"], role: ["الصلاحية", "Role"], block_cod: ["ممنوع من الدفع عند الاستلام", "COD blocked"], name: ["الاسم", "Name"],
  payments: ["طرق الدفع", "Payment methods"], policies: ["السياسات", "Policies"], tiktok: ["تيك توك", "TikTok"], instagram: ["إنستجرام", "Instagram"], facebook: ["فيسبوك", "Facebook"], whatsapp: ["واتساب", "WhatsApp"], email: ["الإيميل", "Email"],
  rules: ["العروض التلقائية", "Automatic offers"], firstOrder: ["خصم أول طلب", "First-order discount"], slides: ["البانر", "Banner"], sections: ["أقسام الرئيسية", "Home sections"], faq: ["الأسئلة الشائعة", "FAQ"], returnDays: ["أيام الإرجاع", "Return days"],
};

export default function Logs() {
  const { tr, lang } = useAdmin();
  const [rows, setRows] = useState<Log[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState<Action>("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [missing, setMissing] = useState(false);
  const [view, setView] = useState<Log | null>(null);
  const [busy, setBusy] = useState(false);

  // debounce the search box
  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- new filter → first page
  useEffect(() => setPage(1), [entity, action, query]);

  const load = useCallback(async () => {
    setBusy(true);
    let req = browserClient().from("admin_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (entity) req = req.eq("entity", entity);
    if (action !== "all") req = req.eq("action", action);
    if (query) req = req.or(`label.ilike.%${query.replace(/[%,()]/g, "")}%,actor_label.ilike.%${query.replace(/[%,()]/g, "")}%`);
    const { data, count, error } = await req;
    setBusy(false);
    setMissing(isMissingTable(error));
    setRows((data ?? []) as Log[]);
    setTotal(count ?? 0);
  }, [page, entity, action, query]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch the current page
  useEffect(() => { void load(); }, [load]);

  const L = (m: [string, string] | undefined, fallback: string) => (m ? m[lang === "ar" ? 0 : 1] : fallback);
  const name = (r: Log) => (r.entity === "store_settings" && r.label ? L(SETTING[r.label], r.label) : r.label ?? "");
  const who = (r: Log) => r.actor_label ?? (r.actor ? tr("عضو", "Member") : tr("العميل من المتجر", "Customer (store)"));
  const verb = (r: Log) => {
    const e = r.entity;
    if (r.action === "insert") return e === "orders" ? (r.actor ? tr("سجّل طلب", "logged order") : tr("طلب جديد من المتجر", "new store order")) : tr("أضاف", "added");
    if (r.action === "delete") return tr("حذف", "deleted");
    if (e === "orders" && r.changes?.status) return tr("غيّر حالة الطلب", "changed order status");
    if (e === "orders" && r.changes?.confirmed_at) return tr("بعت تأكيد الطلب", "sent order confirmation");
    return tr("عدّل", "edited");
  };
  const fmt = (k: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "—";
    if (k === "status" && typeof v === "string") return statusLabel(v as OrderStatus, tr) ?? v;
    if (k === "source" && typeof v === "string") return L(SOURCE_NAME[v as OrderSource], v);
    if (typeof v === "boolean") return v ? tr("أيوه", "Yes") : tr("لأ", "No");
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDate(v, lang);
    if (typeof v === "object") return tr("قائمة / بيانات", "List / data");
    return String(v);
  };
  const summary = (r: Log) => {
    const c = r.changes;
    if (!c) return null;
    if (r.entity === "store_settings") return Object.keys(c).map((k) => L(FIELD[k], k)).join("، ");
    if (c.status && Array.isArray(c.status)) return `${fmt("status", c.status[0])} ${lang === "ar" ? "←" : "→"} ${fmt("status", c.status[1])}`;
    return Object.keys(c).slice(0, 4).map((k) => L(FIELD[k], k)).join("، ") + (Object.keys(c).length > 4 ? "…" : "");
  };
  const actIcon = { insert: [PlusCircleIcon, "bg-ok-bg text-ok"], update: [PencilSquareIcon, "bg-[#E4ECFA] text-[#20408F]"], delete: [MinusCircleIcon, "bg-[#F8E3DD] text-[#8E3420]"] } as const;
  const day = (iso: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
  const time = (iso: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  return (
    <>
      <PageHead title={tr("سجل النشاط", "Activity log")} sub={tr("كل تعديل في لوحة التحكم مين عمله وإمتى — الطلبات والمنتجات والإعدادات والفريق.", "Who changed what in the admin, and when — orders, products, settings and the team.")} actions={<button type="button" onClick={() => void load()} disabled={busy} className={btn.secondary}><ArrowPathIcon className={`size-[18px] ${busy ? "animate-spin" : ""}`} />{tr("تحديث", "Refresh")}</button>} />
      {missing && <SetupNotice tr={tr} />}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder={tr("بحث برقم الطلب أو الاسم أو العضو…", "Search by order, name or member…")} label={tr("بحث في السجل", "Search the log")} count={tr(`${total} نتيجة`, `${total} results`)} />
        <Select pill value={entity} onChange={setEntity} label={tr("القسم", "Section")} searchable={false} options={[{ value: "", label: tr("كل الأقسام", "All sections") }, ...Object.entries(ENTITY).map(([k, v]) => ({ value: k, label: L(v, k) }))]} />
        <Chips label={tr("نوع العملية", "Action")} value={action} onChange={setAction} items={[{ key: "all", label: tr("الكل", "All") }, { key: "insert", label: tr("إضافة", "Added") }, { key: "update", label: tr("تعديل", "Edited") }, { key: "delete", label: tr("حذف", "Deleted") }]} />
      </div>

      <Card className="!p-0 overflow-hidden">
        {!rows ? <div className="p-5"><Skeleton /></div> : rows.length === 0 ? (
          <Empty icon={<ClockIcon className="size-7" />} title={entity || action !== "all" || query ? tr("مفيش نشاط بالفلتر ده", "No activity matches") : tr("لسه مفيش نشاط", "No activity yet")} text={tr("أي تعديل من النهارده هيتسجّل هنا لوحده.", "Every change from now on is recorded here automatically.")} />
        ) : (
          <ol className={`m-0 list-none p-0 transition-opacity ${busy ? "opacity-60" : ""}`}>
            {rows.map((r, idx) => {
              const d = day(r.created_at);
              const head = idx === 0 || d !== day(rows[idx - 1].created_at);
              const [Icon, tone] = actIcon[r.action];
              const sum = summary(r);
              return (
                <li key={r.id}>
                  {head && <h2 className="m-0 border-t border-line bg-soft px-4 py-2 text-xs font-bold text-muted first:border-t-0">{d}</h2>}
                  <div {...rowProps(() => setView(r), tr(`تفاصيل: ${verb(r)} ${name(r)}`, `Details: ${verb(r)} ${name(r)}`), "flex items-center gap-3 border-t border-line px-4 py-3")}>
                    <span className={`flex size-10 flex-none items-center justify-center rounded-full ${tone}`}><Icon className="size-5" /></span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[15px]"><b>{who(r)}</b> <span className="text-muted">{verb(r)}</span> <b>{name(r)}</b></span>
                      <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted"><span className="rounded-full bg-soft px-2 text-xs font-semibold text-text">{L(ENTITY[r.entity], r.entity)}</span>{sum && <span className="truncate">{sum}</span>}</span>
                    </span>
                    <span className="flex-none text-sm text-muted">{time(r.created_at)}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <Pager page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} onPage={setPage} tr={tr} />
      </Card>

      <Modal open={!!view} onClose={() => setView(null)} width={600} title={view ? `${verb(view)} ${name(view)}` : ""} footer={<button type="button" onClick={() => setView(null)} className={btn.secondary}>{tr("إغلاق", "Close")}</button>}>
        {view && (
          <>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl bg-soft p-3.5 text-[15px]">
              <dt className="text-muted">{tr("مين", "Who")}</dt><dd className="m-0 font-semibold">{who(view)}</dd>
              <dt className="text-muted">{tr("إمتى", "When")}</dt><dd className="m-0">{fmtDate(view.created_at, lang)}</dd>
              <dt className="text-muted">{tr("القسم", "Section")}</dt><dd className="m-0">{L(ENTITY[view.entity], view.entity)}</dd>
            </dl>
            {view.changes && view.entity !== "store_settings" ? (
              <table className="w-full border-collapse overflow-hidden rounded-xl border border-line text-sm">
                <thead className="bg-soft text-muted"><tr><th scope="col" className="px-3 py-2 text-start font-semibold">{tr("الخانة", "Field")}</th><th scope="col" className="px-3 py-2 text-start font-semibold">{tr("قبل", "Before")}</th><th scope="col" className="px-3 py-2 text-start font-semibold">{tr("بعد", "After")}</th></tr></thead>
                <tbody>
                  {Object.entries(view.changes).map(([k, v]) => {
                    const [a, b] = Array.isArray(v) ? v : [undefined, v];
                    return <tr key={k} className="border-t border-line align-top"><th scope="row" className="px-3 py-2 text-start font-semibold">{L(FIELD[k], k)}</th><td className="px-3 py-2 text-muted line-through decoration-sale/50">{fmt(k, a)}</td><td className="px-3 py-2 font-semibold">{fmt(k, b)}</td></tr>;
                  })}
                </tbody>
              </table>
            ) : view.changes ? (
              <p className="m-0 text-[15px]">{tr("الأجزاء اللي اتغيّرت: ", "Changed parts: ")}<b>{summary(view)}</b></p>
            ) : <p className="m-0 text-[15px] text-muted">{view.action === "delete" ? tr("العنصر اتحذف نهائياً.", "The item was deleted permanently.") : tr("عنصر جديد اتضاف.", "A new item was added.")}</p>}
          </>
        )}
      </Modal>
    </>
  );
}
