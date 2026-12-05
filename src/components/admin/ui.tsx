"use client";

import { createContext, use, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { OrderStatus } from "@/lib/types";

/* ---------------- tokens ---------------- */

export const btn = {
  primary: "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white transition hover:bg-ink-2 active:scale-[0.98] disabled:opacity-50",
  secondary: "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-[1.5px] border-line bg-white px-[18px] text-sm font-semibold text-text transition-colors hover:border-line-2 disabled:opacity-50",
  danger: "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-sale px-5 text-sm font-semibold text-white transition hover:bg-[#9a3a23] disabled:opacity-50",
  ghost: "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold text-text hover:bg-soft disabled:opacity-50",
  icon: "inline-flex size-10 items-center justify-center rounded-full text-text hover:bg-soft disabled:opacity-35",
};
export const inputCls =
  "h-[46px] w-full min-w-0 rounded-xl border-[1.5px] border-line-2 bg-white px-3.5 text-[15px] text-text placeholder:text-[#8A8A8A] focus:border-ink focus:outline-none aria-invalid:border-sale";

export const STATUSES: OrderStatus[] = ["new", "packed", "shipped", "delivered", "returned", "cancelled"];
export const statusLabel = (s: OrderStatus, tr: (a: string, e: string) => string) =>
  ({ new: tr("جديد", "New"), packed: tr("اتجهّز", "Packed"), shipped: tr("اتشحن", "Shipped"), delivered: tr("اتسلّم", "Delivered"), cancelled: tr("ملغي", "Cancelled"), returned: tr("مرتجع", "Returned") })[s];
export const statusTone: Record<OrderStatus, string> = {
  new: "bg-[#E4ECFA] text-[#20408F]",
  packed: "bg-[#FBEFD5] text-[#7A5300]",
  shipped: "bg-[#EFEBE2] text-[#3A4450]",
  delivered: "bg-ok-bg text-ok",
  cancelled: "bg-[#F8E3DD] text-[#8E3420]",
  returned: "bg-[#EDE4F5] text-[#5B2A9D]",
};

export function fmtDate(iso: string, lang: "ar" | "en", withTime = true) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { hour: "numeric", minute: "2-digit" }).format(d);
  if (same(d, today)) return withTime ? `${lang === "ar" ? "النهارده" : "Today"} ${time}` : lang === "ar" ? "النهارده" : "Today";
  if (same(d, y)) return withTime ? `${lang === "ar" ? "امبارح" : "Yesterday"} ${time}` : lang === "ar" ? "امبارح" : "Yesterday";
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) }).format(d);
}

/** Missing-table errors mean the database update hasn't been run yet. */
export const isMissingTable = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" || /does not exist|schema cache/i.test(e.message ?? ""));

/* ---------------- toast ---------------- */

type Toast = { id: number; text: string; tone: "ok" | "err"; action?: { label: string; run: () => void } };
const ToastCtx = createContext<(text: string, tone?: "ok" | "err", action?: Toast["action"]) => void>(() => {});
export const useToast = () => use(ToastCtx);

export function ToastHost({ children, closeLabel }: { children: ReactNode; closeLabel: string }) {
  const [t, setT] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: string, tone: "ok" | "err" = "ok", action?: Toast["action"]) => {
    if (timer.current) clearTimeout(timer.current);
    setT({ id: Date.now(), text, tone, action });
    timer.current = setTimeout(() => setT(null), action ? 7000 : tone === "err" ? 6000 : 4000);
  }, []);
  return (
    <ToastCtx value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-5 z-[70] flex justify-center md:inset-x-auto md:end-6">
        {t && (
          <div key={t.id} role={t.tone === "err" ? "alert" : "status"} className={`animate-slide-up pointer-events-auto flex max-w-[520px] items-center gap-3 rounded-2xl py-2 ps-5 pe-2 text-[15px] text-white shadow-xl ${t.tone === "err" ? "bg-[#8E3420]" : "bg-text"}`}>
            <span className="py-2">{t.text}</span>
            {t.action && <button type="button" onClick={() => { t.action!.run(); setT(null); }} className="min-h-10 shrink-0 px-2 font-semibold text-gold-light">{t.action.label}</button>}
            <button type="button" onClick={() => setT(null)} aria-label={closeLabel} className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10"><XMarkIcon className="size-[18px]" /></button>
          </div>
        )}
      </div>
    </ToastCtx>
  );
}

