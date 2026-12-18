import { NextResponse } from "next/server";
import { getAuthenticatedProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateLicenseToken, getResetCooldownInfo } from "@/lib/token";

export async function POST() {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: license } = await admin
    .from("licenses")
    .select("*")
    .eq("user_id", profile.id)
    .single();

  if (!license) {
    return NextResponse.json({ error: "Licença não encontrada." }, { status: 404 });
  }

  const cooldown = getResetCooldownInfo(license.last_user_reset_at);
  if (!cooldown.canReset && !profile.is_admin) {
    return NextResponse.json(
      {
        error: `Você poderá resetar seu token novamente em ${cooldown.remainingDays} dia(s) e ${cooldown.remainingHours} hora(s).`,
        cooldown,
      },
      { status: 429 }
    );
  }

  const newToken = generateLicenseToken();
  const nowIso = new Date().toISOString();

  const { data: updated, error } = await admin
    .from("licenses")
    .update({
      token: newToken,
      machine_id: null,
      machine_name: null,
      bound_at: null,
      last_user_reset_at: nowIso,
    })
    .eq("id", license.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    license: updated,
    cooldown: getResetCooldownInfo(updated.last_user_reset_at),
    message:
      "Novo token gerado com sucesso! O plugin na máquina anterior foi bloqueado até você inserir o novo token.",
  });
}
