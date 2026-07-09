import { Request, Response, NextFunction } from "express";
import { authService } from "../modules/auth/service";

export interface AuthRequest extends Request {
  user?: { id: string; email: string; role: string };
  validated?: any;
}

export const authMiddleware = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  try {
    const accessToken = req.cookies?.accessToken;
    if (!accessToken) throw { name: "UnauthorizedError", message: "Token de acesso não fornecido" };

    const payload = await authService.verifyAccessToken(accessToken);
    if (!payload) throw { name: "UnauthorizedError", message: "Token inválido ou expirado" };

    req.user = { id: payload.sub, email: payload.email, role: payload.role };
    next();
  } catch (error) {
    next({ name: "UnauthorizedError", message: "Não autorizado" });
  }
};

export const adminMiddleware = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  if (!req.user || req.user.role !== "ADMIN") {
    return next({ name: "ForbiddenError", message: "Acesso restrito a administradores" });
  }
  next();
};