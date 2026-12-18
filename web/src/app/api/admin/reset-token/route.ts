import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateLicenseToken } from "@/lib/token";

export async function POST(request: Request) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  const body = await request.json();
  const userId = String(body.userId || "").trim();
  const action = String(body.action || "reset_token");

  if (!userId) {
    return NextResponse.json({ error: "userId é obrigatório." }, { status: 400 });
  }

  const admin = createAdminClient();

  if (action === "reset_token") {
    const newToken = generateLicenseToken();
    const { data, error } = await admin
      .from("licenses")
      .update({
        token: newToken,
        machine_id: null,
        machine_name: null,
        bound_at: null,
      })
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({
      license: data,
      message: "Token resetado manualmente pelo Admin (sem limite de tempo).",
    });
  }

  if (action === "toggle_status") {
    const nextStatus = body.status === "suspended" ? "suspended" : "active";
    const { data, error } = await admin
      .from("licenses")
      .update({ status: nextStatus })
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ license: data });
  }

  return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
}
