import { NextResponse } from "next/server";
import { getAuthenticatedProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await request.json();
  const subject = String(body.subject || "").trim().slice(0, 140);
  const message = String(body.message || "").trim().slice(0, 2000);

  if (!subject || !message) {
    return NextResponse.json({ error: "Preencha assunto e mensagem." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("support_messages")
    .insert({
      user_id: profile.id,
      subject,
      message,
      status: "open",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ supportMessage: data }, { status: 201 });
}
