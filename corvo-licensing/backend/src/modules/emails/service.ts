import { Resend } from "resend";
import { env } from "../../config/env";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

async function sendEmail(options: EmailOptions): Promise<void> {
  if (!resend) {
    console.log("[EMAIL] Would send:", options.subject, "to", options.to);
    return;
  }

  await resend.emails.send({
    from: env.EMAIL_FROM,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
  });
}

export const emailService = {
  async sendWelcomeEmail(email: string, name: string) {
    await sendEmail({
      to: email,
      subject: "Bem-vindo ao Corvo Licensing!",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; border-radius: 12px 12px 0 0;">
            <h1 style="color: #fff; margin: 0;">Corvo Licensing</h1>
          </div>
          <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 12px 12px;">
            <h2 style="color: #1a1a2e;">Olá, ${name}!</h2>
            <p>Bem-vindo ao Corvo Licensing. Sua conta foi criada com sucesso.</p>
            <p>Acesse o painel para gerenciar suas licenças.</p>
            <a href="${process.env.FRONTEND_URL}/login" style="display: inline-block; padding: 12px 24px; background: #1a1a2e; color: white; text-decoration: none; border-radius: 6px;">Acessar Painel</a>
          </div>
        </div>
      `,
    });
  },

  async sendLicenseEmail(email: string, name: string, licenseKey: string, planName: string, expiresAt: Date) {
    const formattedDate = expiresAt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

    await sendEmail({
      to: email,
      subject: `Sua licença ${planName} foi ativada!`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; border-radius: 12px 12px 0 0;">
            <h1 style="color: #fff; margin: 0;">Corvo Licensing</h1>
          </div>
          <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 12px 12px;">
            <h2 style="color: #1a1a2e;">Olá, ${name}!</h2>
            <p>Sua licença foi ativada com sucesso.</p>
            
            <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #1a1a2e;">Detalhes da Licença</h3>
              <p><strong>Plano:</strong> ${planName}</p>
              <p><strong>Chave da Licença:</strong></p>
              <div style="background: #f1f5f9; padding: 15px; border-radius: 6px; font-family: monospace; font-size: 16px; letter-spacing: 2px; text-align: center; word-break: break-all;">
                ${licenseKey}
              </div>
              <p style="margin-top: 15px;"><strong>Expira em:</strong> ${expiresAt.toLocaleDateString("pt-BR")}</p>
            </div>

            <a href="${process.env.FRONTEND_URL}/dashboard" style="display: inline-block; padding: 12px 24px; background: #1a1a2e; color: white; text-decoration: none; border-radius: 6px;">Acessar Painel</a>
          </div>
        </div>
      `,
    });
  },

  async sendPasswordResetEmail(email: string, name: string, token: string) {
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

    await sendEmail({
      to: email,
      subject: "Redefinição de senha - Corvo Licensing",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; border-radius: 12px 12px 0 0;">
            <h1 style="color: #fff; margin: 0;">Corvo Licensing</h1>
          </div>
          <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 12px 12px;">
            <h2 style="color: #1a1a2e;">Olá, ${name}!</h2>
            <p>Recebemos uma solicitação para redefinir sua senha.</p>
            <a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background: #1a1a2e; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0;">Redefinir Senha</a>
            <p style="color: #64748b; font-size: 14px;">Este link expira em 1 hora. Se você não solicitou, ignore este email.</p>
          </div>
        </div>
      `,
    });
  },

  async sendPasswordChangedEmail(email: string, name: string) {
    await sendEmail({
      to: email,
      subject: "Senha alterada - Corvo Licensing",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; border-radius: 12px 12px 0 0;">
            <h1 style="color: #fff; margin: 0;">Corvo Licensing</h1>
          </div>
          <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 12px 12px;">
            <h2 style="color: #1a1a2e;">Olá, ${name}!</h2>
            <p>Sua senha foi alterada com sucesso.</p>
            <p>Se não foi você, entre em contato com o suporte imediatamente.</          </div>
        </div>
      `,
    });
  },
};