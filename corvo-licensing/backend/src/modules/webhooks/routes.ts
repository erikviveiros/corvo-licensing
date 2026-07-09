import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/db";
import { generateLicenseKey } from "../../utils/crypto";
import { verifyHmacSignature } from "../../utils/crypto";
import { env } from "../../config/env";
import { AppError } from "../../utils/errors";
import { sendLicenseEmail } from "../../modules/emails/service";

const router = Router();

const kirvanoSchema = z.object({
  body: z.object({
    event: z.string(),
    data: z.object({
      customer_email: z.string().email(),
      plan_id: z.string(),
      transaction_id: z.string(),
      status: z.string(),
      product_id: z.string().optional(),
    }),
  }),
});

const caktoSchema = z.object({
  body: z.object({
    evento: z.string(),
    dados: z.object({
      email: z.string().email(),
      produto_id: z.string(),
      transacao_id: z.string(),
      status: z.string(),
    }),
  }),
});

async function processPurchase(
  email: string,
  planSlug: string,
  externalId: string,
  provider: "KIRVANO" | "CAKTO"
) {
  await prisma.webhookEvent.create({
    data: {
      provider,
      eventType: "PURCHASE_APPROVED",
      externalId,
      payload: { email, planSlug },
    },
  });

  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { provider_externalId: { provider, externalId } },
  });
  if (existingEvent?.processed) throw new AppError("Evento já processado", 409, "DUPLICATE_EVENT");

  const plan = await prisma.plan.findUnique({ where: { slug: planSlug, isActive: true } });
  if (!plan) throw new AppError("Plano não encontrado", 404);

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: email.split("@")[0] },
  });

  const existingLicense = await prisma.license.findFirst({
    where: { userId: user.id, planId: plan.id, status: "ACTIVE" },
  });

  if (existingLicense) {
    const newExpiresAt = new Date(
      Math.max(existingLicense.expiresAt?.getTime() || 0, Date.now()) + plan.durationDays * 24 * 60 * 60 * 1000
    );
    await prisma.license.update({
      where: { id: existingLicense.id },
      data: { expiresAt: newExpiresAt, status: "ACTIVE", activatedAt: new Date() },
    });
    await sendLicenseEmail(user.email, user.name || email, existingLicense.key, plan.name, newExpiresAt);
    return;
  }

  const key = generateLicenseKey();
  const expiresAt = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);

  const license = await prisma.license.create({
    data: { key, userId: user.id, planId: plan.id, status: "ACTIVE", expiresAt, activatedAt: new Date() },
    include: { plan: true },
  });

  await sendLicenseEmail(user.email, user.name || email, license.key, plan.name, expiresAt);

  await prisma.webhookEvent.update({ where: { id: (await prisma.webhookEvent.create({
    data: { provider, eventType: "PURCHASE_APPROVED", externalId, payload: { email, planSlug } }
  })).id }, data: { processed: true, processedAt: new Date() } });
}

router.post("/kirvano", async (req, res, next) => {
  try {
    const signature = req.headers["x-kirvano-signature"] as string;
    const payload = JSON.stringify(req.body);

    if (!verifyHmacSignature(payload, signature, env.KIRVANO_WEBHOOK_SECRET)) {
      throw new AppError("Assinatura inválida", 401);
    }

    const { event, data } = req.body;
    if (event === "purchase_approved" && data.status === "approved") {
      await processPurchase(data.customer_email, data.plan_id, data.transaction_id, "KIRVANO");
    } else if (event === "subscription_cancelled") {
      // TODO: handle cancellation
    } else if (event === "chargeback") {
      // TODO: handle chargeback
    }

    res.json({ received: true });
  } catch (error) { next(error); }
});

router.post("/cakto", async (req, res, next) => {
  try {
    const signature = req.headers["x-cakto-signature"] as string;
    const payload = JSON.stringify(req.body);

    if (!verifyHmacSignature(payload, signature, env.CAKTO_WEBHOOK_SECRET)) {
      throw new AppError("Assinatura inválida", 401);
    }

    const { evento, dados } = req.body;
    if (evento === "COMPRA_APROVADA" && dados.status === "aprovado") {
      await processPurchase(dados.email, dados.produto_id, dados.transacao_id, "CAKTO");
    } else if (evento === "ASSINATURA_CANCELADA") {
      // TODO
    } else if (evento === "CHARGEBACK") {
      // TODO
    }

    res.json({ received: true });
  } catch (error) { next(error); }
});

export default router;