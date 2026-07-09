import { createHmac } from "crypto";
import { prisma } from "../../config/db";
import { emailService } from "../emails/service";
import { licenseService } from "../licenses/service";
import { generateLicenseKey } from "../../utils/crypto";

async function verifyHmac(payload: string, signature: string, secret: string): Promise<boolean> {
  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  return expected === signature;
}

export const webhookService = {
  async verifyKirvanoSignature(payload: any, signature: string): Promise<boolean> {
    const secret = env.KIRVANO_WEBHOOK_SECRET;
    if (!secret) return false;
    const payloadStr = JSON.stringify(payload);
    return verifyHmac(payloadStr, signature, secret);
  },

  async verifyCaktoSignature(payload: any, signature: string): Promise<boolean> {
    const secret = env.CAKTO_WEBHOOK_SECRET;
    if (!secret) return false;
    const payloadStr = JSON.stringify(payload);
    return verifyHmac(payloadStr, signature, secret);
  },

  async processKirvanoEvent(payload: any) {
    const event = payload.event;
    const data = payload.data;

    if (event === "purchase_approved" || event === "purchase_completed") {
      await this.processPurchase(data, "KIRVANO");
    } else if (event === "subscription_cancelled" || event === "chargeback" || event === "refund") {
      await this.revokeLicense(data.buyer_email, "KIRVANO", event);
    }
  },

  async processCaktoEvent(payload: any) {
    const event = payload.evento;
    const data = payload.dados;

    if (event === "COMPRA_APROVADA" || event === "ASSINATURA_ATIVA") {
      await this.processPurchase(data, "CAKTO");
    } else if (event === "ASSINATURA_CANCELADA" || event === "CHARGEBACK" || event === "REEMBOLSO") {
      await this.revokeLicense(data.email, "CAKTO", event);
    }
  },

  async processPurchase(data: any, provider: string) {
    const email = data.buyer_email || data.email || data.cliente_email;
    const productId = data.product_id || data.produto_id;

    if (!email) throw new Error("Email do comprador não encontrado");

    const planMap = this.getPlanMap(provider);
    const planSlug = planMap[productId];
    if (!planSlug) throw new Error(`Produto ${productId} não mapeado para plano`);

    const user = await this.getOrCreateUser(email);
    const plan = await prisma.plan.findUnique({ where: { slug: planSlug } });
    if (!plan) throw new Error(`Plano ${planSlug} não encontrado`);

    const existingLicense = await prisma.license.findFirst({
      where: { userId: user.id, planId: plan.id, status: "ACTIVE" },
    });

    let licenseKey: string;
    let expiresAt: Date;

    if (existingLicense) {
      licenseKey = existingLicense.key;
      const newExpiresAt = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);
      expiresAt = newExpiresAt > existingLicense.expiresAt! ? newExpiresAt : existingLicense.expiresAt!;
      await prisma.license.update({
        where: { id: existingLicense.id },
        data: { expiresAt, status: "ACTIVE", revokedAt: null, revokedReason: null },
      });
    } else {
      licenseKey = generateLicenseKey("CRV", 16);
      expiresAt = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);
      await prisma.license.create({
        data: { key: licenseKey, userId: prisma.user.id, planId: plan.id, expiresAt, status: "ACTIVE", activatedAt: new Date() },
      });
    }

    await emailService.sendLicenseEmail(email, user.name || email.split("@")[0], licenseKey, plan.name, expiresAt);
  },

  async revokeLicense(email: string, provider: string, reason: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return;

    await prisma.license.updateMany({
      where: { userId: user.id, status: "ACTIVE" },
      data: { status: "REVOKED", revokedAt: new Date(), revokedReason: `${provider}: ${reason}` },
    });
  },

  getPlanMap(provider: string): Record<string, string> {
    if (provider === "KIRVANO") {
      return JSON.parse(env.KIRVANO_PLAN_MAP || "{}");
    }
    return JSON.parse(env.CAKTO_PLAN_MAP || "{}");
  },

  async getOrCreateUser(email: string) {
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: { email, name: email.split("@")[0], passwordHash: "external" },
      });
    }
    return user;
  },
};