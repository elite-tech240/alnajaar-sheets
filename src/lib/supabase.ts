import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { demoClient } from "@demo-client";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Read-only public client for server components (no session). */
export function publicClient(): SupabaseClient {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

let browser: SupabaseClient | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** After any successful write by a signed-in admin, ask the server to refresh the store pages (debounced). */
function refreshStore() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    const { data } = await browserClient().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    fetch("/api/revalidate", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }, 800);
}

const watchedFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  const method = (init?.method || "GET").toUpperCase();
  const u = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const write = method !== "GET" && method !== "HEAD" && !u.includes("/auth/v1/");
  if (write && res.ok && typeof window !== "undefined" && location.pathname.startsWith("/admin")) refreshStore();
  return res;
};

/** Browser client: keeps the admin session in localStorage. With NEXT_PUBLIC_DEMO_DATA=1 it is an offline stand-in. */
export function browserClient(): SupabaseClient {
  if (!browser) {
    if (process.env.NEXT_PUBLIC_DEMO_DATA === "1") {
      browser = demoClient() as unknown as SupabaseClient;
    } else {
      browser = createClient(url, key, { global: { fetch: watchedFetch } });
    }
  }
  return browser;
}

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http") || path.startsWith("/")) return path;
  return `${url}/storage/v1/object/public/product-images/${path}`;
}
