import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/db";
import { authMiddleware, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AppError, NotFoundError } from "../../utils/errors";

const router = Router();

const createPlanSchema = z.object({
  body: z.object({
    slug: z.string().min(2).max(20).regex(/^[a-z-]+$/),
    name: z.string().min(2).max(50),
    description: z.string().optional(),
    priceCents: z.number().int().positive(),
    interval: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
    durationDays: z.number().int().positive(),
    features: z.record(z.any()).optional(),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
  }),
});

const updatePlanSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(50).optional(),
    description: z.string().optional(),
    priceCents: z.number().int().positive().optional(),
    interval: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]).optional(),
    durationDays: z.number().int().positive().optional(),
    features: z.record(z.any()).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  }),
});

router.get("/", async (_req, res, next) => {
  try {
    const plans = await prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    res.json({ plans });
  } catch (error) { next(error); }
});

router.get("/all", authMiddleware, requireRole("admin"), async (req: AuthRequest, res, next) => {
  try {
    const plans = await prisma.plan.findMany({ orderBy: { sortOrder: "asc" } });
    res.json({ plans });
  } catch (error) { next(error); }
});

router.get("/:slug", async (req, res, next) => {
  try {
    const plan = await prisma.plan.findUnique({ where: { slug: req.params.slug } });
    if (!plan) throw new NotFoundError("Plano não encontrado");
    res.json({ plan });
  } catch (error) { next(error); }
});

router.post("/", authMiddleware, requireRole("admin"), validate(createPlanSchema), async (req: AuthRequest, res, next) => {
  try {
    const plan = await prisma.plan.create({ data: req.validated });
    res.status(201).json({ plan });
  } catch (error) { next(error); }
});

router.put("/:id", authMiddleware, requireRole("admin"), validate(updatePlanSchema), async (req: AuthRequest, res, next) => {
  try {
    const plan = await prisma.plan.update({ where: { id: req.params.id }, data: req.validated });
    res.json({ plan });
  } catch (error) { next(error); }
});

router.delete("/:id", authMiddleware, requireRole("admin"), async (req: AuthRequest, res, next) => {
  try {
    await prisma.plan.delete({ where: { id: req.params.id } });
    res.json({ message: "Plano removido" });
  } catch (error) { next(error); }
});

export default router;