/* ---------------- layout bits ---------------- */

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="m-0 text-[26px] font-bold md:text-[30px]">{title}</h1>
        {sub && <p className="m-0 text-[15px] text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className = "", children, ...rest }: React.HTMLAttributes<HTMLElement> & { className?: string }) {
  return <section {...rest} className={`rounded-2xl border border-line bg-white p-5 md:p-6 ${className}`}>{children}</section>;
}

export function Badge({ className = "bg-soft text-text", children }: { className?: string; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>{children}</span>;
}

export function SetupNotice({ tr }: { tr: (a: string, e: string) => string }) {
  return (
    <div role="status" className="mb-5 flex items-start gap-3 rounded-2xl border border-[#F0D9A8] bg-[#FDF6E7] p-4 text-sm text-[#6B4F12]">
      <ExclamationTriangleIcon className="size-5 flex-none" />
      <span>{tr("الجزء ده محتاج تحديث قاعدة البيانات الأول (ملف supabase/migrations/20261201_design_v2.sql). لحد ما يتشغّل، التغييرات هنا مش هتتحفظ.", "This section needs the database update first (supabase/migrations/20261201_design_v2.sql). Until it runs, changes here won't be saved.")}</span>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, label, count, flat }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; count?: string; flat?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className={`group relative flex h-11 min-w-0 max-w-[320px] flex-[1_1_220px] items-center gap-2 rounded-full border-[1.5px] px-4 transition-colors focus-within:border-ink focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(22,33,42,0.06)] ${flat ? "border-transparent bg-soft hover:border-line" : "border-line bg-white shadow-[0_1px_2px_rgba(22,33,42,0.04)] hover:border-line-2"}`}>
      <MagnifyingGlassIcon className="size-5 flex-none text-muted transition-colors group-focus-within:text-ink" />
      <input ref={ref} type="search" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && value) { e.stopPropagation(); onChange(""); } }} placeholder={placeholder} aria-label={label} className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-text placeholder:text-[#8A8A8A] focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
      {value ? (
        <>
          {count && <span className="hidden flex-none text-xs font-semibold text-muted sm:inline" aria-live="polite">{count}</span>}
          <button type="button" onClick={() => { onChange(""); ref.current?.focus(); }} aria-label="×" title="Esc" className="flex size-8 flex-none items-center justify-center rounded-full bg-soft text-muted hover:bg-line hover:text-text"><XMarkIcon className="size-4" /></button>
        </>
      ) : <kbd aria-hidden="true" className="hidden h-6 min-w-6 flex-none items-center justify-center rounded-md border border-line bg-soft px-1.5 font-sans text-xs font-semibold text-muted md:flex">/</kbd>}
    </div>
  );
}

/* ---------------- custom dropdown ---------------- */

export type Opt = { value: string; label: string; hint?: string; group?: string; indent?: boolean; disabled?: boolean };

