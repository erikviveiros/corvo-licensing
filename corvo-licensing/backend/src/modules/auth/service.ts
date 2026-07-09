import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "../../config/prisma";
import { emailService } from "../emails/service";
import { env } from "../../config/env";

const ACCESS_EXPIRY = env.JWT_ACCESS_EXPIRY;
const REFRESH_EXPIRY = env.JWT_REFRESH_EXPIRY;

const encoder = new TextEncoder();
const secret = encoder.encode(env.JWT_SECRET);
const refreshSecret = encoder.encode(env.JWT_REFRESH_SECRET);

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

async function createAccessToken(user: { id: string; email: string; role: UserRole }): Promise<string> {
  return new SignJWT({ sub: user.id, email: user.email, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(ACCESS_EXPIRY)
    .sign(secret);
}

async function createRefreshToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId, type: "refresh" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(REFRESH_EXPIRY)
    .sign(refreshSecret);
}

async function verifyAccessToken(token: string): Promise<{ sub: string; email: string; role: UserRole } | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return { sub: payload.sub as string, email: payload.email as string, role: payload.role as UserRole };
  } catch {
    return null;
  }
}

async function verifyRefreshToken(token: string): Promise<{ sub: string } | null> {
  try {
    const { payload } = await jwtVerify(token, refreshSecret);
    return { sub: payload.sub as string };
  } catch {
    return null;
  }
}

export const authService = {
  async register(email: string, password: string, fullName?: string) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw { name: "ConflictError", message: "Email já cadastrado" };

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: { email, passwordHash, name: fullName },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });

    await emailService.sendWelcomeEmail(email, fullName || email.split("@")[0]);
    return { user };
  },

  async login(email: string, password: string, ip?: string, userAgent?: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw { name: "UnauthorizedError", message: "Credenciais inválidas" };

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) throw { name: "UnauthorizedError", message: "Credenciais inválidas" };

    const accessToken = await createAccessToken({ id: user.id, email: user.email, role: user.role });
    const refreshToken = await createRefreshToken(user.id);

    await prisma.session.create({
      data: { userId: user.id, token: refreshToken, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), userAgent, ip },
    });

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    return {
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, name: user.name, role: user.role, emailVerified: user.emailVerified },
    };
  },

  async refresh(refreshToken: string) {
    const payload = await verifyRefreshToken(refreshToken);
    if (!payload) throw { name: "UnauthorizedError", message: "Refresh token inválido" };

    const session = await prisma.session.findUnique({ where: { token: refreshToken } });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw { name: "UnauthorizedError", message: "Sessão inválida ou expirada" };
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw { name: "UnauthorizedError", message: "Usuário não encontrado" };

    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });

    const newAccessToken = await createAccessToken({ id: user.id, email: user.email, role: user.role });
    const newRefreshToken = await createRefreshToken(user.id);

    await prisma.session.create({
      data: { userId: user.id, token: newRefreshToken, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    });

    return { accessToken: newAccessToken, refreshToken: newRefreshToken };
  },

  async logout(refreshToken: string) {
    await prisma.session.updateMany({ where: { token: refreshToken }, data: { revokedAt: new Date() } });
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw { name: "NotFoundError", message: "Usuário não encontrado" };

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) throw { name: "UnauthorizedError", message: "Senha atual incorreta" };

    const newHash = await hashPassword(newPassword);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } });
    await prisma.session.updateMany({ where: { userId }, data: { revokedAt: new Date() } });
  },

  async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return;

    const resetToken = await new SignJWT({ sub: user.id, type: "reset" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(process.env.JWT_RESET_SECRET || process.env.JWT_SECRET!));

    await emailService.sendPasswordResetEmail(email, user.name || email.split("@")[0], resetToken);
  },

  async resetPassword(token: string, newPassword: string) {
    let payload: { sub: string; type: string } | null = null;
    try {
      const { payload: p } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_RESET_SECRET || process.env.JWT_SECRET!));
      payload = p as any;
    } catch {
      throw { name: "UnauthorizedError", message: "Token inválido ou expirado" };
    }

    if (!payload || payload.type !== "reset") throw { name: "UnauthorizedError", message: "Token inválido" };

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw { name: "NotFoundError", message: "Usuário não encontrado" };

    const newHash = await hashPassword(newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } });
    await prisma.session.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } });
    await emailService.sendPasswordChangedEmail(user.email, user.name || email.split("@")[0]);
  },

  async verifyAccessToken(token: string) {
    return verifyAccessToken(token);
  },
};