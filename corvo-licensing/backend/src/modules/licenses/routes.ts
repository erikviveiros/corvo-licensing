import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/db";
import { generateLicenseKey, validateLicenseKey } from "../../utils/crypto";
import { authMiddleware, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AppError, NotFoundError, ForbiddenError } from "../../utils/errors";
import { sendLicenseEmail } from "../../modules/emails/service";

const router = Router();

const validateSchema = z.object({
  body: z.object({
    licenseKey: z.string().min(1, "Chave de licença obrigatória"),
    deviceId: z.string().optional(),
  }),
});

const createLicenseSchema = z.object({
  body: z.object({
    email: z.string().email("Email inválido"),
    planSlug: z.string().min(1, "Plano obrigatório"),
  }),
);

const revokeSchema = z.object({
  body: z.object({ reason: z.string().optional() }),
});

const extendSchema = z.object({
  body: z.object({
    additionalDays: z.number().int().positive("Dias deve ser positivo"),
  }),
});

router.post("/validate", async (req, res, next) => {
  try {
    const { licenseKey, deviceId } = req.body;

    if (!licenseKey || !validateLicenseKey(licenseKey)) {
      throw new AppError("Formato de chave inválido", 400, "INVALID_KEY_FORMAT");
    }

    const license = await prisma.license.findUnique({
      where: { key: licenseKey },
      include: { plan: true, user: { select: { id: true, email: true } } },
    });

    if (!license) throw new AppError("Licença não encontrada", 404, "NOT_FOUND");
    if (license.status !== "ACTIVE") throw new AppError(`Licença ${license.status.toLowerCase()}`, 403, "LICENSE_INVALID");
    if (license.expiresAt && license.expiresAt < new Date()) {
      await prisma.license.update({ where: { id: license.id }, data: { status: "EXPIRED" } });
      throw new AppError("Licença expirada", 403, "EXPIRED");
    }

    if (deviceId && license.deviceFingerprint && license.deviceFingerprint !== deviceId) {
      throw new AppError("Dispositivo não autorizado para esta licença", 403, "DEVICE_MISMATCH");
    }

    if (deviceId && !license.deviceFingerprint) {
      await prisma.license.update({ where: { id: license.id }, data: { deviceFingerprint: deviceId } });
    }

    await prisma.license.update({
      where: { id: license.id },
      data: { lastHeartbeatAt: new Date(), lastValidatedAt: new Date() },
    });

    res.json({
      ok: true,
      license: {
        key: license.key,
        plan: { slug: license.plan.slug, name: license.plan.name, features: license.plan.features },
        expiresAt: license.expiresAt,
        status: license.status,
      },
    });
  } catch (error) { next(error); }
});

router.get("/my-licenses", authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const licenses = await prisma.license.findMany({
      where: { userId: req.user!.id },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ licenses });
  } catch (error) { next(error); }
});

router.get("/:key", authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const license = await prisma.license.findUnique({
      where: { key: req.params.key },
      include: { plan: true, user: { select: { id: true, email: true, name: true } } },
    });
    if (!license) throw new NotFoundError("Licença não encontrada");
    if (license.userId !== req.user!.id && req.user!.role !== "admin") {
      throw new ForbiddenError("Acesso negado");
    }
    res.json({ license });
  } catch (error) { next(error); }
});

router.post("/create", authMiddleware, requireRole("admin"), async (req: AuthRequest, res, next) => {
  try {
    const { email, planSlug } = req.body;

    const plan = await prisma.plan.findUnique({ where: { slug: planSlug, isActive: true } });
    if (!plan) throw new AppError("Plano não encontrado", 404);

    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name: email.split("@")[0] },
    });

    const key = generateLicenseKey();
    const expiresAt = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);

    const license = await prisma.license.create({
      data: { key, userId: user.id, planId: plan.id, status: "ACTIVE", expiresAt, activatedAt: new Date() },
      include: { plan: true },
    });

    await sendLicenseEmail(user.email, user.name || user.email, license.key, plan.name, expiresAt);

    res.status(201).json({ license, message: "Licença criada e enviada por email" });
  } catch (error) { next(error); }
});

router.post("/:key/revoke", authMiddleware, requireRole("admin"), async (req: AuthRequest, res, next) => {
  try {
    const { reason } = req.body;
    const license = await prisma.license.update({
      where: { key: req.params.key },
      data: { status: "REVOKED", revokedAt: new Date(), revokedReason: reason },
      include: { plan: true, user: { select: { email: true } } },
    });
    res.json({ license, message: "Licença revogada" });
  } catch (error) { next(error); }
});

router.post("/:key/extend", authMiddleware, requireRole("admin"), async (req: AuthRequest, res, next) => {
  try {
    const { additionalDays } = req.body;
    const license = await prisma.license.update({
      where: { key: req.params.key },
      data: { expiresAt: { increment: additionalDays * 24 * 60 * 60 * 1000 } },
      include: { plan: true },
    });
    res.json({ license, message: `Licença estendida em ${additionalDays} dias` });
  } catch (error) { next(error); }
});

router.get("/", authMiddleware, requireRole("admin"), async (req: AuthRequest, res, next) => {
  try {
    const { page = "1", limit = "20", status, planSlug } = req.query;
    const pageNum = Math.max(1, parseInt(page as string));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string)));
    const skip = (pageNum - 1) * limitNum;

    const where: any = {};
    if (status) where.status = status;
    if (planSlug) where.plan = { slug: planSlug };

    const [licenses, total] = await Promise.all([
      prisma.license.findMany({
        where,
        include: { plan: true, user: { select: { id: true, email: true, name: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limitNum,
      }),
      prisma.license.count({ where }),
    ]);

    res.json({ licenses, pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) } });
  } catch (error) { next(error); }
});

export default router;