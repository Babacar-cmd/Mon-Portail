import nodemailer from 'nodemailer';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export async function sendVerificationCodeEmail(params: {
  to: string;
  username: string;
  code: string;
}): Promise<{ delivery: 'smtp' | 'preview'; previewCode?: string }> {
  const { to, username, code } = params;

  if (!isSmtpConfigured()) {
    return { delivery: 'preview', previewCode: code };
  }

  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const from = (process.env.SMTP_FROM || user).trim();

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  const safeName = escapeHtml(username);
  const safeCode = escapeHtml(code);

  await transporter.sendMail({
    from: `"GLAR Portail" <${from}>`,
    to,
    subject: `${code} — Votre code de vérification GLAR Portail`,
    text: `Bonjour ${username},\n\nVoici votre code de vérification pour activer votre compte GLAR Portail : ${code}\n\nCe code est valable pendant 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f5f6f3; color: #0f2027;">
        <div style="background: #051b18; color: #ffffff; padding: 20px 24px; border-radius: 14px 14px 0 0;">
          <strong style="font-size: 18px; letter-spacing: -0.02em;">GLAR Portail</strong>
          <div style="font-size: 12px; color: #9fc4bb; margin-top: 2px;">Vérification de votre adresse e-mail</div>
        </div>
        <div style="background: #ffffff; padding: 24px; border: 1px solid #d7e0dd; border-top: 0; border-radius: 0 0 14px 14px;">
          <p style="margin: 0 0 14px;">Bonjour <strong>${safeName}</strong>,</p>
          <p style="margin: 0 0 18px; color: #3d525c;">Utilisez le code ci-dessous pour confirmer la validité de votre adresse e-mail et activer votre espace :</p>
          <div style="text-align: center; padding: 16px; background: #dff0eb; border: 1px dashed #0c5848; border-radius: 10px; font-family: monospace; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #051b18;">
            ${safeCode}
          </div>
          <p style="margin: 18px 0 0; font-size: 12px; color: #5c707a;">Ce code expire dans 15 minutes.</p>
        </div>
      </div>
    `,
  });

  return { delivery: 'smtp' };
}
