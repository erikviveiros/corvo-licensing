import { Response } from "express";
import { AuthRequest } from "../../middleware/auth";
import { authService } from "./service";
import { asyncHandler } from "../../utils/asyncHandler";

export const authController = {
  register: asyncHandler(async (req: AuthRequest, res: Response) => {
    const { email, password, fullName } = req.validated;
    const result = await authService.register(email, password, fullName);
    res.status(201).json({ message: "Usuário criado com sucesso", user: result.user });
  }),

  login: asyncHandler(async (req: AuthRequest, res: Response) => {
    const { email, password } = req.validated;
    const result = await authService.login(email, password, req.ip, req.get("user-agent"));
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json({ user: result.user });
  }),

  refresh: asyncHandler(async (req: AuthRequest, res: Response) => {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) throw { name: "UnauthorizedError", message: "Refresh token não fornecido" };
    const result = await authService.refresh(refreshToken);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json({ message: "Token renovado" });
  }),

  logout: asyncHandler(async (req: AuthRequest, res: Response) => {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) await authService.logout(refreshToken);
    clearAuthCookies(res);
    res.json({ message: "Logout realizado" });
  }),

  me: asyncHandler(async (req: AuthRequest, res: Response) => {
    res.json({ user: req.user });
  }),

  changePassword: asyncHandler(async (req: AuthRequest, res: Response) => {
    const { currentPassword, newPassword } = req.validated;
    await authService.changePassword(req.user!.id, currentPassword, newPassword);
    res.json({ message: "Senha alterada com sucesso" });
  }),

  forgotPassword: asyncHandler(async (req: AuthRequest, res: Response) => {
    const { email } = req.validated;
    await authService.forgotPassword(email);
    res.json({ message: "Se o email existir, enviaremos instruções de reset" });
  }),

  resetPassword: asyncHandler(async (req: AuthRequest, res: Response) => {
    const { token, password } = req.validated;
    await authService.resetPassword(token, password);
    res.json({ message: "Senha redefinida com sucesso" });
  }),
};

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie("accessToken", accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 15 * 60 * 1000,
  });
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie("accessToken", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" });
  res.clearCookie("refreshToken", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" });
}