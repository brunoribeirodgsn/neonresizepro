import { NextResponse } from "next/server";
import { getAuthenticatedProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateLicenseToken, getResetCooldownInfo } from "@/lib/token";

export async function GET() {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const admin = createAdminClient();

  let { data: license } = await admin
    .from("licenses")
    .select("*")
    .eq("user_id", profile.id)
    .maybeSingle();

  if (!license) {
    const { data: created } = await admin
      .from("licenses")
      .insert({ user_id: profile.id, token: generateLicenseToken(), status: "active" })
      .select("*")
      .single();
    license = created;
  }

  const [{ data: latestRelease }, { data: announcements }, { data: supportMessages }] =
    await Promise.all([
      admin
        .from("releases")
        .select("*")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("announcements")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(5),
      admin
        .from("support_messages")
        .select("*")
        .eq("user_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

  return NextResponse.json({
    profile,
    license,
    cooldown: getResetCooldownInfo(license?.last_user_reset_at ?? null),
    latestRelease: latestRelease ?? null,
    announcements: announcements ?? [],
    supportMessages: supportMessages ?? [],
  });
}

export async function PATCH(request: Request) {
  const profile = await getAuthenticatedProfile();
  if (!profile) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await request.json();
  const fullName = typeof body.full_name === "string" ? body.full_name.trim().slice(0, 100) : undefined;
  const avatarUrl =
    typeof body.avatar_url === "string" ? body.avatar_url.trim().slice(0, 500) : undefined;

  const updates: Record<string, string | null> = {};
  if (fullName !== undefined) updates.full_name = fullName;
  if (avatarUrl !== undefined) updates.avatar_url = avatarUrl || null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update(updates)
    .eq("id", profile.id)
    .select("id, email, full_name, avatar_url, is_admin")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ profile: data });
}
