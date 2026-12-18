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
    .from("releases")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ releases: data ?? [] });
}

export async function POST(request: Request) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });
  }

  const body = await request.json();
  const version = String(body.version || "").trim();
  const title = String(body.title || "").trim();
  const changelog = String(body.changelog || "").trim();
  const downloadUrl = String(body.download_url || "").trim();
  const isMandatory = Boolean(body.is_mandatory);
  const notifyByEmail = body.notify_by_email !== false;
  const createAnnouncement = body.create_announcement !== false;

  if (!version || !title || !changelog || !downloadUrl) {
    return NextResponse.json(
      { error: "Versão, título, changelog e URL do .ccx são obrigatórios." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: release, error } = await admin
    .from("releases")
    .insert({
      version,
      title,
      changelog,
      download_url: downloadUrl,
      is_mandatory: isMandatory,
      is_published: true,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (createAnnouncement) {
    await admin.from("announcements").insert({
      title: `Nova versão ${version} disponível!`,
      message: `${title}\n\n${changelog}`,
      type: "update",
      cta_label: "Atualizar Plugin",
      cta_url: downloadUrl,
      is_active: true,
    });
  }

  let emailResult = null;
  if (notifyByEmail) {
    const { data: users } = await admin.from("profiles").select("email");
    const recipients = (users ?? []).map((u) => u.email).filter(Boolean);

    if (recipients.length > 0) {
      const emailPayload = {
        subject: `🚀 Nova atualização disponível: NeonResize Pro v${version}`,
        headline: `${title} (v${version})`,
        body: `Uma nova versão do NeonResize Pro foi liberada!\n\nO que há de novo:\n${changelog}\n\nAbra o painel do NeonResize Pro no Photoshop e clique em "Atualizar" ou baixe diretamente pelo botão abaixo.`,
        ctaLabel: `Baixar v${version}`,
        ctaUrl: downloadUrl,
        category: "update" as const,
      };

      emailResult = await sendBulkEmails(recipients, emailPayload);

      await admin.from("email_campaigns").insert({
        subject: emailPayload.subject,
        headline: emailPayload.headline,
        body: emailPayload.body,
        cta_label: emailPayload.ctaLabel,
        cta_url: emailPayload.ctaUrl,
        category: "update",
        recipients_count: emailResult.sentCount,
        status: emailResult.status,
        sent_by: adminUser.id,
      });
    }
  }

  return NextResponse.json({ release, emailResult }, { status: 201 });
}
