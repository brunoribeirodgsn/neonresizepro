import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ announcements: data ?? [] });
}

export async function POST(request: Request) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
  }

  const body = await request.json();
  const title = String(body.title || "").trim();
  const message = String(body.message || "").trim();
  const type = ["info", "update", "warning", "promo"].includes(body.type) ? body.type : "info";
  const imageUrl = body.image_url ? String(body.image_url).trim() : null;
  const ctaLabel = body.cta_label ? String(body.cta_label).trim() : null;
  const ctaUrl = body.cta_url ? String(body.cta_url).trim() : null;

  if (!title || !message) {
    return NextResponse.json({ error: "Título e mensagem são obrigatórios." }, { status: 400 });
  }

  const admin = createAdminClient();
  const insertData: Record<string, unknown> = {
    title,
    message,
    type,
    cta_label: ctaLabel,
    cta_url: ctaUrl,
    is_active: true,
  };
  if (imageUrl) insertData.image_url = imageUrl;

  let { data, error } = await admin
    .from("announcements")
    .insert(insertData)
    .select("*")
    .single();

  // Fallback caso a coluna image_url ainda não tenha sido adicionada no banco
  if (error && error.message?.includes("image_url")) {
    delete insertData.image_url;
    const retry = await admin.from("announcements").insert(insertData).select("*").single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ announcement: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
  }

  const body = await request.json();
  const id = String(body.id || "");
  const isActive = Boolean(body.is_active);

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("announcements")
    .update({ is_active: isActive })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ announcement: data });
}

export async function DELETE(request: Request) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });

  const admin = createAdminClient();
  const { error } = await admin.from("announcements").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
