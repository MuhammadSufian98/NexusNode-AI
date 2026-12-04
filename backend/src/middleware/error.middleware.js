import { logger } from "../utils/logger.js";

export const notFoundHandler = (req, res) => {
  logger.warn("route_not_found", {
    requestId: req.id,
    method: req.method,
    path: req.originalUrl,
  });

  return res.status(404).json({
    message: "Route not found",
    requestId: req.id,
  });
};

const SENSITIVE_KEYS = new Set([
  "password",
  "currentPassword",
  "newPassword",
  "pwd_hash",
  "apiKey",
  "token",
  "code",
  "secret",
  "authorization",
  "openaiKey",
  "geminiKey",
  "groqKey",
  "ENCRYPTION_KEY",
]);

const sanitizeBody = (obj) => {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeBody);
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key)) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = sanitizeBody(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
};

export const errorHandler = (err, req, res, _next) => {
  const isDev =
    process.env.NODE_ENV === "development" ||
    process.env.APP_ENV === "development";

  console.error("\n❌ ============== BROWSER TRANSACTION CRASH ==============");
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  console.error(`💡 Request Body:`, JSON.stringify(sanitizeBody(req.body), null, 2));
  console.error(`🔥 Error Message: ${err.message}`);
  console.error(`🎛️ Stack Trace:\n`, err.stack);
  console.error("=========================================================\n");

  if (res.headersSent) {
    return;
  }

  let statusCode = err.status || err.statusCode || 500;
  let message = err.message || "Internal Server Error";

  if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource identifier.";
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Request validation failed.";
  } else if (err.name === "MulterError") {
    statusCode = 400;
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file exceeds maximum allowed size."
        : err.message || "File upload error.";
  } else if (statusCode >= 500 && !isDev) {
    message = "Internal Server Error";
  }

  return res.status(statusCode).json({
    success: false,
    message,
    trace: isDev ? err.stack : undefined,
    requestId: req.id,
  });
};