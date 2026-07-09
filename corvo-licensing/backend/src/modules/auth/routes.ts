import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/db";
import { hashPassword, verifyPassword, generateSecureToken, hashToken } from "../../utils/crypto";
import { createAccessToken, createRefreshToken, verifyRefreshToken } from "../../utils/jwt";
import { getRedisClient } from "../../config/redis";
import { validate } from "../../middleware/validate";
import { authMiddleware, AuthRequest } from "../../middleware/auth";
import { AppError, UnauthorizedError, ConflictError } from "../../utils/errors";
import { sendWelcomeEmail, sendPasswordResetEmail } from "../../modules/emails/service";

const router = Router();

const registerSchema = z.object({
  body: z.object({
    email: z.string().email("Email inválido"),
    password: z.string().min(8, "Senha deve ter pelo menos 8 caracteres"),
    name: z.string().min(2).max(100).optional(),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().email("Email inválido"),
    password: z.string().min(1, "Senha obrigatória"),
  }),
});

const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, "Senha atual obrigatória"),
    newPassword: z.string().min(8, "Nova senha deve ter pelo menos 8 caracteres"),
  }),
});

const forgotPasswordSchema = z.object({
  body: z.object({ email: z.string().email("Email inválido") }),
});

const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().min(1, "Token obrigatório"),
    password: z.string().min(8, "Senha deve ter pelo menos 8 caracteres"),
  }),
});

router.post("/register", validate(registerSchema), async (req, res, next) => {
  try {
    const { email, password, name } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictError("Email já cadastrado");

    const passwordHash = hashPassword(password);
    const user = await prisma.user.create({
      data: { email, passwordHash, name },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });

    await sendWelcomeEmail(user.email, user.name || user.email.split("@")[0]);

    const accessToken = await createAccessToken({ id: user.id, email: user.email, role: user.role });
    const refreshToken = await createRefreshToken(user.id);

    const redis = await getRedisClient();
    if (redis) await redis.setEx(`refresh:${hashToken(refreshToken)}`, 7 * 24 * 60 * 60, user.id);

    res.cookie("accessToken", accessToken, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 15 * 60 * 1000 });
    res.cookie("refreshToken", refreshToken, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.status(201).json({ user, message: "Conta criada com sucesso" });
  } catch (error) { next(error); }
});

router.post("/login", validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedError("Email ou senha inválidos");
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    const accessToken = await createAccessToken({ id: user.id, email: user.email, role: user.role });
    const refreshToken = await createRefreshToken(user.id);

    const redis = await getRedisClient();
    if (redis) await redis.setEx(`refresh:${hashToken(refreshToken)}`, 7 * 24 * 60 * 60, user.id);

    res.cookie("accessToken", accessToken, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 15 * 60 * 1000 });
    res.cookie("refreshToken", refreshToken, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role }, message: "Login realizado" });
  } catch (error) { next(error); }
});

router.post("/refresh", async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) throw new UnauthorizedError("Refresh token não fornecido");

    const payload = await verifyRefreshToken(refreshToken);
    const redis = await getRedisClient();
    const stored = redis ? await redis.get(`refresh:${hashToken(refreshToken)}`) : null;
    if (!stored || stored !== payload.sub) throw new UnauthorizedError("Refresh token inválido");

    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, email: true, role: true } });
    if (!user) throw new UnauthorizedError("Usuário não encontrado");

    const newAccessToken = await createAccessToken({ id: user.id, email: user.email, role: user.role });
    const newRefreshToken = await createRefreshToken(user.id);

    if (redis) {
      await redis.del(`refresh:${hashToken(refreshToken)}`);
      await redis.setEx(`refresh:${hashToken(newRefreshToken)}`, 7 * 24 * 60 * 60, user.id);
    }

    res.cookie("accessToken", newAccessToken, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 15 * 60 * 1000 });
    res.cookie("refreshToken", newRefreshToken, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.json({ message: "Token renovado" });
  } catch (error) { next(error); }
});

router.post("/logout", async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      const redis = await getRedisClient();
      if (redis) await redis.del(`refresh:${hashToken(refreshToken)}`);
    }
    res.clearCookie("accessToken");
    res.clearCookie("refreshToken");
    res.json({ message: "Logout realizado" });
  } catch (error) { next(error); }
});

router.get("/me", authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, name: true, role: true, emailVerified: true, createdAt: true, lastLoginAt: true },
    });
    if (!user) throw new AppError("Usuário não encontrado", 404);
    res.json({ user });
  } catch (error) { next(error); }
});

router.post("/change-password", authMiddleware, validate(changePasswordSchema), async (req: AuthRequest, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
      throw new UnauthorizedError("Senha atual incorreta");
    }
    await prisma.user.update({ where: { id: req.user!.id }, data: { passwordHash: hashPassword(newPassword) } });
    res.json({ message: "Senha alterada com sucesso" });
  } catch (error) { next(error); }
});

router.post("/forgot-password", validate(forgotPasswordSchema), async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.json({ message: "Se o email existir, enviaremos instruções" });

    const token = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken: token, resetTokenExpiresAt: expiresAt },
    });
    await sendPasswordResetEmail(user.email, user.name || email, token);
    res.json({ message: "Se o email existir, enviaremos instruções" });
  } catch (error) { next(error); }
});

router.post("/reset-password", validate(resetPasswordSchema), async (req, res, next) => {
  try {
    const { token, password } = req.body;
    const user = await prisma.user.findFirst({ where: { resetToken: token, resetTokenExpiresAt: { gt: new Date() } } });
    if (!user) throw new AppError("Token inválido ou expirado", 400);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(password), resetToken: null, resetTokenExpiresAt: null },
    });
    res.json({ message: "Senha redefinida com sucesso" });
  } catch (error) { next(error); }
});

export default router;