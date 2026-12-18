import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { compareVersions } from "@/lib/token";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const token = String(body.token || "").trim().toUpperCase();
    const machineId = String(body.machineId || "").trim();
    const machineName = String(body.machineName || "Computador Photoshop").trim().slice(0, 120);
    const pluginVersion = String(body.pluginVersion || "1.0.0").trim();

    if (!token || !machineId) {
      return NextResponse.json(
        { valid: false, code: "MISSING_FIELDS", error: "Informe o Token e o identificador da máquina." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const admin = createAdminClient();

    const { data: license, error: licError } = await admin
      .from("licenses")
      .select("id, user_id, token, status, machine_id, machine_name, bound_at")
      .eq("token", token)
      .maybeSingle();

    if (licError || !license) {
      return NextResponse.json(
        {
          valid: false,
          code: "INVALID_TOKEN",
          error: "Token inválido ou resetado. Gere ou copie o novo token no painel do site.",
        },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    if (license.status !== "active") {
      return NextResponse.json(
        {
          valid: false,
          code: "LICENSE_SUSPENDED",
          error: "Sua licença está suspensa ou revogada. Entre em contato com o suporte.",
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    if (license.machine_id && license.machine_id !== machineId) {
      return NextResponse.json(
        {
          valid: false,
          code: "MACHINE_MISMATCH",
          error:
            "Este Token já está vinculado a outra máquina. Para trocar de computador, resete o token no site.",
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();
    const updatePayload: Record<string, string> = {
      last_seen_at: nowIso,
      plugin_version: pluginVersion,
    };

    if (!license.machine_id) {
      updatePayload.machine_id = machineId;
      updatePayload.machine_name = machineName;
      updatePayload.bound_at = nowIso;
    }

    await admin.from("licenses").update(updatePayload).eq("id", license.id);

    const [{ data: profile }, { data: latestRelease }, { data: announcements }] = await Promise.all([
      admin
        .from("profiles")
        .select("id, email, full_name, avatar_url")
        .eq("id", license.user_id)
        .single(),
      admin
        .from("releases")
        .select("version, title, changelog, download_url, is_mandatory, created_at")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("announcements")
        .select("id, title, message, type, cta_label, cta_url, created_at")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    const hasUpdate = latestRelease ? compareVersions(latestRelease.version, pluginVersion) > 0 : false;

    return NextResponse.json(
      {
        valid: true,
        user: profile,
        license: {
          status: license.status,
          machineName: license.machine_name || machineName,
          boundAt: license.bound_at || nowIso,
        },
        latestRelease: latestRelease
          ? {
              ...latestRelease,
              hasUpdate,
            }
          : null,
        announcements: announcements ?? [],
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        valid: false,
        code: "SERVER_ERROR",
        error: err instanceof Error ? err.message : "Erro interno ao verificar licença.",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
