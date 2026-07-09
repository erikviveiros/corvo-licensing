import { Request, Response, NextFunction } from "express";
import { ZodSchema, ZodError } from "zod";
import { AppError, ValidationError } from "../utils/errors";

export function validate(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const result = schema.safeParse(req.body);
      if (!result.success) {
        throw new ValidationError("Dados inválidos", result.error.flatten().fieldErrors);
      }
      req.validated = result.data;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(new ValidationError("Dados inválidos", error.flatten().fieldErrors));
      } else {
        next(error);
      }
    }
  };
}