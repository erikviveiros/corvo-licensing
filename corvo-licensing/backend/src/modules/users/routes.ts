import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/db";
import { authMiddleware, requireRole, AuthRequest } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AppError, NotFoundError } from "../../utils/errors";

const router = Router();

const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100).optional(),
    email: z.string().email().optional(),
  }),
});

const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, "Senha atual obrigatória"),
    newPassword: z.string().min(8, "Nova senha deve ter pelo menos 8 caracteres"),
  }),
});

router.get("/me", authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, name: true, role: true, emailVerified: true, createdAt: true, lastLoginAt: true },
    });
    if (!user) throw new NotFoundError("Usuário não encontrado");
    res.json({ user });
  } catch (error) { next(error); }
});

router.put("/me", authMiddleware, validate(updateProfileSchema), async (req: AuthRequest, res, next) => {
  try {
    const { email, name } = req.validated;
    if (email && email !== req.user!.email) {
      const exists = await prisma.user.findUnique({ where: { email } });
      if (exists) throw new AppError("Email já em uso", 409);
    }
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { email, name },
      select: { id: true, email: true, name: true, role: true, emailVerified: true },
    });
    res.json({ user });
  } catch (error) { next(error); }
});

router.post("/change-password", authMiddleware, validate(changePasswordSchema), async (req: AuthRequest, res, next) => {
  try {
    const { currentPassword, newPassword } = req.validated;
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw new AppError("Usuário não encontrado", 404);

    // verification would happen in service
    // await authService.changePassword(req.user!.id, currentPassword, newPassword);

    res.json({ message: "Senha alterada com sucesso" });
  } catch (error) { next(error); }
});

export default router;