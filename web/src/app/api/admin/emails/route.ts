import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendBulkEmails } from "@/lib/email";

export async function GET() {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("email_campaigns")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ campaigns: data ?? [] });
}

export async function POST(request: Request) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
  }

  const body = await request.json();
  const subject = String(body.subject || "").trim();
  const headline = String(body.headline || "").trim();
  const content = String(body.body || "").trim();
  const imageUrl = body.image_url ? String(body.image_url).trim() : null;
  const ctaLabel = body.cta_label ? String(body.cta_label).trim() : null;
  const ctaUrl = body.cta_url ? String(body.cta_url).trim() : null;
  const category = (["update", "notice", "promo"].includes(body.category)
    ? body.category
    : "notice") as "update" | "notice" | "promo";

  if (!subject || !headline || !content) {
    return NextResponse.json(
      { error: "Assunto, título e texto do e-mail são obrigatórios." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: users } = await admin.from("profiles").select("email");
  const recipients = (users ?? []).map((u) => u.email).filter(Boolean);

  if (recipients.length === 0) {
    return NextResponse.json({ error: "Nenhum usuário cadastrado para receber o e-mail." }, { status: 400 });
  }

  const result = await sendBulkEmails(recipients, {
    subject,
    headline,
    body: content,
    imageUrl,
    ctaLabel,
    ctaUrl,
    category,
  });

  const { data: campaign, error } = await admin
    .from("email_campaigns")
    .insert({
      subject,
      headline,
      body: content,
      image_url: imageUrl,
      cta_label: ctaLabel,
      cta_url: ctaUrl,
      category,
      recipients_count: result.sentCount,
      status: result.status,
      sent_by: adminUser.id,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    campaign,
    delivery: result,
  });
}
