import dns from "node:dns";
dns.setServers(["8.8.8.8", "8.8.4.4", "1.1.1.1"]);

import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import crypto from "crypto";

// Route Imports
import authRoutes from "./src/auth/auth.routes.js";
import profileRoutes from "./src/profile/profile.routes.js";
import ragRoutes from "./src/rag/rag.routes.js";
import documentRoutes from "./src/documents/document.routes.js";
import chatRoutes from "./src/chat/chat.routes.js";
import treeRoutes from "./src/routes/tree.routes.js";
import overviewRoutes from "./src/routes/overview.routes.js";
import settingsRoutes from "./src/routes/settings.routes.js";
import {
  notFoundHandler,
  errorHandler,
} from "./src/middleware/error.middleware.js";
import { sanitizeInputs } from "./src/middleware/security.middleware.js";
import { logger } from "./src/utils/logger.js";

// Model Imports (for logging verification)
import User, { migrateLegacyUsernames } from "./src/auth/auth.model.js";
import TempCode from "./src/auth/tempCode.model.js";
import Document from "./src/rag/documents.model.js";
import { ensureSystemConfigAndBackfillUsers } from "./src/config/seedSystemConfig.js";

const app = express();

// --- CONFIGURATION ---
const PORT = Number(process.env.PORT) || 10000;
const HOST = "0.0.0.0";
const MONGO_URI = process.env.MONGO_URI;
const MONGO_DB_NAME = process.env.MONGO_DB_NAME || "NexusNode";
const APP_ENV = (process.env.APP_ENV || "development").toLowerCase();

const validateEnv = () => {
  const required = ["MONGO_URI", "JWT_SECRET"];
  const missing = required.filter((key) => !process.env[key] || !process.env[key].trim());
  if (missing.length > 0) {
    logger.error("env_validation_failed", {
      missing: missing.join(", "),
    });
    process.exit(1);
  }

  const recommended = ["GROQ_API_KEY", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
  const missingRecommended = recommended.filter((key) => !process.env[key] || !process.env[key].trim());
  if (missingRecommended.length > 0) {
    logger.warn("env_recommended_missing", {
      missing: missingRecommended.join(", "),
    });
  }
};

const internalLog = (...args) =>
  logger.info("internal", { message: args.join(" ") });

// --- CORS STRATEGY ---
const normalizeOrigin = (value = "") => value.replace(/\/+$/, "");

const ALLOWED_ORIGINS = (process.env.FRONTEND_URLS || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .map((origin) => normalizeOrigin(origin))
  .filter(Boolean);

const isAllowedOrigin = (origin = "") => {
  const cleanedOrigin = normalizeOrigin(origin);

  if (!cleanedOrigin) return false;

  return ALLOWED_ORIGINS.includes(cleanedOrigin);
};

const corsOptions = {
  origin: (origin, callback) => {
    // 1. Allow internal/server-to-server (no origin)
    if (!origin) return callback(null, true);

    const cleanedOrigin = normalizeOrigin(origin);

    if (isAllowedOrigin(cleanedOrigin)) {
      callback(null, true);
    } else {
      logger.warn("cors_blocked", { origin: cleanedOrigin });
      const corsErr = new Error(`CORS policy does not allow access from ${cleanedOrigin}`);
      corsErr.status = 403;
      callback(corsErr);
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "Range",
    "X-Pdf-Viewer",
  ],
  exposedHeaders: [
    "Content-Range",
    "Accept-Ranges",
    "Content-Length",
    "Content-Disposition",
    "ETag",
  ],
  optionsSuccessStatus: 204,
  maxAge: 60 * 60,
};

// --- MIDDLEWARE ---
app.use(helmet());
app.use((req, res, next) => {
  req.id = crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
});

app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.request({
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      bytes: res.getHeader("content-length") || 0,
    });
  });

  next();
});

app.use(cors(corsOptions));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());
app.use(sanitizeInputs);

// --- DATABASE CONNECTION ---
const connectDB = async () => {
  try {
    await mongoose.connect(MONGO_URI, { dbName: MONGO_DB_NAME });
    await ensureSystemConfigAndBackfillUsers();
    await migrateLegacyUsernames().catch((err) => {
      logger.warn("legacy_username_migration_warning", { error: err?.message });
    });

    internalLog("------------------------------------------------");
    internalLog(
      `🍃 DATABASE: Connected to Atlas | [${mongoose.connection.name}]`,
    );
    internalLog(
      `📊 STATUS: users(${User.collection.name}), docs(${Document.collection.name})`,
    );
    internalLog("------------------------------------------------");
  } catch (err) {
    logger.error("mongodb_connect_failed", { error: err.message });
    process.exit(1);
  }
};

// --- ROUTES ---
app.get("/health", (req, res) =>
  res.status(200).json({ status: "healthy", env: APP_ENV }),
);

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/rag/tree", treeRoutes);
app.use("/api/rag", ragRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/overview", overviewRoutes);
app.use("/api/settings", settingsRoutes);

// Root Fallback & Favicon
app.get("/favicon.ico", (_req, res) => res.status(204).end());
app.get("/", (req, res) => {
  res.json({ project: "NexusNode AI", version: "1.0.0", status: "active" });
});

app.use(notFoundHandler);
app.use(errorHandler);

// --- SERVER START ---
let httpServer = null;

const startServer = async () => {
  validateEnv();
  await connectDB();

  httpServer = app.listen(PORT, HOST, () => {
    internalLog(`🚀 NEXUSNODE CORE LIVE`);
    internalLog(`📡 URL: http://${HOST}:${PORT}`);
    internalLog(`🌍 MODE: ${APP_ENV.toUpperCase()}`);
    internalLog(`🛡️  CORS: ${ALLOWED_ORIGINS.join(" | ")}`);
    internalLog("------------------------------------------------");
  });
};

const gracefulShutdown = async (signal) => {
  logger.info("server_shutdown_initiated", { signal });
  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close(false);
    }
    logger.info("server_shutdown_complete", { signal });
    process.exit(0);
  } catch (err) {
    logger.error("server_shutdown_error", { signal, error: err?.message });
    process.exit(1);
  }
};

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

startServer();

process.on("unhandledRejection", (reason) => {
  logger.error("unhandled_rejection", {
    reason: reason instanceof Error ? reason.message : String(reason),
  });
});

process.on("uncaughtException", (error) => {
  logger.error("uncaught_exception", {
    error: error?.message || "Unknown uncaught exception",
  });
  gracefulShutdown("uncaughtException");
});
