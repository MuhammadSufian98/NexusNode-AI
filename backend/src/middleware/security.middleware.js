import mongoose from "mongoose";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Recursively strips MongoDB operator keys (starting with '$' or containing '.')
 * and prototype pollution keys from objects/arrays in-place.
 * Compatible with Express 5 where req.query is a read-only getter.
 */
function sanitizeInPlace(target, depth = 0) {
  if (depth > 20 || target === null || typeof target !== "object") {
    return target;
  }

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) {
      sanitizeInPlace(target[i], depth + 1);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    if (FORBIDDEN_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
      delete target[key];
      continue;
    }
    const value = target[key];
    if (value !== null && typeof value === "object") {
      sanitizeInPlace(value, depth + 1);
    }
  }

  return target;
}

/**
 * Express middleware that sanitizes req.body, req.params, and req.query
 * against NoSQL operator injection ($ne, $gt, $where, $regex, etc.) and prototype pollution.
 */
export const sanitizeInputs = (req, _res, next) => {
  if (req.body && typeof req.body === "object") {
    sanitizeInPlace(req.body);
  }
  if (req.params && typeof req.params === "object") {
    sanitizeInPlace(req.params);
  }
  if (req.query && typeof req.query === "object") {
    sanitizeInPlace(req.query);
  }
  next();
};

/**
 * Validates that a value is a non-empty string representing a valid MongoDB ObjectId.
 */
export const isValidObjectId = (id) =>
  typeof id === "string" && mongoose.Types.ObjectId.isValid(id);
