import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface AuthenticatedProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  is_admin: boolean;
}

export async function getAuthenticatedProfile(): Promise<AuthenticatedProfile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const admin = createAdminClient();
  const adminEmail = (process.env.ADMIN_EMAIL || "lobaoslipknot@gmail.com").toLowerCase();
  const userEmail = (user.email || "").toLowerCase();

  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, full_name, avatar_url, is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (profile) {
    if (userEmail === adminEmail && !profile.is_admin) {
      await admin.from("profiles").update({ is_admin: true }).eq("id", user.id);
      profile.is_admin = true;
    }
    return profile;
  }

  // Fallback caso o usuário exista no Auth antes do trigger ser criado
  const fallbackName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    userEmail.split("@")[0] ||
    "Usuário";
  const fallbackAvatar =
    (user.user_metadata?.avatar_url as string | undefined) ||
    (user.user_metadata?.picture as string | undefined) ||
    null;

  const { data: created } = await admin
    .from("profiles")
    .upsert({
      id: user.id,
      email: userEmail,
      full_name: fallbackName,
      avatar_url: fallbackAvatar,
      is_admin: userEmail === adminEmail,
    })
    .select("id, email, full_name, avatar_url, is_admin")
    .single();

  return created ?? null;
}

export async function requireAdmin(): Promise<AuthenticatedProfile | null> {
  const profile = await getAuthenticatedProfile();
  if (!profile || !profile.is_admin) return null;
  return profile;
}
