import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";

export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
    public code: string = "INTERNAL_ERROR",
    public details?: any
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Não autorizado") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Acesso negado") {
    super(message, 403, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Recurso não encontrado") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflito de dados") {
    super(message, 409, "CONFLICT");
  }
}

export class ValidationError extends AppError {
  constructor(message: string, public details: any) {
    super(message, 400, "VALIDATION_ERROR", details);
  }
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  console.error("Error:", err);

  if (err.name === "ZodError") {
    return res.status(400).json({
      error: "Dados inválidos",
      code: "VALIDATION_ERROR",
      details: err.flatten?.().fieldErrors || err.errors,
    });
  }

  if (err.name === "AppError") {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      details: err.details,
    });
  }

  if (err.name === "UnauthorizedError" || err.message?.includes("token")) {
    return res.status(401).json({ error: "Não autorizado", code: "UNAUTHORIZED" });
  }

  if (err.name === "ForbiddenError") {
    return res.status(403).json({ error: "Acesso negado", code: "FORBIDDEN" });
  }

  if (err.name === "NotFoundError") {
    return res.status(404).json({ error: "Não encontrado", code: "NOT_FOUND" });
  }

  if (err.name === "ConflictError") {
    return res.status(409).json({ error: err.message, code: "CONFLICT" });
  }

  if (err.name === "ValidationError") {
    return res.status(400).json({ error: err.message, code: "VALIDATION_ERROR", details: err.details });
  }

  if (err.name === "PrismaClientKnownRequestError") {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "Registro já existe", code: "CONFLICT" });
    }
    if (err.code === "P2025") {
      return res.status(404).json({ error: "Registro não encontrado", code: "NOT_FOUND" });
    }
  }

  if (env.NODE_ENV === "production") {
    return res.status(500).json({ error: "Erro interno do servidor", code: "INTERNAL_ERROR" });
  }

  res.status(500).json({
    error: err.message,
    code: "INTERNAL_ERROR",
    stack: err.stack,
  });
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: "Rota não encontrada", code: "NOT_FOUND" });
}