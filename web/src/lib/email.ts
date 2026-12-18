import { Resend } from "resend";

export interface EmailCampaignPayload {
  subject: string;
  headline: string;
  body: string;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  category: "update" | "notice" | "promo";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderNeonEmailHtml(payload: EmailCampaignPayload): string {
  const badgeLabel =
    payload.category === "update"
      ? "NOVA ATUALIZAÇÃO"
      : payload.category === "promo"
      ? "NOVIDADE & OFERTA"
      : "AVISO OFICIAL";

  const bodyHtml = escapeHtml(payload.body).replace(/\n/g, "<br/>");
  const safeHeadline = escapeHtml(payload.headline);
  const imageBlock = payload.imageUrl
    ? `<div style="margin:24px 0;border-radius:12px;overflow:hidden;border:1px solid #00d4ff44;">
         <img src="${escapeHtml(payload.imageUrl)}" alt="NeonResize Pro" style="display:block;width:100%;max-height:340px;object-fit:cover;" />
       </div>`
    : "";
  const ctaBlock =
    payload.ctaLabel && payload.ctaUrl
      ? `<div style="margin-top:28px;text-align:center;">
           <a href="${escapeHtml(payload.ctaUrl)}" style="display:inline-block;padding:14px 28px;background:#00d4ff;color:#05080f;font-weight:700;text-decoration:none;border-radius:10px;font-size:15px;">
             ${escapeHtml(payload.ctaLabel)}
           </a>
         </div>`
      : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#05080f;color:#e6f4ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#05080f;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#0a1120;border:1px solid #00d4ff33;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;border-bottom:1px solid #00d4ff22;background:linear-gradient(135deg,#071224 0%,#05080f 100%);">
              <div style="font-size:11px;letter-spacing:2px;color:#00d4ff;font-weight:700;margin-bottom:8px;">${badgeLabel}</div>
              <div style="font-size:22px;font-weight:800;color:#ffffff;">NeonResize <span style="color:#00d4ff;">Pro</span></div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#ffffff;">${safeHeadline}</h1>
              ${imageBlock}
              <div style="font-size:15px;line-height:1.7;color:#c2d7eb;">${bodyHtml}</div>
              ${ctaBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #00d4ff22;font-size:12px;color:#6f8aa8;text-align:center;">
              Enviado oficialmente por NeonResize Pro • Plugin para Adobe Photoshop
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendBulkEmails(
  recipients: string[],
  payload: EmailCampaignPayload
): Promise<{ status: "sent" | "partial" | "failed" | "simulated"; sentCount: number; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "NeonResize Pro <onboarding@resend.dev>";

  if (!apiKey) {
    return {
      status: "simulated",
      sentCount: recipients.length,
      error: "RESEND_API_KEY não configurada — campanha registrada em modo simulado.",
    };
  }

  const resend = new Resend(apiKey);
  const html = renderNeonEmailHtml(payload);
  let sentCount = 0;
  let lastError: string | undefined;

  // Envio em lotes de até 50 destinatários por chamada
  const chunkSize = 50;
  for (let i = 0; i < recipients.length; i += chunkSize) {
    const chunk = recipients.slice(i, i + chunkSize);
    try {
      const batch = chunk.map((to) => ({
        from,
        to,
        subject: payload.subject,
        html,
      }));
      const result = await resend.batch.send(batch);
      if (result.error) {
        lastError = result.error.message;
      } else {
        sentCount += chunk.length;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Erro desconhecido no envio";
    }
  }

  const status =
    sentCount === recipients.length
      ? "sent"
      : sentCount > 0
      ? "partial"
      : "failed";

  return { status, sentCount, error: lastError };
}
