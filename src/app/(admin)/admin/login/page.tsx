"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { browserClient } from "@/lib/supabase";
import { useAdmin } from "@/components/admin/AdminShell";

export default function Login() {
  const { tr } = useAdmin();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const id = String(f.get("email")).trim().toLowerCase();
    // team members sign in with a username; it maps to their internal sign-in address
    const email = id.includes("@") ? id : `${id}@team.alnajaar.app`;
    const { error } = await browserClient().auth.signInWithPassword({ email, password: String(f.get("password")) });
    setBusy(false);
    if (error) setError(tr("اسم المستخدم أو الإيميل أو الباسورد مش صح.", "Wrong username, email or password."));
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink p-4">
      <form onSubmit={onSubmit} className="flex w-full max-w-[400px] flex-col gap-4 rounded-2xl bg-white p-6 sm:p-8">
        <Image src="/logo.jpg" alt="Alnajaar Sheets" width={96} height={96} className="self-center rounded-xl" priority />
        <h1 className="text-center text-2xl font-bold">{tr("دخول لوحة التحكم", "Admin sign in")}</h1>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {tr("اسم المستخدم أو الإيميل", "Username or email")}
          <input name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr" className="h-[46px] rounded-xl border-[1.5px] border-line-2 px-3.5 text-start text-base focus:border-ink focus:outline-none" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {tr("الباسورد", "Password")}
          <input name="password" type="password" required autoComplete="current-password" dir="ltr" className="h-[46px] rounded-xl border-[1.5px] border-line-2 px-3.5 text-start text-base focus:border-ink focus:outline-none" />
        </label>
        {error && <p role="alert" className="rounded-lg bg-[#F8E3DD] p-3 text-sm text-[#8E3420]">{error}</p>}
        <button type="submit" disabled={busy} className="h-12 rounded-full bg-ink font-semibold text-white disabled:opacity-60">
          {busy ? tr("جاري الدخول…", "Signing in…") : tr("دخول", "Sign in")}
        </button>
      </form>
    </div>
  );
}