export function Select({ id, value, onChange, options, placeholder = "—", label, invalid, disabled, pill, searchable, searchPlaceholder = "…", className = "", empty = "—" }: {
  id?: string; value: string; onChange: (v: string) => void; options: Opt[]; placeholder?: string; label?: string; invalid?: boolean; disabled?: boolean; pill?: boolean; searchable?: boolean; searchPlaceholder?: string; className?: string; empty?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [act, setAct] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const lid = useId();
  const cur = options.find((o) => o.value === value);
  const showSearch = searchable ?? options.length > 8;
  const shown = q ? options.filter((o) => `${o.label} ${o.hint ?? ""} ${o.group ?? ""}`.toLowerCase().includes(q.toLowerCase())) : options;
  const pickable = shown.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    if (showSearch) search.current?.focus(); else list.current?.focus();
    list.current?.querySelector<HTMLElement>("[aria-selected='true']")?.scrollIntoView({ block: "nearest" });
  }, [open, showSearch]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i='${act}']`)?.scrollIntoView({ block: "nearest" }); }, [act]);

  const openList = () => { if (disabled) return; setQ(""); setAct(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const choose = (o: Opt) => { if (o.disabled) return; onChange(o.value); setOpen(false); btnRef.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btnRef.current?.focus(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const pos = pickable.indexOf(act);
      const next = e.key === "ArrowDown" ? pickable[Math.min(pickable.length - 1, pos + 1)] : pickable[Math.max(0, pos - 1)];
      if (next !== undefined) setAct(next);
    }
    if (e.key === "Enter" && shown[act]) { e.preventDefault(); choose(shown[act]); }
    if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={wrap} className={`relative min-w-0 ${pill ? "w-full sm:w-auto" : "w-full"} ${className}`}>
      <button ref={btnRef} id={id} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={lid} aria-label={label}
        onClick={() => (open ? setOpen(false) : openList())} onKeyDown={(e) => { if (["ArrowDown", "ArrowUp"].includes(e.key) && !open) { e.preventDefault(); openList(); } }}
        className={`flex w-full min-w-0 items-center gap-2 border-[1.5px] bg-white text-start text-[15px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${pill ? "h-11 min-w-[170px] rounded-full px-4 font-semibold" : "h-[46px] rounded-xl px-3.5"} ${open ? "border-ink bg-white shadow-[0_0_0_4px_rgba(22,33,42,0.06)]" : invalid ? "border-sale" : pill ? "border-line bg-white hover:border-line-2" : "border-line-2 hover:border-ink/40"}`}>
        <span className={`min-w-0 flex-1 truncate ${cur ? "text-text" : "text-[#8A8A8A]"}`}>{cur ? (cur.indent && cur.group ? `${cur.group} › ${cur.label}` : cur.label) : placeholder}</span>
        {cur?.hint && !pill && <span className="hidden flex-none text-xs text-muted sm:inline">{cur.hint}</span>}
        <ChevronDownIcon className={`size-[18px] flex-none text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div onKeyDown={onKey} className="animate-fade-in absolute inset-x-0 top-[calc(100%+6px)] z-[70] min-w-[220px] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_16px_40px_-12px_rgba(22,33,42,0.28)]">
          {showSearch && (
            <div className="flex items-center gap-2 border-b border-line px-3">
              <MagnifyingGlassIcon className="size-[18px] text-muted" />
              <input ref={search} value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }} placeholder={searchPlaceholder} aria-label={searchPlaceholder} aria-controls={lid} className="h-11 min-w-0 flex-1 bg-transparent text-[15px] focus:outline-none" />
            </div>
          )}
          <ul ref={list} id={lid} role="listbox" tabIndex={-1} aria-label={label} aria-activedescendant={act >= 0 ? `${lid}-${act}` : undefined} className="m-0 max-h-72 list-none overflow-y-auto p-1.5 focus:outline-none">
            {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted">{empty}</li>}
            {shown.map((o, i) => {
              const head = o.group && !o.indent && o.group !== shown[i - 1]?.group ? o.group : null;
              const sel = o.value === value;
              return (
                <li key={o.value || "_"} role="presentation">
                  {head && <span className="block px-3 pt-2.5 pb-1 text-[11px] font-bold tracking-wide text-muted uppercase">{head}</span>}
                  <div id={`${lid}-${i}`} data-i={i} role="option" aria-selected={sel} aria-disabled={o.disabled || undefined} onMouseEnter={() => !o.disabled && setAct(i)} onClick={() => choose(o)}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-[15px] ${o.indent ? "ps-6" : ""} ${o.disabled ? "cursor-not-allowed opacity-40" : ""} ${act === i ? "bg-soft" : ""} ${sel ? "font-semibold" : ""}`}>
                    {o.indent && <span aria-hidden="true" className="h-px w-2.5 bg-line-2" />}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.hint && <span className="flex-none text-xs text-muted">{o.hint}</span>}
                    {sel && <CheckIcon className="size-[18px] flex-none text-gold-text" />}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ---------------- pagination ---------------- */

export const PAGE_SIZE = 30;

/** Client-side paging; jumps back to page 1 whenever `resetKey` changes. */
export function usePaged<T>(items: T[], resetKey: string, size = PAGE_SIZE) {
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const page = state.key === resetKey ? state.page : 1;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(page, pages);
  return { page: p, pages, total: items.length, size, slice: items.slice((p - 1) * size, p * size), setPage: (n: number) => setState({ key: resetKey, page: n }) };
}

export function Pager({ page, pages, total, size = PAGE_SIZE, onPage, tr }: { page: number; pages: number; total: number; size?: number; onPage: (n: number) => void; tr: (a: string, e: string) => string }) {
  if (total <= size) return null;
  const from = (page - 1) * size + 1, to = Math.min(total, page * size);
  const nums: (number | "…")[] = [];
  for (let n = 1; n <= pages; n++) if (n === 1 || n === pages || Math.abs(n - page) <= 1) nums.push(n); else if (nums[nums.length - 1] !== "…") nums.push("…");
  const go = (n: number) => { onPage(n); document.querySelector("main")?.scrollIntoView({ block: "start" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return (
    <nav aria-label={tr("الصفحات", "Pages")} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <span className="text-sm text-muted">{tr(`عرض ${from}–${to} من ${total}`, `Showing ${from}–${to} of ${total}`)}</span>
      <span className="flex items-center gap-1">
        <button type="button" disabled={page === 1} onClick={() => go(page - 1)} aria-label={tr("الصفحة السابقة", "Previous page")} className={btn.icon}><ChevronLeftIcon className="size-5 rtl:rotate-180" /></button>
        {nums.map((n, i) => n === "…" ? <span key={`d${i}`} className="px-1 text-muted">…</span> : (
          <button key={n} type="button" onClick={() => go(n)} aria-current={n === page ? "page" : undefined} className={`min-h-10 min-w-10 rounded-full px-2 text-sm font-semibold ${n === page ? "bg-ink text-white" : "hover:bg-soft"}`}>{n}</button>
        ))}
        <button type="button" disabled={page === pages} onClick={() => go(page + 1)} aria-label={tr("الصفحة التالية", "Next page")} className={btn.icon}><ChevronRightIcon className="size-5 rtl:rotate-180" /></button>
      </span>
    </nav>
  );
}

/** Makes a table row open something on click / Enter, ignoring clicks on its own controls. */
export function rowProps(onOpen: () => void, label: string, extra = "") {
  return {
    tabIndex: 0,
    "aria-label": label,
    onClick: (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest("button,a,input,select,label,[role=switch]")) onOpen(); },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" && e.target === e.currentTarget) { e.preventDefault(); onOpen(); } },
    className: `cursor-pointer transition-colors hover:bg-soft/70 focus-visible:bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink ${extra}`,
  };
}

/** Primary filter for a list: a row of pills with counts, on its own line under the search row. */
export function Tabs<T extends string>({ items, value, onChange, label }: { items: { key: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar mb-5 flex gap-2 overflow-x-auto">
      {items.map((x) => {
        const on = value === x.key;
        return (
          <button key={x.key} type="button" role="tab" aria-selected={on} onClick={() => onChange(x.key)} className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] px-4 text-sm font-semibold transition-colors ${on ? "border-ink bg-ink text-white" : "border-line bg-white text-text hover:border-line-2"}`}>
            {x.label}{x.count !== undefined && <span className={on ? "text-white/75" : "text-muted"}>{x.count.toLocaleString()}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Search and dropdowns on one tidy row: search takes the room, dropdowns sit at the end. */
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-center gap-3">{children}</div>;
}

export function Chips<T extends string>({ items, value, onChange, label }: { items: { key: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar flex gap-2 overflow-x-auto">
      {items.map((x) => (
        <button key={x.key} type="button" aria-pressed={value === x.key} onClick={() => onChange(x.key)} className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] px-4 text-sm font-semibold ${value === x.key ? "border-ink bg-ink text-white" : "border-line bg-white text-text"}`}>
          {x.label}{x.count !== undefined && <span className={value === x.key ? "text-white/75" : "text-muted"}>{x.count.toLocaleString()}</span>}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`relative h-7 w-12 flex-none rounded-full transition-colors disabled:opacity-50 ${on ? "bg-ok" : "bg-line-2"}`}>
      <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${on ? "start-6" : "start-1"}`} />
    </button>
  );
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      {icon && <span className="flex size-14 items-center justify-center rounded-full bg-soft text-text">{icon}</span>}
      <p className="m-0 text-base font-semibold">{title}</p>
      {text && <p className="m-0 max-w-[420px] text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return <div className="flex flex-col gap-3" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-14" />)}</div>;
}

/* ---------------- form fields ---------------- */

export function Field({ label, error, hint, required, span, children, htmlFor }: { label: string; error?: string; hint?: string; required?: boolean; span?: boolean; children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className={`flex min-w-0 flex-col gap-1.5 text-sm font-semibold ${span ? "sm:col-span-2" : ""}`}>
      <span>{label}{required && <span aria-hidden="true" className="text-sale"> *</span>}</span>
      {children}
      {hint && !error && <span className="text-xs font-normal text-muted">{hint}</span>}
      {error && <span role="alert" className="text-[13px] font-semibold text-sale">{error}</span>}
    </label>
  );
}

export function TextInput({ id, value, onChange, error, ltr, ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & { id: string; value: string | number; onChange: (v: string) => void; error?: string; ltr?: boolean }) {
  return <input id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} dir={ltr ? "ltr" : undefined} className={`${inputCls} ${ltr ? "rtl:text-right" : ""}`} {...rest} />;
}

/* ---------------- modal ---------------- */

export function Modal({ open, onClose, title, children, footer, width = 560, intro, busy }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: number; intro?: string; busy?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // keep the latest handlers without re-running the open effect (which moves focus) on every keystroke
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => { closeRef.current = onClose; busyRef.current = busy; });

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = ref.current?.querySelector<HTMLElement>("input:not([type=hidden]),select,textarea,[data-autofocus]") ?? ref.current?.querySelector<HTMLElement>("button");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) closeRef.current();
      if (e.key === "Tab" && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')];
        if (!f.length) return;
        const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); opener.current?.focus?.(); };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => !busy && onClose()} className="animate-fade-in absolute inset-0 bg-[rgba(15,23,29,0.5)]" />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className="animate-slide-up relative flex max-h-[calc(100dvh-16px)] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.25)] sm:max-h-[calc(100dvh-32px)] sm:rounded-2xl" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between gap-3 border-b border-line py-3.5 ps-6 pe-3">
          <h2 id={id} className="m-0 text-xl font-bold">{title}</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label={document.documentElement.lang === "en" ? "Close" : "إغلاق"} className={btn.icon}><XMarkIcon className="size-5" /></button>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          {intro && <p className="m-0 text-[15px] text-muted">{intro}</p>}
          {children}
        </div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-white px-6 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ open, onClose, title, text, confirmLabel, cancelLabel, onConfirm, danger = true, busy, extra }: { open: boolean; onClose: () => void; title: string; text: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; danger?: boolean; busy?: boolean; extra?: ReactNode }) {
  return (
    <Modal open={open} onClose={onClose} title={title} width={460} busy={busy} footer={<>
      <button type="button" onClick={onClose} disabled={busy} className={btn.secondary}>{cancelLabel}</button>
      {extra}
      <button type="button" onClick={onConfirm} disabled={busy} className={danger ? btn.danger : btn.primary}>{confirmLabel}</button>
    </>}>
      <p className="m-0 text-[15px] leading-relaxed text-body">{text}</p>
    </Modal>
  );
}

