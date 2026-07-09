import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url().optional(),
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRY: z.string().default("15m"),
  JWT_REFRESH_EXPIRY: z.string().default("7d"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3000),
  APP_URL: z.string().url(),
  FRONTEND_URL: z.string().url(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().default("licensing@seudominio.com"),
  KIRVANO_WEBHOOK_SECRET: z.string().optional(),
  KIRVANO_API_KEY: z.string().optional(),
  KIRVANO_PLAN_MAP: z.string().default("{}"),
  CAKTO_WEBHOOK_SECRET: z.string().optional(),
  CAKTO_API_KEY: z.string().optional(),
  CAKTO_PLAN_MAP: z.string().default("{}"),
  LICENSE_KEY_PREFIX: z.string().default("CRV"),
  LICENSE_KEY_LENGTH: z.coerce.number().default(16),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(900000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(100),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export const env = envSchema.parse(process.env);