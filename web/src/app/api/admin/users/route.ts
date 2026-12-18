import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: profiles, error } = await admin
    .from("profiles")
    .select(
      `
      id,
      email,
      full_name,
      avatar_url,
      is_admin,
      created_at,
      licenses (
        id,
        token,
        status,
        machine_id,
        machine_name,
        bound_at,
        last_seen_at,
        last_user_reset_at,
        plugin_version
      )
    `
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Normaliza licenses (PostgREST retorna objeto em relação 1:1 com UNIQUE)
  const normalized = (profiles ?? []).map((p) => {
    const rawLic = (p as { licenses?: unknown }).licenses;
    const licensesArray = Array.isArray(rawLic) ? rawLic : rawLic ? [rawLic] : [];
    return {
      ...p,
      licenses: licensesArray,
    };
  });

  return NextResponse.json({ users: normalized });
}
