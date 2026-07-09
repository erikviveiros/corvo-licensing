import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { rateLimit } from "./middleware/rateLimit";
import { authRouter } from "./modules/auth/routes";
import { licenseRouter } from "./modules/licenses/routes";
import { planRouter } from "./modules/plans/routes";
import { webhookRouter } from "./modules/webhooks/routes";
import { userRouter } from "./modules/users/routes";
import { closeRedis } from "./config/redis";

const app = express();

app.set("trust proxy", 1);
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(rateLimit());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRouter);
app.use("/api/licenses", licenseRouter);
app.use("/api/plans", planRouter);
app.use("/api/webhooks", webhookRouter);
app.use("/api/users", userRouter);

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(env.PORT, () => {
  console.log(`Server running on port ${env.PORT}`);
});

const shutdown = async () => {
  console.log("Shutting down...");
  await closeRedis();
  server.close(() => process.exit(0));
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

export { app };