/* ---------------- unsaved changes bar ---------------- */

export function SaveBar({ dirty, busy, onSave, onDiscard, tr }: { dirty: boolean; busy: boolean; onSave: () => void; onDiscard: () => void; tr: (a: string, e: string) => string }) {
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  if (!dirty) return null;
  return (
    <>
    <div aria-hidden="true" className="h-24" />
    <div className="animate-slide-up fixed inset-x-0 bottom-4 z-40 mx-auto flex w-[min(640px,calc(100%-32px))] flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white py-2.5 ps-4 pe-2.5 shadow-[0_12px_32px_-8px_rgba(22,33,42,0.25)]">
      <span className="flex items-center gap-2.5 text-[15px] font-semibold text-text"><span aria-hidden="true" className="size-2.5 rounded-full bg-[#E0A526] shadow-[0_0_0_4px_#FBEFD5]" />{tr("فيه تغييرات لسه ما اتحفظتش", "You have unsaved changes")}</span>
      <div className="flex gap-2">
        <button type="button" onClick={onDiscard} disabled={busy} className={btn.ghost}>{tr("تراجع", "Discard")}</button>
        <button type="button" onClick={onSave} disabled={busy} className={btn.primary}>{busy ? tr("بنحفظ…", "Saving…") : tr("حفظ التغييرات", "Save changes")}</button>
      </div>
    </div>
    </>
  );
}

/* ---------------- helpers ---------------- */

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9؀-ۿ]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || `item-${Date.now().toString(36)}`;

export const uid = () => Math.random().toString(36).slice(2, 10);
