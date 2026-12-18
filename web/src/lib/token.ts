import crypto from "node:crypto";

export const TOKEN_RESET_COOLDOWN_DAYS = 7;

export function generateLicenseToken(): string {
  const hex = crypto.randomBytes(8).toString("hex").toUpperCase();
  return `NRP-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

export function getResetCooldownInfo(lastUserResetAt: string | null) {
  if (!lastUserResetAt) {
    return {
      canReset: true,
      nextResetAt: null as string | null,
      remainingDays: 0,
      remainingHours: 0,
    };
  }

  const last = new Date(lastUserResetAt).getTime();
  const cooldownMs = TOKEN_RESET_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const next = last + cooldownMs;
  const now = Date.now();

  if (now >= next) {
    return {
      canReset: true,
      nextResetAt: null as string | null,
      remainingDays: 0,
      remainingHours: 0,
    };
  }

  const diffMs = next - now;
  const remainingDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  const remainingHours = Math.ceil((diffMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));

  return {
    canReset: false,
    nextResetAt: new Date(next).toISOString(),
    remainingDays,
    remainingHours,
  };
}

export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const max = Math.max(pa.length, pb.length);
  for (let i = 0; i < max; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}
