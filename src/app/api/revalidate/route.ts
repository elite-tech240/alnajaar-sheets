import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";

/** Clears the store cache right after an admin saves something, so changes show at once. */
export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ ok: false }, { status: 401 });
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: user } = await sb.auth.getUser(token);
  if (!user?.user) return Response.json({ ok: false }, { status: 401 });
  const { data: admin } = await sb.from("admins").select("user_id").eq("user_id", user.user.id).maybeSingle();
  if (!admin) return Response.json({ ok: false }, { status: 403 });
  revalidatePath("/", "layout");
  return Response.json({ ok: true });
}
